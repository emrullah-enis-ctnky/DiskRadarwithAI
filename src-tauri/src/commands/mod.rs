use std::collections::HashSet;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use crate::ai::fallback::score_locally;
use crate::ai::gemini::GeminiClient;
use crate::ai::token_optimizer::{
    group_by_folder_representative, partition_candidates, AssessmentCache,
};
use crate::config::settings::RuntimeSettings;
use crate::duplicates::hasher::find_duplicates;
use crate::export::write_report_to_file;
use crate::folding::engine::{fold_tree, FoldResult};
use crate::models::{
    AnalysisBatchEvent, AnalysisPhase, AppError, AppSettingsDto, CandidateItem, DeleteResultDto,
    DiskInfo, DuplicateGroup, PathValidationResult, RiskLevel, ScanProgress, ScanStage, ScoredItem,
    TokenStats, TreeEntryDto, UpdateSettingsRequest, VerifyApiKeyResponse,
};
use crate::queue::phase1::{build_phase1_queue, calc_age_days, Phase1Config};
use crate::queue::phase2::{build_phase2_queue, Phase2Config};
use crate::scanner::disks::list_real_disks;
use crate::scanner::tree::ScanTree;
use crate::scanner::walker::scan_directory;
use crate::scoring::hybrid::merge_scored_item;
use crate::security::hard_block::is_hard_blocked;

pub struct ScanSession {
    pub target_path: String,
    pub tree: ScanTree,
    pub fold: FoldResult,
    pub phase1_node_indices: HashSet<u32>,
    pub phase1_items: Vec<ScoredItem>,
    pub phase2_items: Vec<ScoredItem>,
    pub duplicates: Vec<DuplicateGroup>,
    pub token_stats: TokenStats,
}

pub struct PreparedScan {
    pub target_path: String,
    pub tree: ScanTree,
    pub fold: FoldResult,
    pub phase1_candidates: Vec<CandidateItem>,
    pub phase2_candidates: Vec<CandidateItem>,
    pub phase1_node_indices: HashSet<u32>,
}

pub struct AppState {
    pub settings: Mutex<RuntimeSettings>,
    pub cancel_flag: Arc<AtomicBool>,
    pub prepared: Mutex<Option<PreparedScan>>,
    pub session: Mutex<Option<ScanSession>>,
    pub cache: Mutex<AssessmentCache>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            settings: Mutex::new(RuntimeSettings::load()),
            cancel_flag: Arc::new(AtomicBool::new(false)),
            prepared: Mutex::new(None),
            session: Mutex::new(None),
            cache: Mutex::new(AssessmentCache::default()),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedScanResponse {
    pub target_path: String,
    pub total_files: u64,
    pub total_dirs: u64,
    pub total_bytes: u64,
    pub folded_dir_count: u64,
    pub skipped_errors: u64,
    pub duration_ms: u64,
    pub phase1_count: usize,
    pub phase2_count: usize,
    pub total_candidates: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummaryResponse {
    pub target_path: String,
    pub total_files: u64,
    pub total_dirs: u64,
    pub total_bytes: u64,
    pub folded_dir_count: u64,
    pub skipped_errors: u64,
    pub duration_ms: u64,
    pub phase1_items: Vec<ScoredItem>,
    pub phase2_items: Vec<ScoredItem>,
    pub duplicates: Vec<DuplicateGroup>,
    pub token_stats: TokenStats,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Phase2Response {
    pub phase2_items: Vec<ScoredItem>,
    pub duplicates: Vec<DuplicateGroup>,
    pub token_stats: TokenStats,
}

/// Önerilen sıralama: GÜVENLİ (büyükten küçüğe) → İNCELE (büyükten küçüğe) → DOKUNMA (büyükten küçüğe).
fn sort_recommended(items: &mut [ScoredItem]) {
    items.sort_by(|a, b| {
        let rank = |r: RiskLevel| match r {
            RiskLevel::Guvenli => 0u8,
            RiskLevel::Incele => 1u8,
            RiskLevel::Dokunma => 2u8,
        };
        rank(a.risk_level)
            .cmp(&rank(b.risk_level))
            .then_with(|| b.size_bytes.cmp(&a.size_bytes))
    });
}

#[tauri::command]
pub fn list_disks() -> Result<Vec<DiskInfo>, String> {
    Ok(list_real_disks())
}

#[tauri::command]
pub fn validate_target_path(path: String) -> PathValidationResult {
    let trimmed = path.trim();
    let candidate = Path::new(trimmed);

    if let Some(reason) = is_hard_blocked(candidate) {
        return PathValidationResult {
            allowed: false,
            normalized_path: trimmed.to_string(),
            block_reason: Some(reason.message_tr()),
        };
    }
    if !candidate.exists() {
        return PathValidationResult {
            allowed: false,
            normalized_path: trimmed.to_string(),
            block_reason: Some("Seçilen yol diskte bulunamadı.".to_string()),
        };
    }
    if !candidate.is_dir() {
        return PathValidationResult {
            allowed: false,
            normalized_path: trimmed.to_string(),
            block_reason: Some("Lütfen bir klasör veya disk bölümü seçin.".to_string()),
        };
    }

    let normalized = candidate
        .canonicalize()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| trimmed.to_string());

    if let Some(reason) = is_hard_blocked(Path::new(&normalized)) {
        return PathValidationResult {
            allowed: false,
            normalized_path: normalized,
            block_reason: Some(reason.message_tr()),
        };
    }

    PathValidationResult {
        allowed: true,
        normalized_path: normalized,
        block_reason: None,
    }
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettingsDto, String> {
    let settings = state
        .settings
        .lock()
        .map_err(|_| "Ayar kilidi alınamadı".to_string())?;
    Ok(settings.to_dto())
}

#[tauri::command]
pub fn update_settings(
    req: UpdateSettingsRequest,
    state: State<'_, AppState>,
) -> Result<AppSettingsDto, String> {
    let mut settings = state
        .settings
        .lock()
        .map_err(|_| "Ayar kilidi alınamadı".to_string())?;
    settings.update_from_request(req).map_err(String::from)?;
    Ok(settings.to_dto())
}

#[tauri::command]
pub async fn verify_and_list_models(
    api_key: Option<String>,
    state: State<'_, AppState>,
) -> Result<VerifyApiKeyResponse, String> {
    let key_to_use = match api_key.map(|k| k.trim().to_string()).filter(|k| !k.is_empty()) {
        Some(raw) => raw,
        None => {
            let settings = state
                .settings
                .lock()
                .map_err(|_| "Ayar kilidi alınamadı".to_string())?;
            settings
                .load_api_key()
                .map_err(String::from)?
                .ok_or_else(|| "Lütfen önce bir Gemini API anahtarı girin.".to_string())?
                .to_string()
        }
    };

    let client = GeminiClient::new().map_err(String::from)?;
    let models = client
        .fetch_available_models(&key_to_use)
        .await
        .map_err(String::from)?;

    Ok(VerifyApiKeyResponse {
        message: format!("Bağlantı doğrulandı ({} model hazır)", models.len()),
        models,
    })
}

#[tauri::command]
pub async fn test_gemini_connection(state: State<'_, AppState>) -> Result<String, String> {
    let (api_key, model) = {
        let settings = state
            .settings
            .lock()
            .map_err(|_| "Ayar kilidi alınamadı".to_string())?;
        let key = settings
            .load_api_key()
            .map_err(String::from)?
            .ok_or_else(|| "Şifreli .env içinde kayıtlı Gemini API anahtarı bulunamadı.".to_string())?;
        (key, settings.model.clone())
    };

    let client = GeminiClient::new().map_err(String::from)?;
    client
        .test_connection(api_key.as_str(), &model)
        .await
        .map_err(String::from)
}

#[tauri::command]
pub fn cancel_scan(state: State<'_, AppState>) -> Result<(), String> {
    state.cancel_flag.store(true, Ordering::Relaxed);
    Ok(())
}

/// Aşama 1 + 2: Paralel tarama, bottom-up klasör katlama ve aday kuyruklarını hazırlar.
/// AI analizine geçmeden önce kullanıcıya seçim sunmak için burada duraklar.
#[tauri::command]
pub async fn prepare_scan(
    target_path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<PreparedScanResponse, String> {
    state.cancel_flag.store(false, Ordering::Relaxed);
    let cancel_flag = Arc::clone(&state.cancel_flag);
    let settings = state
        .settings
        .lock()
        .map_err(|_| "Ayar kilidi alınamadı".to_string())?
        .clone();

    let target_clone = target_path.clone();
    let app_for_scan = app.clone();
    let cancel_for_scan = Arc::clone(&cancel_flag);

    let (tree, fold) =
        tokio::task::spawn_blocking(move || -> Result<(ScanTree, FoldResult), AppError> {
            let tree = scan_directory(Path::new(&target_clone), cancel_for_scan, |progress| {
                let _ = app_for_scan.emit("scan://progress", progress);
            })?;
            let fold = fold_tree(&tree);
            Ok((tree, fold))
        })
        .await
        .map_err(|e| format!("Tarama görevi hatası: {e}"))?
        .map_err(String::from)?;

    let phase1_cfg = Phase1Config {
        min_file_bytes: settings.phase1_min_file_mb * 1024 * 1024,
        min_folded_dir_bytes: settings.phase1_min_dir_mb * 1024 * 1024,
        max_candidates: 250,
    };

    let phase1_candidates = build_phase1_queue(&tree, &fold, &phase1_cfg);
    let phase1_node_indices: HashSet<u32> = phase1_candidates.iter().map(|c| c.node_idx).collect();

    let phase2_cfg = Phase2Config {
        min_old_file_bytes: 10 * 1024 * 1024,
        max_file_bytes: settings.phase1_min_file_mb * 1024 * 1024,
        min_age_days: settings.phase2_min_age_days,
        min_remnant_bytes: 5 * 1024 * 1024,
        max_candidates: 250,
    };
    let p2_start_id = (phase1_candidates.len() as u32) + 1;
    let phase2_candidates = build_phase2_queue(
        &tree,
        &fold,
        &phase1_node_indices,
        p2_start_id,
        &phase2_cfg,
    );

    let resp = PreparedScanResponse {
        target_path: target_path.clone(),
        total_files: tree.total_files,
        total_dirs: tree.total_dirs,
        total_bytes: tree.total_bytes,
        folded_dir_count: fold.folded_dir_count,
        skipped_errors: tree.skipped_errors,
        duration_ms: tree.duration_ms,
        phase1_count: phase1_candidates.len(),
        phase2_count: phase2_candidates.len(),
        total_candidates: phase1_candidates.len() + phase2_candidates.len(),
    };

    let mut prep_guard = state
        .prepared
        .lock()
        .map_err(|_| "Hazırlık kilidi alınamadı".to_string())?;
    *prep_guard = Some(PreparedScan {
        target_path,
        tree,
        fold,
        phase1_candidates,
        phase2_candidates,
        phase1_node_indices,
    });

    Ok(resp)
}

/// Aşama 3 + 4: Kullanıcı seçimine göre AI veya hızlı yerel analiz + SHA-256 kopya tespiti.
#[tauri::command]
pub async fn finalize_scan(
    use_ai: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ScanSummaryResponse, String> {
    state.cancel_flag.store(false, Ordering::Relaxed);
    let cancel_flag = Arc::clone(&state.cancel_flag);
    let settings = state
        .settings
        .lock()
        .map_err(|_| "Ayar kilidi alınamadı".to_string())?
        .clone();

    let prepared = {
        let mut prep_guard = state
            .prepared
            .lock()
            .map_err(|_| "Hazırlık kilidi alınamadı".to_string())?;
        prep_guard
            .take()
            .ok_or_else(|| "Tamamlanacak bekleyen tarama bulunamadı.".to_string())?
    };

    let PreparedScan {
        target_path,
        tree,
        fold,
        phase1_candidates,
        phase2_candidates,
        phase1_node_indices,
    } = prepared;

    let _ = app.emit(
        "scan://progress",
        ScanProgress {
            stage: ScanStage::Analyzing,
            scanned_files: tree.total_files,
            scanned_dirs: tree.total_dirs,
            total_bytes: tree.total_bytes,
            skipped_errors: tree.skipped_errors,
            current_path: target_path.clone(),
            elapsed_ms: tree.duration_ms,
        },
    );

    // Faz 1 + Faz 2 adaylarını birleştirip TÜM tarama için YALNIZCA 1 TEK Gemini isteği at
    let mut combined_candidates =
        Vec::with_capacity(phase1_candidates.len() + phase2_candidates.len());
    combined_candidates.extend(phase1_candidates);
    combined_candidates.extend(phase2_candidates);

    let (all_scored, token_stats) = analyze_candidates(
        combined_candidates,
        AnalysisPhase::Phase1,
        use_ai,
        &settings,
        &state.cache,
        &cancel_flag,
        &app,
    )
    .await
    .map_err(String::from)?;

    let mut scored_items = Vec::new();
    let mut phase2_items = Vec::new();
    for item in all_scored {
        match item.phase {
            AnalysisPhase::Phase1 => scored_items.push(item),
            AnalysisPhase::Phase2 => phase2_items.push(item),
        }
    }

    let _ = app.emit(
        "scan://progress",
        ScanProgress {
            stage: ScanStage::Duplicates,
            scanned_files: tree.total_files,
            scanned_dirs: tree.total_dirs,
            total_bytes: tree.total_bytes,
            skipped_errors: tree.skipped_errors,
            current_path: target_path.clone(),
            elapsed_ms: tree.duration_ms,
        },
    );

    let dup_min_bytes = settings.duplicate_min_mb * 1024 * 1024;
    let app_dup = app.clone();
    let cancel_dup = Arc::clone(&cancel_flag);
    let tree = Arc::new(tree);
    let tree_for_dup = Arc::clone(&tree);
    let duplicates = tokio::task::spawn_blocking(move || {
        find_duplicates(&tree_for_dup, dup_min_bytes, cancel_dup, |progress| {
            let _ = app_dup.emit("duplicates://progress", progress);
        })
    })
    .await
    .map_err(|e| format!("Kopya tespit görevi hatası: {e}"))?
    .map_err(String::from)?;

    let tree = Arc::try_unwrap(tree)
        .map_err(|_| "Tarama ağacı sahipliği geri alınamadı".to_string())?;

    sort_recommended(&mut scored_items);
    sort_recommended(&mut phase2_items);

    let summary = ScanSummaryResponse {
        target_path: target_path.clone(),
        total_files: tree.total_files,
        total_dirs: tree.total_dirs,
        total_bytes: tree.total_bytes,
        folded_dir_count: fold.folded_dir_count,
        skipped_errors: tree.skipped_errors,
        duration_ms: tree.duration_ms,
        phase1_items: scored_items.clone(),
        phase2_items: phase2_items.clone(),
        duplicates: duplicates.clone(),
        token_stats: token_stats.clone(),
    };

    let mut session_guard = state
        .session
        .lock()
        .map_err(|_| "Oturum kilidi alınamadı".to_string())?;
    *session_guard = Some(ScanSession {
        target_path,
        tree,
        fold,
        phase1_node_indices,
        phase1_items: scored_items,
        phase2_items,
        duplicates,
        token_stats,
    });

    let _ = app.emit(
        "scan://progress",
        ScanProgress {
            stage: ScanStage::Completed,
            scanned_files: summary.total_files,
            scanned_dirs: summary.total_dirs,
            total_bytes: summary.total_bytes,
            skipped_errors: summary.skipped_errors,
            current_path: summary.target_path.clone(),
            elapsed_ms: summary.duration_ms,
        },
    );

    Ok(summary)
}

#[tauri::command]
pub async fn start_scan(
    target_path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ScanSummaryResponse, String> {
    prepare_scan(target_path, app.clone(), state.clone()).await?;
    finalize_scan(true, app, state).await
}

#[tauri::command]
pub async fn run_phase2(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Phase2Response, String> {
    state.cancel_flag.store(false, Ordering::Relaxed);
    let cancel_flag = Arc::clone(&state.cancel_flag);
    let settings = state
        .settings
        .lock()
        .map_err(|_| "Ayar kilidi alınamadı".to_string())?
        .clone();

    let (candidates, duplicates) = {
        let session_guard = state
            .session
            .lock()
            .map_err(|_| "Oturum kilidi alınamadı".to_string())?;
        let session = session_guard
            .as_ref()
            .ok_or_else(|| "Önce bir tarama (Faz 1) çalıştırmalısınız.".to_string())?;

        let phase2_cfg = Phase2Config {
            min_old_file_bytes: 10 * 1024 * 1024,
            max_file_bytes: settings.phase1_min_file_mb * 1024 * 1024,
            min_age_days: settings.phase2_min_age_days,
            min_remnant_bytes: 5 * 1024 * 1024,
            max_candidates: 250,
        };
        let start_id = (session.phase1_items.len() as u32) + 1;
        let p2_candidates = build_phase2_queue(
            &session.tree,
            &session.fold,
            &session.phase1_node_indices,
            start_id,
            &phase2_cfg,
        );

        let app_dup = app.clone();
        let dups = find_duplicates(
            &session.tree,
            settings.duplicate_min_mb * 1024 * 1024,
            Arc::clone(&cancel_flag),
            |progress| {
                let _ = app_dup.emit("duplicates://progress", progress);
            },
        )
        .map_err(String::from)?;

        (p2_candidates, dups)
    };

    let (mut phase2_items, p2_stats) = analyze_candidates(
        candidates,
        AnalysisPhase::Phase2,
        true,
        &settings,
        &state.cache,
        &cancel_flag,
        &app,
    )
    .await
    .map_err(String::from)?;

    phase2_items.sort_by(|a, b| {
        b.priority_score
            .cmp(&a.priority_score)
            .then_with(|| b.size_bytes.cmp(&a.size_bytes))
    });

    let total_stats = {
        let mut session_guard = state
            .session
            .lock()
            .map_err(|_| "Oturum kilidi alınamadı".to_string())?;
        if let Some(session) = session_guard.as_mut() {
            session.phase2_items = phase2_items.clone();
            session.duplicates = duplicates.clone();
            session.token_stats.estimated_input_tokens += p2_stats.estimated_input_tokens;
            session.token_stats.estimated_output_tokens += p2_stats.estimated_output_tokens;
            session.token_stats.tokens_saved_locally += p2_stats.tokens_saved_locally;
            session.token_stats.items_preclassified += p2_stats.items_preclassified;
            session.token_stats.items_cached += p2_stats.items_cached;
            session.token_stats.items_sent_to_ai += p2_stats.items_sent_to_ai;
            session.token_stats.items_fallback += p2_stats.items_fallback;
            session.token_stats.clone()
        } else {
            p2_stats
        }
    };

    Ok(Phase2Response {
        phase2_items,
        duplicates,
        token_stats: total_stats,
    })
}

#[tauri::command]
pub fn list_tree_children(
    node_idx: Option<u32>,
    state: State<'_, AppState>,
) -> Result<Vec<TreeEntryDto>, String> {
    let session_guard = state
        .session
        .lock()
        .map_err(|_| "Oturum kilidi alınamadı".to_string())?;
    let session = session_guard
        .as_ref()
        .ok_or_else(|| "Aktif bir tarama oturumu bulunamadı.".to_string())?;

    let parent_idx = node_idx.unwrap_or(0) as usize;
    let children = session
        .tree
        .children
        .get(parent_idx)
        .ok_or_else(|| "Geçersiz klasör düğümü.".to_string())?;

    let now_secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let mut entries: Vec<TreeEntryDto> = children
        .iter()
        .filter_map(|&idx| {
            let node = session.tree.nodes.get(idx as usize)?;
            let summary = session.fold.summaries.get(idx as usize)?;
            let path_buf = session.tree.reconstruct_path(idx);
            // Silinmiş öğeleri listeden gizle
            if !path_buf.exists() {
                return None;
            }
            let size_bytes = if node.is_dir {
                summary.total_bytes
            } else {
                node.size_bytes
            };
            let file_count = if node.is_dir { summary.file_count } else { 1 };
            let mtime = if node.is_dir {
                summary.newest_mtime
            } else {
                node.mtime_secs
            };
            Some(TreeEntryDto {
                node_idx: idx,
                name: node.name.to_string(),
                path: path_buf.to_string_lossy().to_string(),
                is_dir: node.is_dir,
                size_bytes,
                file_count,
                age_days: calc_age_days(now_secs, mtime),
                extension: session.tree.extension_of(idx).to_string(),
            })
        })
        .collect();

    entries.sort_by_key(|e| std::cmp::Reverse(e.size_bytes));
    Ok(entries)
}

/// Hard-Block güvenlik kalkanı arkasında güvenli silme komutu.
/// Varsayılan olarak işletim sistemi Çöp Kutusuna taşır; yalnızca kullanıcı açıkça
/// isterse kalıcı silme yapar.
#[tauri::command]
pub fn delete_item(path: String, permanent: bool) -> Result<DeleteResultDto, String> {
    let trimmed = path.trim();
    let target = Path::new(trimmed);

    // 1) İlk Hard-Block doğrulaması
    if let Some(reason) = is_hard_blocked(target) {
        return Err(reason.message_tr());
    }
    if !target.exists() {
        return Err("Silinmek istenen dosya veya klasör zaten mevcut değil.".to_string());
    }

    // 2) Symlink / TOCTOU kaçışına karşı canonicalize sonrası ikinci Hard-Block doğrulaması
    let canonical = target
        .canonicalize()
        .map_err(|e| format!("Yol doğrulanamadı: {e}"))?;
    if let Some(reason) = is_hard_blocked(&canonical) {
        return Err(reason.message_tr());
    }

    // Kök dizin silme koruması
    if canonical.parent().is_none() {
        return Err("Disk kök dizini güvenlik nedeniyle silinemez.".to_string());
    }

    if permanent {
        if canonical.is_dir() {
            std::fs::remove_dir_all(&canonical).map_err(|e| format!("Klasör silinemedi: {e}"))?;
        } else {
            std::fs::remove_file(&canonical).map_err(|e| format!("Dosya silinemedi: {e}"))?;
        }
        Ok(DeleteResultDto {
            path: trimmed.to_string(),
            permanent: true,
            message: "Öğe kalıcı olarak silindi.".to_string(),
        })
    } else {
        trash::delete(&canonical).map_err(|e| {
            format!(
                "Çöp kutusuna taşınamadı ({e}). Bu disk çöp kutusunu desteklemiyorsa kalıcı silme seçeneğini kullanabilirsiniz."
            )
        })?;
        Ok(DeleteResultDto {
            path: trimmed.to_string(),
            permanent: false,
            message: "Öğe çöp kutusuna taşındı.".to_string(),
        })
    }
}

#[tauri::command]
pub fn export_report(
    format: String,
    save_path: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let session_guard = state
        .session
        .lock()
        .map_err(|_| "Oturum kilidi alınamadı".to_string())?;
    let session = session_guard
        .as_ref()
        .ok_or_else(|| "Dışa aktarılacak aktif bir tarama oturumu bulunamadı.".to_string())?;

    write_report_to_file(session, &format, Path::new(&save_path)).map_err(String::from)
}

async fn analyze_candidates(
    candidates: Vec<CandidateItem>,
    phase: AnalysisPhase,
    use_ai: bool,
    settings: &RuntimeSettings,
    cache_mutex: &Mutex<AssessmentCache>,
    cancel_flag: &Arc<AtomicBool>,
    app: &AppHandle,
) -> Result<(Vec<ScoredItem>, TokenStats), AppError> {
    let split = {
        let cache = cache_mutex
            .lock()
            .map_err(|_| AppError::Ai("Önbellek kilidi alınamadı".to_string()))?;
        partition_candidates(candidates, settings.token_saver_local_preclassify, &cache)
    };

    let mut stats = split.stats;
    let mut all_scored: Vec<ScoredItem> = split
        .resolved_locally
        .into_iter()
        .map(|(cand, assess)| merge_scored_item(&cand, assess))
        .collect();

    if !all_scored.is_empty() {
        let _ = app.emit(
            "analysis://batch",
            AnalysisBatchEvent {
                phase,
                batch_index: 0,
                total_batches: 1,
                items: all_scored.clone(),
                token_stats: stats.clone(),
            },
        );
    }

    if split.for_ai.is_empty() {
        return Ok((all_scored, stats));
    }

    let api_key = if use_ai {
        settings.load_api_key().ok().flatten()
    } else {
        None
    };

    // Tek İstek Mimarisi (1 RPM / Tarama):
    // 1) Aynı klasörde aynı uzantılı kardeş dosyalar tek temsilcide birleştirilir
    //    (örn. 25 mod .zip -> 1 temsilci, AI yanıtı tüm kardeşlere yayılır).
    // 2) Ne kadar dosya olursa olsun tüm temsilciler TEK BİR büyük JSON isteğiyle
    //    Gemini'ye gönderilir ve tek JSON yanıtıyla sınıflandırılır!
    let mut grouped = group_by_folder_representative(split.for_ai);
    stats.tokens_saved_locally += grouped.collapsed_count * 65;

    match api_key {
        Some(key) => {
            let client = GeminiClient::new()?;
            let reps = &grouped.representatives;

            let assessments = client
                .analyze_batch(
                    key.as_str(),
                    &settings.model,
                    &settings.thinking_level,
                    phase,
                    reps,
                    cancel_flag,
                    &mut stats,
                )
                .await?;

            let mut batch_scored = Vec::with_capacity(reps.len());
            {
                let mut cache = cache_mutex
                    .lock()
                    .map_err(|_| AppError::Ai("Önbellek kilidi alınamadı".to_string()))?;
                for (rep, assess) in reps.iter().zip(assessments) {
                    cache.insert(rep, &assess);
                    batch_scored.push(merge_scored_item(rep, assess.clone()));

                    if let Some(siblings) = grouped.siblings_by_rep_id.remove(&rep.id) {
                        for sib in siblings {
                            let mut sib_assess = assess.clone();
                            sib_assess.id = sib.id;
                            cache.insert(&sib, &sib_assess);
                            batch_scored.push(merge_scored_item(&sib, sib_assess));
                        }
                    }
                }
            }

            all_scored.extend(batch_scored.iter().cloned());
            let _ = app.emit(
                "analysis://batch",
                AnalysisBatchEvent {
                    phase,
                    batch_index: 1,
                    total_batches: 1,
                    items: batch_scored,
                    token_stats: stats.clone(),
                },
            );
        }
        None => {
            let mut batch_scored = Vec::with_capacity(grouped.representatives.len());
            for rep in &grouped.representatives {
                stats.items_fallback += 1;
                let assess = score_locally(rep);
                batch_scored.push(merge_scored_item(rep, assess.clone()));
                if let Some(siblings) = grouped.siblings_by_rep_id.remove(&rep.id) {
                    for sib in siblings {
                        let mut sib_assess = assess.clone();
                        sib_assess.id = sib.id;
                        batch_scored.push(merge_scored_item(&sib, sib_assess));
                    }
                }
            }
            all_scored.extend(batch_scored.iter().cloned());
            let _ = app.emit(
                "analysis://batch",
                AnalysisBatchEvent {
                    phase,
                    batch_index: 1,
                    total_batches: 1,
                    items: batch_scored,
                    token_stats: stats.clone(),
                },
            );
        }
    }

    Ok((all_scored, stats))
}

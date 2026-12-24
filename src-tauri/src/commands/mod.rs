use std::collections::HashSet;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

use crate::ai::fallback::score_locally;
use crate::ai::gemini::GeminiClient;
use crate::ai::token_optimizer::{partition_candidates, AssessmentCache};
use crate::config::settings::RuntimeSettings;
use crate::duplicates::hasher::find_duplicates;
use crate::export::write_report_to_file;
use crate::folding::engine::{fold_tree, FoldResult};
use crate::models::{
    AnalysisBatchEvent, AnalysisPhase, AppError, AppSettingsDto, CandidateItem, DiskInfo,
    DuplicateGroup, PathValidationResult, RiskLevel, ScanProgress, ScanStage, ScoredItem,
    TokenStats, UpdateSettingsRequest, VerifyApiKeyResponse,
};
use crate::queue::phase1::{build_phase1_queue, Phase1Config};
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

/// Önerilen sıralama:
/// 1) GÜVENLİ (büyükten küçüğe)
/// 2) İNCELE — standart öğeler (büyükten küçüğe)
/// 3) Oyun / Mod öğeleri (aktif kullanılan oyun verisi olduğu için ayrı öncelik grubu, büyükten küçüğe)
/// 4) DOKUNMA (büyükten küçüğe)
fn sort_recommended(items: &mut [ScoredItem]) {
    items.sort_by(|a, b| {
        let tier = |item: &ScoredItem| -> u8 {
            if item.risk_level == RiskLevel::Guvenli {
                0
            } else if item.risk_level == RiskLevel::Dokunma {
                3
            } else if item.category.eq_ignore_ascii_case("Oyun / Mod") {
                2
            } else {
                1
            }
        };
        tier(a)
            .cmp(&tier(b))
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

    let (mut scored_items, mut token_stats) = analyze_candidates(
        phase1_candidates,
        AnalysisPhase::Phase1,
        use_ai,
        &settings,
        &state.cache,
        &cancel_flag,
        &app,
    )
    .await
    .map_err(String::from)?;

    let (mut phase2_items, p2_stats) = analyze_candidates(
        phase2_candidates,
        AnalysisPhase::Phase2,
        use_ai,
        &settings,
        &state.cache,
        &cancel_flag,
        &app,
    )
    .await
    .map_err(String::from)?;

    token_stats.estimated_input_tokens += p2_stats.estimated_input_tokens;
    token_stats.estimated_output_tokens += p2_stats.estimated_output_tokens;
    token_stats.tokens_saved_locally += p2_stats.tokens_saved_locally;
    token_stats.items_preclassified += p2_stats.items_preclassified;
    token_stats.items_cached += p2_stats.items_cached;
    token_stats.items_sent_to_ai += p2_stats.items_sent_to_ai;
    token_stats.items_fallback += p2_stats.items_fallback;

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

    // Token ekonomisi + hız:
    // Yalnızca yerel kurallarla kesinleştirilemeyen belirsiz (İNCELE) öğelerden
    // en büyük/etkili olanlar AI'a gönderilir (Faz 1 maks 50, Faz 2 maks 25 -> 1-2 hızlı istek!).
    let ai_item_cap = match phase {
        AnalysisPhase::Phase1 => 50,
        AnalysisPhase::Phase2 => 25,
    };
    let mut for_ai = split.for_ai;
    let overflow: Vec<CandidateItem> = if for_ai.len() > ai_item_cap {
        for_ai.split_off(ai_item_cap)
    } else {
        Vec::new()
    };

    for cand in &overflow {
        stats.items_fallback += 1;
        let assess = score_locally(cand);
        all_scored.push(merge_scored_item(cand, assess));
    }

    let batch_size = 50usize;
    let chunks: Vec<Vec<CandidateItem>> = for_ai.chunks(batch_size).map(|c| c.to_vec()).collect();
    let total_batches = chunks.len() as u32;

    match api_key {
        Some(key) => {
            let client = GeminiClient::new()?;
            let key_arc = Arc::new(key.as_str().to_string());
            let model_arc = Arc::new(settings.model.clone());
            let thinking_arc = Arc::new(settings.thinking_level.clone());
            let sem = Arc::new(Semaphore::new(3));
            let mut join_set = JoinSet::new();

            for (idx, chunk) in chunks.into_iter().enumerate() {
                let client_c = client.clone();
                let key_c = Arc::clone(&key_arc);
                let model_c = Arc::clone(&model_arc);
                let thinking_c = Arc::clone(&thinking_arc);
                let cancel_c = Arc::clone(cancel_flag);
                let sem_c = Arc::clone(&sem);

                join_set.spawn(async move {
                    let _permit = sem_c
                        .acquire_owned()
                        .await
                        .map_err(|_| AppError::Cancelled)?;
                    let mut local_stats = TokenStats::default();
                    let assessments = client_c
                        .analyze_batch(
                            &key_c,
                            &model_c,
                            &thinking_c,
                            phase,
                            &chunk,
                            &cancel_c,
                            &mut local_stats,
                        )
                        .await?;
                    Ok::<(usize, Vec<CandidateItem>, Vec<crate::models::AiAssessment>, TokenStats), AppError>((
                        idx,
                        chunk,
                        assessments,
                        local_stats,
                    ))
                });
            }

            let mut completed_batches = 0u32;
            while let Some(joined) = join_set.join_next().await {
                if cancel_flag.load(Ordering::Relaxed) {
                    join_set.abort_all();
                    return Err(AppError::Cancelled);
                }

                let (_idx, chunk, assessments, local_stats) = match joined {
                    Ok(Ok(res)) => res,
                    Ok(Err(AppError::Cancelled)) => {
                        join_set.abort_all();
                        return Err(AppError::Cancelled);
                    }
                    Ok(Err(e)) => return Err(e),
                    Err(e) => return Err(AppError::Ai(format!("Paralel AI görev hatası: {e}"))),
                };

                stats.estimated_input_tokens += local_stats.estimated_input_tokens;
                stats.estimated_output_tokens += local_stats.estimated_output_tokens;
                stats.items_sent_to_ai += local_stats.items_sent_to_ai;
                stats.items_fallback += local_stats.items_fallback;

                let mut batch_scored = Vec::with_capacity(chunk.len());
                {
                    let mut cache = cache_mutex
                        .lock()
                        .map_err(|_| AppError::Ai("Önbellek kilidi alınamadı".to_string()))?;
                    for (cand, assess) in chunk.iter().zip(assessments) {
                        cache.insert(cand, &assess);
                        batch_scored.push(merge_scored_item(cand, assess));
                    }
                }

                completed_batches += 1;
                all_scored.extend(batch_scored.iter().cloned());
                let _ = app.emit(
                    "analysis://batch",
                    AnalysisBatchEvent {
                        phase,
                        batch_index: completed_batches,
                        total_batches,
                        items: batch_scored,
                        token_stats: stats.clone(),
                    },
                );
            }
        }
        None => {
            let mut batch_scored = Vec::with_capacity(for_ai.len());
            for cand in &for_ai {
                stats.items_fallback += 1;
                let assess = score_locally(cand);
                batch_scored.push(merge_scored_item(cand, assess));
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

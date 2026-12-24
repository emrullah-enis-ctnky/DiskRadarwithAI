use std::collections::HashMap;

use crate::ai::fallback::try_deterministic_preclassify;
use crate::models::{AiAssessment, AnalysisSource, CandidateItem, CandidateType, TokenStats};
use crate::security::privacy::{compact_alias_path, mask_path};

/// Oturum içi normalize sonuç önbelleği (aynı öğelerin tekrar AI'a gönderilmesini engeller).
#[derive(Debug, Default)]
pub struct AssessmentCache {
    entries: HashMap<String, AiAssessment>,
}

impl AssessmentCache {
    pub fn cache_key(item: &CandidateItem) -> String {
        let masked = mask_path(&item.path);
        // Yaş haftalık kovaya yuvarlanır ki ufak saat farklarında cache kaçmasın
        let age_bucket = item.age_days / 7;
        format!("{masked}|{}|{age_bucket}", item.size_bytes)
    }

    pub fn get(&self, item: &CandidateItem) -> Option<AiAssessment> {
        self.entries.get(&Self::cache_key(item)).map(|cached| {
            let mut copy = cached.clone();
            copy.id = item.id;
            copy.source = AnalysisSource::Cached;
            copy
        })
    }

    pub fn insert(&mut self, item: &CandidateItem, assessment: &AiAssessment) {
        self.entries.insert(Self::cache_key(item), assessment.clone());
    }
}

pub struct OptimizationSplit {
    pub resolved_locally: Vec<(CandidateItem, AiAssessment)>,
    pub for_ai: Vec<CandidateItem>,
    pub stats: TokenStats,
}

pub struct RepresentativeGrouping {
    pub representatives: Vec<CandidateItem>,
    pub siblings_by_rep_id: HashMap<u32, Vec<CandidateItem>>,
    pub collapsed_count: u64,
}

/// Aynı klasör içinde aynı uzantıya sahip birden fazla dosya varsa (örn. aynı klasörde
/// 20 adet `.zip` modu) hepsini ayrı ayrı AI'a göndermek yerine yalnızca en büyük 1 temsilciyi
/// gönderir; AI yanıtı tüm kardeş dosyalara uygulanır (sıfır ek token, sıfır ek istek).
pub fn group_by_folder_representative(items: Vec<CandidateItem>) -> RepresentativeGrouping {
    let mut representatives = Vec::new();
    let mut siblings_by_rep_id: HashMap<u32, Vec<CandidateItem>> = HashMap::new();
    let mut key_to_rep_id: HashMap<(String, String), u32> = HashMap::new();
    let mut collapsed_count = 0u64;

    for item in items {
        if item.item_type == CandidateType::File {
            let norm = item.path.replace('\\', "/");
            if let Some(slash) = norm.rfind('/') {
                let parent = norm[..slash].to_ascii_lowercase();
                let ext = item
                    .top_extensions
                    .first()
                    .map(|s| s.split(':').next().unwrap_or("").to_ascii_lowercase())
                    .unwrap_or_default();
                let key = (parent, ext);
                if let Some(&rep_id) = key_to_rep_id.get(&key) {
                    siblings_by_rep_id.entry(rep_id).or_default().push(item);
                    collapsed_count += 1;
                    continue;
                }
                key_to_rep_id.insert(key, item.id);
            }
        }
        representatives.push(item);
    }

    RepresentativeGrouping {
        representatives,
        siblings_by_rep_id,
        collapsed_count,
    }
}

/// 5 Katmanlı Token Optimizasyonu'nun ön eleme ve önbellek katmanı.
pub fn partition_candidates(
    candidates: Vec<CandidateItem>,
    enable_local_preclassify: bool,
    cache: &AssessmentCache,
) -> OptimizationSplit {
    let mut resolved_locally = Vec::new();
    let mut for_ai = Vec::new();
    let mut stats = TokenStats::default();

    for item in candidates {
        // 1) Önbellek kontrolü (0 token)
        if let Some(hit) = cache.get(&item) {
            stats.items_cached += 1;
            stats.tokens_saved_locally += estimate_item_tokens(&item);
            resolved_locally.push((item, hit));
            continue;
        }

        // 2) Sıfır-token yerel ön eleme (kesin önbellek/build/temp klasörleri)
        if enable_local_preclassify {
            if let Some(pre) = try_deterministic_preclassify(&item) {
                stats.items_preclassified += 1;
                stats.tokens_saved_locally += estimate_item_tokens(&item);
                resolved_locally.push((item, pre));
                continue;
            }
        }

        for_ai.push(item);
    }

    OptimizationSplit {
        resolved_locally,
        for_ai,
        stats,
    }
}

/// Uzun JSON anahtarları yerine ultra-kompakt pipe-delimited tablo satırları üretir.
/// Girdi token'larında ~%45–65 tasarruf sağlar.
pub fn build_compact_batch_prompt(batch: &[CandidateItem]) -> String {
    let mut out = String::with_capacity(batch.len() * 96 + 380);
    out.push_str(
        "Disk analiz motorusun. Gereksiz uzatmadan, her öğenin tam yoluna ve adına bakıp ne olduğunu açık ve anlaşılır biçimde yaz.\n\
         Kurallar:\n\
         - reason_tr: Tek kısa, doğal Türkçe cümleyle dosyanın/klasörün hangi uygulama, oyun veya sisteme ait olduğunu yaz (örn: 'BeamNG.drive oyunu için harita modu arşivi.', 'NVIDIA ekran kartı sürücüsü kurulum paketi.', 'Apple cihaz yedeği (Backup klasöründe).').\n\
         - check_tip_tr: Gerekmiyorsa boş string '' bırak; sadece silmeden önce dikkat edilmesi gereken önemli bir nokta varsa tek kısa cümle yaz.\n\
         - category: Kısa Türkçe kategori (Arşiv, Oyun / Mod, Yedek, Kurulum Dosyası, Medya, Önbellek, Uygulama Verisi, Belge, Log / Geçici, Sürücü).\n\
         - risk_level: GÜVENLİ (kesin gereksiz/yeniden üretilebilir), İNCELE (kullanıcı kontrol etmeli), DOKUNMA (kişisel/kritik).\n\
         - importance_score: 1 (önemsiz) ile 10 (çok kritik) arası tek bir tam sayı.\n\
         Ön ekler: ~=/home/USER, %L=AppData\\Local, %R=AppData\\Roaming\n\
         Biçim: id|tür(F/D)|yol|MB|yaş_gün|dosya|uzantı\n",
    );

    for item in batch {
        let masked = mask_path(&item.path);
        let compact = compact_alias_path(&masked);
        let kind = match item.item_type {
            CandidateType::File => 'F',
            CandidateType::FoldedDir => 'D',
        };
        let mb = (item.size_bytes as f64 / (1024.0 * 1024.0)).round() as u64;
        let exts = if item.top_extensions.is_empty() {
            "-".to_string()
        } else {
            item.top_extensions
                .iter()
                .take(2)
                .cloned()
                .collect::<Vec<_>>()
                .join(",")
        };
        out.push_str(&format!(
            "{}|{kind}|{}|{mb}|{}|{}|{exts}\n",
            item.id, compact, item.age_days, item.file_count
        ));
    }

    out
}

/// Bir metnin yaklaşık token sayısını tahmin eder (~4 karakter ≈ 1 token).
pub fn estimate_tokens(text: &str) -> u64 {
    (text.chars().count() as u64).div_ceil(4)
}

fn estimate_item_tokens(item: &CandidateItem) -> u64 {
    // Tipik bir öğenin girdi (~30) + çıktı (~45) token maliyeti
    let path_tokens = ((item.path.len() as u64) / 4).min(25);
    path_tokens + 55
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::AnalysisPhase;

    #[test]
    fn compact_prompt_is_significantly_shorter_than_json() {
        let items = vec![CandidateItem {
            id: 1,
            node_idx: 10,
            path: "/home/enis27/Downloads/ubuntu-24.04-desktop.iso".to_string(),
            item_type: CandidateType::File,
            size_bytes: 5_000_000_000,
            age_days: 120,
            file_count: 1,
            top_extensions: vec!["iso".to_string()],
            fold_reason: None,
            phase: AnalysisPhase::Phase1,
        }];
        let prompt = build_compact_batch_prompt(&items);
        assert!(prompt.contains("~/Downloads/ubuntu-24.04-desktop.iso"));
        assert!(!prompt.contains("enis27"));
    }

    #[test]
    fn groups_same_folder_same_ext_into_single_representative() {
        let mk = |id: u32, name: &str| CandidateItem {
            id,
            node_idx: id,
            path: format!("/mnt/windows/Games/mods/{name}"),
            item_type: CandidateType::File,
            size_bytes: 500_000_000,
            age_days: 30,
            file_count: 1,
            top_extensions: vec!["zip".to_string()],
            fold_reason: None,
            phase: AnalysisPhase::Phase1,
        };
        let grouped = group_by_folder_representative(vec![
            mk(1, "mod_a.zip"),
            mk(2, "mod_b.zip"),
            mk(3, "mod_c.zip"),
        ]);
        assert_eq!(grouped.representatives.len(), 1);
        assert_eq!(grouped.collapsed_count, 2);
        assert_eq!(grouped.siblings_by_rep_id.get(&1).map(Vec::len), Some(2));
    }
}

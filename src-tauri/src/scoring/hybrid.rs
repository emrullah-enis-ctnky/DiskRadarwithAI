use crate::models::{AiAssessment, CandidateItem, RiskLevel, ScoredItem};
use crate::security::privacy::mask_path;

/// Deterministik Hibrit Silme Önceliği (0–100):
/// - Düşük önem (`importance_score`) + büyük boyut (`log10`) + eski dosya yaşı + `GÜVENLİ`
///   katsayısı en tepeye çıkar.
/// - `DOKUNMA` öğeleri boyutundan bağımsız olarak her zaman en alt banda (≤ 12) itilir.
pub fn compute_priority_score(
    risk_level: RiskLevel,
    importance_score: u8,
    size_bytes: u64,
    age_days: u32,
) -> u8 {
    let imp_clamped = importance_score.clamp(1, 10) as f64;
    let importance_term = (10.0 - imp_clamped) / 9.0; // 1 -> 1.0, 10 -> 0.0

    let size_mb = (size_bytes as f64 / (1024.0 * 1024.0)).max(1.0);
    let size_term = (size_mb.log10() / 5.0).clamp(0.0, 1.0); // 1 MB -> 0.0, 100 GB -> 1.0

    let age_term = ((1.0 + age_days as f64).ln() / 366.0_f64.ln()).clamp(0.0, 1.0);

    let raw = 100.0 * (0.45 * importance_term + 0.35 * size_term + 0.20 * age_term);

    let adjusted = match risk_level {
        RiskLevel::Guvenli => (raw * 1.15).min(100.0),
        RiskLevel::Incele => (raw * 0.80).min(85.0),
        RiskLevel::Dokunma => (raw * 0.12).min(12.0),
    };

    adjusted.round().clamp(0.0, 100.0) as u8
}

pub fn merge_scored_item(candidate: &CandidateItem, assessment: AiAssessment) -> ScoredItem {
    let priority_score = compute_priority_score(
        assessment.risk_level,
        assessment.importance_score,
        candidate.size_bytes,
        candidate.age_days,
    );

    ScoredItem {
        id: candidate.id,
        path: candidate.path.clone(),
        masked_path: mask_path(&candidate.path),
        item_type: candidate.item_type,
        phase: candidate.phase,
        size_bytes: candidate.size_bytes,
        age_days: candidate.age_days,
        file_count: candidate.file_count,
        top_extensions: candidate.top_extensions.clone(),
        risk_level: assessment.risk_level,
        importance_score: assessment.importance_score.clamp(1, 10),
        category: assessment.category,
        reason_tr: assessment.reason_tr,
        check_tip_tr: assessment.check_tip_tr,
        priority_score,
        source: assessment.source,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dokunma_is_always_pushed_to_bottom() {
        let huge_old_dokunma = compute_priority_score(
            RiskLevel::Dokunma,
            1,
            500 * 1024 * 1024 * 1024, // 500 GB
            3650,                     // 10 yıl
        );
        assert!(huge_old_dokunma <= 12);
    }

    #[test]
    fn large_old_safe_cache_scores_near_top() {
        let safe_cache = compute_priority_score(
            RiskLevel::Guvenli,
            1,
            5 * 1024 * 1024 * 1024, // 5 GB
            240,
        );
        let review_file = compute_priority_score(
            RiskLevel::Incele,
            5,
            500 * 1024 * 1024,
            90,
        );
        assert!(safe_cache >= 85);
        assert!(safe_cache > review_file);
    }
}

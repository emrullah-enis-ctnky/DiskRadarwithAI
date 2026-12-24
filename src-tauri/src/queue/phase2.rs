use std::collections::HashSet;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::folding::engine::FoldResult;
use crate::folding::rules::is_suspicious_remnant_ext;
use crate::models::{AnalysisPhase, CandidateItem, CandidateType};
use crate::queue::phase1::calc_age_days;
use crate::scanner::tree::ScanTree;

#[derive(Debug, Clone)]
pub struct Phase2Config {
    pub min_old_file_bytes: u64,
    pub max_file_bytes: u64,
    pub min_age_days: u32,
    pub min_remnant_bytes: u64,
    pub max_candidates: usize,
}

impl Default for Phase2Config {
    fn default() -> Self {
        Self {
            min_old_file_bytes: 10 * 1024 * 1024, // 10 MB
            max_file_bytes: 100 * 1024 * 1024,    // Faz 1 eşiğinin altı
            min_age_days: 180,                    // 6+ ay dokunulmamış
            min_remnant_bytes: 5 * 1024 * 1024,   // 5 MB şüpheli kurulum/arşiv/log artığı
            max_candidates: 250,
        }
    }
}

/// Faz 2 (Küçükler ve Sinsi Artıklar): Kullanıcı istediğinde devreye girer;
/// uzun süredir dokunulmamış küçük/orta dosyaları ve şüpheli kurulum/arşiv/log
/// artıklarını çıkarır.
pub fn build_phase2_queue(
    tree: &ScanTree,
    fold: &FoldResult,
    phase1_node_indices: &HashSet<u32>,
    start_id: u32,
    config: &Phase2Config,
) -> Vec<CandidateItem> {
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let mut candidates = Vec::new();

    for (idx, node) in tree.nodes.iter().enumerate() {
        let node_idx = idx as u32;
        if idx == 0
            || node.is_dir
            || fold.covered_by_ancestor_fold[idx]
            || phase1_node_indices.contains(&node_idx)
        {
            continue;
        }
        if node.size_bytes >= config.max_file_bytes {
            continue;
        }

        let age_days = calc_age_days(now_secs, node.mtime_secs);
        let ext = tree.extension_of(node_idx);

        let is_old_medium =
            node.size_bytes >= config.min_old_file_bytes && age_days >= config.min_age_days;
        let is_suspicious =
            node.size_bytes >= config.min_remnant_bytes && is_suspicious_remnant_ext(ext);

        if is_old_medium || is_suspicious {
            let top_extensions = if ext.is_empty() {
                Vec::new()
            } else {
                vec![ext.to_string()]
            };
            candidates.push(CandidateItem {
                id: 0,
                node_idx,
                path: tree.reconstruct_path(node_idx).to_string_lossy().to_string(),
                item_type: CandidateType::File,
                size_bytes: node.size_bytes,
                age_days,
                file_count: 1,
                top_extensions,
                fold_reason: if is_suspicious {
                    Some("suspicious_remnant".to_string())
                } else {
                    Some("stale_medium_file".to_string())
                },
                phase: AnalysisPhase::Phase2,
            });
        }
    }

    candidates.sort_by(|a, b| {
        b.size_bytes
            .cmp(&a.size_bytes)
            .then_with(|| b.age_days.cmp(&a.age_days))
    });
    candidates.truncate(config.max_candidates);

    for (i, item) in candidates.iter_mut().enumerate() {
        item.id = start_id + (i as u32);
    }

    candidates
}

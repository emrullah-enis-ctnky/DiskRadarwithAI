use std::time::{SystemTime, UNIX_EPOCH};

use crate::folding::engine::{format_top_extensions, FoldResult};
use crate::models::{AnalysisPhase, CandidateItem, CandidateType};
use crate::scanner::tree::ScanTree;

#[derive(Debug, Clone)]
pub struct Phase1Config {
    pub min_file_bytes: u64,
    pub min_folded_dir_bytes: u64,
    pub max_candidates: usize,
}

impl Default for Phase1Config {
    fn default() -> Self {
        Self {
            min_file_bytes: 100 * 1024 * 1024,       // 100 MB
            min_folded_dir_bytes: 200 * 1024 * 1024, // 200 MB
            max_candidates: 250,
        }
    }
}

/// Faz 1 (Büyükler Önce): Eşik üstü tekil büyük dosyaları ve katlanmış büyük klasörleri
/// en yüksek alan kazanımına göre sıralayıp ilk tur AI/yerel analize hazırlar.
pub fn build_phase1_queue(
    tree: &ScanTree,
    fold: &FoldResult,
    config: &Phase1Config,
) -> Vec<CandidateItem> {
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let mut candidates = Vec::new();

    for (idx, node) in tree.nodes.iter().enumerate() {
        if idx == 0 || fold.covered_by_ancestor_fold[idx] {
            continue;
        }
        let summary = &fold.summaries[idx];

        if node.is_dir {
            if summary.folded && summary.total_bytes >= config.min_folded_dir_bytes {
                let age_days = calc_age_days(now_secs, summary.newest_mtime);
                let top_extensions =
                    format_top_extensions(tree, &summary.ext_counts, summary.file_count, 3);
                candidates.push(CandidateItem {
                    id: 0,
                    node_idx: idx as u32,
                    path: tree.reconstruct_path(idx as u32).to_string_lossy().to_string(),
                    item_type: CandidateType::FoldedDir,
                    size_bytes: summary.total_bytes,
                    age_days,
                    file_count: summary.file_count,
                    top_extensions,
                    fold_reason: summary.fold_reason.map(|r| r.as_str().to_string()),
                    phase: AnalysisPhase::Phase1,
                });
            }
        } else if node.size_bytes >= config.min_file_bytes {
            let age_days = calc_age_days(now_secs, node.mtime_secs);
            let ext = tree.extension_of(idx as u32);
            let top_extensions = if ext.is_empty() {
                Vec::new()
            } else {
                vec![ext.to_string()]
            };
            candidates.push(CandidateItem {
                id: 0,
                node_idx: idx as u32,
                path: tree.reconstruct_path(idx as u32).to_string_lossy().to_string(),
                item_type: CandidateType::File,
                size_bytes: node.size_bytes,
                age_days,
                file_count: 1,
                top_extensions,
                fold_reason: None,
                phase: AnalysisPhase::Phase1,
            });
        }
    }

    candidates.sort_by_key(|a| std::cmp::Reverse(a.size_bytes));
    candidates.truncate(config.max_candidates);

    for (i, item) in candidates.iter_mut().enumerate() {
        item.id = (i + 1) as u32;
    }

    candidates
}

pub fn calc_age_days(now_secs: i64, mtime_secs: i64) -> u32 {
    if mtime_secs <= 0 || now_secs <= mtime_secs {
        return 0;
    }
    ((now_secs - mtime_secs) / 86_400) as u32
}

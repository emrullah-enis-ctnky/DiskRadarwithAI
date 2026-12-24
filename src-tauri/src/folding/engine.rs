use std::collections::HashMap;

use crate::folding::rules::{
    is_known_foldable_dir, is_protected_personal_dir, HOMOGENEOUS_DOMINANCE_RATIO,
    HOMOGENEOUS_MAX_AVG_BYTES, HOMOGENEOUS_MIN_FILES,
};
use crate::scanner::tree::ScanTree;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FoldReason {
    KnownCacheOrBuild,
    HomogeneousCluster,
}

impl FoldReason {
    pub fn as_str(&self) -> &'static str {
        match self {
            FoldReason::KnownCacheOrBuild => "known_cache_or_build",
            FoldReason::HomogeneousCluster => "homogeneous_small_cluster",
        }
    }
}

#[derive(Debug, Default, Clone)]
pub struct DirSummary {
    pub total_bytes: u64,
    pub file_count: u64,
    pub dir_count: u64,
    pub newest_mtime: i64,
    pub oldest_mtime: i64,
    pub ext_counts: HashMap<u16, u64>,
    pub folded: bool,
    pub fold_reason: Option<FoldReason>,
}

#[derive(Debug)]
pub struct FoldResult {
    pub summaries: Vec<DirSummary>,
    /// Bir düğümün kendisi veya üst klasörü katlandıysa true (çift sayımı önler)
    pub covered_by_ancestor_fold: Vec<bool>,
    pub folded_dir_count: u64,
}

/// Ağaç üzerinde aşağıdan yukarıya (bottom-up post-order) tek geçişli özetleme
/// ve akıllı klasör katlama motoru.
pub fn fold_tree(tree: &ScanTree) -> FoldResult {
    let n = tree.nodes.len();
    let mut summaries = vec![DirSummary::default(); n];

    // 1) İteratif post-order sıralaması oluştur (derin ağaçlarda stack overflow yok)
    let mut post_order = Vec::with_capacity(n);
    let mut stack = Vec::with_capacity(1024);
    stack.push((0u32, false));

    while let Some((idx, visited)) = stack.pop() {
        if visited {
            post_order.push(idx);
            continue;
        }
        stack.push((idx, true));
        if let Some(children) = tree.children.get(idx as usize) {
            for &child in children {
                stack.push((child, false));
            }
        }
    }

    // 2) Yapraklardan köke doğru boyut, dosya sayısı, yaş ve uzantı özeti hesapla
    for &idx in &post_order {
        let node = &tree.nodes[idx as usize];
        if !node.is_dir {
            let s = &mut summaries[idx as usize];
            s.total_bytes = node.size_bytes;
            s.file_count = 1;
            s.newest_mtime = node.mtime_secs;
            s.oldest_mtime = node.mtime_secs;
            if node.ext_id != 0 {
                s.ext_counts.insert(node.ext_id, 1);
            }
            continue;
        }

        let mut total_bytes = 0u64;
        let mut file_count = 0u64;
        let mut dir_count = 0u64;
        let mut newest_mtime = node.mtime_secs;
        let mut oldest_mtime = if node.mtime_secs > 0 {
            node.mtime_secs
        } else {
            i64::MAX
        };
        let mut ext_counts: HashMap<u16, u64> = HashMap::new();

        if let Some(children) = tree.children.get(idx as usize) {
            for &child_idx in children {
                let child_node = &tree.nodes[child_idx as usize];
                let cs = &summaries[child_idx as usize];
                total_bytes = total_bytes.saturating_add(cs.total_bytes);
                file_count = file_count.saturating_add(cs.file_count);
                dir_count = dir_count.saturating_add(cs.dir_count + u64::from(child_node.is_dir));

                if cs.newest_mtime > newest_mtime {
                    newest_mtime = cs.newest_mtime;
                }
                if cs.oldest_mtime > 0 && cs.oldest_mtime < oldest_mtime {
                    oldest_mtime = cs.oldest_mtime;
                }
                for (&ext_id, &cnt) in &cs.ext_counts {
                    *ext_counts.entry(ext_id).or_insert(0) += cnt;
                }
            }
        }

        if oldest_mtime == i64::MAX {
            oldest_mtime = node.mtime_secs;
        }

        // Kök dizin (idx == 0) ve kişisel kök klasörler asla tek parça katlanmaz
        let is_protected = idx == 0 || is_protected_personal_dir(&node.name);
        let mut folded = false;
        let mut fold_reason = None;

        if !is_protected && file_count > 0 {
            if is_known_foldable_dir(&node.name) {
                folded = true;
                fold_reason = Some(FoldReason::KnownCacheOrBuild);
            } else if is_homogeneous_small_cluster(file_count, total_bytes, &ext_counts) {
                folded = true;
                fold_reason = Some(FoldReason::HomogeneousCluster);
            }
        }

        summaries[idx as usize] = DirSummary {
            total_bytes,
            file_count,
            dir_count,
            newest_mtime,
            oldest_mtime,
            ext_counts,
            folded,
            fold_reason,
        };
    }

    // 3) Yukarıdan aşağıya üst-katlama yayılımı (en üstteki katlanmış klasör kazanır)
    let mut covered_by_ancestor_fold = vec![false; n];
    let mut top_down = Vec::with_capacity(1024);
    top_down.push((0u32, false));

    while let Some((idx, ancestor_folded)) = top_down.pop() {
        covered_by_ancestor_fold[idx as usize] = ancestor_folded;
        let next_ancestor_folded = ancestor_folded || summaries[idx as usize].folded;
        if let Some(children) = tree.children.get(idx as usize) {
            for &child in children {
                top_down.push((child, next_ancestor_folded));
            }
        }
    }

    let folded_dir_count = summaries
        .iter()
        .enumerate()
        .filter(|(i, s)| s.folded && !covered_by_ancestor_fold[*i])
        .count() as u64;

    FoldResult {
        summaries,
        covered_by_ancestor_fold,
        folded_dir_count,
    }
}

/// En baskın 3 uzantıyı yüzde oranlarıyla özetler (örn: "js:68%, json:22%").
pub fn format_top_extensions(
    tree: &ScanTree,
    ext_counts: &HashMap<u16, u64>,
    total_files: u64,
    limit: usize,
) -> Vec<String> {
    if ext_counts.is_empty() || total_files == 0 {
        return Vec::new();
    }
    let mut pairs: Vec<(u16, u64)> = ext_counts.iter().map(|(&k, &v)| (k, v)).collect();
    pairs.sort_by_key(|a| std::cmp::Reverse(a.1));
    pairs
        .into_iter()
        .take(limit)
        .filter_map(|(ext_id, cnt)| {
            let ext = tree.extensions.resolve(ext_id);
            if ext.is_empty() {
                return None;
            }
            let pct = ((cnt as f64 / total_files as f64) * 100.0).round() as u64;
            Some(format!("{ext}:{pct}%"))
        })
        .collect()
}

fn is_homogeneous_small_cluster(
    file_count: u64,
    total_bytes: u64,
    ext_counts: &HashMap<u16, u64>,
) -> bool {
    if file_count < HOMOGENEOUS_MIN_FILES {
        return false;
    }
    let avg_bytes = total_bytes / file_count;
    if avg_bytes > HOMOGENEOUS_MAX_AVG_BYTES {
        return false;
    }

    let mut counts: Vec<u64> = ext_counts.values().copied().collect();
    counts.sort_unstable_by(|a, b| b.cmp(a));
    let top_two_sum: u64 = counts.into_iter().take(2).sum();
    (top_two_sum as f64 / file_count as f64) >= HOMOGENEOUS_DOMINANCE_RATIO
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scanner::tree::FsNode;
    use std::path::PathBuf;

    #[test]
    fn folds_node_modules_but_never_documents() {
        let mut tree = ScanTree::new(PathBuf::from("/home/user"));
        let ext_js = tree.extensions.intern("js");

        let docs = tree.push_node(FsNode {
            parent: Some(0),
            name: "Documents".into(),
            size_bytes: 0,
            mtime_secs: 100,
            ext_id: 0,
            is_dir: true,
        });
        let nm = tree.push_node(FsNode {
            parent: Some(docs),
            name: "node_modules".into(),
            size_bytes: 0,
            mtime_secs: 100,
            ext_id: 0,
            is_dir: true,
        });
        tree.push_node(FsNode {
            parent: Some(nm),
            name: "index.js".into(),
            size_bytes: 500_000,
            mtime_secs: 100,
            ext_id: ext_js,
            is_dir: false,
        });
        tree.build_children_index();

        let folded = fold_tree(&tree);
        assert!(!folded.summaries[docs as usize].folded);
        assert!(folded.summaries[nm as usize].folded);
        assert_eq!(folded.summaries[nm as usize].total_bytes, 500_000);
        assert_eq!(folded.folded_dir_count, 1);
    }
}

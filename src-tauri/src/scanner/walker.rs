use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, UNIX_EPOCH};

use jwalk::{Parallelism, WalkDir};

use crate::models::{AppError, ScanProgress, ScanStage};
use crate::scanner::tree::{FsNode, ScanTree};
use crate::security::hard_block::is_hard_blocked;

/// Symlink takibi kapalı, aynı dosya sistemi kilidine (`st_dev`) sahip ve Hard-Block
/// yollarını tarama anında budayan çok çekirdekli metadata tarayıcısı.
pub fn scan_directory<F>(
    root: &Path,
    cancel_flag: Arc<AtomicBool>,
    mut on_progress: F,
) -> Result<ScanTree, AppError>
where
    F: FnMut(ScanProgress),
{
    if cancel_flag.load(Ordering::Relaxed) {
        return Err(AppError::Cancelled);
    }
    if let Some(reason) = is_hard_blocked(root) {
        return Err(AppError::HardBlocked(reason.message_tr()));
    }
    if !root.exists() || !root.is_dir() {
        return Err(AppError::InvalidPath(root.to_string_lossy().to_string()));
    }

    let start = Instant::now();
    let root_canonical = root.canonicalize().unwrap_or_else(|_| root.to_path_buf());
    if let Some(reason) = is_hard_blocked(&root_canonical) {
        return Err(AppError::HardBlocked(reason.message_tr()));
    }

    let root_dev = get_device_id(&root_canonical);
    let cancel_for_walk = Arc::clone(&cancel_flag);

    let walker = WalkDir::new(&root_canonical)
        .skip_hidden(false)
        .follow_links(false)
        .parallelism(Parallelism::RayonNewPool(0))
        .process_read_dir(move |_depth, _path, _state, children| {
            if cancel_for_walk.load(Ordering::Relaxed) {
                children.clear();
                return;
            }
            for entry in children.iter_mut().flatten() {
                let entry_path = entry.path();

                // 1) Hard-Block yollarını taramaya girmeden buda
                if is_hard_blocked(&entry_path).is_some() {
                    entry.read_children_path = None;
                    continue;
                }

                // 2) Symlink veya Windows reparse point ise içine inme
                if entry.file_type.is_symlink() {
                    entry.read_children_path = None;
                    continue;
                }

                if entry.file_type.is_dir()
                    && (is_cross_filesystem(&entry_path, root_dev)
                        || is_windows_reparse_point(&entry_path))
                {
                    entry.read_children_path = None;
                }
            }
        });

    let mut tree = ScanTree::new(root_canonical.clone());
    let mut dir_index: HashMap<PathBuf, u32> = HashMap::with_capacity(4096);
    dir_index.insert(root_canonical.clone(), 0);

    let mut last_emit = Instant::now();
    let emit_interval = Duration::from_millis(120);

    for entry_result in walker {
        if cancel_flag.load(Ordering::Relaxed) {
            return Err(AppError::Cancelled);
        }

        let entry = match entry_result {
            Ok(e) => e,
            Err(_) => {
                tree.skipped_errors += 1;
                continue;
            }
        };

        let path = entry.path();
        if path == root_canonical {
            continue;
        }
        if is_hard_blocked(&path).is_some() {
            continue;
        }
        if entry.file_type.is_symlink() {
            continue;
        }

        let parent_path = match path.parent() {
            Some(p) => p,
            None => continue,
        };
        let parent_idx = match dir_index.get(parent_path) {
            Some(&idx) => idx,
            None => {
                tree.skipped_errors += 1;
                continue;
            }
        };

        let is_dir = entry.file_type.is_dir();
        let (size_bytes, mtime_secs) = match entry.metadata() {
            Ok(meta) => {
                let sz = if is_dir { 0 } else { meta.len() };
                let mt = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_secs() as i64)
                    .unwrap_or(0);
                (sz, mt)
            }
            Err(_) => {
                tree.skipped_errors += 1;
                continue;
            }
        };

        let name = entry
            .file_name()
            .to_string_lossy()
            .into_owned()
            .into_boxed_str();

        let ext_id = if is_dir {
            0
        } else {
            path.extension()
                .map(|e| tree.extensions.intern(&e.to_string_lossy()))
                .unwrap_or(0)
        };

        let node_idx = tree.push_node(FsNode {
            parent: Some(parent_idx),
            name,
            size_bytes,
            mtime_secs,
            ext_id,
            is_dir,
        });

        if is_dir {
            tree.total_dirs += 1;
            dir_index.insert(path.clone(), node_idx);
        } else {
            tree.total_files += 1;
            tree.total_bytes = tree.total_bytes.saturating_add(size_bytes);
        }

        if last_emit.elapsed() >= emit_interval {
            last_emit = Instant::now();
            on_progress(ScanProgress {
                stage: ScanStage::Scanning,
                scanned_files: tree.total_files,
                scanned_dirs: tree.total_dirs,
                total_bytes: tree.total_bytes,
                skipped_errors: tree.skipped_errors,
                current_path: path.to_string_lossy().to_string(),
                elapsed_ms: start.elapsed().as_millis() as u64,
            });
        }
    }

    if cancel_flag.load(Ordering::Relaxed) {
        return Err(AppError::Cancelled);
    }

    tree.duration_ms = start.elapsed().as_millis() as u64;
    tree.build_children_index();

    on_progress(ScanProgress {
        stage: ScanStage::Folding,
        scanned_files: tree.total_files,
        scanned_dirs: tree.total_dirs,
        total_bytes: tree.total_bytes,
        skipped_errors: tree.skipped_errors,
        current_path: root_canonical.to_string_lossy().to_string(),
        elapsed_ms: tree.duration_ms,
    });

    Ok(tree)
}

#[cfg(unix)]
fn get_device_id(path: &Path) -> Option<u64> {
    use std::os::unix::fs::MetadataExt;
    std::fs::symlink_metadata(path).ok().map(|m| m.dev())
}

#[cfg(not(unix))]
fn get_device_id(_path: &Path) -> Option<u64> {
    None
}

#[cfg(unix)]
fn is_cross_filesystem(path: &Path, root_dev: Option<u64>) -> bool {
    use std::os::unix::fs::MetadataExt;
    if let Some(expected) = root_dev {
        if let Ok(meta) = std::fs::symlink_metadata(path) {
            return meta.dev() != expected;
        }
    }
    false
}

#[cfg(not(unix))]
fn is_cross_filesystem(_path: &Path, _root_dev: Option<u64>) -> bool {
    false
}

#[cfg(windows)]
fn is_windows_reparse_point(path: &Path) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
    std::fs::symlink_metadata(path)
        .map(|m| (m.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0)
        .unwrap_or(false)
}

#[cfg(not(windows))]
fn is_windows_reparse_point(_path: &Path) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn scans_temp_directory_and_supports_cancellation() {
        let dir = tempfile::tempdir().expect("tempdir");
        fs::write(dir.path().join("a.txt"), vec![1u8; 1024]).unwrap();
        fs::create_dir(dir.path().join("sub")).unwrap();
        fs::write(dir.path().join("sub").join("b.log"), vec![2u8; 2048]).unwrap();

        let cancel = Arc::new(AtomicBool::new(false));
        let tree = scan_directory(dir.path(), cancel, |_| {}).expect("scan ok");
        assert_eq!(tree.total_files, 2);
        assert_eq!(tree.total_bytes, 3072);

        let cancelled = Arc::new(AtomicBool::new(true));
        let res = scan_directory(dir.path(), cancelled, |_| {});
        assert!(matches!(res, Err(AppError::Cancelled)));
    }
}

use std::collections::HashMap;
#[cfg(unix)]
use std::collections::HashSet;
use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;

use rayon::prelude::*;
use sha2::{Digest, Sha256};

use crate::models::{AppError, DuplicateGroup, DuplicateProgress};
use crate::scanner::tree::ScanTree;

const PARTIAL_CHUNK_BYTES: usize = 16 * 1024; // İlk 16 KB + Son 16 KB
const FULL_BUFFER_BYTES: usize = 64 * 1024;

type PartialHashKey = (u64, [u8; 32]);
type PartialHashEntry = (PartialHashKey, PathBuf);

/// İki aşamalı SHA-256 (Aynı Boyut → Kısmi SHA-256 → Tam SHA-256) ile
/// %100 birebir kopya dosyaları bulur. İçerik yalnızca yerel RAM akışında okunur.
pub fn find_duplicates<F>(
    tree: &ScanTree,
    min_file_bytes: u64,
    cancel_flag: Arc<AtomicBool>,
    mut on_progress: F,
) -> Result<Vec<DuplicateGroup>, AppError>
where
    F: FnMut(DuplicateProgress),
{
    // Aşama 1: Aynı boyuttaki dosyaları grupla (benzersiz boyutlar 0 disk I/O ile elenir)
    let mut by_size: HashMap<u64, Vec<u32>> = HashMap::new();
    for (idx, node) in tree.nodes.iter().enumerate() {
        if !node.is_dir && node.size_bytes >= min_file_bytes {
            by_size.entry(node.size_bytes).or_default().push(idx as u32);
        }
    }

    let size_candidates: Vec<(u64, PathBuf)> = by_size
        .into_iter()
        .filter(|(_, indices)| indices.len() >= 2)
        .flat_map(|(sz, indices)| {
            let paths: Vec<PathBuf> = indices
                .into_iter()
                .map(|idx| tree.reconstruct_path(idx))
                .collect();
            let unique_files = deduplicate_hardlinks(paths);
            if unique_files.len() >= 2 {
                unique_files
                    .into_iter()
                    .map(move |p| (sz, p))
                    .collect::<Vec<_>>()
            } else {
                Vec::new()
            }
        })
        .collect();

    let total_partial = size_candidates.len() as u64;
    on_progress(DuplicateProgress {
        step: "partial_hash".to_string(),
        processed: 0,
        total: total_partial,
        groups_found: 0,
    });

    if size_candidates.is_empty() {
        return Ok(Vec::new());
    }

    // Aşama 2: Kısmi SHA-256 (ilk 16 KB + son 16 KB) — paralel rayon
    let processed_partial = AtomicU64::new(0);
    let partial_results: Vec<Option<PartialHashEntry>> = size_candidates
        .into_par_iter()
        .map(|(sz, path)| {
            if cancel_flag.load(Ordering::Relaxed) {
                return None;
            }
            let digest = compute_partial_sha256(&path, sz).ok()?;
            processed_partial.fetch_add(1, Ordering::Relaxed);
            Some(((sz, digest), path))
        })
        .collect();

    if cancel_flag.load(Ordering::Relaxed) {
        return Err(AppError::Cancelled);
    }

    let mut by_partial: HashMap<(u64, [u8; 32]), Vec<PathBuf>> = HashMap::new();
    for entry in partial_results.into_iter().flatten() {
        by_partial.entry(entry.0).or_default().push(entry.1);
    }

    let full_candidates: Vec<(u64, PathBuf)> = by_partial
        .into_iter()
        .filter(|(_, paths)| paths.len() >= 2)
        .flat_map(|((sz, _), paths)| paths.into_iter().map(move |p| (sz, p)))
        .collect();

    let total_full = full_candidates.len() as u64;
    on_progress(DuplicateProgress {
        step: "full_hash".to_string(),
        processed: 0,
        total: total_full,
        groups_found: 0,
    });

    if full_candidates.is_empty() {
        return Ok(Vec::new());
    }

    // Aşama 3: Tam SHA-256 doğrulaması — düşük RAM BufReader akışı
    let full_results: Vec<Option<((u64, String), PathBuf)>> = full_candidates
        .into_par_iter()
        .map(|(sz, path)| {
            if cancel_flag.load(Ordering::Relaxed) {
                return None;
            }
            let hash_hex = compute_full_sha256(&path, &cancel_flag).ok()?;
            Some(((sz, hash_hex), path))
        })
        .collect();

    if cancel_flag.load(Ordering::Relaxed) {
        return Err(AppError::Cancelled);
    }

    let mut by_full: HashMap<(u64, String), Vec<String>> = HashMap::new();
    for ((sz, hash_hex), path) in full_results.into_iter().flatten() {
        by_full
            .entry((sz, hash_hex))
            .or_default()
            .push(path.to_string_lossy().to_string());
    }

    let mut groups: Vec<DuplicateGroup> = by_full
        .into_iter()
        .filter(|(_, paths)| paths.len() >= 2)
        .map(|((file_size, sha256), mut paths)| {
            paths.sort();
            let wasted_bytes = file_size.saturating_mul((paths.len() - 1) as u64);
            DuplicateGroup {
                sha256,
                file_size,
                wasted_bytes,
                paths,
            }
        })
        .collect();

    groups.sort_by_key(|a| std::cmp::Reverse(a.wasted_bytes));

    on_progress(DuplicateProgress {
        step: "completed".to_string(),
        processed: total_full,
        total: total_full,
        groups_found: groups.len() as u64,
    });

    Ok(groups)
}

/// Aynı `(dev, ino)` çiftine işaret eden hardlink'leri tek temsilciye indirger.
/// Bir hardlink silindiğinde diskte yer açılmayacağı için aynı inode'daki ek adlar
/// kopya olarak sayılmaz ve gereksiz SHA-256 I/O yapılmaz.
#[cfg(unix)]
fn deduplicate_hardlinks(paths: Vec<PathBuf>) -> Vec<PathBuf> {
    use std::os::unix::fs::MetadataExt;

    let mut seen_inodes: HashSet<(u64, u64)> = HashSet::with_capacity(paths.len());
    let mut unique = Vec::with_capacity(paths.len());

    for path in paths {
        if let Ok(meta) = std::fs::symlink_metadata(&path) {
            if seen_inodes.insert((meta.dev(), meta.ino())) {
                unique.push(path);
            }
        }
    }

    unique
}

#[cfg(not(unix))]
fn deduplicate_hardlinks(paths: Vec<PathBuf>) -> Vec<PathBuf> {
    paths
}

fn compute_partial_sha256(path: &Path, file_size: u64) -> std::io::Result<[u8; 32]> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    hasher.update(file_size.to_le_bytes());

    let mut buf = [0u8; PARTIAL_CHUNK_BYTES];
    let head_len = file.read(&mut buf)?;
    hasher.update(&buf[..head_len]);

    if file_size > (PARTIAL_CHUNK_BYTES as u64) * 2 {
        file.seek(SeekFrom::End(-(PARTIAL_CHUNK_BYTES as i64)))?;
        let tail_len = file.read(&mut buf)?;
        hasher.update(&buf[..tail_len]);
    }

    let result = hasher.finalize();
    let mut out = [0u8; 32];
    out.copy_from_slice(&result);
    Ok(out)
}

fn compute_full_sha256(path: &Path, cancel_flag: &AtomicBool) -> std::io::Result<String> {
    let file = File::open(path)?;
    let mut reader = BufReader::with_capacity(FULL_BUFFER_BYTES, file);
    let mut hasher = Sha256::new();
    let mut buf = [0u8; FULL_BUFFER_BYTES];

    loop {
        if cancel_flag.load(Ordering::Relaxed) {
            return Err(std::io::Error::new(
                std::io::ErrorKind::Interrupted,
                "cancelled",
            ));
        }
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }

    let digest = hasher.finalize();
    Ok(hex_encode(&digest))
}

fn hex_encode(bytes: &[u8]) -> String {
    const LUT: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(LUT[(b >> 4) as usize] as char);
        s.push(LUT[(b & 0x0f) as usize] as char);
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scanner::walker::scan_directory;
    use std::fs;

    #[test]
    fn finds_exact_duplicates_and_ignores_unique_files() {
        let dir = tempfile::tempdir().unwrap();
        let payload = vec![42u8; 64 * 1024];
        fs::write(dir.path().join("copy1.bin"), &payload).unwrap();
        fs::write(dir.path().join("copy2.bin"), &payload).unwrap();
        fs::write(dir.path().join("unique.bin"), vec![99u8; 64 * 1024]).unwrap();

        let cancel = Arc::new(AtomicBool::new(false));
        let tree = scan_directory(dir.path(), Arc::clone(&cancel), |_| {}).unwrap();
        let groups = find_duplicates(&tree, 1024, cancel, |_| {}).unwrap();

        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].paths.len(), 2);
        assert_eq!(groups[0].wasted_bytes, 64 * 1024);
    }

    #[cfg(unix)]
    #[test]
    fn ignores_hardlinks_to_same_inode() {
        let dir = tempfile::tempdir().unwrap();
        let payload = vec![7u8; 64 * 1024];
        let orig = dir.path().join("orig.bin");
        let hardlink = dir.path().join("hardlink.bin");
        fs::write(&orig, &payload).unwrap();
        fs::hard_link(&orig, &hardlink).unwrap();

        let cancel = Arc::new(AtomicBool::new(false));
        let tree = scan_directory(dir.path(), Arc::clone(&cancel), |_| {}).unwrap();
        let groups = find_duplicates(&tree, 1024, Arc::clone(&cancel), |_| {}).unwrap();
        assert!(
            groups.is_empty(),
            "Hardlinkler aynı inode'u paylaştığı için kopya sayılmamalı"
        );

        // Gerçek bir ikinci kopya eklendiğinde yalnızca 2 benzersiz inode raporlanmalı
        fs::write(dir.path().join("real_copy.bin"), &payload).unwrap();
        let tree2 = scan_directory(dir.path(), Arc::clone(&cancel), |_| {}).unwrap();
        let groups2 = find_duplicates(&tree2, 1024, cancel, |_| {}).unwrap();
        assert_eq!(groups2.len(), 1);
        assert_eq!(groups2[0].paths.len(), 2);
        assert_eq!(groups2[0].wasted_bytes, 64 * 1024);
    }
}

use std::path::Path;

use crate::models::{DiskInfo, PathValidationResult};
use crate::scanner::disks::list_real_disks;
use crate::security::hard_block::is_hard_blocked;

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

    // Canonicalize sonrası symlink kaçışına karşı ikinci Hard-Block doğrulaması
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

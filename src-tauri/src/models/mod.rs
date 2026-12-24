use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("Engellenen sistem yolu: {0}")]
    HardBlocked(String),
    #[error("Geçersiz hedef yolu: {0}")]
    InvalidPath(String),
    #[error("G/Ç hatası: {0}")]
    Io(#[from] std::io::Error),
    #[error("Yapılandırma/şifreleme hatası: {0}")]
    Config(String),
    #[error("AI analiz hatası: {0}")]
    Ai(String),
    #[error("İşlem kullanıcı tarafından iptal edildi")]
    Cancelled,
}

impl From<AppError> for String {
    fn from(err: AppError) -> Self {
        err.to_string()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub usage_percent: f32,
    pub is_removable: bool,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathValidationResult {
    pub allowed: bool,
    pub normalized_path: String,
    pub block_reason: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ScanStage {
    Scanning,
    Folding,
    Analyzing,
    Duplicates,
    Completed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub stage: ScanStage,
    pub scanned_files: u64,
    pub scanned_dirs: u64,
    pub total_bytes: u64,
    pub skipped_errors: u64,
    pub current_path: String,
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CandidateType {
    File,
    FoldedDir,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnalysisPhase {
    Phase1,
    Phase2,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CandidateItem {
    pub id: u32,
    pub node_idx: u32,
    pub path: String,
    pub item_type: CandidateType,
    pub size_bytes: u64,
    pub age_days: u32,
    pub file_count: u64,
    pub top_extensions: Vec<String>,
    pub fold_reason: Option<String>,
    pub phase: AnalysisPhase,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateGroup {
    pub sha256: String,
    pub file_size: u64,
    pub wasted_bytes: u64,
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateProgress {
    pub step: String,
    pub processed: u64,
    pub total: u64,
    pub groups_found: u64,
}

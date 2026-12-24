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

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

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum RiskLevel {
    #[serde(rename = "GÜVENLİ")]
    Guvenli,
    #[serde(rename = "İNCELE")]
    Incele,
    #[serde(rename = "DOKUNMA")]
    Dokunma,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnalysisSource {
    GeminiAi,
    LocalPreclassified,
    LocalFallback,
    Cached,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiAssessment {
    pub id: u32,
    pub risk_level: RiskLevel,
    pub importance_score: u8,
    pub category: String,
    pub reason_tr: String,
    pub check_tip_tr: String,
    pub source: AnalysisSource,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoredItem {
    pub id: u32,
    pub path: String,
    pub masked_path: String,
    pub item_type: CandidateType,
    pub phase: AnalysisPhase,
    pub size_bytes: u64,
    pub age_days: u32,
    pub file_count: u64,
    pub top_extensions: Vec<String>,
    pub risk_level: RiskLevel,
    pub importance_score: u8,
    pub category: String,
    pub reason_tr: String,
    pub check_tip_tr: String,
    pub priority_score: u8,
    pub source: AnalysisSource,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenStats {
    pub estimated_input_tokens: u64,
    pub estimated_output_tokens: u64,
    pub tokens_saved_locally: u64,
    pub items_preclassified: u64,
    pub items_cached: u64,
    pub items_sent_to_ai: u64,
    pub items_fallback: u64,
    pub last_ai_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisBatchEvent {
    pub phase: AnalysisPhase,
    pub batch_index: u32,
    pub total_batches: u32,
    pub items: Vec<ScoredItem>,
    pub token_stats: TokenStats,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeEntryDto {
    pub node_idx: u32,
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub file_count: u64,
    pub age_days: u32,
    pub extension: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteResultDto {
    pub path: String,
    pub permanent: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiModelInfo {
    pub id: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyApiKeyResponse {
    pub message: String,
    pub models: Vec<GeminiModelInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettingsDto {
    pub has_api_key: bool,
    pub api_key_preview: Option<String>,
    pub model: String,
    pub thinking_level: String,
    pub token_saver_local_preclassify: bool,
    pub phase1_min_file_mb: u64,
    pub phase1_min_dir_mb: u64,
    pub phase2_min_age_days: u32,
    pub duplicate_min_mb: u64,
    pub batch_size: usize,
    pub history_max_items: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettingsRequest {
    pub api_key: Option<String>,
    pub clear_api_key: Option<bool>,
    pub model: String,
    pub thinking_level: String,
    pub token_saver_local_preclassify: bool,
    pub phase1_min_file_mb: u64,
    pub phase1_min_dir_mb: u64,
    pub phase2_min_age_days: u32,
    pub duplicate_min_mb: u64,
    pub batch_size: usize,
    pub history_max_items: usize,
}

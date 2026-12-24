use std::path::PathBuf;
use zeroize::Zeroizing;

use crate::models::{AppError, AppSettingsDto, UpdateSettingsRequest};
use crate::security::secrets::{
    decrypt_secret, encrypt_secret, mask_key_preview, read_env_map, resolve_env_path,
    write_env_map,
};

#[derive(Debug, Clone)]
pub struct RuntimeSettings {
    pub env_path: PathBuf,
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

impl Default for RuntimeSettings {
    fn default() -> Self {
        Self {
            env_path: resolve_env_path(),
            model: "gemini-3.5-flash-lite".to_string(),
            thinking_level: "low".to_string(),
            token_saver_local_preclassify: true,
            phase1_min_file_mb: 100,
            phase1_min_dir_mb: 200,
            phase2_min_age_days: 180,
            duplicate_min_mb: 1,
            batch_size: 30,
            history_max_items: 10,
        }
    }
}

impl RuntimeSettings {
    pub fn load() -> Self {
        let mut s = Self::default();
        let env_map = read_env_map(&s.env_path);

        if let Some(m) = env_map.get("GEMINI_MODEL").filter(|v| !v.trim().is_empty()) {
            s.model = m.trim().to_string();
        }
        if let Some(t) = env_map
            .get("GEMINI_THINKING_LEVEL")
            .filter(|v| !v.trim().is_empty())
        {
            s.thinking_level = t.trim().to_string();
        }
        if let Some(ts) = env_map.get("TOKEN_SAVER_LOCAL_PRECLASSIFY") {
            s.token_saver_local_preclassify = !ts.eq_ignore_ascii_case("false");
        }
        if let Some(v) = env_map.get("PHASE1_MIN_FILE_MB").and_then(|v| v.parse().ok()) {
            s.phase1_min_file_mb = v;
        }
        if let Some(v) = env_map.get("PHASE1_MIN_DIR_MB").and_then(|v| v.parse().ok()) {
            s.phase1_min_dir_mb = v;
        }
        if let Some(v) = env_map.get("PHASE2_MIN_AGE_DAYS").and_then(|v| v.parse().ok()) {
            s.phase2_min_age_days = v;
        }
        if let Some(v) = env_map.get("DUPLICATE_MIN_MB").and_then(|v| v.parse().ok()) {
            s.duplicate_min_mb = v;
        }
        if let Some(v) = env_map.get("GEMINI_BATCH_SIZE").and_then(|v| v.parse::<usize>().ok()) {
            s.batch_size = v.clamp(10, 35);
        }
        if let Some(v) = env_map.get("HISTORY_MAX_ITEMS").and_then(|v| v.parse::<usize>().ok()) {
            s.history_max_items = v.clamp(1, 50);
        }

        s
    }

    /// API anahtarını şifreli `.env` dosyasından yalnızca Rust backend belleğine çözer.
    pub fn load_api_key(&self) -> Result<Option<Zeroizing<String>>, AppError> {
        let env_map = read_env_map(&self.env_path);
        let Some(stored) = env_map.get("GEMINI_API_KEY") else {
            return Ok(None);
        };
        if stored.trim().is_empty() {
            return Ok(None);
        }
        let decrypted = decrypt_secret(stored)?;
        if decrypted.trim().is_empty() {
            return Ok(None);
        }
        Ok(Some(decrypted))
    }

    pub fn to_dto(&self) -> AppSettingsDto {
        let key_preview = self
            .load_api_key()
            .ok()
            .flatten()
            .and_then(|k| mask_key_preview(k.as_str()));
        AppSettingsDto {
            has_api_key: key_preview.is_some(),
            api_key_preview: key_preview,
            model: self.model.clone(),
            thinking_level: self.thinking_level.clone(),
            token_saver_local_preclassify: self.token_saver_local_preclassify,
            phase1_min_file_mb: self.phase1_min_file_mb,
            phase1_min_dir_mb: self.phase1_min_dir_mb,
            phase2_min_age_days: self.phase2_min_age_days,
            duplicate_min_mb: self.duplicate_min_mb,
            batch_size: self.batch_size,
            history_max_items: self.history_max_items,
        }
    }

    pub fn update_from_request(&mut self, req: UpdateSettingsRequest) -> Result<(), AppError> {
        let mut env_map = read_env_map(&self.env_path);

        if req.clear_api_key.unwrap_or(false) {
            env_map.insert("GEMINI_API_KEY".to_string(), String::new());
        } else if let Some(raw_key) = req.api_key {
            let trimmed = raw_key.trim();
            if !trimmed.is_empty() {
                let encrypted = encrypt_secret(trimmed)?;
                env_map.insert("GEMINI_API_KEY".to_string(), encrypted);
            }
        }

        self.model = if req.model.trim().is_empty() {
            "gemini-3.5-flash-lite".to_string()
        } else {
            req.model.trim().to_string()
        };
        self.thinking_level = req.thinking_level.trim().to_string();
        self.token_saver_local_preclassify = req.token_saver_local_preclassify;
        self.phase1_min_file_mb = req.phase1_min_file_mb.max(1);
        self.phase1_min_dir_mb = req.phase1_min_dir_mb.max(1);
        self.phase2_min_age_days = req.phase2_min_age_days;
        self.duplicate_min_mb = req.duplicate_min_mb.max(1);
        self.batch_size = req.batch_size.clamp(10, 35);
        self.history_max_items = req.history_max_items.clamp(1, 50);

        env_map.insert("GEMINI_MODEL".to_string(), self.model.clone());
        env_map.insert(
            "GEMINI_THINKING_LEVEL".to_string(),
            self.thinking_level.clone(),
        );
        env_map.insert(
            "TOKEN_SAVER_LOCAL_PRECLASSIFY".to_string(),
            self.token_saver_local_preclassify.to_string(),
        );
        env_map.insert(
            "PHASE1_MIN_FILE_MB".to_string(),
            self.phase1_min_file_mb.to_string(),
        );
        env_map.insert(
            "PHASE1_MIN_DIR_MB".to_string(),
            self.phase1_min_dir_mb.to_string(),
        );
        env_map.insert(
            "PHASE2_MIN_AGE_DAYS".to_string(),
            self.phase2_min_age_days.to_string(),
        );
        env_map.insert(
            "DUPLICATE_MIN_MB".to_string(),
            self.duplicate_min_mb.to_string(),
        );
        env_map.insert("GEMINI_BATCH_SIZE".to_string(), self.batch_size.to_string());
        env_map.insert(
            "HISTORY_MAX_ITEMS".to_string(),
            self.history_max_items.to_string(),
        );

        write_env_map(&self.env_path, &env_map)
    }
}

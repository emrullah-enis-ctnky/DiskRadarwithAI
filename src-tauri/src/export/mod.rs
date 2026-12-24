pub mod html;
pub mod markdown;

use std::fs;
use std::path::Path;

use crate::commands::ScanSession;
use crate::models::AppError;

pub fn write_report_to_file(
    session: &ScanSession,
    format: &str,
    save_path: &Path,
) -> Result<String, AppError> {
    let content = match format.to_ascii_lowercase().as_str() {
        "markdown" | "md" => markdown::render_markdown(session),
        "html" => html::render_offline_html(session),
        other => {
            return Err(AppError::Config(format!(
                "Desteklenmeyen rapor biçimi: {other}"
            )))
        }
    };

    if let Some(parent) = save_path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }
    fs::write(save_path, content)?;
    Ok(save_path.to_string_lossy().to_string())
}

pub(crate) fn human_bytes(bytes: u64) -> String {
    const UNITS: &[&str] = &["B", "KB", "MB", "GB", "TB"];
    if bytes == 0 {
        return "0 B".to_string();
    }
    let mut val = bytes as f64;
    let mut idx = 0usize;
    while val >= 1024.0 && idx + 1 < UNITS.len() {
        val /= 1024.0;
        idx += 1;
    }
    if idx == 0 || val >= 100.0 {
        format!("{val:.0} {}", UNITS[idx])
    } else {
        format!("{val:.1} {}", UNITS[idx])
    }
}

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::security::hard_block::is_hard_blocked;

#[derive(Debug)]
pub enum DeleteError {
    PermissionDenied,
    ReadOnlyFilesystem,
    Blocked(String),
    Other(String),
}

impl DeleteError {
    pub fn to_ipc_string(&self) -> String {
        match self {
            DeleteError::PermissionDenied => {
                "PERMISSION_DENIED:Bu öğeyi silmek için yönetici yetkisi gerekiyor.".to_string()
            }
            DeleteError::ReadOnlyFilesystem => {
                "Bu disk salt-okunur (read-only) bağlı. Windows diskiyse Windows'ta Hızlı Başlatma'yı kapatıp yeniden başlatmanız gerekir.".to_string()
            }
            DeleteError::Blocked(msg) => msg.clone(),
            DeleteError::Other(msg) => msg.clone(),
        }
    }
}

/// Hard-Block ve kök dizin kontrollerini uygular, güvenli canonical yolu döner.
pub fn validate_and_canonicalize(raw_path: &str) -> Result<PathBuf, DeleteError> {
    let trimmed = raw_path.trim();
    let target = Path::new(trimmed);

    if let Some(reason) = is_hard_blocked(target) {
        return Err(DeleteError::Blocked(reason.message_tr()));
    }
    if !target.exists() {
        return Err(DeleteError::Other(
            "Silinmek istenen dosya veya klasör zaten mevcut değil.".to_string(),
        ));
    }

    let canonical = target
        .canonicalize()
        .map_err(|e| map_io_error("Yol doğrulanamadı", e))?;

    if let Some(reason) = is_hard_blocked(&canonical) {
        return Err(DeleteError::Blocked(reason.message_tr()));
    }
    if canonical.parent().is_none() {
        return Err(DeleteError::Blocked(
            "Disk kök dizini güvenlik nedeniyle silinemez.".to_string(),
        ));
    }

    Ok(canonical)
}

/// Normal yetkiyle doğrudan kalıcı silme yapar.
pub fn perform_direct_delete(raw_path: &str) -> Result<(), DeleteError> {
    let canonical = validate_and_canonicalize(raw_path)?;

    // Salt-okunur özniteliği varsa önce kaldırmayı dene (gereksiz UAC/yetki hatasını önler)
    clear_readonly_if_possible(&canonical);

    let res = if canonical.is_dir() {
        fs::remove_dir_all(&canonical)
    } else {
        fs::remove_file(&canonical)
    };

    res.map_err(|e| map_io_error("Silinemedi", e))
}

/// Önce normal yetkiyle silmeyi dener; `PermissionDenied` alırsa kullanıcıyı tekrar
/// tıklatmadan otomatik olarak işletim sistemi yetki penceresini (Linux: pkexec,
/// Windows: UAC runas) açarak siler.
pub fn perform_delete_auto_elevate(raw_path: &str) -> Result<(), DeleteError> {
    match perform_direct_delete(raw_path) {
        Ok(()) => Ok(()),
        Err(DeleteError::PermissionDenied) => perform_elevated_delete(raw_path),
        Err(other) => Err(other),
    }
}

/// Tek seferlik işletim sistemi yetki penceresi (Linux: pkexec, Windows: UAC runas)
/// açarak Hard-Block'tan geçmiş yolu siler.
pub fn perform_elevated_delete(raw_path: &str) -> Result<(), DeleteError> {
    let canonical = validate_and_canonicalize(raw_path)?;
    run_os_elevated(&canonical)
}

/// Uygulama `--elevated-delete <yol>` argümanıyla başlatıldıysa GUI açmadan
/// Hard-Block doğrulamalı tek silme işlemini yapıp çıkış kodunu döner.
pub fn maybe_run_elevated_cli() -> Option<i32> {
    let mut args = std::env::args().skip(1);
    let flag = args.next()?;
    if flag != "--elevated-delete" {
        return None;
    }

    let Some(target) = args.next() else {
        eprintln!("Eksik silme yolu argümanı.");
        return Some(2);
    };

    match perform_direct_delete(&target) {
        Ok(()) => Some(0),
        Err(err) => {
            eprintln!("{}", err.to_ipc_string());
            Some(1)
        }
    }
}

#[cfg(target_os = "linux")]
fn run_os_elevated(target: &Path) -> Result<(), DeleteError> {
    // AppImage içindeki FUSE mount (/tmp/.mount_*) root tarafından çalıştırılamadığı için
    // Hard-Block doğrulaması geçmiş canonical yolu doğrudan `/bin/rm -rf -- <target>` ile
    // (kabuk kullanmadan, argv üzerinden güvenli biçimde) pkexec ile siliyoruz.
    let output = Command::new("pkexec")
        .arg("/bin/rm")
        .arg("-rf")
        .arg("--")
        .arg(target)
        .output()
        .map_err(|e| {
            DeleteError::Other(format!(
                "Yönetici yetki penceresi (pkexec) başlatılamadı: {e}"
            ))
        })?;

    if output.status.success() && !target.exists() {
        return Ok(());
    }
    if matches!(output.status.code(), Some(126) | Some(127)) {
        return Err(DeleteError::Other(
            "Yönetici yetkisi iptal edildi.".to_string(),
        ));
    }
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if stderr.is_empty() {
        Err(DeleteError::Other(
            "Yönetici yetkisiyle silme başarısız oldu (disk salt-okunur veya dosya kullanımda olabilir)."
                .to_string(),
        ))
    } else {
        Err(DeleteError::Other(format!(
            "Yönetici yetkisiyle silinemedi: {stderr}"
        )))
    }
}

#[cfg(target_os = "windows")]
fn run_os_elevated(target: &Path) -> Result<(), DeleteError> {
    let exe = std::env::current_exe()
        .map_err(|e| DeleteError::Other(format!("Uygulama yolu bulunamadı: {e}")))?;
    let exe_escaped = exe.to_string_lossy().replace('\'', "''");
    let target_escaped = target.to_string_lossy().replace('\'', "''");

    let ps_script = format!(
        "$p = Start-Process -FilePath '{exe_escaped}' -ArgumentList '--elevated-delete','{target_escaped}' -Verb RunAs -Wait -WindowStyle Hidden -PassThru; exit $p.ExitCode"
    );

    let status = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
        .status()
        .map_err(|e| {
            DeleteError::Other(format!("Windows UAC yetki penceresi başlatılamadı: {e}"))
        })?;

    if status.success() && !target.exists() {
        return Ok(());
    }
    Err(DeleteError::Other(
        "Yönetici yetkisi iptal edildi veya öğe silinemedi.".to_string(),
    ))
}

#[cfg(target_os = "macos")]
fn run_os_elevated(target: &Path) -> Result<(), DeleteError> {
    let output = Command::new("osascript")
        .arg("-e")
        .arg("on run argv")
        .arg("-e")
        .arg("do shell script \"/bin/rm -rf -- \" & quoted form of (item 1 of argv) with administrator privileges")
        .arg("-e")
        .arg("end run")
        .arg("--")
        .arg(target)
        .output()
        .map_err(|e| {
            DeleteError::Other(format!(
                "macOS yönetici yetki penceresi (osascript) başlatılamadı: {e}"
            ))
        })?;

    if output.status.success() && !target.exists() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if stderr.contains("-128") || stderr.to_ascii_lowercase().contains("cancel") {
        return Err(DeleteError::Other(
            "Yönetici yetkisi iptal edildi.".to_string(),
        ));
    }
    if stderr.is_empty() {
        Err(DeleteError::Other(
            "Yönetici yetkisiyle silme başarısız oldu (dosya SIP korumalı veya kullanımda olabilir)."
                .to_string(),
        ))
    } else {
        Err(DeleteError::Other(format!(
            "Yönetici yetkisiyle silinemedi: {stderr}"
        )))
    }
}

#[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "macos")))]
fn run_os_elevated(_target: &Path) -> Result<(), DeleteError> {
    Err(DeleteError::Other(
        "Bu işletim sisteminde otomatik yetki yükseltme desteklenmiyor.".to_string(),
    ))
}

#[cfg(unix)]
fn clear_readonly_if_possible(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        let mode = perms.mode();
        if mode & 0o200 == 0 {
            perms.set_mode(mode | 0o200);
            let _ = fs::set_permissions(path, perms);
        }
    }
}

#[cfg(not(unix))]
fn clear_readonly_if_possible(path: &Path) {
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        if perms.readonly() {
            #[allow(clippy::permissions_set_readonly_false)]
            perms.set_readonly(false);
            let _ = fs::set_permissions(path, perms);
        }
    }
}

fn map_io_error(prefix: &str, err: std::io::Error) -> DeleteError {
    if err.kind() == ErrorKind::PermissionDenied {
        return DeleteError::PermissionDenied;
    }
    // Linux EROFS = 30 (Read-only file system)
    if err.raw_os_error() == Some(30) {
        return DeleteError::ReadOnlyFilesystem;
    }
    DeleteError::Other(format!("{prefix}: {err}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_hard_blocked_paths_even_in_delete() {
        let res = perform_direct_delete("/etc/passwd");
        assert!(matches!(res, Err(DeleteError::Blocked(_))));
    }
}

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

/// Tek seferlik işletim sistemi yetki penceresi (Linux: pkexec, Windows: UAC runas)
/// açarak kendi çalıştırılabilir dosyamızı `--elevated-delete <yol>` ile çalıştırır.
pub fn perform_elevated_delete(raw_path: &str) -> Result<(), DeleteError> {
    let canonical = validate_and_canonicalize(raw_path)?;
    let exe = std::env::current_exe()
        .map_err(|e| DeleteError::Other(format!("Uygulama yolu bulunamadı: {e}")))?;

    run_os_elevated(&exe, &canonical)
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
fn run_os_elevated(exe: &Path, target: &Path) -> Result<(), DeleteError> {
    let status = Command::new("pkexec")
        .arg(exe)
        .arg("--elevated-delete")
        .arg(target)
        .status()
        .map_err(|e| {
            DeleteError::Other(format!(
                "Yönetici yetki penceresi (pkexec) başlatılamadı: {e}"
            ))
        })?;

    if status.success() {
        return Ok(());
    }
    if matches!(status.code(), Some(126) | Some(127)) {
        return Err(DeleteError::Other(
            "Yönetici yetkisi kullanıcı tarafından iptal edildi.".to_string(),
        ));
    }
    Err(DeleteError::Other(
        "Yönetici yetkisiyle silme başarısız oldu (disk salt-okunur veya dosya kullanımda olabilir)."
            .to_string(),
    ))
}

#[cfg(target_os = "windows")]
fn run_os_elevated(exe: &Path, target: &Path) -> Result<(), DeleteError> {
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

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn run_os_elevated(_exe: &Path, _target: &Path) -> Result<(), DeleteError> {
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

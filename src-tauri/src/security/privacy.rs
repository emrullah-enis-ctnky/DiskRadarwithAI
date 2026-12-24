/// AI'a gönderilmeden önce yollardaki gerçek kullanıcı adını maskeler
/// (`/home/USER/...`, `C:\Users\USER\...`) ve isteğe bağlı token tasarrufu
/// için kısa ön ek alias'larına (`~`, `%L`, `%R`) sıkıştırır.
pub fn mask_path(raw_path: &str) -> String {
    let mut masked = raw_path.to_string();

    // 1) Linux /home/<user>/... -> /home/USER/...
    if let Some(rest) = masked.strip_prefix("/home/") {
        if let Some(slash_idx) = rest.find('/') {
            masked = format!("/home/USER{}", &rest[slash_idx..]);
        } else {
            masked = "/home/USER".to_string();
        }
    }

    // 2) macOS /Users/<user>/... -> /Users/USER/...
    if let Some(rest) = masked.strip_prefix("/Users/") {
        if let Some(slash_idx) = rest.find('/') {
            masked = format!("/Users/USER{}", &rest[slash_idx..]);
        } else {
            masked = "/Users/USER".to_string();
        }
    }

    // 3) Windows X:\Users\<user>\... -> X:\Users\USER\...
    let lower = masked.to_ascii_lowercase();
    if let Some(pos) = lower.find(":\\users\\") {
        let after_users = pos + ":\\users\\".len();
        let prefix = &masked[..after_users];
        let rest = &masked[after_users..];
        if let Some(sep_idx) = rest.find('\\') {
            masked = format!("{prefix}USER{}", &rest[sep_idx..]);
        } else {
            masked = format!("{prefix}USER");
        }
    } else if let Some(pos) = lower.find(":/users/") {
        let after_users = pos + ":/users/".len();
        let prefix = &masked[..after_users];
        let rest = &masked[after_users..];
        if let Some(sep_idx) = rest.find('/') {
            masked = format!("{prefix}USER{}", &rest[sep_idx..]);
        } else {
            masked = format!("{prefix}USER");
        }
    }

    // 4) Aktif OS kullanıcı adı yolun başka bir segmentinde geçiyorsa da maskele
    if let Ok(os_user) = std::env::var("USER").or_else(|_| std::env::var("USERNAME")) {
        if os_user.len() >= 3 && !os_user.eq_ignore_ascii_case("user") {
            let linux_seg = format!("/{os_user}/");
            let win_seg = format!("\\{os_user}\\");
            masked = masked.replace(&linux_seg, "/USER/");
            masked = masked.replace(&win_seg, "\\USER\\");
        }
    }

    masked
}

/// Maskelenmiş yolu Gemini girdi token'larından tasarruf etmek için
/// kısa ön ek alias'larına (`~`, `%L`, `%R`) çevirir.
pub fn compact_alias_path(masked_path: &str) -> String {
    if let Some(rest) = masked_path.strip_prefix("/home/USER/") {
        return format!("~/{rest}");
    }
    if let Some(rest) = masked_path.strip_prefix("/Users/USER/") {
        return format!("~/{rest}");
    }

    let lower = masked_path.to_ascii_lowercase();
    if let Some(pos) = lower.find(":\\users\\user\\appdata\\local\\") {
        let rest = &masked_path[pos + ":\\users\\user\\appdata\\local\\".len()..];
        return format!("%L\\{rest}");
    }
    if let Some(pos) = lower.find(":\\users\\user\\appdata\\roaming\\") {
        let rest = &masked_path[pos + ":\\users\\user\\appdata\\roaming\\".len()..];
        return format!("%R\\{rest}");
    }
    if let Some(pos) = lower.find(":\\users\\user\\") {
        let rest = &masked_path[pos + ":\\users\\user\\".len()..];
        return format!("~\\{rest}");
    }

    masked_path.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_linux_and_windows_usernames() {
        assert_eq!(
            mask_path("/home/enis27/Downloads/ubuntu.iso"),
            "/home/USER/Downloads/ubuntu.iso"
        );
        assert_eq!(
            mask_path(r"C:\Users\Enis\AppData\Local\Temp\crash.dmp"),
            r"C:\Users\USER\AppData\Local\Temp\crash.dmp"
        );
    }

    #[test]
    fn compacts_prefixes_for_token_savings() {
        assert_eq!(
            compact_alias_path("/home/USER/Downloads/ubuntu.iso"),
            "~/Downloads/ubuntu.iso"
        );
        assert_eq!(
            compact_alias_path(r"C:\Users\USER\AppData\Local\Temp\a.dmp"),
            r"%L\Temp\a.dmp"
        );
    }
}

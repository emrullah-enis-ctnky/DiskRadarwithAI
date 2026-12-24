use std::path::Path;

/// Merkezi Hard-Block güvenlik kalkanı.
/// v1'de tarama budama ve hedef doğrulama için, v2'de ise Çöp Kutusu ve Karantina
/// aksiyon kapısı için tek merkezi politika kaynağı olarak kullanılır.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BlockReason {
    EmptyPath,
    PathTraversal,
    LinuxSystemPath(&'static str),
    MacOsSystemPath(&'static str),
    WindowsSystemPath(&'static str),
    WindowsRootSystemFile(&'static str),
}

impl BlockReason {
    pub fn message_tr(&self) -> String {
        match self {
            BlockReason::EmptyPath => "Hedef yol boş olamaz.".to_string(),
            BlockReason::PathTraversal => {
                "Üst dizin geçişi ('..') içeren yollar güvenlik nedeniyle engellendi.".to_string()
            }
            BlockReason::LinuxSystemPath(prefix) => {
                format!("Kritik Linux sistem yolu koruma altında: {prefix}")
            }
            BlockReason::MacOsSystemPath(prefix) => {
                format!("Kritik macOS sistem yolu koruma altında: {prefix}")
            }
            BlockReason::WindowsSystemPath(prefix) => {
                format!("Kritik Windows sistem yolu koruma altında: {prefix}")
            }
            BlockReason::WindowsRootSystemFile(file) => {
                format!("Kritik Windows kök sistem dosyası koruma altında: {file}")
            }
        }
    }
}

const LINUX_HARD_BLOCK_PREFIXES: &[&str] = &[
    "/proc",
    "/sys",
    "/dev",
    "/usr",
    "/boot",
    "/bin",
    "/sbin",
    "/lib",
    "/lib64",
    "/etc",
    "/run",
    "/snap",
    "/var/lib",
    "/var/run",
    "/lost+found",
];

const MACOS_HARD_BLOCK_PREFIXES: &[&str] = &[
    "/System",
    "/Library",
    "/Applications",
    "/private/var/vm",
    "/private/etc",
    "/private/var/db",
    "/cores",
    "/Volumes/.timemachine",
];

const WINDOWS_HARD_BLOCK_SEGMENTS: &[&str] = &[
    "windows",
    "program files",
    "program files (x86)",
    "system volume information",
    "$recycle.bin",
    "recovery",
    "perflogs",
    "programdata/microsoft",
];

const WINDOWS_ROOT_SYSTEM_FILES: &[&str] = &[
    "pagefile.sys",
    "hiberfil.sys",
    "swapfile.sys",
    "bootmgr",
    "bootnxt",
    "ntldr",
];

const VIRTUAL_FILESYSTEMS: &[&str] = &[
    "proc",
    "sysfs",
    "tmpfs",
    "devtmpfs",
    "devpts",
    "squashfs",
    "overlay",
    "cgroup",
    "cgroup2",
    "autofs",
    "fuse.portal",
    "fuse.gvfsd-fuse",
    "fusectl",
    "tracefs",
    "debugfs",
    "securityfs",
    "pstore",
    "efivarfs",
    "mqueue",
    "hugetlbfs",
    "ramfs",
    "nsfs",
    "configfs",
    "bpf",
    "binfmt_misc",
    "rpc_pipefs",
];

/// Bir yolun Hard-Block kalkanına takılıp takılmadığını kontrol eder.
pub fn is_hard_blocked(path: &Path) -> Option<BlockReason> {
    is_hard_blocked_str(&path.to_string_lossy())
}

/// Platform bağımsız string yol üzerinde Hard-Block kontrolü yapar.
pub fn is_hard_blocked_str(raw: &str) -> Option<BlockReason> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Some(BlockReason::EmptyPath);
    }

    // Extended-length Windows prefix temizliği (\\?\C:\...)
    let cleaned = trimmed
        .strip_prefix(r"\\?\")
        .or_else(|| trimmed.strip_prefix("//?/"))
        .unwrap_or(trimmed);

    // Tüm ayırıcıları '/' biçimine normalize et
    let normalized = cleaned.replace('\\', "/");

    // Path traversal ('..') engeli
    if normalized.split('/').any(|seg| seg == "..") {
        return Some(BlockReason::PathTraversal);
    }

    // 1) Linux ve macOS kök sistem yolları
    if normalized.starts_with('/') {
        for &prefix in LINUX_HARD_BLOCK_PREFIXES {
            if normalized == prefix
                || normalized
                    .strip_prefix(prefix)
                    .is_some_and(|rest| rest.starts_with('/'))
            {
                return Some(BlockReason::LinuxSystemPath(prefix));
            }
        }
        for &prefix in MACOS_HARD_BLOCK_PREFIXES {
            if normalized == prefix
                || normalized
                    .strip_prefix(prefix)
                    .is_some_and(|rest| rest.starts_with('/'))
            {
                return Some(BlockReason::MacOsSystemPath(prefix));
            }
        }
    }

    // 2) Windows sürücü veya UNC yolları (case-insensitive)
    let lower = normalized.to_ascii_lowercase();
    let after_drive = strip_windows_drive_prefix(&lower);
    if let Some(rel) = after_drive {
        let rel_trimmed = rel.trim_start_matches('/');
        for &blocked in WINDOWS_HARD_BLOCK_SEGMENTS {
            if rel_trimmed == blocked
                || rel_trimmed
                    .strip_prefix(blocked)
                    .is_some_and(|rest| rest.starts_with('/'))
            {
                return Some(BlockReason::WindowsSystemPath(blocked));
            }
        }
        // Kök dizindeki kritik Windows sistem dosyaları
        if !rel_trimmed.contains('/') {
            for &sys_file in WINDOWS_ROOT_SYSTEM_FILES {
                if rel_trimmed == sys_file {
                    return Some(BlockReason::WindowsRootSystemFile(sys_file));
                }
            }
        }
    }

    // 3) Herhangi bir sürücü veya Linux'ta bağlı Windows diski (/mnt/windows/...) içindeki
    //    kritik Windows sistem yolları ve kök sistem dosyaları
    for seg in lower.split('/') {
        if seg == "$recycle.bin" {
            return Some(BlockReason::WindowsSystemPath("$recycle.bin"));
        }
        if seg == "system volume information" {
            return Some(BlockReason::WindowsSystemPath("system volume information"));
        }
        if matches!(
            seg,
            "pagefile.sys" | "hiberfil.sys" | "swapfile.sys" | "bootmgr" | "bootnxt"
        ) {
            return Some(BlockReason::WindowsRootSystemFile("pagefile.sys/hiberfil.sys"));
        }
    }

    // Linux'ta /mnt/<disk>/ veya /media/<user>/<disk>/ altında bağlı Windows bölümü koruması
    if lower.starts_with("/mnt/") || lower.starts_with("/media/") || lower.starts_with("/run/media/")
    {
        let segments: Vec<&str> = lower.split('/').filter(|s| !s.is_empty()).collect();
        // /mnt/<vol>/<first_dir> (indeks 2) veya /media/<user>/<vol>/<first_dir> (indeks 3)
        let mount_depth = if lower.starts_with("/mnt/") { 2 } else { 3 };
        if let Some(&first_dir) = segments.get(mount_depth) {
            if matches!(
                first_dir,
                "windows"
                    | "program files"
                    | "program files (x86)"
                    | "recovery"
                    | "perflogs"
            ) {
                return Some(BlockReason::WindowsSystemPath("mounted-windows-system"));
            }
        }
    }

    None
}

/// Sanal veya sahte dosya sistemlerini disk bölümü listesinden elemek için kullanılır.
pub fn is_virtual_filesystem(fs_type: &str, mount_point: &str) -> bool {
    let fs_lower = fs_type.trim().to_ascii_lowercase();
    if VIRTUAL_FILESYSTEMS.contains(&fs_lower.as_str())
        || fs_lower.contains("appimage")
        || fs_lower.starts_with("fuse.portal")
        || fs_lower.starts_with("fuse.gvfs")
    {
        return true;
    }

    let mp = mount_point.replace('\\', "/");
    mp.starts_with("/snap/")
        || mp == "/snap"
        || mp.starts_with("/run/")
        || mp.starts_with("/proc")
        || mp.starts_with("/sys")
        || mp.starts_with("/dev")
        || mp.starts_with("/boot")
        || mp.starts_with("/tmp/.mount_")
        || mp.starts_with("/System/Volumes/VM")
        || mp.starts_with("/System/Volumes/Preboot")
        || mp.starts_with("/System/Volumes/Update")
        || mp.starts_with("/System/Volumes/xarts")
        || mp.starts_with("/System/Volumes/iSCPreboot")
        || mp.starts_with("/System/Volumes/Hardware")
        || fs_lower == "devfs"
        || matches!(
            mp.as_str(),
            "/srv" | "/root" | "/var/cache" | "/var/tmp" | "/var/log"
        )
}

fn strip_windows_drive_prefix(lower_path: &str) -> Option<&str> {
    let bytes = lower_path.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return Some(&lower_path[2..]);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_linux_system_paths() {
        assert!(is_hard_blocked_str("/proc").is_some());
        assert!(is_hard_blocked_str("/proc/1/status").is_some());
        assert!(is_hard_blocked_str("/sys/kernel").is_some());
        assert!(is_hard_blocked_str("/usr/bin/ls").is_some());
        assert!(is_hard_blocked_str("/boot/efi").is_some());
        assert!(is_hard_blocked_str("/etc/passwd").is_some());
        assert!(is_hard_blocked_str("/var/lib/docker").is_some());
    }

    #[test]
    fn allows_linux_user_and_data_paths() {
        assert!(is_hard_blocked_str("/").is_none());
        assert!(is_hard_blocked_str("/home/enis/Downloads").is_none());
        assert!(is_hard_blocked_str("/mnt/data/Games").is_none());
        assert!(is_hard_blocked_str("/var/log/app.log").is_none());
        assert!(is_hard_blocked_str("/usr_custom/data").is_none());
    }

    #[test]
    fn blocks_windows_system_paths_case_insensitive() {
        assert!(is_hard_blocked_str(r"C:\Windows\System32").is_some());
        assert!(is_hard_blocked_str(r"c:\program files\App").is_some());
        assert!(is_hard_blocked_str(r"D:\Program Files (x86)\Tool").is_some());
        assert!(is_hard_blocked_str(r"C:\System Volume Information\data").is_some());
        assert!(is_hard_blocked_str(r"E:\$Recycle.Bin\S-1-5").is_some());
        assert!(is_hard_blocked_str(r"C:\pagefile.sys").is_some());
        assert!(is_hard_blocked_str(r"\\?\C:\Windows").is_some());
    }

    #[test]
    fn allows_windows_user_paths() {
        assert!(is_hard_blocked_str(r"C:\Users\Enis\Downloads").is_none());
        assert!(is_hard_blocked_str(r"D:\Projects\DiskRadar").is_none());
    }

    #[test]
    fn blocks_path_traversal_and_empty() {
        assert_eq!(is_hard_blocked_str(""), Some(BlockReason::EmptyPath));
        assert_eq!(
            is_hard_blocked_str("/home/enis/../etc/shadow"),
            Some(BlockReason::PathTraversal)
        );
    }

    #[test]
    fn blocks_mounted_windows_system_paths_on_linux() {
        assert!(is_hard_blocked_str("/mnt/windows/Windows/System32").is_some());
        assert!(is_hard_blocked_str("/mnt/windows/Program Files/Epic Games").is_some());
        assert!(is_hard_blocked_str("/mnt/windows/pagefile.sys").is_some());
        assert!(is_hard_blocked_str("/mnt/windows/Users/enisc/Downloads").is_none());
    }

    #[test]
    fn blocks_macos_system_paths_and_allows_user_paths() {
        assert!(is_hard_blocked_str("/System/Library/CoreServices").is_some());
        assert!(is_hard_blocked_str("/Library/Preferences").is_some());
        assert!(is_hard_blocked_str("/Applications/Safari.app").is_some());
        assert!(is_hard_blocked_str("/private/var/vm/swapfile0").is_some());
        assert!(is_hard_blocked_str("/Users/enis/Downloads/archive.zip").is_none());
        assert!(is_hard_blocked_str("/Users/enis/Library/Caches/test").is_none());
    }

    #[test]
    fn filters_virtual_filesystems() {
        assert!(is_virtual_filesystem("tmpfs", "/tmp"));
        assert!(is_virtual_filesystem("squashfs", "/snap/core22/100"));
        assert!(!is_virtual_filesystem("ext4", "/"));
        assert!(!is_virtual_filesystem("ntfs", "C:\\"));
    }
}

/// Homojen küçük dosya kümelerini tek satıra katlama eşikleri
pub const HOMOGENEOUS_MIN_FILES: u64 = 250;
pub const HOMOGENEOUS_MAX_AVG_BYTES: u64 = 256 * 1024; // 256 KB
pub const HOMOGENEOUS_DOMINANCE_RATIO: f64 = 0.80;

/// Bilinen önbellek, derleme ve geçici artık klasörleri (küçük harf).
const KNOWN_FOLDABLE_DIRS: &[&str] = &[
    "node_modules",
    ".cache",
    "cache",
    "code cache",
    "gpucache",
    "dawncache",
    "shadercache",
    "dxcache",
    "glcache",
    "nv_cache",
    "mesa_shader_cache",
    "d3dscache",
    ".gradle",
    ".m2",
    "target",
    "dist",
    "build",
    ".next",
    ".nuxt",
    ".turbo",
    ".parcel-cache",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".venv",
    "venv",
    "crashdumps",
    "temp",
    "tmp",
    "logs",
    "pods",
    "deriveddata",
    ".npm",
    ".pnpm-store",
    ".yarn",
];

/// Asla tek parça katlanmayacak ana kişisel klasörler (içlerine inilir).
const PROTECTED_UNFOLD_DIRS: &[&str] = &[
    "desktop",
    "documents",
    "downloads",
    "pictures",
    "videos",
    "music",
    "projects",
    "workspace",
    "work",
    "appdata",
    "local",
    "roaming",
    ".config",
    ".local",
    "home",
    "users",
    "yazilim",
    "belgeler",
    "indirilenler",
    "masaüstü",
];

/// Faz 2 şüpheli kurulum, arşiv ve log artığı uzantıları.
const SUSPICIOUS_REMNANT_EXTS: &[&str] = &[
    "exe",
    "msi",
    "deb",
    "rpm",
    "appimage",
    "iso",
    "img",
    "dmg",
    "pkg",
    "zip",
    "rar",
    "7z",
    "tar",
    "gz",
    "tgz",
    "xz",
    "bz2",
    "crdownload",
    "part",
    "tmp",
    "bak",
    "old",
    "dmp",
    "log",
];

pub fn is_known_foldable_dir(name: &str) -> bool {
    let lower = name.trim().to_ascii_lowercase();
    KNOWN_FOLDABLE_DIRS.contains(&lower.as_str())
}

pub fn is_protected_personal_dir(name: &str) -> bool {
    let lower = name.trim().to_ascii_lowercase();
    PROTECTED_UNFOLD_DIRS.contains(&lower.as_str())
}

pub fn is_suspicious_remnant_ext(ext: &str) -> bool {
    let lower = ext.trim().to_ascii_lowercase();
    SUSPICIOUS_REMNANT_EXTS.contains(&lower.as_str())
}

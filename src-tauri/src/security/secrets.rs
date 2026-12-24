use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::Argon2;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rand::RngCore;
use zeroize::Zeroizing;

use crate::models::AppError;

const ENC_PREFIX: &str = "enc:v1:";
const NONCE_LEN: usize = 12;

/// Şifreli `.env` dosya yolunu çözer (öncelik: çalışma dizinindeki `.env`,
/// yoksa kullanıcının uygulama yapılandırma dizini).
pub fn resolve_env_path() -> PathBuf {
    let cwd_env = PathBuf::from(".env");
    if cwd_env.exists() {
        return cwd_env;
    }
    if let Some(cfg_dir) = dirs::config_dir() {
        return cfg_dir.join("diskradar-ai").join(".env");
    }
    cwd_env
}

/// Cihaza özgü deterministik Argon2id anahtarı türetir (OpenSSL bağımlılığı yok).
fn derive_machine_key() -> Result<Zeroizing<[u8; 32]>, AppError> {
    let user = std::env::var("USER")
        .or_else(|_| std::env::var("USERNAME"))
        .unwrap_or_else(|_| "diskradar-local-user".to_string());
    let home = dirs::home_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| "diskradar-home".to_string());
    let seed = format!("diskradar-ai::v1::{user}::{home}");
    let salt = b"DiskRadarAI-Env-Salt-v1!";

    let mut key = Zeroizing::new([0u8; 32]);
    Argon2::default()
        .hash_password_into(seed.as_bytes(), salt, key.as_mut())
        .map_err(|e| AppError::Config(format!("Anahtar türetme hatası: {e}")))?;
    Ok(key)
}

/// Düz metin bir sırrı AES-256-GCM ile şifreleyip `enc:v1:<base64>` biçiminde döner.
pub fn encrypt_secret(plaintext: &str) -> Result<String, AppError> {
    let key = derive_machine_key()?;
    let cipher = Aes256Gcm::new_from_slice(key.as_ref())
        .map_err(|e| AppError::Config(format!("Şifreleme başlatma hatası: {e}")))?;

    let mut nonce_bytes = [0u8; NONCE_LEN];
    rand::rngs::OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| AppError::Config(format!("Şifreleme hatası: {e}")))?;

    let mut combined = Vec::with_capacity(NONCE_LEN + ciphertext.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ciphertext);

    Ok(format!("{ENC_PREFIX}{}", BASE64.encode(combined)))
}

/// `.env` içindeki `enc:v1:...` değerini bellekte çözer; RAM'den çıkarken `zeroize` ile silinir.
/// Geliştirici düz metin koyduysa uyumluluk için okur (bir sonraki kayıtta şifrelenir).
pub fn decrypt_secret(stored: &str) -> Result<Zeroizing<String>, AppError> {
    let trimmed = stored.trim();
    if trimmed.is_empty() {
        return Ok(Zeroizing::new(String::new()));
    }

    let Some(b64) = trimmed.strip_prefix(ENC_PREFIX) else {
        return Ok(Zeroizing::new(trimmed.to_string()));
    };

    let raw = BASE64
        .decode(b64)
        .map_err(|e| AppError::Config(format!("Şifreli değer çözülemedi (base64): {e}")))?;
    if raw.len() <= NONCE_LEN {
        return Err(AppError::Config(
            "Şifreli .env değeri bozuk veya eksik.".to_string(),
        ));
    }

    let (nonce_bytes, ciphertext) = raw.split_at(NONCE_LEN);
    let key = derive_machine_key()?;
    let cipher = Aes256Gcm::new_from_slice(key.as_ref())
        .map_err(|e| AppError::Config(format!("Şifre çözme başlatma hatası: {e}")))?;

    let plaintext_bytes = cipher
        .decrypt(Nonce::from_slice(nonce_bytes), ciphertext)
        .map_err(|_| {
            AppError::Config(
                "Şifreli .env anahtarı bu makinede çözülemedi; lütfen Ayarlar'dan yeniden girin."
                    .to_string(),
            )
        })?;

    let text = String::from_utf8(plaintext_bytes)
        .map_err(|e| AppError::Config(format!("UTF-8 çözme hatası: {e}")))?;
    Ok(Zeroizing::new(text))
}

/// `.env` dosyasından anahtar-değer çiftlerini okur (`dotenvy` ile).
pub fn read_env_map(path: &Path) -> BTreeMap<String, String> {
    let mut map = BTreeMap::new();
    if !path.exists() {
        return map;
    }
    if let Ok(iter) = dotenvy::from_path_iter(path) {
        for item in iter.flatten() {
            map.insert(item.0, item.1);
        }
    }
    map
}

/// Güncellenmiş anahtar-değer haritasını `.env` dosyasına güvenli izinlerle (`0600`) yazar.
pub fn write_env_map(path: &Path, map: &BTreeMap<String, String>) -> Result<(), AppError> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }

    let mut content = String::from(
        "# DiskRadar AI — Şifreli Yapılandırma (.env)\n\
         # Hassas değerler AES-256-GCM (enc:v1:...) ile şifrelidir. Bu dosyayı git'e eklemeyin.\n\n",
    );
    for (k, v) in map {
        content.push_str(k);
        content.push('=');
        content.push_str(v);
        content.push('\n');
    }

    fs::write(path, content)?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }

    Ok(())
}

/// Frontend'e asla açık anahtar dönmemek için maskelenmiş önizleme üretir.
pub fn mask_key_preview(plaintext: &str) -> Option<String> {
    let trimmed = plaintext.trim();
    if trimmed.is_empty() {
        return None;
    }
    let suffix: String = trimmed
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    Some(format!("••••••••{suffix}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrips_encrypted_secret_and_hides_plaintext() {
        let secret = "AIzaSy-TEST-SECRET-1234567890";
        let encrypted = encrypt_secret(secret).expect("encrypt");
        assert!(encrypted.starts_with(ENC_PREFIX));
        assert!(!encrypted.contains("AIzaSy"));

        let decrypted = decrypt_secret(&encrypted).expect("decrypt");
        assert_eq!(decrypted.as_str(), secret);
        assert_eq!(
            mask_key_preview(decrypted.as_str()).as_deref(),
            Some("••••••••7890")
        );
    }
}

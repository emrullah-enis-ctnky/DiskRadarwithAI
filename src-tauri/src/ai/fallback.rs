use std::path::Path;

use crate::folding::rules::{is_known_foldable_dir, is_suspicious_remnant_ext};
use crate::models::{AiAssessment, AnalysisSource, CandidateItem, CandidateType, RiskLevel};

/// Token Optimizasyonu (1. Katman):
/// %100 kesin bilinen önbellek/build/temp klasörlerini ve kesin geçici/çökme dosyalarını
/// tek bir AI token'ı harcamadan ve beklemeden yerel olarak değerlendirir.
pub fn try_deterministic_preclassify(item: &CandidateItem) -> Option<AiAssessment> {
    if item.item_type == CandidateType::File {
        let lower_path = item.path.to_ascii_lowercase().replace('\\', "/");
        let ext = item
            .top_extensions
            .first()
            .map(|s| s.split(':').next().unwrap_or("").to_ascii_lowercase())
            .unwrap_or_default();

        if matches!(ext.as_str(), "tmp" | "dmp" | "crdownload" | "part")
            || lower_path.contains("/crashdumps/")
            || lower_path.contains("/temp/")
            || lower_path.contains("/tmp/")
        {
            return Some(AiAssessment {
                id: item.id,
                risk_level: RiskLevel::Guvenli,
                importance_score: 1,
                category: "Log / Geçici".to_string(),
                reason_tr: "Geçici çalışma dosyası, yarım indirme veya çökme dökümü.".to_string(),
                check_tip_tr: String::new(),
                source: AnalysisSource::LocalPreclassified,
            });
        }

        // Kişisel belge / hassas dizinler: AI token harcamadan doğrudan DOKUNMA
        if lower_path.contains("/documents/")
            || lower_path.contains("/belgeler/")
            || lower_path.contains("/pictures/")
            || lower_path.contains("/photos/")
            || lower_path.contains("/.ssh/")
            || lower_path.contains("/.gnupg/")
        {
            return Some(AiAssessment {
                id: item.id,
                risk_level: RiskLevel::Dokunma,
                importance_score: 9,
                category: "Kişisel Belge".to_string(),
                reason_tr: "Kişisel belge veya hassas kullanıcı klasörü içinde yer alıyor."
                    .to_string(),
                check_tip_tr: "Yedeğiniz olmadan kaldırmayın.".to_string(),
                source: AnalysisSource::LocalPreclassified,
            });
        }

        return None;
    }

    let dir_name = Path::new(&item.path)
        .file_name()
        .map(|s| s.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();

    if !is_known_foldable_dir(&dir_name) {
        return None;
    }

    let (category, reason, tip) = match dir_name.as_str() {
        "node_modules" | ".npm" | ".pnpm-store" | ".yarn" => (
            "Derleme Artığı",
            "Paket yöneticisi bağımlılık klasörü; proje yeniden kurulduğunda otomatik üretilir.",
            "Aktif projede hemen çalışmıyorsanız güvenle temizlenebilir.",
        ),
        "target" | "dist" | "build" | ".next" | ".nuxt" | ".turbo" | ".gradle" | ".m2" => (
            "Derleme Artığı",
            "Yeniden derlenebilir proje çıktı/önbellek klasörü.",
            "Kaynak kod etkilenmez; yalnızca sonraki derleme biraz daha uzun sürer.",
        ),
        "shadercache" | "dxcache" | "glcache" | "nv_cache" | "mesa_shader_cache" | "d3dscache"
        | "gpucache" | "dawncache" => (
            "Önbellek",
            "Grafik/shader önbelleği; oyun veya uygulama açıldığında otomatik yenilenir.",
            "İlk açılışta kısa süreli shader derlemesi dışında risk yoktur.",
        ),
        "crashdumps" | "temp" | "tmp" | "logs" => (
            "Log / Geçici",
            "Geçici çalışma dosyaları, çökme dökümü veya günlük klasörü.",
            "Aktif çalışan uygulamaları kapattıktan sonra temizleyin.",
        ),
        _ => (
            "Önbellek",
            "Bilinen uygulama/sistem önbellek klasörü; otomatik yeniden oluşturulabilir.",
            "",
        ),
    };

    Some(AiAssessment {
        id: item.id,
        risk_level: RiskLevel::Guvenli,
        importance_score: 1,
        category: category.to_string(),
        reason_tr: reason.to_string(),
        check_tip_tr: tip.to_string(),
        source: AnalysisSource::LocalPreclassified,
    })
}

/// Çevrimdışı, API anahtarı yokluğu veya kota aşımı durumlarında çalışan
/// tam kapsamlı yerel yedek puanlama motoru.
pub fn score_locally(item: &CandidateItem) -> AiAssessment {
    if let Some(mut pre) = try_deterministic_preclassify(item) {
        pre.source = AnalysisSource::LocalFallback;
        return pre;
    }

    let lower_path = item.path.to_ascii_lowercase().replace('\\', "/");
    let ext = item
        .top_extensions
        .first()
        .map(|s| s.split(':').next().unwrap_or("").to_ascii_lowercase())
        .unwrap_or_default();

    // Oyun modları ve aktif oyun içerikleri (ayrı öncelik: Oyun / Mod)
    if lower_path.contains("/mods/")
        || lower_path.contains("/beamng")
        || lower_path.contains("/steamapps/")
        || lower_path.contains("/epic games/")
        || lower_path.contains("/riot games/")
        || lower_path.contains("/minecraft/")
        || lower_path.contains("/saved games/")
    {
        return AiAssessment {
            id: item.id,
            risk_level: RiskLevel::Incele,
            importance_score: 7,
            category: "Oyun / Mod".to_string(),
            reason_tr: "Oyun kurulumu veya aktif oyun modu dosyası.".to_string(),
            check_tip_tr: "Bu oyunu hâlâ oynuyorsanız mod veya kayıt verisi olabilir.".to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    // Kişisel belge/proje klasörleri varsayılan olarak korunur
    if lower_path.contains("/documents/")
        || lower_path.contains("/belgeler/")
        || lower_path.contains("/pictures/")
        || lower_path.contains("/photos/")
        || lower_path.contains("/.ssh/")
        || lower_path.contains("/.gnupg/")
    {
        return AiAssessment {
            id: item.id,
            risk_level: RiskLevel::Dokunma,
            importance_score: 9,
            category: "Kişisel Belge".to_string(),
            reason_tr: "Kişisel belge veya hassas kullanıcı dizini içinde yer alıyor.".to_string(),
            check_tip_tr: "Yedeğiniz olmadan kesinlikle kaldırmayın.".to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    // Temp / Cache / CrashDump yolları
    if lower_path.contains("/cache/")
        || lower_path.contains("/temp/")
        || lower_path.contains("/tmp/")
        || lower_path.contains("/crashdumps/")
        || matches!(ext.as_str(), "tmp" | "dmp" | "crdownload" | "part" | "log")
    {
        return AiAssessment {
            id: item.id,
            risk_level: RiskLevel::Guvenli,
            importance_score: 2,
            category: "Log / Geçici".to_string(),
            reason_tr: "Geçici, yarım kalmış indirme veya günlük dosyası olarak tespit edildi."
                .to_string(),
            check_tip_tr: "Aktif bir indirme veya hata incelemesi yoksa kaldırılabilir.".to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    // Kurulum paketleri ve disk kalıpları
    if matches!(
        ext.as_str(),
        "iso" | "img" | "exe" | "msi" | "deb" | "rpm" | "appimage" | "dmg"
    ) {
        let risk = if item.age_days >= 90 {
            RiskLevel::Guvenli
        } else {
            RiskLevel::Incele
        };
        return AiAssessment {
            id: item.id,
            risk_level: risk,
            importance_score: if item.age_days >= 90 { 2 } else { 4 },
            category: "Kurulum Dosyası".to_string(),
            reason_tr: "Kurulum paketi veya disk kalıbı; kurulum tamamlandıysa gereksiz yer kaplar."
                .to_string(),
            check_tip_tr: "Programı kurduysanız ve yeniden indirme imkanınız varsa silinebilir."
                .to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    // Arşivler ve yedek uzantıları
    if is_suspicious_remnant_ext(&ext) {
        return AiAssessment {
            id: item.id,
            risk_level: RiskLevel::Incele,
            importance_score: 4,
            category: "Arşiv".to_string(),
            reason_tr: "Sıkıştırılmış arşiv veya yedek dosyası; içeriği açılmış olabilir."
                .to_string(),
            check_tip_tr: "İçindeki dosyaların başka yerde mevcut olduğunu doğrulayın.".to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    // Büyük medya dosyaları
    if matches!(
        ext.as_str(),
        "mp4" | "mkv" | "mov" | "avi" | "webm" | "wav" | "flac"
    ) {
        return AiAssessment {
            id: item.id,
            risk_level: RiskLevel::Incele,
            importance_score: 6,
            category: "Medya".to_string(),
            reason_tr: "Yüksek boyutlu video veya ses dosyası.".to_string(),
            check_tip_tr: "Kişisel çekim veya önemli kayıt değilse harici diske taşınabilir."
                .to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    // Yedek bağlam çıkarımı: üst klasör zincirinden anlamlı uygulama/yedek adını bul
    if lower_path.contains("/backup") || lower_path.contains("/yedek") {
        let app_hint = extract_meaningful_app_name(&item.path);
        let reason = match app_hint {
            Some(app) => format!("{app} için oluşturulmuş yedek dosyası."),
            None => "Bir uygulamaya veya cihaza ait yedek (backup) dosyası.".to_string(),
        };
        return AiAssessment {
            id: item.id,
            risk_level: RiskLevel::Incele,
            importance_score: 6,
            category: "Yedek".to_string(),
            reason_tr: reason,
            check_tip_tr: "Eski bir yedekse ve güncel kopyanız varsa kaldırılabilir.".to_string(),
            source: AnalysisSource::LocalFallback,
        };
    }

    let app_hint = extract_meaningful_app_name(&item.path);
    let reason = if item.item_type == CandidateType::FoldedDir {
        match app_hint {
            Some(app) => format!("{app} uygulamasına ait {} dosyalık veri klasörü.", item.file_count),
            None => format!("{} dosya içeren uygulama veri klasörü.", item.file_count),
        }
    } else {
        match app_hint {
            Some(app) => format!("{app} uygulamasına ait veri dosyası."),
            None => "Uygulama veya kullanıcı veri dosyası.".to_string(),
        }
    };

    AiAssessment {
        id: item.id,
        risk_level: RiskLevel::Incele,
        importance_score: 5,
        category: "Uygulama Verisi".to_string(),
        reason_tr: reason,
        check_tip_tr: String::new(),
        source: AnalysisSource::LocalFallback,
    }
}

/// Rastgele ID/hash klasörlerini (`170_E658703` gibi) atlayıp anlamlı uygulama veya
/// üst klasör adını çıkarır.
fn extract_meaningful_app_name(path: &str) -> Option<String> {
    let normalized = path.replace('\\', "/");
    let skip = [
        "mnt", "media", "home", "users", "user", "appdata", "local", "roaming",
        "programdata", "windows", "current", "data", "files", "backup", "backups",
        "temp", "tmp", "cache", "downloads", "documents", "desktop",
    ];

    let segments: Vec<&str> = normalized.split('/').filter(|s| !s.is_empty()).collect();
    if segments.len() < 2 {
        return None;
    }

    // Dosya adını hariç tutup geriye doğru en anlamlı klasör adını bul
    for &seg in segments[..segments.len() - 1].iter().rev() {
        let lower = seg.to_ascii_lowercase();
        if skip.contains(&lower.as_str()) {
            continue;
        }
        // Çoğunlukla rakam/hex/alt-çizgi olan rastgele ID klasörlerini atla (örn. 170_E658703)
        let alpha_count = seg.chars().filter(|c| c.is_ascii_alphabetic()).count();
        let digit_count = seg.chars().filter(|c| c.is_ascii_digit()).count();
        if alpha_count < 3 || digit_count > alpha_count {
            continue;
        }
        return Some(seg.to_string());
    }
    None
}

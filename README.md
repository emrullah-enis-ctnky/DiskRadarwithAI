<a id="top"></a>

# DiskRadar AI

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Framework: Tauri v2](https://img.shields.io/badge/Framework-Tauri%20v2-24C8D8.svg)](https://v2.tauri.app/)
[![Backend: Rust](https://img.shields.io/badge/Backend-Rust-orange.svg)](https://www.rust-lang.org/)
[![Frontend: React + TS](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB.svg)](https://react.dev/)
[![Platform: Windows, Linux & macOS](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS%20(untested)-lightgrey.svg)](#top)
[![Release](https://img.shields.io/badge/Version-v0.2.1-blue.svg)](https://github.com/emrullah-enis-ctnky/DiskRadarwithAI/releases)

**Language / Dil / Sprache:** [**English**](#en) · [**Türkçe**](#tr) · [**Deutsch**](#de)

---

<a id="en"></a>

## English

**A privacy-first, cross-platform disk space analyzer and duplicate finder that scans hundreds of thousands of files in seconds.**

### What is DiskRadar AI?

Traditional disk analyzers only tell you which folders take up gigabytes of space, leaving you to guess what is safe to remove and what is critical. **DiskRadar AI** scans millions of files in memory using a multi-core Rust engine without cluttering your disk, condenses them through a smart **4-stage funnel**, and pairs **Gemini API** semantic analysis with a deterministic **hybrid priority formula** so the safest, highest-impact cleanup opportunities surface at the top.

> **Safety & Deletion Policy:** Scanning and analysis never modify your disk automatically. Optional user-initiated **permanent deletion** (`src-tauri/src/security/delete.rs`) is gated behind the centralized **Hard-Block shield**, a first-run terms & disclaimer confirmation, a per-item confirmation dialog, and automatic OS admin elevation (`pkexec` on Linux, UAC on Windows, `osascript` on macOS) when required.

### Key Features

- **Single-Package, Cross-Platform:** Built with Tauri v2 (Rust + React/TypeScript) for Windows, Linux, and macOS (`.dmg`) as a standalone package/executable requiring no external runtime libraries (`rustls-tls` eliminates OpenSSL dependencies).

> **macOS Support Notice:** Universal macOS `.dmg` builds (Apple Silicon & Intel) are generated automatically via GitHub Actions, but **have not been tested on a physical Mac yet** (no macOS hardware available). Feedback and issue reports from macOS users are welcome!
- **4-Stage Funnel for Millions of Files:** Parallel metadata scanning and bottom-up folder folding reduce massive drives into concise, AI-ready summaries without losing meaningful structure.
- **Two-Phase Smart Analysis:**
  - **Phase 1 (Large Items):** Oversized individual files and folded large folders are analyzed and displayed immediately in the first pass.
  - **Phase 2 (Deep Cleanup):** Long-untouched small/medium files, suspicious installer/archive/log remnants, and exact duplicate files verified via hardlink-aware (`dev`/`ino`) two-stage **SHA-256** hashing.
- **Privacy by Design & Encrypted `.env`:** File contents are never sent to AI—only username-masked paths (`/home/USER/...`, `C:\Users\USER\...`) and metadata summaries leave the machine. API keys and sensitive config values are stored **encrypted (`AES-256-GCM`)** inside a `.gitignore`-protected `.env` file and decrypted strictly in Rust backend memory.
- **Hybrid Prioritization (0–100):** AI provides semantic judgment only (risk level, importance score, category, concise rationale, and check tip), while the app deterministically computes the final 0–100 deletion priority.
- **Aggressive Token Optimization & Quota Resilience:** Designed for tight Gemini free-tier limits via zero-token local pre-classification of obvious caches, ultra-compact tabular payloads with path prefix aliases, output length caps, result caching, 25–35 item batching with `HTTP 429` retry + backoff, and a local offline fallback scorer.
- **Interactive Dashboard & One-Click Export:** Live scan progress, dark-themed dashboard, visual charts, filters, and one-click export to **Markdown (`.md`)** and zero-dependency offline **HTML (`.html`)**.

### How It Works (4-Stage Funnel)

```mermaid
flowchart LR
    A["1. Disk Selection (sysinfo)"] --> B["2. Parallel Scan (jwalk + rayon)"]
    B --> C["3. Bottom-Up Folder Folding"]
    C --> D["4A. Phase 1: Large Items"]
    C --> E["4B. Phase 2: Small Remnants and SHA-256 Duplicates"]
    D --> F["Path Masking + Gemini AI / Local Fallback"]
    E --> F
    F --> G["Hybrid Priority Score (0-100)"]
    G --> H["Dashboard + MD / HTML Export"]
```

1. **Disk Selection:** Lists real disk partitions (excluding virtual filesystems) with capacity and usage metrics; the user selects a target drive or folder.
2. **Fast Parallel Scan:** Collects metadata only (path, size, last modified date, extension) in RAM with symlink following disabled and cross-device traversal blocked (`st_dev`). Cancellable instantly at any time.
3. **Bottom-Up Folder Folding:**
   - Computes total size, file count, and extension summary bottom-up for every directory.
   - Known cache/build/artifact directories (`node_modules`, `.cache`, shader cache, `.gradle`, `target`, `dist`, `CrashDumps`, `Temp`, etc.) and homogeneous clusters of thousands of small files fold into **a single summary row**.
   - Core personal directories (`Desktop`, `Documents`, `Downloads`, `Projects`, `AppData`, `.config`, etc.) are never collapsed into one piece—the scanner always descends into them.
4. **Two-Phase Queue (Large First, Small Later):**
   - **Phase 1:** Large individual files and folded large directories above threshold go to AI first and appear on screen right away.
   - **Phase 2:** Triggered on demand by the user; surfaces stale small/medium files, suspicious installer/archive/log remnants, and exact duplicates verified via **same size → partial SHA-256 → full SHA-256**.

### Security & Privacy Architecture

#### Deletion & Safety Model

- **Non-Destructive Scanning:** Scanning, folder folding, and duplicate detection never modify or delete files automatically.
- **Guarded Permanent Deletion (`security/delete.rs`):** Users can optionally delete selected items permanently after accepting the first-run disclaimer and confirming in a per-item dialog. Every deletion path is validated through the centralized **Hard-Block shield** and canonicalized before execution, with automatic OS elevation (`pkexec` on Linux, UAC on Windows, `osascript` on macOS) if `PermissionDenied` occurs.

#### Hard-Block Shield

Critical OS paths are excluded from scanning and analysis by a dedicated centralized security layer:

| Platform | Protected Critical Path Examples |
| :--- | :--- |
| **Linux** | `/proc`, `/sys`, `/dev`, `/usr`, `/boot`, `/bin`, `/sbin`, `/lib`, `/etc`, `/run` |
| **Windows** | `Windows`, `Program Files`, `Program Files (x86)`, `System Volume Information`, `$Recycle.Bin`, `Recovery` |
| **macOS** | `/System`, `/Library`, `/Applications`, `/private/var/vm`, `/private/etc`, `/private/var/db`, `/cores` |

#### Privacy, Path Masking & Encrypted `.env`

- File contents are **never** uploaded or shared with AI (scanning reads metadata only; Phase 2 duplicate verification hashes files strictly in local RAM streams).
- Usernames are automatically masked before any payload is sent:
  - `/home/username/Downloads/setup.iso` → `/home/USER/Downloads/setup.iso`
  - `/Users/username/Downloads/setup.dmg` → `/Users/USER/Downloads/setup.dmg`
  - `C:\Users\username\AppData\Local\Temp` → `C:\Users\USER\AppData\Local\Temp`
- **Encrypted `.env` Secrets:** API keys (`GEMINI_API_KEY`) and sensitive parameters are stored exclusively in a `.gitignore`-protected `.env` file using authenticated **AES-256-GCM** encryption (`enc:v1:...`), decrypted only in Rust backend memory (`zeroize`-wiped after use), and never exposed to the frontend, logs, or exported reports.

### AI Analysis & Hybrid Prioritization

#### Gemini API Integration & Token Optimization

- **Default Model:** `gemini-helium` (`medium` thinking mode — compatible with the free API tier).
- **Configurable Models:** Model and thinking level can be customized in settings (`gemini-3.5-flash-lite`, `gemini-4-neon` on paid plans, etc.).
- **Structured JSON Output:** API responses are strictly enforced via a JSON schema.
- **Multi-Layer Token Optimization (Tight Quota Protection):**
  - **Zero-Token Local Pre-Classification:** Unambiguous known caches/build artifacts (`node_modules`, `target`, `.gradle`, shader cache, `Temp`, etc.) are scored locally without spending AI tokens, saving Gemini quota for ambiguous items.
  - **Compact Payloads & Prefix Aliases:** Minified tabular rows (`id|type|path|mb|age|files|ext`) with short path aliases (`~`, `%L`, `%R`) cut input token usage by ~45–65%.
  - **Tight Output & Thinking Budgets:** Capped `maxOutputTokens`, concise rationale/check-tip limits, and lighter thinking levels for bulk Phase 2 runs.
  - **Caching & Adaptive Pacing:** Unchanged items are served from local cache; adaptive 25–35 item batching + proactive pacing prevent `HTTP 429` bursts, backed by retry + backoff and an automatic **local fallback scorer**.

#### Hybrid Priority Formula (0–100)

AI outputs semantic attributes only:
- `risk_level`: `SAFE` (`GÜVENLİ`) | `REVIEW` (`İNCELE`) | `DO NOT TOUCH` (`DOKUNMA`)
- `importance_score`: `1–10`
- `category`: Item category (Cache, Build Artifact, Installer, Media, Archive, etc.)
- Short rationale and a pre-cleanup verification tip

The final **Deletion Priority (0–100)** is calculated deterministically inside the app:
- **Low importance + large size ($\log_{10}$) + older file age + `SAFE` multiplier** rises to the top.
- Items marked **`DO NOT TOUCH`** are always pushed to the very bottom regardless of size.

### Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **App Framework** | Tauri v2 | Single-package native desktop app for Windows, Linux & macOS (`.dmg`) |
| **Backend** | Rust, `jwalk`, `rayon`, `sysinfo`, `sha2` | Parallel scanning, disk discovery, in-RAM folding, SHA-256 deduplication |
| **Security & Secrets** | `dotenvy`, `aes-gcm`, `argon2`, `zeroize` | Encrypted `.env` secret management & Hard-Block firewall (zero OpenSSL) |
| **Network / AI Client** | `reqwest` (`rustls-tls`), Gemini REST API | OpenSSL-free Structured JSON Output AI analysis & token optimizer |
| **Frontend** | React, TypeScript | Live scan tracking (Tauri events), dark dashboard, charts, filters |
| **Export Engine** | Built-in Rust Report Generator | Detailed `.md` and zero-dependency offline `.html` reports |

### Outputs & Reporting

- **Interactive Dashboard:** **Phase 1**, **Phase 2**, and **Duplicates** tabs, disk/category/risk charts, multi-facet filtering, instant search, **Copy Path**, and **Reveal in Folder**.
- **Markdown (`.md`) Export:** Clean structured report for notes, archiving, or sharing.
- **Offline HTML (`.html`) Export:** Self-contained single-file dark-mode report with built-in filtering and zero external CDN/script dependencies.

### Roadmap

The project is currently in its architectural design and v1.0 preparation stage. See **[ROADMAP.md](./ROADMAP.md)** for full technical specifications and milestones.

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 0** | Tauri v2 + Rust + React/TS scaffold & read-only capabilities | Planned |
| **Phase 1** | Centralized Hard-Block shield & `sysinfo` disk discovery | Planned |
| **Phase 2** | `jwalk` + `rayon` parallel scanner, RAM tree, cancel & live events | Planned |
| **Phase 3** | Bottom-up folder folding, Phase 1/2 queues, 2-stage SHA-256 duplicates | Planned |
| **Phase 4** | Path masking, Gemini API (`rustls-tls`), retry/backoff, fallback & hybrid scoring | Planned |
| **Phase 5** | Dark dashboard, charts, filters & settings UI | Planned |
| **Phase 6** | `.md` / offline `.html` export, benchmarks & Windows/Linux packaging | Planned |
| **v2.0** | Trash & reversible Quarantine modes behind Hard-Block | Future Release |

### Development Prerequisites

- **Rust** (stable toolchain, `cargo`)
- **Node.js** (LTS) and package manager (`npm` / `pnpm`)
- **Tauri v2 system dependencies:**
  - **Linux:** WebKitGTK and standard build tools (`build-essential`, `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, etc.)
  - **Windows:** Visual Studio C++ Build Tools and WebView2 (pre-installed on Windows 10/11)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`) *(Note: macOS `.dmg` builds are produced via CI and not yet tested on physical hardware)*
- **Gemini API Key (Encrypted `.env`):** Stored encrypted in `.env` (see `.env.example`; optional — works offline via the local fallback scorer)

### Code Signing & Privacy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/). See [SECURITY.md](./SECURITY.md) and [PRIVACY.md](./PRIVACY.md) for details.

### License

Licensed under the **MIT License**. See [LICENSE](./LICENSE) for details.

[↑ Back to top](#top) · [Türkçe](#tr) · [Deutsch](#de)

---

<a id="tr"></a>

## Türkçe

**Yüz binlerce dosyayı saniyeler içinde tarayan, gizlilik odaklı, çapraz platform disk analiz ve kopya bulma aracı.**

### DiskRadar AI Nedir?

Klasik disk analiz araçları size yalnızca hangi klasörün kaç GB yer kapladığını gösterir; neyin güvenle silinebileceğine, neyin kritik olduğuna karar vermeyi size bırakır. **DiskRadar AI**, çok çekirdekli Rust tarama motoruyla milyonlarca dosyayı diski kirletmeden RAM üzerinde analiz eder, akıllı **4 aşamalı huni** ile özetler ve **Gemini API** destekli **hibrit önceliklendirme** motoruyla en yüksek alan kazancını en düşük riskle önünüze getirir.

> **Güvenlik ve Silme Politikası:** Tarama ve analiz işlemleri diskinizde asla otomatik değişiklik yapmaz. Kullanıcının isteğe bağlı olarak başlattığı **kalıcı silme** (`src-tauri/src/security/delete.rs`) işlemi; merkezi **Hard-Block kalkanı**, ilk açılış sorumluluk reddi onayı, öğe bazlı onay penceresi ve gerektiğinde otomatik işletim sistemi yönetici yetkisi (Linux `pkexec`, Windows UAC, macOS `osascript`) arkasında çalışır.

### Temel Özellikler

- **Tek Paket, Çapraz Platform:** Tauri v2 (Rust + React/TypeScript) ile Windows, Linux ve macOS (`.dmg`) için harici kütüphane kurulumu gerektirmeden derlenir (`rustls-tls` sayesinde OpenSSL bağımlılığı yoktur).

> **macOS Desteği Notu:** Apple Silicon ve Intel uyumlu Universal macOS `.dmg` paketleri GitHub Actions üzerinden otomatik olarak derlenmektedir; ancak **macOS cihazımız bulunmadığı için fiziksel bir Mac üzerinde test edilmemiştir**. macOS kullanıcılarının geri bildirim ve hata bildirimleri memnuniyetle karşılanır.
- **Milyonlarca Dosya İçin 4 Aşamalı Huni:** Paralel metadata taraması ve aşağıdan yukarıya (bottom-up) klasör katlama sayesinde devasa diskler AI bağlamına zahmetsizce sığar.
- **İki Fazlı Akıllı Analiz:**
  - **Faz 1 (Büyükler):** Büyük tekil dosyalar ve katlanmış büyük klasörler ilk turda hemen ekrana gelir.
  - **Faz 2 (Derin Temizlik):** Unutulmuş küçük/orta dosyalar, şüpheli kurulum/arşiv/log artıkları ve hardlink'leri (`dev`/`ino`) ayıran iki aşamalı **SHA-256** ile doğrulanmış birebir kopya dosyalar.
- **Tasarım Gereği Gizlilik ve Şifreli `.env`:** Dosya içerikleri asla AI'a gönderilmez; yalnızca kullanıcı adı maskelenmiş (`/home/USER/...`, `C:\Users\USER\...`) yol ve istatistik özetleri gider. API anahtarları ve hassas bilgiler `.gitignore` korumalı `.env` dosyasında **AES-256-GCM şifreli** tutulur ve yalnızca Rust backend belleğinde çözülür.
- **Hibrit Önceliklendirme (0–100):** AI yalnızca anlamsal değerlendirme (`GÜVENLİ` / `İNCELE` / `DOKUNMA`, önem puanı, kategori, Türkçe gerekçe ve kontrol ipucu) üretir; nihai sıralamayı uygulama içi deterministik formül hesaplar.
- **Agresif Token Optimizasyonu & Kota Dayanıklılığı:** Sıkı Gemini ücretsiz plan kotaları için kesin bilinen önbelleklerde sıfır-token yerel ön eleme, yol kısaltmalı kompakt tabular payload, çıktı uzunluğu sınırı, önbellekleme, 25–35'li paketleme, `HTTP 429` retry + backoff ve yerel yedek puanlama motoru.
- **İnteraktif Dashboard & Tek Tıkla Raporlama:** Canlı tarama takibi, karanlık tema, grafikler, gelişmiş filtreler ve harici bağımlılığı olmayan **Markdown (`.md`)** ile çevrimdışı **HTML (`.html`)** dışa aktarma.

### Nasıl Çalışır? (4 Aşamalı Huni)

```mermaid
flowchart LR
    A["1. Disk Seçimi (sysinfo)"] --> B["2. Paralel Tarama (jwalk + rayon)"]
    B --> C["3. Bottom-Up Klasör Katlama"]
    C --> D["4A. Faz 1: Büyükler"]
    C --> E["4B. Faz 2: Küçükler, Artıklar ve SHA-256 Kopyalar"]
    D --> F["Maskeleme + Gemini AI / Yerel Yedek"]
    E --> F
    F --> G["Hibrit Öncelik Skoru (0-100)"]
    G --> H["Dashboard + MD / HTML Rapor"]
```

1. **Disk Seçimi:** Sistemdeki gerçek disk bölümleri (sanal dosya sistemleri hariç) kapasite ve doluluk oranıyla listelenir; kullanıcı hedef diski veya klasörü seçer.
2. **Hızlı Paralel Tarama:** Symlink takibi kapalı ve başka diske taşma engelli (`st_dev`) şekilde yalnızca metadata (yol, boyut, son değişiklik tarihi, uzantı) RAM üzerinde toplanır. Tarama istenildiği anda anında iptal edilebilir.
3. **Klasör Katlama (Bottom-Up Folding):**
   - Ağaçta aşağıdan yukarıya her klasörün toplam boyutu, dosya sayısı ve uzantı özeti hesaplanır.
   - Bilinen önbellek, derleme ve artık klasörleri (`node_modules`, `.cache`, shader cache, `.gradle`, `target`, `dist`, `CrashDumps`, `Temp` vb.) ile binlerce küçük dosyadan oluşan homojen kümeler **tek bir özet satıra** katlanır.
   - Ana kişisel klasörler (`Desktop`, `Documents`, `Downloads`, `Projects`, `AppData`, `.config` vb.) asla tek parça katlanmaz; içlerine inilir.
4. **İki Fazlı Kuyruk (Büyükler Önce, Küçükler Sonra):**
   - **Faz 1:** Eşik üstü tekil büyük dosyalar ve katlanmış büyük klasörler ilk turda AI'a gönderilip anında ekrana basılır.
   - **Faz 2:** Kullanıcı istediğinde devreye girer; uzun süredir dokunulmamış küçük/orta dosyaları, şüpheli kurulum/arşiv/log artıklarını ve **aynı boyut → kısmi SHA-256 → tam SHA-256** aşamalarıyla doğrulanan birebir kopyaları çıkarır.

### Güvenlik ve Gizlilik Mimarisi

#### Silme ve Güvenlik Modeli

- **Müdahalesiz Tarama:** Tarama, klasör katlama ve kopya tespiti diskinizde hiçbir dosyayı otomatik silmez veya değiştirmez.
- **Korumalı Kalıcı Silme (`security/delete.rs`):** Kullanıcı ilk açılış sorumluluk reddini onayladıktan sonra seçtiği öğeleri onay penceresinden geçerek kalıcı olarak silebilir. Her yol işlem öncesi merkezi **Hard-Block kalkanından** ve kanonik yol doğrulamasından geçer; erişim izni gerekirse işletim sistemi yetki penceresi (`pkexec` / UAC / `osascript`) otomatik açılır.

#### Hard-Block Kalkanı

Kritik sistem yolları daha tarama ve analiz aşamasında merkezi bir güvenlik katmanıyla dışarıda bırakılır:

| Platform | Korunan Kritik Yol Örnekleri |
| :--- | :--- |
| **Linux** | `/proc`, `/sys`, `/dev`, `/usr`, `/boot`, `/bin`, `/sbin`, `/lib`, `/etc`, `/run` |
| **Windows** | `Windows`, `Program Files`, `Program Files (x86)`, `System Volume Information`, `$Recycle.Bin`, `Recovery` |
| **macOS** | `/System`, `/Library`, `/Applications`, `/private/var/vm`, `/private/etc`, `/private/var/db`, `/cores` |

#### Gizlilik, Veri Maskeleme ve Şifreli `.env`

- Dosya içerikleri **asla** AI'a gönderilmez (taramada sadece metadata okunur; Faz 2 kopya doğrulamasında SHA-256 yalnızca yerel RAM akışında hesaplanır).
- AI'a gönderilen yollar göndermeden önce otomatik anonimleştirilir:
  - `/home/kullanici_adi/Downloads/setup.iso` → `/home/USER/Downloads/setup.iso`
  - `/Users/kullanici_adi/Downloads/setup.dmg` → `/Users/USER/Downloads/setup.dmg`
  - `C:\Users\kullanici_adi\AppData\Local\Temp` → `C:\Users\USER\AppData\Local\Temp`
- **Şifreli `.env` Yönetimi:** API anahtarları (`GEMINI_API_KEY`) ve hassas yapılandırmalar `.gitignore` korumalı `.env` dosyasında **AES-256-GCM** ile şifrelenmiş (`enc:v1:...`) olarak tutulur; yalnızca Rust backend belleğinde çözülüp kullanım sonrası `zeroize` ile temizlenir, frontend'e, loglara veya raporlara asla sızdırılmaz.

### AI Analizi ve Hibrit Önceliklendirme

#### Gemini API Entegrasyonu ve Token Optimizasyonu

- **Varsayılan Model:** `gemini-helium` (`medium` thinking modu — ücretsiz API planıyla uyumlu).
- **Esnek Model Seçimi:** Ayarlardan model ve thinking seviyesi değiştirilebilir (`gemini-3.5-flash-lite`, ücretli planda `gemini-4-neon` vb.).
- **Structured JSON Output:** Yanıtlar kesin JSON şemasıyla alınır; beklenmeyen biçimler elenir.
- **Çok Katmanlı Token Optimizasyonu (Sıkı Kota Koruması):**
  - **Sıfır-Token Yerel Ön Eleme:** Kesin bilinen önbellek ve derleme artıkları (`node_modules`, `target`, `.gradle`, shader cache, `Temp` vb.) AI token'ı harcanmadan yerel puanlanır; Gemini kotası yalnızca belirsiz öğelere saklanır.
  - **Kompakt Payload & Yol Kısaltmaları:** Sıkıştırılmış satır biçimi (`id|tür|yol|MB|yaş|dosya|uzantı`) ve ön ek kısaltmaları (`~`, `%L`, `%R`) ile girdi token tüketimi ~%45–65 azaltılır.
  - **Sıkı Çıktı & Thinking Bütçesi:** `maxOutputTokens` tavanı, kısa gerekçe/ipucu sınırı ve toplu Faz 2 taramalarında daha hafif thinking seviyesi.
  - **Önbellek & Akıllı Hız Dengeleme:** Değişmeyen öğeler yerel önbellekten gelir; 25–35'li paketleme, proaktif RPM/TPM dengeleme, `HTTP 429` retry + backoff ve **yerel yedek puanlama** ile kesintisiz çalışma sağlanır.

#### Hibrit Öncelik Formülü (0–100)

AI her öğe için yalnızca anlamsal alanları üretir:
- `risk_level`: `GÜVENLİ` | `İNCELE` | `DOKUNMA`
- `importance_score`: `1–10`
- `category`: Öğe kategorisi (Önbellek, Derleme Artığı, Kurulum Dosyası, Medya, Arşiv vb.)
- Kısa Türkçe gerekçe ve silmeden önce kontrol ipucu

Nihai **Silme Önceliği (0–100)** uygulamanın kendisinde deterministik olarak hesaplanır:
- **Düşük önem + büyük boyut ($\log_{10}$) + eski dosya yaşı + `GÜVENLİ` katsayısı** en tepeye çıkar.
- **`DOKUNMA`** olarak işaretlenen öğeler ne kadar büyük olursa olsun **her zaman en alta itilir**.

### Altyapı (Tech Stack)

| Katman | Teknolojiler | Sorumluluk |
| :--- | :--- | :--- |
| **Uygulama Çatısı** | Tauri v2 | Windows, Linux ve macOS (`.dmg`) için tek paket / yerel masaüstü uygulaması |
| **Backend** | Rust, `jwalk`, `rayon`, `sysinfo`, `sha2` | Paralel disk tarama, disk keşfi, RAM ağaç/katlama, SHA-256 kopya tespiti |
| **Güvenlik & Gizli Bilgi** | `dotenvy`, `aes-gcm`, `argon2`, `zeroize` | Şifreli `.env` anahtar yönetimi ve Hard-Block güvenlik duvarı (OpenSSL'siz) |
| **Ağ / AI İstemcisi** | `reqwest` (`rustls-tls`), Gemini REST API | OpenSSL bağımlılığı olmadan Structured JSON Output ile AI analizi ve token optimizasyonu |
| **Frontend** | React, TypeScript | Canlı tarama takibi (Tauri events), karanlık tema dashboard, grafikler, filtreler |
| **Dışa Aktarma** | Yerleşik Rust Rapor Üreteci | Detaylı `.md` ve sıfır bağımlılıklı çevrimdışı `.html` raporları |

### Çıktılar ve Raporlama

- **İnteraktif Dashboard:** **Faz 1**, **Faz 2** ve **Kopyalar** sekmeleri, kategori/risk grafikleri, çoklu filtreleme, arama, **Yolu Kopyala** ve **Klasörde Göster** aksiyonları.
- **Markdown (`.md`) Dışa Aktarma:** Not alma, arşivleme veya paylaşım için yapılandırılmış rapor.
- **Çevrimdışı HTML (`.html`) Dışa Aktarma:** Harici CDN/script gerektirmeden herhangi bir tarayıcıda çevrimdışı açılabilen, karanlık temalı ve filtrelenebilir tek dosya rapor.

### Yol Haritası

Proje şu anda mimari tasarım ve v1.0 geliştirme hazırlığı aşamasındadır. Tüm fazlar, teknik tasarım detayları ve doğrulama kriterleri için **[ROADMAP.md](./ROADMAP.md)** dosyasını inceleyebilirsiniz.

| Aşama | Kapsam | Durum |
| :--- | :--- | :--- |
| **Faz 0** | Tauri v2 + Rust + React/TS iskeleti ve salt okunur izin profili | Planlandı |
| **Faz 1** | Merkezi Hard-Block güvenlik kalkanı ve `sysinfo` disk keşfi | Planlandı |
| **Faz 2** | `jwalk` + `rayon` paralel tarayıcı, RAM ağacı, iptal ve canlı event'ler | Planlandı |
| **Faz 3** | Bottom-up klasör katlama, Faz 1/Faz 2 kuyrukları, 2 aşamalı SHA-256 kopya bulucu | Planlandı |
| **Faz 4** | Yol maskeleme, Gemini API (`rustls-tls`), retry/backoff, yerel yedek ve hibrit skor | Planlandı |
| **Faz 5** | Karanlık tema dashboard, grafikler, filtreler ve ayarlar | Planlandı |
| **Faz 6** | `.md` / çevrimdışı `.html` export, performans testleri ve Windows/Linux paketleme | Planlandı |
| **v2.0** | Hard-Block arkasında Çöp Kutusu ve geri alınabilir Karantina modları | Gelecek Sürüm |

### Geliştirme Ortamı Gereksinimleri

- **Rust** (stable toolchain, `cargo`)
- **Node.js** (LTS) ve paket yöneticisi (`npm` / `pnpm`)
- **Tauri v2 sistem önkoşulları:**
  - **Linux:** WebKitGTK ve temel derleme araçları (`build-essential`, `libwebkit2gtk-4.1-dev`, `libgtk-3-dev` vb.)
  - **Windows:** Visual Studio C++ Build Tools ve WebView2 (Windows 10/11'de yerleşik)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`) *(Not: macOS `.dmg` paketleri CI üzerinden derlenir, fiziksel Mac cihazda test edilmemiştir)*
- **Gemini API Anahtarı (Şifreli `.env`):** `.env` dosyasında şifreli tutulur (bkz. `.env.example`; isteğe bağlı — anahtar olmadan da yerel yedek puanlama ile çevrimdışı analiz yapılabilir)

### Kod İmzalama ve Gizlilik

Ücretsiz kod imzalama [SignPath.io](https://signpath.io/), sertifika ise [SignPath Foundation](https://signpath.org/) tarafından sağlanmaktadır. Ayrıntılar için [SECURITY.md](./SECURITY.md) ve [PRIVACY.md](./PRIVACY.md) dosyalarına bakın.

### Lisans

Bu proje **MIT Lisansı** altında lisanslanmıştır. Ayrıntılar için [LICENSE](./LICENSE) dosyasına bakın.

[↑ Başa dön](#top) · [English](#en) · [Deutsch](#de)

---

<a id="de"></a>

## Deutsch

**Ein datenschutzorientierter, plattformübergreifender Festplattenanalyse- und Duplikat-Assistent, der Hunderttausende Dateien in Sekunden scannt.**

### Was ist DiskRadar AI?

Klassische Speicheranalyse-Tools zeigen lediglich an, welche Ordner wie viele Gigabyte belegen – die Entscheidung, was sicher entfernt werden kann und was kritisch ist, bleibt Ihnen überlassen. **DiskRadar AI** scannt Millionen von Dateien mit einer mehrkernfähigen Rust-Engine direkt im Arbeitsspeicher ohne temporäre Dateien auf der Festplatte, verdichtet sie über einen intelligenten **4-stufigen Trichter** und kombiniert **Gemini-API**-Bewertungen mit einer deterministischen **hybriden Priorisierungsformel**, damit die sichersten und wirkungsvollsten Bereinigungspotenziale ganz oben erscheinen.

> **Sicherheits- & Löschrichtlinie:** Scan und Analyse nehmen niemals automatisch Änderungen an Ihrer Festplatte vor. Das optionale, vom Nutzer ausgelöste **dauerhafte Löschen** (`src-tauri/src/security/delete.rs`) ist durch den zentralen **Hard-Block-Schutz**, einen Haftungsausschluss beim ersten Start, einen Bestätigungsdialog pro Element sowie automatische Admin-Rechteanforderung (`pkexec` unter Linux, UAC unter Windows, `osascript` unter macOS) abgesichert.

### Hauptfunktionen

- **Einzelpaket, plattformübergreifend:** Mit Tauri v2 (Rust + React/TypeScript) als eigenständiges Paket/Programm für Windows, Linux und macOS (`.dmg`) kompiliert – ohne externe Laufzeitbibliotheken (keine OpenSSL-Abhängigkeit dank `rustls-tls`).

> **Hinweis zu macOS:** Universelle macOS-`.dmg`-Pakete (Apple Silicon & Intel) werden automatisch über GitHub Actions erstellt, wurden jedoch **noch nicht auf einem physischen Mac getestet** (kein macOS-Gerät vorhanden). Rückmeldungen und Fehlerberichte von macOS-Nutzern sind jederzeit willkommen!
- **4-stufiger Trichter für Millionen Dateien:** Paralleles Metadaten-Scanning und Bottom-Up-Ordnerfaltung reduzieren riesige Laufwerke auf kompakte, KI-taugliche Zusammenfassungen.
- **Zweistufige intelligente Analyse:**
  - **Phase 1 (Große Einträge):** Große Einzeldateien und gefaltete Großordner werden im ersten Durchgang analysiert und sofort angezeigt.
  - **Phase 2 (Tiefenanalyse):** Lange ungenutzte kleine/mittlere Dateien, verdächtige Installations-, Archiv- und Log-Reste sowie über hardlink-bewusstes (`dev`/`ino`) zweistufiges **SHA-256**-Hashing verifizierte exakte Duplikate.
- **Privacy by Design & Verschlüsselte `.env`:** Dateiinhalte werden niemals an die KI gesendet – nur benutzernamen-maskierte Pfade (`/home/USER/...`, `C:\Users\USER\...`) und Metadaten-Statistiken verlassen das Gerät. API-Schlüssel und sensible Einstellungen werden **verschlüsselt (`AES-256-GCM`)** in einer durch `.gitignore` geschützten `.env`-Datei gespeichert und ausschließlich im Rust-Backend-Speicher entschlüsselt.
- **Hybride Priorisierung (0–100):** Die KI liefert ausschließlich semantische Einschätzungen (Risikostufe, Wichtigkeitswert, Kategorie, kurze Begründung und Prüftipp); die endgültige Löschpriorität (0–100) berechnet die App deterministisch selbst.
- **Aggressives Token-Sparen & Kontingentschutz:** Speziell für strenge Gemini-Gratis-Kontingente konzipiert – mit Zero-Token-Lokalvorfilterung eindeutiger Caches, kompakten Tabellen-Payloads inkl. Pfad-Aliasen, Ausgabelängen-Limits, Ergebnis-Caching, 25–35er-Batches mit `HTTP 429`-Retry/Backoff und lokalem Offline-Fallback.
- **Interaktives Dashboard & Ein-Klick-Export:** Live-Scan-Fortschritt, dunkles Dashboard, Diagramme, Filter sowie Export als **Markdown (`.md`)** und abhängigkeitsfreies Offline-**HTML (`.html`)**.

### Funktionsweise (4-stufiger Trichter)

```mermaid
flowchart LR
    A["1. Laufwerksauswahl (sysinfo)"] --> B["2. Paralleler Scan (jwalk + rayon)"]
    B --> C["3. Bottom-Up-Ordnerfaltung"]
    C --> D["4A. Phase 1: Große Einträge"]
    C --> E["4B. Phase 2: Kleine Reste und SHA-256-Duplikate"]
    D --> F["Pfadmaskierung + Gemini KI / Lokaler Fallback"]
    E --> F
    F --> G["Hybrider Prioritätswert (0-100)"]
    G --> H["Dashboard + MD / HTML Export"]
```

1. **Laufwerksauswahl:** Listet echte Partitionen (ohne virtuelle Dateisysteme) samt Kapazität und Belegungsgrad auf; der Nutzer wählt ein Ziellaufwerk oder einen Ordner.
2. **Schneller paralleler Scan:** Erfasst ausschließlich Metadaten (Pfad, Größe, letztes Änderungsdatum, Dateiendung) im RAM – ohne Symlink-Verfolgung und ohne Wechsel auf andere Dateisysteme (`st_dev`). Jederzeit sofort abbrechbar.
3. **Bottom-Up-Ordnerfaltung (Folder Folding):**
   - Berechnet von unten nach oben für jeden Ordner die Gesamtgröße, Dateianzahl und Erweiterungsübersicht.
   - Bekannte Cache-, Build- und Artefaktordner (`node_modules`, `.cache`, Shader-Cache, `.gradle`, `target`, `dist`, `CrashDumps`, `Temp` usw.) sowie homogene Gruppen aus tausenden Kleindateien werden zu **einer einzigen Zusammenfassungszeile** gefaltet.
   - Zentrale persönliche Ordner (`Desktop`, `Documents`, `Downloads`, `Projects`, `AppData`, `.config` usw.) werden niemals als Ganzes zusammengefaltet, sondern stets im Detail durchsucht.
4. **Zweistufige Warteschlange (Großes zuerst, Kleines danach):**
   - **Phase 1:** Große Einzeldateien und gefaltete Großordner oberhalb des Schwellenwerts werden zuerst an die KI gesendet und sofort im Dashboard angezeigt.
   - **Phase 2:** Startet auf Wunsch des Nutzers und ermittelt lange unberührte kleine/mittlere Dateien, verdächtige Installer-/Archiv-/Log-Reste sowie über **gleiche Größe → partielles SHA-256 → vollständiges SHA-256** verifizierte exakte Duplikate.

### Sicherheits- und Datenschutzarchitektur

#### Lösch- & Sicherheitsmodell

- **Nicht-destruktiver Scan:** Scannen, Ordnerfaltung und Duplikaterkennung verändern oder löschen niemals automatisch Dateien.
- **Geschütztes dauerhaftes Löschen (`security/delete.rs`):** Nutzer können ausgewählte Elemente nach Annahme des Haftungsausschlusses und Bestätigung im Dialog dauerhaft entfernen. Jeder Pfad wird vorab durch den zentralen **Hard-Block-Schutz** geprüft und kanonisiert; bei Bedarf erfolgt automatisch eine Admin-Rechteanforderung (`pkexec` / UAC / `osascript`).

#### Hard-Block-Schutzschild

Kritische Systempfade werden durch eine zentrale Sicherheitslogik bereits während Scan und Analyse ausgeschlossen:

| Plattform | Beispiele geschützter Systempfade |
| :--- | :--- |
| **Linux** | `/proc`, `/sys`, `/dev`, `/usr`, `/boot`, `/bin`, `/sbin`, `/lib`, `/etc`, `/run` |
| **Windows** | `Windows`, `Program Files`, `Program Files (x86)`, `System Volume Information`, `$Recycle.Bin`, `Recovery` |
| **macOS** | `/System`, `/Library`, `/Applications`, `/private/var/vm`, `/private/etc`, `/private/var/db`, `/cores` |

#### Datenschutz, Pfadmaskierung & Verschlüsselte `.env`

- Dateiinhalte werden **niemals** an die KI übertragen (beim Scan werden nur Metadaten gelesen; die SHA-256-Prüfung in Phase 2 erfolgt ausschließlich lokal im RAM-Stream).
- Benutzernamen werden vor dem Versand automatisch maskiert:
  - `/home/benutzername/Downloads/setup.iso` → `/home/USER/Downloads/setup.iso`
  - `/Users/benutzername/Downloads/setup.dmg` → `/Users/USER/Downloads/setup.dmg`
  - `C:\Users\benutzername\AppData\Local\Temp` → `C:\Users\USER\AppData\Local\Temp`
- **Verschlüsselte `.env`-Verwaltung:** API-Schlüssel (`GEMINI_API_KEY`) und sensible Werte liegen ausschließlich **AES-256-GCM-verschlüsselt** (`enc:v1:...`) in einer `.gitignore`-geschützten `.env`-Datei, werden nur im Rust-Backend entschlüsselt (nach Gebrauch per `zeroize` aus dem RAM gelöscht) und gelangen nie ins Frontend, in Logs oder Exporte.

### KI-Analyse & Hybride Priorisierung

#### Gemini-API-Integration & Token-Optimierung

- **Standardmodell:** `gemini-helium` (`medium` Thinking-Modus – kompatibel mit dem kostenlosen API-Tarif).
- **Konfigurierbare Modelle:** Modell und Thinking-Stufe lassen sich in den Einstellungen anpassen (`gemini-3.5-flash-lite`, `gemini-4-neon` im kostenpflichtigen Tarif usw.).
- **Structured JSON Output:** Antworten werden strikt über ein festes JSON-Schema erzwungen.
- **Mehrstufige Token-Optimierung (Strenger Kontingentschutz):**
  - **Zero-Token-Lokalvorfilterung:** Eindeutig bekannte Cache- und Build-Ordner (`node_modules`, `target`, `.gradle`, Shader-Cache, `Temp` usw.) werden ohne KI-Token lokal bewertet; das Gemini-Kontingent bleibt für unklare Einträge reserviert.
  - **Kompakte Payloads & Pfad-Aliase:** Minimierte Tabellenzeilen (`id|Typ|Pfad|MB|Alter|Dateien|Ext`) mit kurzen Präfix-Aliasen (`~`, `%L`, `%R`) reduzieren Eingabe-Tokens um ca. 45–65 %.
  - **Knappe Ausgabe- & Thinking-Budgets:** Begrenzte `maxOutputTokens`, kurze Begründungs-/Tipp-Limits und leichtere Thinking-Stufen für umfangreiche Phase-2-Läufe.
  - **Caching & Adaptives Pacing:** Unveränderte Einträge kommen aus dem lokalen Cache; 25–35er-Batches mit proaktivem Pacing, `HTTP 429`-Retry/Backoff und automatischem **lokalem Fallback-Scorer**.

#### Hybride Priorisierungsformel (0–100)

Die KI liefert nur semantische Merkmale:
- `risk_level`: `SICHER` (`GÜVENLİ`) | `PRÜFEN` (`İNCELE`) | `NICHT ANFASSEN` (`DOKUNMA`)
- `importance_score`: `1–10`
- `category`: Kategorie (Cache, Build-Artefakt, Installer, Medien, Archiv usw.)
- Kurze Begründung und Prüftipp vor dem Entfernen

Die endgültige **Löschpriorität (0–100)** berechnet die Anwendung deterministisch selbst:
- **Geringe Wichtigkeit + große Dateigröße ($\log_{10}$) + hohes Dateialter + `SICHER`-Faktor** landet ganz oben.
- Mit **`NICHT ANFASSEN`** markierte Einträge werden unabhängig von ihrer Größe **immer ganz nach unten** gedrückt.

### Technologie-Stack

| Ebene | Technologien | Aufgabe |
| :--- | :--- | :--- |
| **App-Framework** | Tauri v2 | Eigenständige Desktop-App als Einzelpaket für Windows, Linux & macOS (`.dmg`) |
| **Backend** | Rust, `jwalk`, `rayon`, `sysinfo`, `sha2` | Paralleles Scannen, Laufwerkserkennung, RAM-Faltung, SHA-256-Duplikatprüfung |
| **Sicherheit & Secrets** | `dotenvy`, `aes-gcm`, `argon2`, `zeroize` | Verschlüsselte `.env`-Schlüsselverwaltung & Hard-Block-Schutz (ohne OpenSSL) |
| **Netzwerk / KI-Client** | `reqwest` (`rustls-tls`), Gemini REST API | OpenSSL-freie KI-Analyse mit Structured JSON Output & Token-Optimierung |
| **Frontend** | React, TypeScript | Live-Scan-Tracking (Tauri-Events), dunkles Dashboard, Diagramme, Filter |
| **Export-Engine** | Integrierter Rust-Reportgenerator | Detaillierte `.md`- und abhängigkeitsfreie Offline-`.html`-Berichte |

### Ausgaben & Berichte

- **Interaktives Dashboard:** Tabs für **Phase 1**, **Phase 2** und **Duplikate**, Kategorie-/Risikodiagramme, Filter, Sofortsuche, **Pfad kopieren** und **Im Ordner anzeigen**.
- **Markdown-Export (`.md`):** Strukturierter Bericht zum Archivieren oder Teilen.
- **Offline-HTML-Export (`.html`):** Eigenständige Einzeldatei im dunklen Design mit integrierter Filterfunktion und ohne externe CDN-/Skriptabhängigkeiten.

### Roadmap

Das Projekt befindet sich derzeit in der Architektur- und v1.0-Vorbereitungsphase. Alle Meilensteine und technischen Details finden sich in **[ROADMAP.md](./ROADMAP.md)**.

| Phase | Umfang | Status |
| :--- | :--- | :--- |
| **Phase 0** | Tauri v2 + Rust + React/TS Grundgerüst & schreibgeschützte Berechtigungen | Geplant |
| **Phase 1** | Zentraler Hard-Block-Schutz & `sysinfo`-Laufwerkserkennung | Geplant |
| **Phase 2** | Paralleler Scanner (`jwalk` + `rayon`), RAM-Baum, Abbruch & Live-Events | Geplant |
| **Phase 3** | Bottom-Up-Ordnerfaltung, Phase-1/2-Warteschlangen, zweistufige SHA-256-Duplikate | Geplant |
| **Phase 4** | Pfadmaskierung, Gemini API (`rustls-tls`), Retry/Backoff, Fallback & Hybrid-Score | Geplant |
| **Phase 5** | Dunkles Dashboard, Diagramme, Filter & Einstellungen | Geplant |
| **Phase 6** | `.md`- / Offline-`.html`-Export, Benchmarks & Windows-/Linux-Paketierung | Geplant |
| **v2.0** | Papierkorb- und Quarantäne-Modi hinter der Hard-Block-Barriere | Zukünftige Version |

### Entwicklungsvoraussetzungen

- **Rust** (Stable Toolchain, `cargo`)
- **Node.js** (LTS) und Paketmanager (`npm` / `pnpm`)
- **Tauri-v2-Systemvoraussetzungen:**
  - **Linux:** WebKitGTK und grundlegende Build-Tools (`build-essential`, `libwebkit2gtk-4.1-dev`, `libgtk-3-dev` usw.)
  - **Windows:** Visual Studio C++ Build Tools und WebView2 (unter Windows 10/11 vorinstalliert)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`) *(Hinweis: macOS-`.dmg`-Pakete werden per CI erstellt und sind noch nicht auf physischer Hardware getestet)*
- **Gemini-API-Schlüssel (Verschlüsselte `.env`):** Verschlüsselt in `.env` hinterlegt (siehe `.env.example`; optional – funktioniert über die lokale Ausweichbewertung auch offline)

### Code-Signierung & Datenschutz

Kostenlose Code-Signierung bereitgestellt von [SignPath.io](https://signpath.io/), Zertifikat von der [SignPath Foundation](https://signpath.org/). Details siehe [SECURITY.md](./SECURITY.md) und [PRIVACY.md](./PRIVACY.md).

### Lizenz

Dieses Projekt steht unter der **MIT-Lizenz**. Details siehe [LICENSE](./LICENSE).

[↑ Nach oben](#top) · [English](#en) · [Türkçe](#tr)

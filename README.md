# DiskRadar AI

**Milyonlarca dosyayı saniyeler içinde tarayan, gizlilik odaklı, salt okunur ve yapay zeka destekli disk analiz asistanı.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Stack: Tauri v2](https://img.shields.io/badge/Framework-Tauri%20v2-24C8D8.svg)](https://v2.tauri.app/)
[![Backend: Rust](https://img.shields.io/badge/Backend-Rust-orange.svg)](https://www.rust-lang.org/)
[![Frontend: React + TS](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB.svg)](https://react.dev/)
[![Platform: Windows & Linux](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux-lightgrey.svg)](#altyapı-tech-stack)
[![Durum: v1 Mimari & Yol Haritası](https://img.shields.io/badge/Durum-v1%20Geli%C5%9Ftirme%20Haz%C4%B1rl%C4%B1%C4%9F%C4%B1-yellow.svg)](./ROADMAP.md)

---

## DiskRadar AI Nedir?

Klasik disk analiz araçları size yalnızca hangi klasörün kaç GB yer kapladığını gösterir; neyin güvenle silinebileceğine, neyin kritik olduğuna karar vermeyi size bırakır. **DiskRadar AI**, çok çekirdekli Rust tarama motoruyla milyonlarca dosyayı diski kirletmeden RAM üzerinde analiz eder, akıllı **4 aşamalı huni** ile özetler ve **Gemini API** destekli **hibrit önceliklendirme** motoruyla en yüksek alan kazancını en düşük riskle önünüze getirir.

> **Önemli Not (v1 Salt Okunur Garantisi):** DiskRadar AI v1 sürümünde **hiçbir dosya silme, taşıma veya değiştirme kodu bulunmaz**. Uygulama yalnızca tarar, analiz eder, önceliklendirir, yolu kopyalamanızı ve ilgili öğeyi klasörde açmanızı sağlar.

---

## Temel Özellikler

- **Tek Paket, Çapraz Platform:** Tauri v2 (Rust + React/TypeScript) ile Windows ve Linux için harici kütüphane kurulumu gerektirmeden derlenir (`rustls-tls` sayesinde OpenSSL bağımlılığı yoktur).
- **Milyonlarca Dosya İçin 4 Aşamalı Huni:** Paralel metadata taraması ve aşağıdan yukarıya (bottom-up) klasör katlama sayesinde devasa diskler AI bağlamına zahmetsizce sığar.
- **İki Fazlı Akıllı Analiz:**
  - **Faz 1 (Büyükler):** Büyük tekil dosyalar ve katlanmış büyük klasörler ilk turda hemen ekrana gelir.
  - **Faz 2 (Derin Temizlik — İsteğe Bağlı):** Unutulmuş küçük/orta dosyalar, şüpheli kurulum/arşiv/log artıkları ve iki aşamalı **SHA-256** ile doğrulanmış birebir kopya dosyalar.
- **Tasarım Gereği Gizlilik (Privacy-by-Design):** Dosya içerikleri asla okunup dışarı gönderilmez; AI'a yalnızca kullanıcı adı maskelenmiş (`/home/USER/...`, `C:\Users\USER\...`) yol ve istatistik özetleri gider.
- **Hibrit Önceliklendirme (0–100):** AI yalnızca anlamsal değerlendirme (`GÜVENLİ` / `İNCELE` / `DOKUNMA`, önem puanı, kategori, Türkçe gerekçe ve kontrol ipucu) üretir; nihai sıralamayı uygulama içi deterministik formül hesaplar.
- **Kota Dostu & Çevrimdışı Dayanıklı:** 25–35'li paketleme, `429` hız limitlerinde otomatik bekleme/tekrar deneme (retry + backoff) ve API erişilemediğinde devreye giren yerel yedek puanlama motoru.
- **İnteraktif Dashboard & Tek Tıkla Raporlama:** Canlı tarama takibi, karanlık tema, grafikler, gelişmiş filtreler ve harici bağımlılığı olmayan **Markdown (`.md`)** ile çevrimdışı **HTML (`.html`)** dışa aktarma.

---

## Nasıl Çalışır? (4 Aşamalı Huni)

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

---

## Güvenlik ve Gizlilik Mimarisi

### Versiyon ve Güvenlik Yaklaşımı (v1 → v2)

- **v1 (Salt Okunur):** Yalnızca inceleme, önceliklendirme, yolu kopyalama ve dosya yöneticisinde açma işlevlerini içerir.
- **v2 (Planlanan Kontrollü Temizlik):** Merkezi Hard-Block güvenlik duvarından geçen **Çöp Kutusu** ve geri alınabilir **Karantina** modları eklenecektir; doğrudan kalıcı silme yerine kurtarılabilir adımlar esas alınır.

### Hard-Block Kalkanı

Kritik sistem yolları daha tarama ve analiz aşamasında merkezi bir güvenlik katmanıyla dışarıda bırakılır:

| Platform | Korunan Kritik Yol Örnekleri |
| :--- | :--- |
| **Linux** | `/proc`, `/sys`, `/dev`, `/usr`, `/boot`, `/bin`, `/sbin`, `/lib`, `/etc`, `/run` |
| **Windows** | `Windows`, `Program Files`, `Program Files (x86)`, `System Volume Information`, `$Recycle.Bin`, `Recovery` |

### Gizlilik ve Veri Maskeleme

- Dosya içerikleri **asla** AI'a gönderilmez (taramada sadece metadata okunur; Faz 2 kopya doğrulamasında SHA-256 yalnızca yerel RAM akışında hesaplanır).
- AI'a gönderilen yollar göndermeden önce otomatik anonimleştirilir:
  - `/home/kullanici_adi/Downloads/setup.iso` → `/home/USER/Downloads/setup.iso`
  - `C:\Users\kullanici_adi\AppData\Local\Temp` → `C:\Users\USER\AppData\Local\Temp`

---

## AI Analizi ve Hibrit Önceliklendirme

### Gemini API Entegrasyonu

- **Varsayılan Model:** `gemini-helium` (`medium` thinking modu — ücretsiz API planıyla uyumlu).
- **Esnek Model Seçimi:** Ayarlardan model ve thinking seviyesi değiştirilebilir (`gemini-3.5-flash-lite`, ücretli planda `gemini-4-neon` vb.).
- **Structured JSON Output:** Yanıtlar kesin JSON şemasıyla alınır; beklenmeyen biçimler elenir.
- **Dayanıklılık:** 25–35 öğelik paketleme, `HTTP 429` durumunda otomatik retry + backoff ve API erişilemediğinde çalışan **yerel yedek puanlama** mekanizması.

### Hibrit Öncelik Formülü (0–100)

AI her öğe için yalnızca anlamsal alanları üretir:
- `risk_level`: `GÜVENLİ` | `İNCELE` | `DOKUNMA`
- `importance_score`: `1–10`
- `category`: Öğe kategorisi (Önbellek, Derleme Artığı, Kurulum Dosyası, Medya, Arşiv vb.)
- Kısa Türkçe gerekçe ve silmeden önce kontrol ipucu

Nihai **Silme Önceliği (0–100)** uygulamanın kendisinde deterministik olarak hesaplanır:
- **Düşük önem + büyük boyut ($\log_{10}$) + eski dosya yaşı + `GÜVENLİ` katsayısı** en tepeye çıkar.
- **`DOKUNMA`** olarak işaretlenen öğeler ne kadar büyük olursa olsun **her zaman en alta itilir**.

---

## Altyapı (Tech Stack)

| Katman | Teknolojiler | Sorumluluk |
| :--- | :--- | :--- |
| **Uygulama Çatısı** | Tauri v2 | Windows ve Linux için tek paket / yerel masaüstü uygulaması |
| **Backend** | Rust, `jwalk`, `rayon`, `sysinfo`, `sha2` | Paralel disk tarama, disk keşfi, RAM ağaç/katlama, SHA-256 kopya tespiti |
| **Ağ / AI İstemcisi** | `reqwest` (`rustls-tls`), Gemini REST API | OpenSSL bağımlılığı olmadan Structured JSON Output ile AI analizi |
| **Frontend** | React, TypeScript | Canlı tarama takibi (Tauri events), karanlık tema dashboard, grafikler, filtreler |
| **Dışa Aktarma** | Yerleşik Rust Rapor Üreteci | Detaylı `.md` ve sıfır bağımlılıklı çevrimdışı `.html` raporları |

---

## Çıktılar ve Raporlama

- **İnteraktif Dashboard:** **Faz 1**, **Faz 2** ve **Kopyalar** sekmeleri, kategori/risk grafikleri, çoklu filtreleme, arama, **Yolu Kopyala** ve **Klasörde Göster** aksiyonları.
- **Markdown (`.md`) Dışa Aktarma:** Not alma, arşivleme veya paylaşım için yapılandırılmış rapor.
- **Çevrimdışı HTML (`.html`) Dışa Aktarma:** Harici CDN/script gerektirmeden herhangi bir tarayıcıda çevrimdışı açılabilen, karanlık temalı ve filtrelenebilir tek dosya rapor.

---

## Yol Haritası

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

---

## Geliştirme Ortamı Gereksinimleri

Geliştirme başladığında projeyi kaynak koddan derlemek için aşağıdaki araçlar gerekecektir:

- **Rust** (stable toolchain, `cargo`)
- **Node.js** (LTS) ve paket yöneticisi (`npm` / `pnpm`)
- **Tauri v2 sistem önkoşulları:**
  - **Linux:** WebKitGTK ve temel derleme araçları (`build-essential`, `libwebkit2gtk-4.1-dev`, `libgtk-3-dev` vb.)
  - **Windows:** Visual Studio C++ Build Tools ve WebView2 (Windows 10/11'de yerleşik)
- **Gemini API Anahtarı** (İsteğe bağlı — anahtar olmadan da yerel yedek puanlama ile çevrimdışı analiz yapılabilir)

---

## Lisans

Bu proje **MIT Lisansı** altında lisanslanmıştır. Ayrıntılar için [LICENSE](./LICENSE) dosyasına bakın.

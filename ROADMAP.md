# DiskRadar AI — Detaylı Geliştirme Yol Haritası

Bu belge, **DiskRadar AI** uygulamasının sıfırdan **v1.0 (Salt Okunur Akıllı Disk Analizi)** sürümüne ve ardından **v2.0 (Güvenli Temizlik: Çöp Kutusu & Karantina)** sürümüne uzanan mimari tasarımını, uygulama fazlarını, teknik sözleşmelerini ve doğrulama kriterlerini tanımlar.

---

## 1. Mimari Vizyon ve Temel İlkeler

| İlke | v1.0 Kapsamı | v2.0 Hedefi |
| :--- | :--- | :--- |
| **Güvenlik Modeli** | **%100 Salt Okunur (Read-Only):** Kod tabanında dosya silen, taşıyan veya değiştiren hiçbir işlev bulunmaz. | Merkezi **Hard-Block Güvenlik Duvarı** arkasında **Çöp Kutusu** ve geri alınabilir **Karantina** modları. |
| **Gizlilik** | Dosya içeriği asla AI'a gönderilmez; kullanıcı adı maskelenmiş (`/home/USER/...`, `C:\Users\USER\...`) yol ve metadata özetleri gider. | Aynı sıfır-içerik politikası korunur; lokal işlem geçmişi (audit log) yalnızca kullanıcı makinesinde tutulur. |
| **Gizli Bilgi Yönetimi** | API anahtarları ve hassas ayarlar yalnızca **şifreli `.env`** dosyasında (`AES-256-GCM`) saklanır, saf Rust backend'de bellekte çözülür (`.gitignore` korumalı). | Aynı şifreli `.env` kasası ve çoklu profil anahtar yönetimi. |
| **Token & Kota Verimliliği** | Sıkı Gemini ücretsiz plan kotaları için çok katmanlı **token optimizasyonu** (sıfır-token yerel ön eleme, kompakt payload, prefix kısaltma, önbellek ve hız dengeleme). | Artımlı (incremental) tarama ile yalnızca değişen öğelerin analizi. |
| **Ölçeklenebilirlik** | Milyonlarca dosya RAM'de hafif veri yapılarıyla işlenir, diske geçici veritabanı/çöp dosya yazılmaz; 4 aşamalı huniyle AI token bütçesine sığdırılır. | Artımlı (incremental) tarama ve taramalar arası fark (diff) analizi. |
| **Dağıtım** | Tauri v2 ile Windows ve Linux için harici kütüphane kurulumu gerektirmeyen tek paket / çalıştırılabilir uygulama (`rustls-tls` ile sıfır OpenSSL bağımlılığı). | Otomatik güncelleme ve imzalı kurulum paketleri. |

---

## 2. Önerilen Proje Dizin Yapısı

```text
DiskRadarwithAI/
├── README.md
├── ROADMAP.md
├── LICENSE
├── .gitignore                          # .env ve hassas yerel dosyalar kesin olarak dışlanır
├── .env.example                        # Şifreli .env yapılandırma şablonu (gerçek anahtar içermez)
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/                                # React + TypeScript Frontend
│   ├── main.tsx
│   ├── App.tsx
│   ├── types/                          # Rust IPC veri tipleri (DiskInfo, ScanProgress, ScoredItem, DuplicateGroup)
│   ├── services/                       # Tauri invoke & event wrapper katmanı
│   ├── store/                          # Uygulama durumu (tarama, sonuçlar, filtreler, ayarlar)
│   ├── components/
│   │   ├── disk/                       # Disk/klasör seçici kartları ve doluluk çubukları
│   │   ├── scan/                       # Canlı tarama ilerleme ekranı, aşama göstergesi, iptal kontrolü
│   │   ├── dashboard/                  # KPI kartları, Faz 1 / Faz 2 / Kopyalar sekmeleri, tablo ve detay paneli
│   │   ├── charts/                     # Kategori, risk ve alan dağılım grafikleri
│   │   ├── settings/                   # Gemini API anahtarı, model/thinking seviyesi, eşik ayarları
│   │   └── export/                     # Markdown ve çevrimdışı HTML dışa aktarma kontrolleri
│   └── styles/                         # Karanlık tema token'ları ve global stiller
└── src-tauri/                          # Rust Backend (Tauri v2)
    ├── Cargo.toml
    ├── tauri.conf.json
    ├── capabilities/                   # En dar yetkili (salt okunur) Tauri izin profilleri
    └── src/
        ├── main.rs
        ├── lib.rs
        ├── models/                     # Ortak veri yapıları (Node, Candidate, AiAssessment, FinalItem, ExportReport)
        ├── security/
        │   ├── hard_block.rs           # Merkezi Hard-Block kalkanı (Linux & Windows sistem yolları + v2 kapısı)
        │   ├── privacy.rs              # Yol maskeleme (USER anonimleştirme) ve yerel ID geri eşleme
        │   └── secrets.rs              # Şifreli .env okuma/yazma (AES-256-GCM + Argon2id + zeroize)
        ├── scanner/
        │   ├── disks.rs                # sysinfo ile gerçek disk bölümü keşfi (sanal FS hariç)
        │   ├── walker.rs               # jwalk + rayon paralel tarama, st_dev kilidi, symlink=false, iptal token'ı
        │   └── tree.rs                 # RAM dostu arena/index tabanlı hafif dosya ağacı
        ├── folding/
        │   ├── rules.rs                # Bilinen cache/build sözlüğü, homojen küme eşiği, korunacak kişisel klasörler
        │   └── engine.rs               # Bottom-up klasör katlama ve uzantı/yaş özetleme motoru
        ├── queue/
        │   ├── phase1.rs               # Eşik üstü büyük dosyalar ve katlanmış büyük klasörler
        │   └── phase2.rs               # Eski küçük/orta dosyalar ve şüpheli kurulum/arşiv/log artıkları
        ├── duplicates/
        │   └── hasher.rs               # Aynı boyut → Kısmi SHA-256 → Tam SHA-256 kopya doğrulayıcı
        ├── ai/
        │   ├── schema.rs               # Gemini Structured JSON Output şeması ve doğrulama
        │   ├── token_optimizer.rs      # Sıfır-token yerel ön eleme, kompakt payload/alias kodlama, önbellek ve kota ölçümü
        │   ├── gemini.rs               # reqwest (rustls-tls) REST istemcisi, 25–35 batch, RPM/TPM dengeleme, 429 retry + backoff
        │   └── fallback.rs             # Çevrimdışı / kota aşımı yerel yedek puanlama motoru
        ├── scoring/
        │   └── hybrid.rs               # Deterministik 0–100 Silme Önceliği hesaplayıcısı
        ├── export/
        │   ├── markdown.rs             # Detaylı .md rapor üreteci
        │   └── html.rs                 # Harici bağımlılıksız çevrimdışı .html rapor üreteci
        ├── config/
        │   └── settings.rs             # Model, thinking seviyesi, eşikler ve güvenli API anahtarı saklama
        └── commands/                   # Tauri #[tauri::command] IPC uç noktaları
```

---

## 3. Uygulama Fazları (v1.0 — Salt Okunur Sürüm)

### Faz 0: Proje İskeleti, Bağımlılıklar ve Geliştirme Ortamı

**Hedef:** Tauri v2 + React/TS + Rust çekirdeğini, minimum izin prensibiyle (salt okunur) Windows ve Linux'ta derlenebilir hale getirmek.

- [ ] **Tauri v2 + Frontend kurulumu:** Vite, React, TypeScript (strict mode), karanlık tema odaklı stil altyapısı.
- [ ] **Rust bağımlılıklarının eklenmesi (`Cargo.toml`):**
  - Tarama & paralellik: `jwalk`, `rayon`, `sysinfo`
  - Hashleme: `sha2`
  - Şifreli `.env` & gizli bilgi yönetimi: `dotenvy`, `aes-gcm`, `argon2`, `zeroize`, `base64` (tamamı saf Rust, OpenSSL bağımlılığı yok)
  - HTTP / Gemini API: `reqwest` (`default-features = false`, `features = ["json", "rustls-tls"]` — sıfır OpenSSL bağımlılığı)
  - Asenkron & serileştirme: `tokio`, `serde`, `serde_json`, `thiserror`, `chrono`
- [ ] **`.gitignore` ve `.env.example` kurulumu:** `.env` dosyası git takibinden kesin olarak dışlanır; beklenen anahtarlar (ör. `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_THINKING_LEVEL`) `.env.example` içinde belgelenir.
- [ ] **Tauri v2 izin (capabilities) yapılandırması:**
  - Yalnızca gerekli eklentiler: panoya kopyalama (`clipboard-manager`), dosya yöneticisinde gösterme (`opener` veya özel platform komutu), dışa aktarma için dosya kaydetme penceresi (`dialog`).
  - Dosya silme/yazma eklentisi (`fs` genel yazma yetkisi) kapalı tutulur; rapor kaydı yalnızca kullanıcının `Save As` ile seçtiği `.md`/`.html` yoluna Rust üzerinden yapılır.
- [ ] **Kod kalitesi ve CI temeli:** `cargo fmt`, `cargo clippy -- -D warnings`, `tsc --noEmit`, Windows & Linux derleme iş akışları.

**Bitti Tanımı (DoD):** Boş karanlık tema penceresi Linux ve Windows'ta tek komutla derlenip açılır; Rust ↔ Frontend arasında örnek bir `ping` komutu ve event akışı sorunsuz çalışır.

---

### Faz 1: Merkezi Güvenlik Katmanı (Hard-Block) ve Disk Keşfi

**Hedef:** Kritik sistem yollarını daha ilk adımda izole eden bağımsız güvenlik modülünü ve gerçek disk bölümü listeleme motorunu kurmak.

- [ ] **`security/hard_block.rs` — Merkezi Güvenlik Duvarı:**
  - **Linux Hard-Block listesi:** `/proc`, `/sys`, `/dev`, `/usr`, `/boot`, `/bin`, `/sbin`, `/lib`, `/lib64`, `/etc`, `/run`, `/snap`, `/var/lib`, `/var/run`, `/lost+found`.
  - **Windows Hard-Block listesi (case-insensitive):** `Windows`, `Program Files`, `Program Files (x86)`, `System Volume Information`, `$Recycle.Bin`, `Recovery`, `PerfLogs`, `ProgramData\Microsoft`, kök sistem dosyaları (`pagefile.sys`, `hiberfil.sys`, `swapfile.sys`, `bootmgr`).
  - **Yol güvenliği kuralları:**
    - Path normalizasyonu, UNC / drive letter ayrıştırma, `..` (path traversal) engelleme.
    - Hard-Block kontrolü hem **tarama sırasında erken budama** hem de **hedef klasör doğrulama** için tek merkezi API (`is_hard_blocked(path) -> BlockReason`) olarak dışa açılır (v2'de silme/taşıma kapısı da doğrudan bu fonksiyonu çağırır).
- [ ] **`scanner/disks.rs` — Disk Bölümü Keşfi (`sysinfo`):**
  - Sistemdeki bağlı disk bölümlerini tarar; sanal/sahte dosya sistemlerini (`proc`, `sysfs`, `tmpfs`, `devtmpfs`, `squashfs`, `overlay`, `cgroup2`, `autofs`, `fuse.portal`, loop cihazları) otomatik eler.
  - Her gerçek bölüm için: mount noktası, etiket/ad, dosya sistemi tipi (`ext4`, `btrfs`, `ntfs`, `exfat` vb.), toplam kapasite, kullanılan alan, boş alan ve doluluk yüzdesi döndürülür.
  - Kullanıcının tüm bir diski veya belirli bir klasörü hedef seçebilmesi; seçilen hedefin Hard-Block içinde olması halinde net bir Türkçe uyarıyla engellenmesi.
- [ ] **Birim testleri:** Linux ve Windows yol biçimleri, büyük/küçük harf duyarsızlığı, alt dizin eşleşmeleri ve sınır durumları için kapsamlı test paketi.

**Bitti Tanımı (DoD):** Sistemdeki yalnızca gerçek disk bölümleri doğru kapasite ve doluluk oranlarıyla listelenir; kritik sistem dizinleri hedef seçilse veya tarama sırasında karşılaşılsa kesin olarak engellenir.

---

### Faz 2: Yüksek Performanslı Paralel Tarayıcı ve RAM Ağaç Yapısı

**Hedef:** Milyonlarca dosyayı saniyeler içinde, diski kirletmeden ve düşük RAM tüketimiyle tarayabilen, anında iptal edilebilir tarama motoru.

- [ ] **`scanner/walker.rs` — Paralel Metadata Tarayıcı (`jwalk` + `rayon`):**
  - `follow_links(false)` ile symlink takibi kesin olarak kapalı (sonsuz döngü ve Hard-Block dışına sızma engeli).
  - **Aynı dosya sistemi kilidi (`same_filesystem`):**
    - Linux'ta kök dizinin `st_dev` değeri alınır; farklı `st_dev` değerine sahip alt mount noktalarına geçilmez.
    - Windows'ta mount-point / junction reparse point geçişleri engellenir.
  - Hard-Block eşleşen dizinler `process_read_dir` aşamasında budanır (içine hiç girilmez).
  - Sadece hafif **metadata** toplanır: dosya/klasör adı, ebeveyn referansı, boyut (`u64`), son değişiklik zaman damgası (`i64`), uzantı kodu/metni, dosya türü. **Dosya içeriği kesinlikle okunmaz.**
  - Erişim reddedilen (`PermissionDenied`) veya tarama sırasında kaybolan dosyalar çökme yaratmadan atlanır ve özet sayaçta raporlanır.
- [ ] **`scanner/tree.rs` — Hafif RAM Veri Yapısı:**
  - Diski kirleten geçici SQLite/dosya yazımı yoktur; tüm ağaç RAM üzerinde düz `Vec<FsNode>` (index tabanlı arena) olarak tutulur.
  - Düğüm başına bellek ayak izini en aza indirmek için: tam yol her düğümde tekrarlanmaz, yalnızca düğüm adı + `parent_idx: u32` saklanır; tam yol yalnızca aday üretilirken geriye doğru birleştirilir.
  - Sık tekrarlanan uzantılar intern edilir (`u16` uzantı tablosu).
- [ ] **İptal ve Canlı İlerleme (Tauri Events):**
  - `Arc<AtomicBool>` tabanlı anında iptal mekanizması (kullanıcı "İptal Et" dediğinde milisaniyeler içinde durur ve RAM serbest bırakılır).
  - UI'ı boğmamak için 100–150 ms aralıklı throttle edilmiş `scan://progress` event'i: taranan dosya sayısı, taranan klasör sayısı, toplam bayt, atlanan hata sayısı, aktif üst klasör.

**Bitti Tanımı (DoD):** 500.000+ dosyalık bir dizin ağacı symlink döngüsüne girmeden ve başka diske taşmadan taranır; bellek kullanımı öngörülebilir aralıkta kalır; iptal düğmesi taramayı anında sonlandırır.

---

### Faz 3: 4 Aşamalı Huni — Bottom-Up Klasör Katlama ve İki Fazlı Kuyruk

**Hedef:** Milyonlarca dosya düğümünü, anlam kaybı olmadan AI'ın kolayca analiz edebileceği yüzlerce yüksek değerli adaya indirgemek.

- [ ] **`folding/rules.rs` — Katlama ve Koruma Sözlükleri:**
  - **Bilinen Önbellek / Build / Artık Klasörleri (Tek satıra katlanır):**
    - Geliştirme & paket: `node_modules`, `.gradle`, `.m2`, `target`, `dist`, `build`, `.next`, `.nuxt`, `.turbo`, `.parcel-cache`, `__pycache__`, `.pytest_cache`, `.mypy_cache`, `.venv`, `venv`, `.cargo/registry`, `.npm`, `.pnpm-store`, `.yarn`, `Pods`, `DerivedData`.
    - Sistem / Uygulama önbellekleri: `.cache`, `Cache`, `Code Cache`, `GPUCache`, `DawnCache`, `CrashDumps`, `Temp`, `tmp`, `logs`.
    - Grafik / Oyun shader önbellekleri: `shadercache`, `DXCache`, `GLCache`, `NV_Cache`, `Mesa`, `mesa_shader_cache`, `D3DSCache`.
  - **Homojen Küçük Dosya Kümeleri (Otomatik Katlama Sezgisi):**
    - Belirli eşiği aşan sayıda dosya içeren (ör. ≥ 250 dosya), ortalama dosya boyutu küçük (ör. ≤ 256 KB) ve uzantı dağılımı baskın/homojen (ör. en baskın 2 uzantı dosyaların ≥ %80'ini oluşturuyor) klasörler tek bir özet düğüme katlanır.
  - **Asla Katlanmayan Kişisel Kök Klasörler (Protected Unfold List):**
    - `Desktop`, `Documents`, `Downloads`, `Pictures`, `Videos`, `Music`, `Projects`, `Workspace`, `Work`, `AppData`, `Local`, `Roaming`, `.config`, `.local`, kullanıcı ana dizini ve disk kökü asla tek parça olarak katlanmaz; bunların alt öğelerine inilir.
- [ ] **`folding/engine.rs` — Bottom-Up Özetleme:**
  - Ağaçta yapraklardan köke doğru (post-order) tek geçişle her klasör için: toplam boyut, toplam dosya sayısı, alt klasör sayısı, en baskın 3–5 uzantı ve oranları, en yeni/en eski `mtime` hesaplanır.
  - Katlanan bir klasörün alt düğümleri artık tekil aday olarak kuyruğa alınmaz (çift sayım önlenir).
- [ ] **`queue/phase1.rs` — Faz 1 Kuyruğu (Büyükler Önce):**
  - Eşik üstü (varsayılan ayarlanabilir: ör. tekil dosya ≥ 100 MB, katlanmış klasör ≥ 200 MB) öğeleri toplar, boyuta göre azalan sıralar ve üst N adayı (ör. ilk 150–300 en büyük öğe) hemen AI analizine hazırlar.
- [ ] **`queue/phase2.rs` — Faz 2 Kuyruğu (Küçükler ve Sinsi Artıklar — İsteğe Bağlı):**
  - Kullanıcı "Faz 2 Derin Analizi Başlat" dediğinde çalışır; Faz 1'de zaten değerlendirilen öğeleri hariç tutar.
  - İki alt havuz üretir:
    1. **Eski küçük/orta dosyalar:** Belirlenen yaş eşiğinden eski (varsayılan ≥ 180 gün) ve orta boyuttaki (ör. 10 MB – 100 MB) unutulmuş dosyalar.
    2. **Şüpheli kurulum / arşiv / log artıkları:** Kurulum paketleri (`.exe`, `.msi`, `.deb`, `.rpm`, `.AppImage`, `.iso`, `.img`), arşivler (`.zip`, `.rar`, `.7z`, `.tar.gz`, `.xz`), geçici/yarım indirmeler (`.crdownload`, `.part`, `.tmp`, `.bak`, `.old`, `.dmp`, `.log`) ve `Downloads` içindeki unutulmuş dosyalar.
- [ ] **`duplicates/hasher.rs` — İki Aşamalı SHA-256 Kopya Tespiti:**
  - **1. Eleme (Boyut Gruplaması):** RAM ağacındaki minimum boyut eşiği üstündeki (ör. ≥ 1 MB) dosyalar boyuta göre gruplanır; tekil boyuttaki dosyalar disk okuması olmadan elenir.
  - **2. Aşama (Kısmi SHA-256):** Aynı boyuttaki gruplarda her dosyanın ilk 16 KB + son 16 KB (veya baş/orta/son blokları) paralel (`rayon`) okunup SHA-256 alınır; eşleşmeyenler elenir.
  - **3. Aşama (Tam SHA-256 Doğrulama):** Kısmi hash'i aynı olan dosyaların tamamı akış halinde (`BufReader`, düşük RAM) SHA-256 ile doğrulanır.
  - Çıktı: Birebir kopya grupları, her gruptaki kopya sayısı ve **kurtarılabilir fazla alan** (`(kopya_sayısı - 1) * dosya_boyutu`). İptal ve ilerleme event'i destekler.

**Bitti Tanımı (DoD):** Milyonlarca dosyalık diskte `node_modules`/`.cache` gibi klasörler tek satıra katlanır; `Documents`/`Downloads` içine inilir; Faz 1 saniyeler içinde aday listesini üretir; Kopya bulucu gerçek kopyaları 0 yanlış pozitif ile tespit eder.

---

### Faz 4: Gizlilik Maskeleme, Gemini API İstemcisi ve Hibrit Öncelik Motoru

**Hedef:** Maskelenmiş aday paketlerini güvenli, kota dostu ve hataya dayanıklı biçimde Gemini API'ye analiz ettirmek ve deterministik 0–100 öncelik sırasını üretmek.

- [ ] **`security/privacy.rs` — Yol Maskeleme ve Geri Eşleme:**
  - Gerçek kullanıcı adı işletim sisteminden tespit edilerek tüm yollardan temizlenir:
    - Linux: `/home/<gerçek_ad>/...` → `/home/USER/...`
    - Windows: `C:\Users\<gerçek_ad>\...` → `C:\Users\USER\...`
  - Her adaya geçici bir yerel `id` (`u32`) atanır; AI'a yalnızca `id`, maskelenmiş yol, tür, boyut (MB), yaş (gün), dosya sayısı ve uzantı özeti gönderilir. Yanıt geldiğinde `id` ile yerel gerçek yol eşlenir.
- [ ] **`ai/token_optimizer.rs` — Çok Katmanlı Token Optimizasyonu (Sıkı Kota Koruması):**
  - Gemini API ücretsiz planındaki dar RPM / TPM / RPD sınırlarını aşmadan maksimum analiz kalitesi elde etmek için 5 katmanlı tasarruf uygulanır:
    1. **Sıfır-Token Yerel Ön Eleme (Deterministic Pre-Classification):** %100 kesin bilinen önbellek, derleme ve geçici klasörler (`node_modules`, `target`, `.gradle`, shader cache, `CrashDumps`, `Temp` vb.) tek bir AI token'ı harcanmadan yerel kural motoruyla puanlanır; Gemini kotası yalnızca yorum/bağlam gerektiren belirsiz öğelere ayrılır (ayarlardan açılıp kapatılabilir).
    2. **Ultra-Kompakt Girdi Kodlaması (Tabular / Minified Payload + Prefix Alias):** Her öğede tekrarlayan uzun JSON alan adları yerine sıkıştırılmış satır biçimi (`id|yol|MB|gün|dosya|uzantı`) ve yol ön eki kısaltmaları (`~` = `/home/USER`, `%L` = `AppData\Local`, `%R` = `AppData\Roaming`) kullanılarak girdi token tüketimi **%45–65 oranında** düşürülür; uzantı özeti en baskın 2–3 uzantıyla sınırlandırılır.
    3. **Kompakt Çıktı Bütçesi & Thinking Ayarı:** `maxOutputTokens` tavanı, `reason_tr` için en fazla ~10–15 kelime ve `check_tip_tr` için en fazla ~8–12 kelime sınırı konur; standart Faz 1 analizlerinde `medium` (veya `low`), yüksek hacimli Faz 2 taramalarında daha hafif thinking seviyesi kullanılarak düşünme token'larının kotayı eritmesi önlenir.
    4. **Normalize Sonuç Önbelleği (Tekrar Gönderim Engeli):** Aynı normalize yol + boyut + `mtime` imzasına sahip öğeler oturum/yeniden tarama boyunca önbellekten karşılanır, API'ye tekrar gönderilmez.
    5. **Proaktif RPM/TPM Hız Dengeleme (Adaptive Pacing):** Paket boyutu (25–35 öğe) tahmini istek token bütçesine göre dinamik ölçeklenir ve `HTTP 429` yemeden önce paketler arası akıllı bekleme (cooldown) uygulanır.
- [ ] **`ai/schema.rs` & `ai/gemini.rs` — Gemini REST İstemcisi (`reqwest` + `rustls-tls`):**
  - **Varsayılan yapılandırma:** `gemini-helium` modeli, `medium` thinking modu (ücretsiz API planıyla uyumlu).
  - **Ayarlanabilir yapılandırma:** Kullanıcı ayarlardan hazır profilleri (`gemini-helium`, `gemini-3.5-flash-lite`, ücretli planda `gemini-4-neon`) veya özel model kimliği ile thinking seviyesini seçebilir.
  - **Structured JSON Output:** API isteğinde kesin JSON şeması (`responseMimeType: "application/json"`, `responseSchema`) zorunlu tutulur. Şema dışına çıkan/eksik kalan kayıtlar otomatik doğrulanır.
  - **Paketleme (Batching):** Optimize edilmiş adaylar **25–35'erli paketler** halinde gönderilir; her paket tamamlandıkça sonuçlar `analysis://batch` event'i ile anında arayüze basılır (kullanıcı tüm paketlerin bitmesini beklemez).
  - **Kota ve Hata Koruması:**
    - `HTTP 429 (Too Many Requests)` ve geçici `5xx` yanıtlarında `Retry-After` başlığına saygılı exponential backoff + jitter (ör. 2s → 4s → 8s → 16s) uygulanır.
    - İptal token'ı bekleme anında da anında yanıt verir.
    - Üst üste hata, günlük kota (RPD) dolumu veya API anahtarı yokluğunda yalnızca başarısız/kalan paketler sorunsuz biçimde yerel yedek puanlamaya düşer.
- [ ] **`ai/fallback.rs` — Yerel Yedek Puanlama (Offline Fallback):**
  - API erişilemediğinde, internet kesildiğinde veya API anahtarı girilmediğinde kural tabanlı puanlayıcı devreye girer.
  - Bilinen cache/build/temp yollarını `GÜVENLİ`, eski arşiv/kurulum dosyalarını `İNCELE`, kişisel belge/proje kaynaklarını `DOKUNMA` olarak sınıflandırır; Türkçe gerekçe ve kontrol ipucu üretir ve arayüzde `Yerel Analiz` etiketiyle işaretlenir.
- [ ] **`scoring/hybrid.rs` — Deterministik Hibrit Öncelik Formülü (0–100):**
  - AI yalnızca anlamsal alanları üretir: `risk_level`, `importance_score` (1–10), `category`, `reason_tr`, `check_tip_tr`.
  - Nihai **Silme Önceliği (0–100)** tamamen Rust tarafında deterministik olarak hesaplanır (bkz. Bölüm 5.2).
  - `DOKUNMA` öğeleri her zaman en alt banda sıkıştırılır; yüksek boyutlu, eski, düşük önemli ve `GÜVENLİ` öğeler en tepeye çıkar.
- [ ] **`security/secrets.rs` & `config/settings.rs` — Şifreli `.env` ve Gizli Bilgi Yönetimi:**
  - API anahtarı (`GEMINI_API_KEY`) ve diğer hassas bilgiler uygulama tarafından yönetilen **şifreli `.env`** dosyasında tutulur ve yalnızca oradan çekilir (`.env` her zaman `.gitignore` kapsamındadır).
  - Değerler düz metin olarak değil, rastgele nonce ile kimlik doğrulamalı **AES-256-GCM** şifreli biçimde (`enc:v1:<base64_nonce_ciphertext>`) saklanır; şifreleme anahtarı işletim sistemi anahtarlığından (OS Keyring) veya `Argon2id` anahtar türetiminden sağlanır.
  - Çözülen anahtar yalnızca Rust backend belleğinde kullanılır, işlem bitiminde `zeroize` ile RAM'den silinir; Frontend (React/WebView) tarafına, loglara veya dışa aktarılan raporlara asla sızdırılmaz.
  - Kullanıcı arayüzden yeni API anahtarı girdiğinde değer doğrudan Rust'a iletilir, şifrelenerek `.env` dosyasına yazılır (UI yalnızca maskelenmiş son 4 karakteri gösterir).

**Bitti Tanımı (DoD):** Maskeleme birim testleri gerçek kullanıcı adının hiçbir AI payload'unda geçmediğini kanıtlar; şifreli `.env` testleri düz metin anahtarın diske yazılmadığını doğrular; token optimizasyon benchmark'ı yerel ön eleme + kompakt kodlama ile ≥ %50 token tasarrufu gösterir; 429 simülasyonunda backoff çalışır; API kapalıyken yerel yedek puanlama eksiksiz sonuç üretir; `DOKUNMA` öğeleri sıralamada daima en altta kalır.

---

### Faz 5: Karanlık Tema İnteraktif Dashboard (React + TypeScript)

**Hedef:** Kullanıcıyı karmaşık dosya ağaçlarında boğmadan, ilk bakışta en büyük ve en güvenli kazanımları gösteren, hızlı ve akıcı bir masaüstü arayüzü.

- [ ] **Disk ve Hedef Seçim Ekranı:**
  - Gerçek disk bölümlerinin kart görünümü (doluluk barı, boş/toplam alan, FS etiketi, yüksek doluluk renk uyarısı).
  - "Belirli Klasör Seç" seçeneği ve son tarama özeti (isteğe bağlı oturum içi).
- [ ] **Canlı Tarama ve Analiz İlerleme Ekranı:**
  - 4 aşamalı huni ilerleme çubuğu: `1. Tarama` → `2. Klasör Katlama` → `3. AI Analizi (Paket x/y)` → `4. Hazır`.
  - Canlı sayaçlar (dosya sayısı, boyut, katlanan klasör sayısı, geçen süre, aktif yol) ve anında **İptal Et** düğmesi.
- [ ] **Ana Dashboard ve Sekmeler:**
  - **Üst KPI Kartları:** Toplam taranan boyut, `GÜVENLİ` kurtarılabilir alan, `İNCELE` potansiyel alan, Kopyalardan kazanılabilir alan.
  - **Görsel Grafikler:** Kategori bazlı boyut dağılımı, risk seviyesi kırılımı, en çok yer kaplayan ilk 10 öğe grafiği.
  - **3 Ana Sekme:**
    1. **Faz 1 (Büyükler):** İlk tur sonuçları (paketler geldikçe canlı dolar).
    2. **Faz 2 (Küçükler & Sinsi Artıklar):** Tek tıkla başlatma butonu, eski dosyalar ve kurulum/arşiv/log artıkları listesi.
    3. **Kopyalar (SHA-256):** Kopya grupları, grup içi yollar, gereksiz harcanan alan özeti.
  - **Filtreleme, Sıralama ve Arama:** Risk rozeti (`GÜVENLİ` / `İNCELE` / `DOKUNMA`), kategori, minimum boyut, yaş, analiz kaynağı (`AI` / `Yerel`), tam metin arama, öncelik/boyut/yaş sıralaması.
  - **Öğe Detay Paneli ve Salt Okunur Aksiyonlar:**
    - Tam yol (gerçek lokal yol), boyut, son değişiklik tarihi, dosya sayısı, baskın uzantılar.
    - AI Türkçe gerekçesi + "Kontrol İpucu" kutusu + öncelik puanı bileşen kırılımı.
    - Tek tık aksiyonlar: **Yolu Kopyala** ve **Klasörde Göster** (Windows'ta `explorer /select`, Linux'ta D-Bus `FileManager1.ShowItems` + `xdg-open` fallback).
- [ ] **Ayarlar Ekranı:**
  - Şifreli `.env` API anahtarı yönetimi (maskelenmiş durum göstergesi, anahtar güncelleme, "Bağlantıyı Test Et" butonu).
  - Model seçimi (`gemini-helium`, `gemini-3.5-flash-lite`, `gemini-4-neon`, özel model) ve thinking seviyesi (`low` / `medium` / `high`).
  - **Token Tasarrufu & Kota Paneli:** Sıfır-token yerel ön eleme anahtarı, harcanan/tasarruf edilen tahmini token sayacı ve paket hızı (RPM) limiti.
  - Faz 1 boyut eşikleri, Faz 2 yaş eşiği, kopya minimum boyutu.
  - Gönderilecek örnek anonimleştirilmiş ve sıkıştırılmış payload önizlemesi (kullanıcıya şeffaf gizlilik ve token güvencesi).

**Bitti Tanımı (DoD):** Tüm sekmeler, grafikler, filtreler ve "Klasörde Göster / Yolu Kopyala" aksiyonları hem Windows hem Linux'ta akıcı çalışır; 1.000+ sonuç satırında sanal listeleme (virtualization) sayesinde UI donmaz.

---

### Faz 6: Rapor Dışa Aktarma, Performans Doğrulama ve Paketleme

**Hedef:** Analiz sonuçlarının dış ortamda saklanıp paylaşılabilmesi ve son kullanıcıya tek paket olarak ulaştırılması.

- [ ] **`export/markdown.rs` — Detaylı Markdown (`.md`) Raporu:**
  - Tarama meta bilgileri (tarih, hedef disk/klasör, analiz modeli, özet kazanım metrikleri).
  - Risk seviyelerine ve fazlara ayrılmış tablolar (öncelik puanı, yol, boyut, yaş, kategori, gerekçe, kontrol ipucu).
  - Kopya grupları bölümü (hash özeti, kopya yolları, kazanılabilir alan).
- [ ] **`export/html.rs` — Çevrimdışı, Tek Dosya HTML (`.html`) Raporu:**
  - Sıfır harici CDN, font veya script bağımlılığı (tüm CSS ve hafif vanilla JS tek `.html` içine gömülü).
  - Uygulama ile uyumlu karanlık tema, özet kartlar, sekmeler, risk/kategori filtresi ve arama kutusu ile tarayıcıda tamamen çevrimdışı inceleme.
- [ ] **Ölçek ve Güvenlik Doğrulaması:**
  - Sentetik 500K – 1M+ dosya testi: tarama süresi, peak RAM, katlama oranı ve iptal tepki süresi ölçümü.
  - Statik kod denetimi: v1 kod tabanında dosya sistemini değiştiren/silen (`remove_file`, `remove_dir_all`, `rename`) hiçbir tarama hedefi çağrısı olmadığının doğrulanması.
  - Gizlilik denetimi: AI giden istek gövdelerinde dosya içeriği veya gerçek kullanıcı adı bulunmadığının testlerle kanıtlanması.
- [ ] **Cross-Platform Paketleme (Tek Paket Dağıtım):**
  - **Linux:** `AppImage`, `.deb` ve `.rpm` çıktıları (OpenSSL bağımlılığı olmadan `rustls-tls` ile).
  - **Windows:** `NSIS` / `MSI` kurulum paketi ve taşınabilir (portable) `.exe` yapısı.
  - GitHub Actions üzerinden sürüm etiketi (`v1.0.0`) ile otomatik çapraz platform derleme ve release yayını.

**Bitti Tanımı (DoD):** Dışa aktarılan `.md` ve `.html` raporları internetsiz ortamda kusursuz açılır; Windows ve Linux paketleri temiz bir sistemde ek kütüphane kurulumu istemeden çalışır.

---

## 4. v2.0 Yol Haritası — Kontrollü Temizlik (Gelecek Sürüm)

v1.0 saha geri bildirimleri ve kararlılık doğrulaması sonrasında eklenecek kontrollü temizlik katmanı:

- [ ] **Merkezi Güvenlik Kapısı (Action Guard):**
  - Her taşıma/temizlik talebi işlem anında yeniden `security/hard_block.rs` doğrulamasından geçer.
  - Symlink / junction / TOCTOU (tarama ile işlem arası yol değişimi) doğrulaması; `DOKUNMA` etiketli öğeler için varsayılan kilit.
- [ ] **Çöp Kutusu (Trash) Modu:**
  - Doğrudan kalıcı silme yerine işletim sistemi Çöp Kutusu'na gönderim (Linux FreeDesktop Trash spec, Windows Recycle Bin).
  - İşlem öncesi net onay özeti (öğe sayısı, toplam boyut, risk dağılımı).
- [ ] **Karantina (Quarantine) Modu:**
  - Seçilen öğelerin uygulama tarafından yönetilen izole bir karantina dizinine taşınması ve orijinal yol/tarih bilgisinin manifest dosyasında saklanması.
  - Tek tıkla **Geri Yükle (Restore)** desteği ve belirlenen gün sonunda (ör. 14/30 gün) kullanıcı onayıyla temizlik hatırlatması.
- [ ] **İşlem Günlüğü (Audit Log) ve Geri Alma Geçmişi:**
  - Yapılan tüm Çöp Kutusu / Karantina aksiyonlarının yerel kaydı ve kurtarılan toplam disk alanının zaman içi takibi.
- [ ] **v2.x İleri Özellik Fikirleri:**
  - Taramalar arası fark karşılaştırması ("Geçen aya göre diski ne doldurdu?").
  - Özel kullanıcı kural profilleri (oyuncu, yazılım geliştirici, video kurgu profilleri).

---

## 5. Teknik Tasarım Ekleri

### 5.1. Gemini Structured JSON Output Şeması (Taslak)

Her 25–35 öğelik paket için Gemini API'den aşağıdaki kesin JSON dizisi istenir:

```json
{
  "type": "object",
  "properties": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": { "type": "integer" },
          "risk_level": {
            "type": "string",
            "enum": ["GÜVENLİ", "İNCELE", "DOKUNMA"]
          },
          "importance_score": {
            "type": "integer",
            "minimum": 1,
            "maximum": 10
          },
          "category": { "type": "string" },
          "reason_tr": { "type": "string" },
          "check_tip_tr": { "type": "string" }
        },
        "required": [
          "id",
          "risk_level",
          "importance_score",
          "category",
          "reason_tr",
          "check_tip_tr"
        ]
      }
    }
  },
  "required": ["items"]
}
```

### 5.2. Hibrit Silme Önceliği Formülü (Taslak)

Uygulama içi deterministik puanlama (`0–100`) dört bileşenden oluşur:

1. **Düşük Önem Puanı (`importance_term`):** `importance_score` (1–10) düştükçe yükselir:
   $$I = \frac{10 - \text{importance\_score}}{9} \in [0, 1]$$
2. **Logaritmik Boyut Puanı (`size_term`):** Çok büyük dosyaların skalayı ezmesini engellemek için $\log_{10}$ normalizasyonu (ör. 1 MB → 0.0, 100 GB → 1.0 bandında kırpılmış):
   $$S = \text{clamp}\left(\frac{\log_{10}(\max(\text{boyut\_MB}, 1))}{5.0},\ 0,\ 1\right)$$
3. **Yaş Puanı (`age_term`):** Uzun süredir dokunulmayan öğelere ağırlık verir (ör. 0 gün → 0.0, 365+ gün → 1.0, kademeli/logaritmik artış):
   $$A = \text{clamp}\left(\frac{\ln(1 + \text{gün})}{\ln(366)},\ 0,\ 1\right)$$
4. **Risk Katsayısı ve `DOKUNMA` Kalkanı:**
   - Ham skor: $R = 100 \cdot (0.45 \cdot I + 0.35 \cdot S + 0.20 \cdot A)$
   - `GÜVENLİ`: $\min(100,\ R \times 1.15)$ (en tepeye çıkarılır)
   - `İNCELE`: $R \times 0.80$ (orta banda yerleşir)
   - `DOKUNMA`: $\min(12,\ R \times 0.12)$ (her koşulda listenin en altına itilir)

> [!NOTE]
> Katsayılar Faz 4 sırasında gerçek disk örnekleri üzerinde kalibre edilip birim testlerle sabitlenecektir.

### 5.3. Tauri IPC Sözleşmesi (Özet)

| Yön | Ad | Açıklama |
| :--- | :--- | :--- |
| Command | `list_disks` | Sanal FS'ler hariç gerçek disk bölümlerini döner. |
| Command | `start_scan(target, config)` | Hedefi Hard-Block ile doğrular, paralel tarama + katlama + Faz 1'i başlatır. |
| Command | `cancel_scan` | Aktif tarama, hashleme veya AI paket akışını anında iptal eder. |
| Command | `run_phase2` | Mevcut RAM ağacından Faz 2 küçük/artık adaylarını ve SHA-256 kopyalarını çalıştırır. |
| Command | `reveal_in_folder(path)` | Dosya/klasörü OS dosya yöneticisinde seçili şekilde açar. |
| Command | `export_report(format, save_path)` | `.md` veya çevrimdışı `.html` raporunu oluşturur. |
| Command | `test_gemini_connection(settings)` | API anahtarı ve seçilen modelle hızlı sağlık kontrolü yapar. |
| Event | `scan://progress` | Throttled canlı tarama ve katlama istatistikleri. |
| Event | `analysis://batch` | AI veya yerel yedek analizden dönen her 25–35'lik paketin skorlanmış sonuçları. |
| Event | `duplicates://progress` | Kopya tespit aşaması (boyut / kısmi hash / tam hash) ilerlemesi. |

### 5.4. Şifreli `.env` ve Kompakt Token Payload Taslağı

**Şifreli `.env` Yapısı (`.gitignore` içinde, diskte düz metin anahtar yok):**

```env
# Şifreli değerler AES-256-GCM (enc:v1:<base64_nonce_ciphertext>) biçiminde saklanır
GEMINI_API_KEY=enc:v1:9f3aK8...ciphertext...==
GEMINI_MODEL=gemini-helium
GEMINI_THINKING_LEVEL=medium
TOKEN_SAVER_LOCAL_PRECLASSIFY=true
```

**Kompakt Girdi Payload Örneği (Girdi Token Tasarrufu):**

```text
# Aliases: ~=/home/USER, %L=C:\Users\USER\AppData\Local
# Format: id|type|path|mb|age_days|files|top_ext
1|F|~/Downloads/ubuntu-24.04.iso|5840|210|1|iso
2|D|~/Projects/old-app/build_cache|1920|145|3842|o:72%,a:18%
3|F|%L/Temp/crash_2025.dmp|640|95|1|dmp
```

---

## 6. Teknik Riskler ve Önlemler

| Risk | Etki | Önlem |
| :--- | :--- | :--- |
| **Milyonlarca dosyada yüksek RAM kullanımı** | Bellek taşması veya yavaşlama | Tam yol yerine arena + `parent_idx` + uzantı interning; tarama verisi gereksiz kopyalanmadan yerinde katlanır. |
| **Windows / Linux dosya sistemi farkları** | Symlink döngüleri, mount taşması, karakter/büyük-küçük harf hataları | `follow_links(false)`, Linux `st_dev` + Windows reparse point kontrolü, platforma özel normalize edilmiş Hard-Block testleri. |
| **Gemini API dar kota / hız limiti (RPM, TPM, RPD, 429)** | Analizin kesilmesi veya kotanın hızlı tükenmesi | 5 katmanlı token optimizasyonu (yerel sıfır-token ön eleme, kompakt tabular payload + prefix alias, kısa çıktı tavanı, önbellek, proaktif pacing) + `Retry-After` backoff ve anlık yerel yedek puanlama. |
| **API anahtarı veya hassas yapılandırma sızıntısı** | Yetkisiz API kullanımı | `.gitignore` korumalı **şifreli `.env`** (`AES-256-GCM`), yalnızca saf Rust backend'de çözme, `zeroize` ile RAM temizliği ve frontend/log/rapor izolasyonu. |
| **Yanlış pozitif AI yorumu** | Kullanıcının önemli dosyayı silme riski | v1'de sıfır silme kodu, Hard-Block kalkanı, kişisel köklerin katlanmaması, her öğede Türkçe kontrol ipucu ve v2'de Çöp Kutusu/Karantina zorunluluğu. |

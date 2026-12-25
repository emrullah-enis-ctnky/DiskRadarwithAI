<a id="top"></a>

# Privacy Policy / Gizlilik Politikası / Datenschutzerklärung

**Language / Dil / Sprache:** [**English**](#en) · [**Türkçe**](#tr) · [**Deutsch**](#de)

---

<a id="en"></a>

## 🇬🇧 English — Privacy Policy

**DiskRadar AI** is a privacy-first, open-source desktop application.

- **No Telemetry or Data Collection:** DiskRadar AI does **not** collect, store, sell, or transmit any analytics, telemetry, crash reports, or personal user data to the developer or any third party.
- **Local-Only Disk Scanning:** All disk scanning, folder folding, and SHA-256 duplicate detection happen strictly locally on your machine in RAM. **File contents are never read for AI analysis or uploaded anywhere.**
- **Optional Gemini API Integration:** AI analysis is completely optional (the app works offline using its local rule engine). If you choose to enter your own Google Gemini API key:
  - Your API key is stored locally in an AES-256-GCM + Argon2id encrypted `.env` file on your device and is never shared with the developer.
  - Only **username-masked file paths** (`/home/USER/...`, `/Users/USER/...`, `C:\Users\USER\...`) and basic metadata (size, age, extension, file count) are sent directly from your device to Google's Gemini API under [Google's Privacy Policy](https://policies.google.com/privacy).
- **Code Signing:** Free code signing for Windows binaries is provided by [SignPath.io](https://signpath.io/), with certificates issued by the [SignPath Foundation](https://signpath.org/).

[↑ Back to top](#top) · [Türkçe](#tr) · [Deutsch](#de)

---

<a id="tr"></a>

## 🇹🇷 Türkçe — Gizlilik Politikası

**DiskRadar AI**, gizlilik odaklı ve açık kaynaklı bir masaüstü uygulamasıdır.

- **Telemetri veya Veri Toplama Yoktur:** DiskRadar AI; geliştiriciye veya herhangi bir üçüncü tarafa hiçbir analitik, telemetri, çökme raporu veya kişisel kullanıcı verisi toplamaz, saklamaz ve göndermez.
- **Yalnızca Yerel Disk Taraması:** Tüm disk tarama, klasör katlama ve SHA-256 kopya tespiti işlemleri tamamen kendi bilgisayarınızda, yerel RAM üzerinde gerçekleşir. **Dosya içerikleri asla AI analizi için okunmaz ve hiçbir yere yüklenmez.**
- **İsteğe Bağlı Gemini API Entegrasyonu:** AI analizi tamamen isteğe bağlıdır (uygulama yerel kural motoruyla çevrimdışı da çalışır). Kendi Google Gemini API anahtarınızı girmeyi seçerseniz:
  - API anahtarınız cihazınızda AES-256-GCM + Argon2id ile şifrelenmiş yerel `.env` dosyasında saklanır ve geliştiriciyle asla paylaşılmaz.
  - Yalnızca **kullanıcı adı maskelenmiş yollar** (`/home/USER/...`, `/Users/USER/...`, `C:\Users\USER\...`) ve temel metadata (boyut, yaş, uzantı, dosya sayısı) doğrudan cihazınızdan [Google Gizlilik Politikası](https://policies.google.com/privacy) kapsamında Google Gemini API'ye iletilir.
- **Kod İmzalama:** Windows ikili dosyaları için ücretsiz kod imzalama [SignPath.io](https://signpath.io/) tarafından, sertifika ise [SignPath Foundation](https://signpath.org/) tarafından sağlanmaktadır.

[↑ Başa dön](#top) · [English](#en) · [Deutsch](#de)

---

<a id="de"></a>

## 🇩🇪 Deutsch — Datenschutzerklärung

**DiskRadar AI** ist eine datenschutzorientierte Open-Source-Desktopanwendung.

- **Keine Telemetrie oder Datenerhebung:** DiskRadar AI erhebt, speichert, verkauft oder überträgt keinerlei Analyse-, Telemetrie-, Absturz- oder personenbezogene Daten an den Entwickler oder Dritte.
- **Rein lokaler Festplatten-Scan:** Das Scannen, Ordner-Folding und die SHA-256-Duplikaterkennung erfolgen vollständig lokal im Arbeitsspeicher Ihres Geräts. **Dateiinhalte werden niemals für die KI-Analyse gelesen oder hochgeladen.**
- **Optionale Gemini-API-Integration:** Die KI-Analyse ist vollständig optional (die App funktioniert auch offline mit der lokalen Regel-Engine). Wenn Sie Ihren eigenen Google-Gemini-API-Schlüssel hinterlegen:
  - Ihr API-Schlüssel wird lokal in einer AES-256-GCM + Argon2id-verschlüsselten `.env`-Datei auf Ihrem Gerät gespeichert und niemals mit dem Entwickler geteilt.
  - Es werden ausschließlich **benutzernamen-maskierte Pfade** (`/home/USER/...`, `/Users/USER/...`, `C:\Users\USER\...`) sowie Basis-Metadaten (Größe, Alter, Dateiendung, Dateianzahl) direkt von Ihrem Gerät gemäß der [Datenschutzerklärung von Google](https://policies.google.com/privacy) an die Google Gemini API gesendet.
- **Code-Signierung:** Die kostenlose Code-Signierung für Windows-Binärdateien wird von [SignPath.io](https://signpath.io/) bereitgestellt; das Zertifikat stammt von der [SignPath Foundation](https://signpath.org/).

[↑ Nach oben](#top) · [English](#en) · [Türkçe](#tr)

---
description: DiskRadar AI proje kuralları — her güncellemeden sonra otomatik git commit.
---

# Proje Kuralları

## Her Güncellemeden Sonra Commit

- Proje dosyalarında yapılan her güncellemeden (kod, dokümantasyon, yapılandırma vb.) sonra değişiklikleri beklemeden yerel git deposuna **commit** at.
- Her commit için yapılan değişikliği net biçimde özetleyen, anlamlı bir commit mesajı (tercihen Conventional Commits biçiminde: `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`) kullan.
- Kullanıcı açıkça istemedikçe uzak depoya (`git push`) gönderme; yalnızca yerel commit oluştur.

## Üç Dilli Dokümantasyon ve Sürüm Notları (EN / TR / DE)

- GitHub'da herkese açık olan tüm dokümantasyon ve sürüm notları (`README.md`, GitHub Release metinleri, tag açıklamaları vb.) her zaman sırasıyla **İngilizce → Türkçe → Almanca** olarak ve en üstte dil bağlantılarıyla hazırlanmalıdır.

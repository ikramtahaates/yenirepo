# Proje durumu

**Sürüm:** 0.1.0 · **Tarih:** 2026-12-08 · **Genel ilerleme:** ≈ %35

## Teknik fizibilite değerlendirmesi

| Hedef | Fizibilite | Durum |
|---|---|---|
| Canvas boyama motoru, telefonda akıcı | Yüksek | ✓ çalışıyor, kare < 1,5 ms (emülasyon) |
| İki mod, ortak altyapı | Yüksek | ✓ |
| Çevrimdışı PWA, ana ekrana yükleme | Yüksek | ✓ (gerçek iOS'ta doğrulanmalı) |
| Apple Pencil ile boyama | Yüksek | ✓ Pointer Events (gerçek cihazda doğrulanmalı) |
| Elle sembol çizme + tanıma | Orta | ✓ deneysel, kurallı tanıyıcı; gerçek el yazısıyla ayarlanmalı |
| Fotoğraftan otomatik şablon | Yüksek (illüstrasyon) / Orta (yüzlü fotoğraf) | ✓ çalışıyor; kişisel fotoğraflarla kalite ayarı gerekecek |
| 50+50 kaliteli özgün içerik | Orta (en çok emek gerektiren kısım) | 6+5 |
| Gerçek erişim kontrolü | Yüksek (Cloudflare Access) | belgelendi, kurulum sizde |

## Faz durumu

| Faz | Durum |
|---|---|
| 1 — MVP (mimari, ana ekran, motor, zoom/pan, kayıt, 5 boyama) | ✅ tamam (5+5 hedefi aşıldı: 6+5) |
| 2 — UX (arayüz, koleksiyonlar, favoriler, galeri, ipucu, geri alma, animasyon) | ✅ çekirdek tamam |
| 3 — Görsel üretim (algoritma, zorluk, kalite testleri, 20+20 içerik) | 🟡 algoritma + ölçümler tamam; içerik 6+5/20+20 |
| 4 — PWA (manifest, SW, çevrimdışı, simge, yayın) | 🟡 teknik tamam; yayın sizin hesabınızla |
| 5 — Kişiselleştirme (mesajlar, fotoğraflar, gizli koleksiyonlar, tarihler, mektup) | 🟡 altyapı tamam; içerik (gerçek mesajlar/fotoğraflar) sizde |
| 6 — Profesyonelleştirme (50+50, geometriler, optimizasyon, cihaz testleri) | ⬜ |

## Bilinen eksikler

- İçerik sayısı: 6 renkli + 5 monokrom. Hedef 50 + 50.
- “Çok kolay” (100–300 hücre) ve “Uzman” (5.000–15.000) seviyesinde yerleşik boyama yok.
- Kare dışı geometriler (nokta, altıgen, üçgen, mozaik, organik bölge) yok — mimari hazır.
- Sembol tanıyıcı yalnızca Klasik 6 sisteminde; gerçek Apple Pencil verisiyle ayarlanmadı.
- Atölye ana iş parçacığında çalışıyor (1024 px'e küçültme sayesinde < 100 ms); çok yavaş cihazda
  kısa donma olabilir → gerekirse Web Worker.
- İlk açılışta “Ana ekrana ekle” rehberi yok (belgede var).
- Rahatlatıcı arka plan sesleri yok (yalnızca kısa geri bildirim sesleri).
- Özel tarihler `personal.ts` içinde elle tanımlanıyor; uygulama içi düzenleyici yok.
- Galeride kolaj düzeni sabit (2 veya 3 sütun).

## Sonraki aşama (öneri sırası)

1. **Sizden gerekenler** (aşağıya bakın) → kişisel içerik.
2. İçerik üretimi: 20+20 hedefi için yeni özgün SVG sahneler; “Çok kolay” ve “Uzman” örnekleri.
3. Gerçek cihaz testleri → kalem tanıyıcı eşiklerini ayarlama.
4. Cloudflare Pages yayını (+ isteğe bağlı Access).
5. İlk açılış rehberi, rahatlatıcı ses seçenekleri, uygulama içi özel tarih düzenleyici.
6. Nokta/altıgen geometri (GeometryAdapter).

## Sizden gerekenler

- Sevgilinizin uygulamada görünecek **ismi/hitabı**, açılış ve mektup metni (uygulama içinden de girilebilir).
- **Özel tarihler** (yıldönümü, doğum günü…) ve o günlerde açılmasını istediğiniz mesajlar.
- “Bize Özel” için **fotoğraflar** — depoya değil, Atölye üzerinden sizin cihazınızda işlenecek.
- Yayın için bir **Cloudflare hesabı** (ve isterseniz Access için onun e-posta adresi; bu bilgi
  yalnızca Cloudflare panelinde girilir, depoya yazılmaz).

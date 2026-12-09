# Renkli Anlar ♡

Kişiye özel, **reklamsız, hesapsız ve çevrimdışı** çalışan bir dijital boyama hediyesi.
Tek bir PWA içinde iki oyun modu, **Anı Takvimi** (aylık temalar, günlük mini boyamalar, aylık madalyalar), **Yolculuğum** (günün boyaması, seri, rozetler, istatistikler,
isteğe bağlı haftalık hedefler) ve **100 eserlik bir koleksiyon** (50 renkli + 50 siyah-beyaz,
beş kategori, Çok Kolay'dan Ekstrem'e yedi seviye; kaynaklar CC0) vardır:

| | Renkli Dünya | Siyah Beyaz Dünya |
|---|---|---|
| Mekanik | Numaralı piksel karelere doğru rengi yerleştir | Numaralı hücrelere doğru sembolü (• / \ × ✳ ■) yerleştir |
| Giriş | **Akıllı manuel boyama** (kalem izi gerçekten boyar, %85'te otomatik tamamlanır) veya dokunarak doldurma | Kalemle **sembolü kendin çiz** (geometrik eşleştirme) veya dokunarak yerleştir |
| Sonuç | Canlı piksel illüstrasyon | Uzaktan gri ton, yakından gerçek mürekkep sembolleri |

Fotoğraflar **Atölye**'de cihaz üzerinde (Web Worker'da) otomatik olarak her iki türe de
dönüştürülür. Üç motor: **Doğal Piksel** (önerilen; alan ortalamasıyla küçültme + Lab renk
azaltma, ImageMagick ile hücre hücre aynı sonuç), **Klasik** (altı profil, 40'tan 400 hücreye,
96 renge kadar) ve **Sanatsal — deneysel** (iki aşamalı illüstrasyon). Hiçbiri yapay zekâ
kullanmaz. Zor ve üstü seviyelerde resim **dört bölüm halinde** sırayla boyanabilir.

**Sürüm:** 0.3.2 · Test yayını: Cloudflare Pages (`claude/akilli-boyama-motoru` dalı).

## Hızlı başlangıç

```bash
npm install
npm run dev          # geliştirme sunucusu (telefonda aynı ağdan açılabilir)
npm run build        # üretim derlemesi → dist/
npm run preview      # derlemeyi yerelde servis et
npm test             # birim testleri (vitest)
npm run e2e          # uçtan uca testler + ekran görüntüleri (önce build + preview, Playwright gerekir)
```

İçerik üretimi (yalnızca yeni yerleşik çizim eklerken; Playwright gerekir):

```bash
npm run content      # content-src/svg/*.svg → PNG → src/content/generated/templates.json
npx tsx scripts/build-calendar.ts    # v0.6.1 Anı Takvimi: content-src/takvim → src/content/generated/takvim.json + docs/KATALOG-TAKVIM.md
npx tsx scripts/build-collection.ts  # v0.4.0 koleksiyonu: content-src/koleksiyon → public/koleksiyon + catalog.json + docs/KATALOG-v040.md
npx tsx scripts/compare-algorithms.ts   # algoritma karşılaştırma raporu
npx tsx scripts/quality-report.ts       # v0.3.0 kalite raporu (docs/KALITE-RAPORU-v030.md)
npx tsx scripts/illustration-report.ts  # v0.3.1 illüstrasyon raporu
./scripts/fetch-test-images.sh && npx tsx scripts/natural-report.ts  # v0.3.2 kalite raporu (ImageMagick gerekir)
node scripts/update-test.mjs <eski-ref> # PWA güncelleme + kayıt koruma testi
npm run icons        # uygulama simgeleri
```

## Kişiselleştirme

- **Kod içinden:** `src/config/personal.ts` — uygulama adı, isim, karşılama mesajı, özel günler, mektup.
- **Uygulama içinden:** Ayarlar → Kişiselleştir (cihazda saklanır, koddakinin önüne geçer).
- **Kişisel fotoğraflar:** Atölye → fotoğraf seç → “Paket olarak indir” (isteğe bağlı parolalı) →
  dosyayı ona özel bir kanaldan gönder → o, Sürprizler → “Paket içe aktar”. Ayrıntılar: [docs/GIZLILIK.md](docs/GIZLILIK.md).

## Belgeler

- [docs/DURUM.md](docs/DURUM.md) — proje durumu, yol haritası, bilinen eksikler
- [docs/MIMARI.md](docs/MIMARI.md) — yazılım mimarisi ve klasör yapısı
- [docs/KARARLAR.md](docs/KARARLAR.md) — teknik karar kaydı (sohbetler arası devamlılık için)
- [docs/ALGORITMA-KARSILASTIRMA.md](docs/ALGORITMA-KARSILASTIRMA.md) — görüntü işleme ölçümleri
- [docs/KALITE-RAPORU-v032.md](docs/KALITE-RAPORU-v032.md) — Doğal Piksel ↔ Klasik ↔ Sanatsal, 16 görsel
- [docs/ILLUSTRASYON-RAPORU-v031.md](docs/ILLUSTRASYON-RAPORU-v031.md) — illüstrasyon ↔ doğrudan dönüşüm karşılaştırması
- [docs/ILLUSTRASYON-ARASTIRMA.md](docs/ILLUSTRASYON-ARASTIRMA.md) — klasik yöntemler, yerel model ve API seçenekleri
- [docs/KALITE-RAPORU-v030.md](docs/KALITE-RAPORU-v030.md) — v0.2.1 ↔ v0.3.0 görüntü kalitesi
- [docs/CIHAZ-TEST-LISTESI.md](docs/CIHAZ-TEST-LISTESI.md) — gerçek iPhone/iPad test listesi
- [docs/TEST-RAPORU.md](docs/TEST-RAPORU.md) — yapılan ve **yapılamayan** testler
- [docs/YAYINLAMA.md](docs/YAYINLAMA.md) — ücretsiz yayınlama ve telefona kurulum
- [docs/GIZLILIK.md](docs/GIZLILIK.md) — kişisel veriler ve fotoğraflar
- [CHANGELOG.md](CHANGELOG.md)

## Lisans ve içerik

Kod: hediye amaçlı özel proje. Yazı tipleri: Fraunces ve Nunito (SIL Open Font License, uygulamayla
birlikte gömülü; dış istek yok). Tüm yerleşik çizimler bu proje için sıfırdan SVG olarak çizilmiştir;
hiçbir telifli boyama kitabından kopyalanmamıştır.

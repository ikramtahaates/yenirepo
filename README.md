# Renkli Anlar ♡

Kişiye özel, **reklamsız, hesapsız ve çevrimdışı** çalışan bir dijital boyama hediyesi.
Tek bir PWA içinde iki oyun modu vardır:

| | Renkli Dünya | Siyah Beyaz Dünya |
|---|---|---|
| Mekanik | Numaralı piksel karelere doğru rengi yerleştir | Numaralı hücrelere doğru sembolü (• / \ × ✳ ■) yerleştir |
| Giriş | **Akıllı manuel boyama** (kalem izi gerçekten boyar, %85'te otomatik tamamlanır) veya dokunarak doldurma | Kalemle **sembolü kendin çiz** (geometrik eşleştirme) veya dokunarak yerleştir |
| Sonuç | Canlı piksel illüstrasyon | Uzaktan gri ton, yakından gerçek mürekkep sembolleri |

Fotoğraflar **Atölye**'de cihaz üzerinde otomatik olarak her iki türe de dönüştürülür.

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
npx tsx scripts/compare-algorithms.ts   # algoritma karşılaştırma raporu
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
- [docs/TEST-RAPORU.md](docs/TEST-RAPORU.md) — yapılan ve **yapılamayan** testler
- [docs/YAYINLAMA.md](docs/YAYINLAMA.md) — ücretsiz yayınlama ve telefona kurulum
- [docs/GIZLILIK.md](docs/GIZLILIK.md) — kişisel veriler ve fotoğraflar
- [CHANGELOG.md](CHANGELOG.md)

## Lisans ve içerik

Kod: hediye amaçlı özel proje. Yazı tipleri: Fraunces ve Nunito (SIL Open Font License, uygulamayla
birlikte gömülü; dış istek yok). Tüm yerleşik çizimler bu proje için sıfırdan SVG olarak çizilmiştir;
hiçbir telifli boyama kitabından kopyalanmamıştır.

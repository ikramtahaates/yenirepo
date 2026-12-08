# İllüstrasyon dönüşümü raporu — v0.3.1

_Otomatik üretildi: `npx tsx scripts/illustration-report.ts` (2026-12-08). Test görselleri: content-src/test-images/KAYNAK.md._

> **Önemli:** v0.3.1 illüstrasyon dönüşümü **klasik görüntü işlemedir** (kenar koruyan süzgeç, graf tabanlı bölütleme, yüz/ten sezgileri, hücre gölgelendirme, renk uyumu, çizgi). Öğrenilmiş bir model (yapay zekâ) kullanmaz; "yapay zekâ stil aktarımı" değildir. Yapay zekâ seçenekleri ayrı bir belgede değerlendirildi: [ILLUSTRASYON-ARASTIRMA.md](ILLUSTRASYON-ARASTIRMA.md).

**Boyama keyfi ölçüleri** (hücre düzeyinde): **Bölge** = aynı renkli bitişik hücre grubu; **Ort. bölge** = bölge başına ortalama hücre (büyük → sakin, geniş alanlar); **Kırıntı** = 4 hücreden küçük bölgelerdeki hücrelerin oranı (düşük → daha az didik didik iş); **Geçiş** = komşu hücre çiftlerinde renk değişimi oranı (düşük → daha az parçalı). **SSIM** fotoğrafa yapısal benzerliktir: illüstrasyon bilinçli olarak fotoğraftan uzaklaştığı için düşük olması beklenir; estetik ölçüsü değildir.

## 1. Başarı ölçütü: 10.800 hücre / 24 renk illüstrasyon ↔ 120.000 hücre doğrudan dönüşüm

Her satırda soldan sağa: **orijinal** · **v0.3.0 doğrudan, 300×400 (120.000 hücre, 80 renk)** · **v0.3.0 doğrudan, 90×120, 24 renk** (aynı hücre bütçesi) · **v0.3.1 illüstrasyon (1. aşama)** · **v0.3.1 boyama şablonu, 90×120, 24 renk** (tarz: Animasyon). Hepsi aynı ekran boyutunda.

| Görsel | Yöntem | Hücre | Renk | Bölge | Ort. bölge | Kırıntı | Geçiş | SSIM | Süre |
|---|---|---|---|---|---|---|---|---|---|
| astronot | Doğrudan 300×400 | 120.000 | 71 | 4.366 | 27,5 | %2,1 | %23,1 | 0.797 | 685 ms |
| astronot | Doğrudan 90×120 | 10.800 | 23 | 729 | 14,8 | %5,6 | %26,8 | 0.626 | 272 ms |
| astronot | **İllüstrasyon 90×120** | 10.800 | 23 | 165 | 65,5 | %0,8 | %16,5 | 0.449 | 833 ms |
| gözlük-sakal | Doğrudan 300×400 | 120.000 | 51 | 610 | 196,7 | %0,5 | %6,5 | 0.934 | 939 ms |
| gözlük-sakal | Doğrudan 90×120 | 10.800 | 22 | 110 | 98,2 | %0,5 | %10,9 | 0.886 | 249 ms |
| gözlük-sakal | **İllüstrasyon 90×120** | 10.800 | 24 | 111 | 97,3 | %0,4 | %10,0 | 0.810 | 722 ms |
| kedi | Doğrudan 300×400 | 120.000 | 65 | 5.610 | 21,4 | %2,1 | %29,8 | 0.779 | 685 ms |
| kedi | Doğrudan 90×120 | 10.800 | 24 | 671 | 16,1 | %3,3 | %33,4 | 0.613 | 97 ms |
| kedi | **İllüstrasyon 90×120** | 10.800 | 22 | 205 | 52,7 | %1,1 | %17,0 | 0.494 | 1631 ms |
| kahve | Doğrudan 300×400 | 120.000 | 58 | 2.450 | 49,0 | %1,3 | %17,8 | 0.904 | 510 ms |
| kahve | Doğrudan 90×120 | 10.800 | 24 | 367 | 29,4 | %2,5 | %23,2 | 0.723 | 190 ms |
| kahve | **İllüstrasyon 90×120** | 10.800 | 24 | 239 | 45,2 | %1,6 | %17,7 | 0.574 | 746 ms |
| roket | Doğrudan 300×400 | 120.000 | 58 | 2.116 | 56,7 | %1,0 | %11,1 | 0.910 | 468 ms |
| roket | Doğrudan 90×120 | 10.800 | 22 | 213 | 50,7 | %1,5 | %12,8 | 0.845 | 156 ms |
| roket | **İllüstrasyon 90×120** | 10.800 | 20 | 71 | 152,1 | %0,3 | %6,4 | 0.779 | 561 ms |

![başarı ölçütü](previews/v031-basari-olcutu.png)

## 2. Tarzlar (90×120, 24 renk)

Üst satır: 1. aşama illüstrasyon; alt satır: boyama şablonu. Soldan sağa: Animasyon İllüstrasyonu · Minimalist Portre · Pastel İllüstrasyon · Retro Piksel Sanatı · Siyah Beyaz İllüstrasyon.

**astronot:** Animasyon İllüstrasyonu 23 renk / 165 bölge / kırıntı %0,8 · Minimalist Portre 24 renk / 82 bölge / kırıntı %0,1 · Pastel İllüstrasyon 24 renk / 157 bölge / kırıntı %0,6 · Retro Piksel Sanatı 23 renk / 305 bölge / kırıntı %2,4 · Siyah Beyaz İllüstrasyon 6 renk / 217 bölge / kırıntı %1,2 · 

![tarzlar astronot](previews/v031-tarzlar-astronot.png)

**gözlük-sakal:** Animasyon İllüstrasyonu 24 renk / 111 bölge / kırıntı %0,4 · Minimalist Portre 19 renk / 72 bölge / kırıntı %0,3 · Pastel İllüstrasyon 22 renk / 74 bölge / kırıntı %0,3 · Retro Piksel Sanatı 24 renk / 139 bölge / kırıntı %1,1 · Siyah Beyaz İllüstrasyon 6 renk / 61 bölge / kırıntı %0,3 · 

![tarzlar gözlük-sakal](previews/v031-tarzlar-sentetik.png)

## 3. Öncelikli kalite hedefleri (Animasyon tarzı)

| Görsel | Boyut | Renk | Bölge | Ort. bölge | Kırıntı | Geçiş | Süre |
|---|---|---|---|---|---|---|---|
| astronot | 60×80 | 13 | 89 | 53,9 | %1,1 | %16,3 | 599 ms |
| astronot | 90×120 | 19 | 171 | 63,2 | %0,9 | %16,7 | 318 ms |
| astronot | 150×200 | 28 | 572 | 52,4 | %1,2 | %15,2 | 752 ms |
| gözlük-sakal | 60×80 | 13 | 74 | 64,9 | %1,2 | %11,5 | 443 ms |
| gözlük-sakal | 90×120 | 20 | 100 | 108,0 | %0,4 | %9,6 | 675 ms |
| gözlük-sakal | 150×200 | 28 | 240 | 125,0 | %0,6 | %6,1 | 996 ms |
| kedi | 60×80 | 14 | 105 | 45,7 | %1,2 | %14,6 | 1390 ms |
| kedi | 90×120 | 19 | 202 | 53,5 | %1,1 | %17,0 | 1280 ms |
| kedi | 150×200 | 27 | 459 | 65,4 | %1,0 | %14,9 | 1581 ms |

_Soldan sağa: 60×80 / 14 renk · 90×120 / 20 renk · 150×200 / 28 renk._

![boyutlar](previews/v031-boyutlar.png)

## 4. Klasik yöntemlerin karşılaştırması (astronot, 90×120, 24 renk)

Soldan sağa: **A** v0.3.0 doğrudan (bilateral + K-Means) · **B** Kuwahara süzgeci + K-Means · **C** yalnız bölütleme + düz renk (yüz, gölge, çizgi, konu ayrımı kapalı) · **D** C + konu/arka plan ayrımı ve yüz tonları · **E** tam hat (D + hücre gölgesi + çizgiler + renk uyumu). Üst satır tamamlanmış şablon, alt satır yüz yakın plan.

| Yöntem | Bölge | Ort. bölge | Kırıntı | Geçiş | SSIM |
|---|---|---|---|---|---|
| A | 729 | 14,8 | %5,6 | %26,8 | 0.626 |
| B | 596 | 18,1 | %4,1 | %24,0 | 0.597 |
| C | 102 | 105,9 | %0,7 | %9,1 | 0.487 |
| D | 90 | 120,0 | %0,5 | %8,8 | 0.492 |
| E | 165 | 65,5 | %0,8 | %16,5 | 0.449 |

![yöntemler](previews/v031-yontemler.png)

## 5. Monokrom: doğrudan ↔ illüstrasyon kaynağı (90×120, Ton 8, gerçek semboller)

Her çiftte solda v0.3.0 doğrudan, sağda v0.3.1 illüstrasyon kaynağı (Animasyon; sağdan ikinci: Siyah Beyaz İllüstrasyon).

| Görsel | Kaynak | Bölge | Ort. bölge | Kırıntı | Geçiş |
|---|---|---|---|---|---|
| astronot | Doğrudan | 814 | 13,3 | %7,6 | %25,2 |
| astronot | İllüstrasyon (Animasyon) | 645 | 16,7 | %6,2 | %18,1 |
| astronot | Siyah Beyaz İllüstrasyon | 1046 | 10,3 | %11,0 | %25,3 |
| gözlük-sakal | Doğrudan | 257 | 42,0 | %2,4 | %10,0 |
| gözlük-sakal | İllüstrasyon (Animasyon) | 507 | 21,3 | %5,2 | %12,6 |
| gözlük-sakal | Siyah Beyaz İllüstrasyon | 331 | 32,6 | %3,3 | %10,2 |

![monokrom](previews/v031-monokrom.png)


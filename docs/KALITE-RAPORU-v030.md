# Görüntü kalitesi raporu — v0.3.0

_Otomatik üretildi: `npx tsx scripts/quality-report.ts` (2026-12-08). Test görselleri: content-src/test-images/KAYNAK.md._

**Ölçüler.** ΔE₀₀: küçültülmüş kaynağa ortalama renk farkı (düşük iyi). **SSIM**: sonuç hücre başına 4 px çizilip aynı boyuttaki gerçek kaynakla karşılaştırılır (yapısal benzerlik, yüksek iyi). **Kenar**: Sobel kenar haritalarının korelasyonu. **Tekil**: hiçbir komşusuyla aynı numarayı paylaşmayan hücre. Monokromda **SSIM (uzak)**: gerçek semboller çizilir, ekrandaki gibi (sRGB) hücre başına ortalanır ve kaynağın parlaklığıyla karşılaştırılır.

> Sayısal ölçüler tek başına başarı ölçütü değildir: kenar korelasyonu, kaynağın kenar yumuşatmasını (antialiasing) referans aldığı için keskin konturları cezalandırabilir. Her satır görsellerle birlikte değerlendirilmiştir.

## 1. Renkli: v0.2.1 ↔ v0.3.0 (120 hücre, 36 renk)

| Görsel | Tür | Profil | Sürüm | ΔE₀₀ | SSIM | Kenar | Tekil | Süre |
|---|---|---|---|---|---|---|---|---|
| astronot | Gerçek portre fotoğrafı | — | v0.2.1 | 4.15 | 0.623 | 0.488 | 42 | 170 ms |
| astronot | Gerçek portre fotoğrafı | portre | v0.3.0 | 3.99 | 0.656 | 0.442 | 294 | 473 ms |
| anime | Animasyon illüstrasyonu | — | v0.2.1 | 1.84 | 0.863 | 0.558 | 38 | 98 ms |
| anime | Animasyon illüstrasyonu | anime | v0.3.0 | 1.90 | 0.855 | 0.439 | 158 | 336 ms |
| kedi | Hayvan fotoğrafı | — | v0.2.1 | 3.20 | 0.640 | 0.333 | 0 | 96 ms |
| kedi | Hayvan fotoğrafı | genel | v0.3.0 | 3.33 | 0.653 | 0.345 | 2 | 245 ms |
| roket | Karmaşık arka plan | — | v0.2.1 | 2.42 | 0.793 | 0.450 | 0 | 90 ms |
| roket | Karmaşık arka plan | manzara | v0.3.0 | 2.41 | 0.793 | 0.437 | 26 | 336 ms |
| kahve | Nesne / karmaşık arka plan | — | v0.2.1 | 3.26 | 0.616 | 0.463 | 29 | 105 ms |
| kahve | Nesne / karmaşık arka plan | genel | v0.3.0 | 2.55 | 0.620 | 0.411 | 54 | 312 ms |
| manzara | Manzara illüstrasyonu | — | v0.2.1 | 1.57 | 0.873 | 0.484 | 12 | 83 ms |
| manzara | Manzara illüstrasyonu | manzara | v0.3.0 | 0.99 | 0.873 | 0.369 | 5 | 328 ms |

![v0.2.1 ↔ v0.3.0](previews/v030-renk-v021-v030.png)

_Her çiftte solda v0.2.1, sağda v0.3.0 (astronot · anime · kedi)._

**Yüz detayı (2× büyütülmüş):** astronot v0.2.1 · v0.3.0 · anime v0.2.1 · v0.3.0

![yüzler](previews/v030-yuz-yakin.png)

## 2. Renkli: çözünürlük karşılaştırması (v0.3.0)

| Görsel | Seviye | Izgara | Hücre | Renk | ΔE₀₀ | SSIM | Tekil | Süre |
|---|---|---|---|---|---|---|---|---|
| astronot | Zor | 120×120 | 14.400 | 29 | 4.71 | 0.642 | 305 | 402 ms |
| astronot | Uzman | 200×200 | 40.000 | 39 | 3.84 | 0.721 | 487 | 317 ms |
| astronot | Usta | 300×300 | 90.000 | 55 | 3.39 | 0.778 | 75 | 332 ms |
| astronot | Ekstrem | 400×400 | 160.000 | 73 | 3.02 | 0.806 | 78 | 683 ms |
| anime | Zor | 90×120 | 10.800 | 23 | 1.84 | 0.856 | 164 | 303 ms |
| anime | Uzman | 150×200 | 30.000 | 24 | 1.70 | 0.899 | 276 | 658 ms |
| anime | Usta | 225×300 | 67.500 | 38 | 1.94 | 0.931 | 975 | 361 ms |
| anime | Ekstrem | 300×400 | 120.000 | 38 | 1.62 | 0.948 | 1105 | 709 ms |

**Yüz bölgesi, 120 · 200 · 300 · 400 hücre (Zor · Uzman · Usta · Ekstrem):**

![çözünürlük](previews/v030-cozunurluk.png)

## 3. Monokrom: v0.2.1 ↔ v0.3.0 (120 hücre)

| Görsel | Sürüm | Sistem | SSIM (uzak) | Tekil | Süre |
|---|---|---|---|---|---|
| astronot | v0.2.1 | classic6 | 0.740 | 476 | 279 ms |
| astronot | v0.3.0 | ton8 | 0.770 | 495 | 508 ms |
| anime | v0.2.1 | classic6 | 0.748 | 188 | 106 ms |
| anime | v0.3.0 | ton6 | 0.854 | 385 | 378 ms |
| kedi | v0.2.1 | classic6 | 0.735 | 386 | 199 ms |
| kedi | v0.3.0 | ton8 | 0.749 | 217 | 158 ms |
| roket | v0.2.1 | classic6 | 0.439 | 168 | 109 ms |
| roket | v0.3.0 | ton8 | 0.678 | 115 | 353 ms |
| kahve | v0.2.1 | classic6 | 0.682 | 466 | 140 ms |
| kahve | v0.3.0 | ton8 | 0.745 | 366 | 353 ms |
| manzara | v0.2.1 | classic6 | 0.669 | 63 | 61 ms |
| manzara | v0.3.0 | ton8 | 0.796 | 99 | 261 ms |

![monokrom](previews/v030-mono-v021-v030.png)

_Gerçek sembol çıktıları (3 px/hücre). Her çiftte solda v0.2.1 Klasik 6, sağda v0.3.0 Ton sistemi._

## 4. Monokrom: çözünürlük karşılaştırması (v0.3.0, astronot)

| Seviye | Izgara | Sistem | SSIM (uzak) | Tekil | Süre |
|---|---|---|---|---|---|
| Zor | 120×120 | ton8 | 0.770 | 495 | 441 ms |
| Uzman | 200×200 | ton8 | 0.736 | 984 | 285 ms |
| Usta | 300×300 | ton10 | 0.710 | 2062 | 194 ms |
| Ekstrem | 400×400 | ton10 | 0.703 | 2748 | 334 ms |

**Yüz bölgesi, gerçek semboller, 120 · 200 · 300 · 400 hücre:**

![monokrom çözünürlük](previews/v030-mono-cozunurluk.png)


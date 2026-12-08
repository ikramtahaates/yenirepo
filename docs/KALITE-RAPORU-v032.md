# Görüntü kalitesi raporu — v0.3.2 Doğal Piksel

_Otomatik üretildi: `npx tsx scripts/natural-report.ts` (2026-12-08). Dış test görselleri `scripts/fetch-test-images.sh` ile PyPI paketlerinden çıkarılır ve depoya eklenmez; lisanslar aşağıda._

**Karşılaştırma koşulları:** her görsel için aynı kırpma, aynı çözünürlük (90×120 veya 120×90 = **10.800 hücre**) ve aynı renk bütçesi. Doğal Piksel'e "en fazla 32 renk" verilir; gerçek renk sayısı (ör. 27) Klasik ve Sanatsal motorlara da aynen verilir. Sanatsal: Animasyon tarzı; tablolarda uygulamadaki davranıştan bağımsız ham v0.3.1 çıktısı gösterilir (uygulamada hazır illüstrasyonlara uygulanmaz).

**Ölçüler:** ΔE₀₀ = hücre rengi ↔ aynı hücrenin alan ortalamalı kaynak rengi (düşük iyi). SSIM = şablon hücre başına 4 px çizilip kaynakla yapısal benzerlik (yüksek iyi). Tekil = hiçbir komşusuyla aynı renkte olmayan hücre. Bölge = aynı renkli bitişik hücre grubu. **Sayılar tek başına karar vermez; görseller birlikte değerlendirildi.**

## 0. ImageMagick referansıyla eşdeğerlik

`convert input -filter Box -resize WxH! base.png` + `convert base.png -quantize Lab +dither -colors 32 out.png` (ImageMagick 6.9.12 Q16) ile TypeScript motorunun çıktısı hücre hücre karşılaştırıldı.

| Görsel | Hücre | IM renk | TS renk | Aynı hücre (küçültme) | Aynı hücre (son çıktı) |
|---|---|---|---|---|---|
| astronot | 90×120 | 27 | 27 | %100,00 | %100,00 |
| portre-2 | 90×120 | 31 | 31 | %100,00 | %100,00 |
| portre-3 | 90×120 | 29 | 29 | %100,00 | %100,00 |
| gozluklu | 90×120 | 32 | 32 | %100,00 | %100,00 |
| sakalli | 90×120 | 24 | 24 | %100,00 | %100,00 |
| cift | 120×90 | 32 | 32 | %100,00 | %100,00 |
| ic-mekan | 90×120 | 30 | 30 | %100,00 | %100,00 |
| kamera | 104×104 | 21 | 21 | %100,00 | %100,00 |
| anime | 90×120 | 27 | 27 | %100,00 | %100,00 |
| baykus | 90×120 | 22 | 22 | %100,00 | %100,00 |
| kedi | 90×120 | 32 | 32 | %100,00 | %100,00 |
| kahve | 120×90 | 31 | 31 | %100,00 | %100,00 |
| roket | 90×120 | 30 | 30 | %100,00 | %100,00 |
| tapinak | 120×90 | 25 | 25 | %100,00 | %100,00 |
| cicek | 120×90 | 32 | 32 | %100,00 | %100,00 |
| daglar | 120×90 | 29 | 29 | %99,90 | %96,10 |

## 1. Motorlar: v0.3.0 Klasik ↔ v0.3.1 Sanatsal ↔ v0.3.2 Doğal Piksel

| Görsel | Tür | Motor | Renk | ΔE₀₀ | SSIM | Tekil | Bölge | Süre |
|---|---|---|---|---|---|---|---|---|
| astronot | Tek kişilik portre | v0.3.0 Klasik | 26 | 5,59 | 0.641 | 211 | 776 | 323 ms |
| astronot | Tek kişilik portre | v0.3.1 Sanatsal | 26 | 11,18 | 0.449 | 16 | 169 | 532 ms |
| astronot | Tek kişilik portre | **v0.3.2 Doğal** | 27 | 4,18 | 0.658 | 1266 | 2.083 | 24 ms |
| portre-2 | Tek kişilik portre, koyu ten | v0.3.0 Klasik | 30 | 4,71 | 0.657 | 181 | 694 | 334 ms |
| portre-2 | Tek kişilik portre, koyu ten | v0.3.1 Sanatsal | 31 | 9,13 | 0.468 | 21 | 209 | 688 ms |
| portre-2 | Tek kişilik portre, koyu ten | **v0.3.2 Doğal** | 31 | 3,93 | 0.694 | 874 | 1.537 | 56 ms |
| portre-3 | Yaşlı erkek, boy portre | v0.3.0 Klasik | 25 | 4,31 | 0.671 | 79 | 468 | 318 ms |
| portre-3 | Yaşlı erkek, boy portre | v0.3.1 Sanatsal | 27 | 8,67 | 0.500 | 10 | 176 | 459 ms |
| portre-3 | Yaşlı erkek, boy portre | **v0.3.2 Doğal** | 29 | 4,02 | 0.689 | 744 | 1.298 | 77 ms |
| gozluklu | Gözlüklü portre | v0.3.0 Klasik | 31 | 4,55 | 0.687 | 312 | 749 | 324 ms |
| gozluklu | Gözlüklü portre | v0.3.1 Sanatsal | 31 | 9,42 | 0.538 | 30 | 220 | 410 ms |
| gozluklu | Gözlüklü portre | **v0.3.2 Doğal** | 32 | 3,48 | 0.726 | 1175 | 1.874 | 44 ms |
| sakalli | Gözlüklü ve sakallı (sentetik) | v0.3.0 Klasik | 22 | 3,10 | 0.886 | 26 | 110 | 197 ms |
| sakalli | Gözlüklü ve sakallı (sentetik) | v0.3.1 Sanatsal | 24 | 6,07 | 0.810 | 14 | 111 | 501 ms |
| sakalli | Gözlüklü ve sakallı (sentetik) | **v0.3.2 Doğal** | 24 | 2,74 | 0.884 | 314 | 468 | 39 ms |
| cift | Çift portresi (iki kamu malı portre birleştirildi) | v0.3.0 Klasik | 32 | 5,39 | 0.638 | 259 | 768 | 282 ms |
| cift | Çift portresi (iki kamu malı portre birleştirildi) | v0.3.1 Sanatsal | 32 | 9,64 | 0.460 | 22 | 228 | 387 ms |
| cift | Çift portresi (iki kamu malı portre birleştirildi) | **v0.3.2 Doğal** | 32 | 4,20 | 0.687 | 1073 | 1.747 | 52 ms |
| ic-mekan | Karmaşık arka plan (iç mekân) | v0.3.0 Klasik | 29 | 4,58 | 0.705 | 77 | 543 | 261 ms |
| ic-mekan | Karmaşık arka plan (iç mekân) | v0.3.1 Sanatsal | 30 | 10,66 | 0.524 | 27 | 221 | 447 ms |
| ic-mekan | Karmaşık arka plan (iç mekân) | **v0.3.2 Doğal** | 30 | 3,96 | 0.722 | 848 | 1.532 | 94 ms |
| kamera | Siyah-beyaz fotoğraf, kişi | v0.3.0 Klasik | 15 | 2,12 | 0.685 | 33 | 315 | 199 ms |
| kamera | Siyah-beyaz fotoğraf, kişi | v0.3.1 Sanatsal | 15 | 5,38 | 0.587 | 7 | 108 | 342 ms |
| kamera | Siyah-beyaz fotoğraf, kişi | **v0.3.2 Doğal** | 21 | 0,64 | 0.758 | 1711 | 2.639 | 31 ms |
| anime | Hazır animasyon illüstrasyonu | v0.3.0 Klasik | 21 | 3,63 | 0.855 | 174 | 339 | 194 ms |
| anime | Hazır animasyon illüstrasyonu | v0.3.1 Sanatsal | 21 | 7,36 | 0.783 | 15 | 108 | 389 ms |
| anime | Hazır animasyon illüstrasyonu | **v0.3.2 Doğal** | 27 | 2,47 | 0.883 | 635 | 839 | 36 ms |
| baykus | Hazır illüstrasyon | v0.3.0 Klasik | 10 | 2,68 | 0.844 | 106 | 184 | 164 ms |
| baykus | Hazır illüstrasyon | v0.3.1 Sanatsal | 19 | 6,29 | 0.737 | 21 | 206 | 306 ms |
| baykus | Hazır illüstrasyon | **v0.3.2 Doğal** | 22 | 0,55 | 0.888 | 872 | 1.113 | 37 ms |
| kedi | Evcil hayvan | v0.3.0 Klasik | 32 | 3,54 | 0.616 | 3 | 723 | 60 ms |
| kedi | Evcil hayvan | v0.3.1 Sanatsal | 24 | 6,88 | 0.494 | 27 | 206 | 904 ms |
| kedi | Evcil hayvan | **v0.3.2 Doğal** | 32 | 2,90 | 0.689 | 1970 | 3.280 | 30 ms |
| kahve | Nesne, karmaşık arka plan | v0.3.0 Klasik | 30 | 3,63 | 0.642 | 50 | 441 | 208 ms |
| kahve | Nesne, karmaşık arka plan | v0.3.1 Sanatsal | 26 | 10,20 | 0.483 | 35 | 196 | 392 ms |
| kahve | Nesne, karmaşık arka plan | **v0.3.2 Doğal** | 31 | 2,61 | 0.701 | 1767 | 2.494 | 30 ms |
| roket | Karmaşık sahne | v0.3.0 Klasik | 26 | 2,77 | 0.847 | 12 | 238 | 115 ms |
| roket | Karmaşık sahne | v0.3.1 Sanatsal | 24 | 7,41 | 0.779 | 3 | 71 | 386 ms |
| roket | Karmaşık sahne | **v0.3.2 Doğal** | 30 | 2,24 | 0.859 | 457 | 820 | 34 ms |
| tapinak | Manzara / mimari | v0.3.0 Klasik | 24 | 6,24 | 0.589 | 123 | 668 | 222 ms |
| tapinak | Manzara / mimari | v0.3.1 Sanatsal | 24 | 10,78 | 0.481 | 16 | 148 | 320 ms |
| tapinak | Manzara / mimari | **v0.3.2 Doğal** | 25 | 4,82 | 0.627 | 1057 | 1.774 | 44 ms |
| cicek | Doğa | v0.3.0 Klasik | 31 | 3,83 | 0.801 | 58 | 531 | 199 ms |
| cicek | Doğa | v0.3.1 Sanatsal | 23 | 9,36 | 0.638 | 9 | 111 | 311 ms |
| cicek | Doğa | **v0.3.2 Doğal** | 32 | 3,54 | 0.808 | 736 | 1.384 | 27 ms |
| daglar | Manzara illüstrasyonu | v0.3.0 Klasik | 23 | 2,44 | 0.868 | 7 | 94 | 173 ms |
| daglar | Manzara illüstrasyonu | v0.3.1 Sanatsal | 23 | 7,74 | 0.764 | 2 | 111 | 265 ms |
| daglar | Manzara illüstrasyonu | **v0.3.2 Doğal** | 29 | 1,53 | 0.888 | 331 | 489 | 24 ms |

**Dikey görseller** — her satırda: orijinal · v0.3.0 Klasik · v0.3.1 Sanatsal · v0.3.2 Doğal Piksel (90×120):

![dikey](previews/v032-motorlar-dikey.png)

**Yatay / kare görseller:**

![yatay](previews/v032-motorlar-yatay.png)

**Yüzler yakından** (hücre başına 8 px; aynı sıra):

![yüzler](previews/v032-yuzler.png)

## 2. Doğal Piksel: renk bütçesi (90×120)

| Görsel | En fazla | Gerçek | ΔE₀₀ | SSIM | Tekil | Bölge |
|---|---|---|---|---|---|---|
| astronot | 24 | 21 | 4,76 | 0.638 | 863 | 1535 |
| astronot | 28 | 25 | 4,32 | 0.651 | 1110 | 1844 |
| astronot | 32 | 27 | 4,18 | 0.658 | 1266 | 2083 |
| astronot | 36 | 31 | 4,10 | 0.660 | 1346 | 2179 |
| gozluklu | 24 | 23 | 3,89 | 0.713 | 885 | 1465 |
| gozluklu | 28 | 28 | 3,72 | 0.717 | 1028 | 1656 |
| gozluklu | 32 | 32 | 3,48 | 0.726 | 1175 | 1874 |
| gozluklu | 36 | 34 | 3,43 | 0.729 | 1220 | 1944 |
| portre-2 | 24 | 24 | 4,55 | 0.691 | 902 | 1549 |
| portre-2 | 28 | 27 | 4,05 | 0.690 | 863 | 1512 |
| portre-2 | 32 | 31 | 3,93 | 0.694 | 874 | 1537 |
| portre-2 | 36 | 34 | 3,73 | 0.705 | 914 | 1624 |

_Soldan sağa: en fazla 24 · 28 · 32 · 36 renk._

![renk bütçesi](previews/v032-renk-butcesi.png)

## 3. Tekil hücre temizliği (Doğal Piksel, en fazla 32 renk)

| Görsel | Kapalı: tekil | Hafif: tekil | Değişen hücre | ΔE₀₀ kapalı → hafif |
|---|---|---|---|---|
| astronot | 1266 | 1212 | 49 | 4,18 → 4,18 |
| portre-2 | 874 | 758 | 114 | 3,93 → 3,93 |
| portre-3 | 744 | 695 | 50 | 4,02 → 4,02 |
| gozluklu | 1175 | 1112 | 66 | 3,48 → 3,48 |
| sakalli | 314 | 314 | 0 | 2,74 → 2,74 |
| cift | 1073 | 1073 | 0 | 4,20 → 4,20 |

## 4. Monokrom: v0.3.0 ↔ Doğal (90×120, Ton 8, gerçek semboller)

Her çiftte solda v0.3.0 monokrom motoru (portre profili), sağda Doğal yaklaşım (Box küçültme → algısal parlaklık → gerçek sembol tonları; yerel kontrast, keskinleştirme ve benek temizliği yok).

| Görsel | Motor | Tekil | Dağılım (koyudan açığa) |
|---|---|---|---|
| astronot | v0.3.0 | 374 | 100/110/925/2433/2378/1801/1292/1761 |
| astronot | Doğal | 492 | 101/162/1184/2033/2036/1995/1291/1998 |
| gozluklu | v0.3.0 | 449 | 136/86/219/567/1978/1914/1187/4713 |
| gozluklu | Doğal | 559 | 143/141/158/510/1861/1915/714/5358 |
| portre-2 | v0.3.0 | 362 | 81/131/282/791/1315/2405/4709/1086 |
| portre-2 | Doğal | 480 | 79/166/303/656/1004/2434/3109/3049 |
| anime | v0.3.0 | 386 | 66/5364/226/98/246/371/2691/1738 |
| anime | Doğal | 401 | 54/4734/834/202/170/284/2147/2375 |

![monokrom](previews/v032-monokrom.png)

## Test koleksiyonu ve lisanslar

| Ad | Tür | Lisans |
|---|---|---|
| astronot | Tek kişilik portre | Kamu malı (NASA) |
| portre-2 | Tek kişilik portre, koyu ten | Kamu malı (ABD hükümeti resmî portresi) |
| portre-3 | Yaşlı erkek, boy portre | Kamu malı (ABD hükümeti fotoğrafı) |
| gozluklu | Gözlüklü portre | Kamu malı (ABD Donanması) |
| sakalli | Gözlüklü ve sakallı (sentetik) | Proje (özgün çizim) |
| cift | Çift portresi (iki kamu malı portre birleştirildi) | Kamu malı |
| ic-mekan | Karmaşık arka plan (iç mekân) | Kamu malı (ABD hükümeti fotoğrafı) |
| kamera | Siyah-beyaz fotoğraf, kişi | CC0 (Lav Varshney) |
| anime | Hazır animasyon illüstrasyonu | Proje (özgün çizim) |
| baykus | Hazır illüstrasyon | Proje (özgün çizim) |
| kedi | Evcil hayvan | CC0 (Stefan van der Walt) |
| kahve | Nesne, karmaşık arka plan | CC0 (Rachel Michetti) |
| roket | Karmaşık sahne | Kamu malı (SpaceX/NASA) |
| tapinak | Manzara / mimari | CC BY 2.0 (danielbuechele, Flickr) |
| cicek | Doğa | CC BY 2.0 (vultilion, Flickr) |
| daglar | Manzara illüstrasyonu | Proje (özgün çizim) |

Hazır illüstrasyon algılaması: anime, baykus, daglar → Sanatsal motor bunları yeniden illüstrasyona dönüştürmez.

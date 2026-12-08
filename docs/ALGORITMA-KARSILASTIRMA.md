# Algoritma karşılaştırması

_Otomatik üretildi: `npx tsx scripts/compare-algorithms.ts`. Kaynaklar: content-src/svg altındaki özgün illüstrasyonlar._

Ölçütler:
- **ΔE₀₀**: küçültülmüş kaynak ile şablon arasındaki ortalama algısal renk farkı (CIEDE2000; ~2 altı zor fark edilir).
- **Tekil**: komşularının hiçbiriyle aynı numarayı paylaşmayan hücre sayısı (çok olursa boyama yorucu olur).
- **Bölge**: 4-bağlantılı tek renk bölge sayısı.

## Renkli mod

| Kaynak | Yöntem | Renk | Temizlik | Dither | ΔE₀₀ | Tekil | Bölge | ms |
|---|---|---|---|---|---|---|---|---|
| ay-isigi | K-Means 16 | 10 | ✓ | — | 1.64 | 3 | 40 | 49 |
| ay-isigi | K-Means 16, temizlik yok | 10 | — | — | 1.37 | 57 | 103 | 16 |
| ay-isigi | Median Cut 16 | 11 | ✓ | — | 1.68 | 4 | 38 | 15 |
| ay-isigi | K-Means 8 | 8 | ✓ | — | 1.79 | 2 | 35 | 11 |
| ay-isigi | K-Means 16 + dither | 10 | ✓ | 0.8 | 1.82 | 3 | 49 | 19 |
| balonlar | K-Means 16 | 15 | ✓ | — | 4.08 | 8 | 45 | 13 |
| balonlar | K-Means 16, temizlik yok | 16 | — | — | 3.85 | 55 | 99 | 9 |
| balonlar | Median Cut 16 | 15 | ✓ | — | 3.79 | 10 | 53 | 9 |
| balonlar | K-Means 8 | 8 | ✓ | — | 5.68 | 10 | 36 | 6 |
| balonlar | K-Means 16 + dither | 15 | ✓ | 0.8 | 4.11 | 7 | 44 | 6 |
| baykus | K-Means 16 | 12 | ✓ | — | 2.16 | 0 | 58 | 8 |
| baykus | K-Means 16, temizlik yok | 12 | — | — | 1.18 | 209 | 288 | 6 |
| baykus | Median Cut 16 | 10 | ✓ | — | 2.12 | 2 | 72 | 8 |
| baykus | K-Means 8 | 8 | ✓ | — | 2.46 | 0 | 51 | 6 |
| baykus | K-Means 16 + dither | 12 | ✓ | 0.8 | 2.31 | 0 | 68 | 8 |
| deniz-feneri | K-Means 16 | 15 | ✓ | — | 3.21 | 5 | 44 | 5 |
| deniz-feneri | K-Means 16, temizlik yok | 16 | — | — | 3.11 | 28 | 72 | 5 |
| deniz-feneri | Median Cut 16 | 13 | ✓ | — | 4.53 | 6 | 45 | 6 |
| deniz-feneri | K-Means 8 | 8 | ✓ | — | 6.01 | 10 | 37 | 7 |
| deniz-feneri | K-Means 16 + dither | 15 | ✓ | 0.8 | 3.26 | 9 | 46 | 6 |
| fincan-mum | K-Means 16 | 9 | ✓ | — | 1.29 | 0 | 37 | 7 |
| fincan-mum | K-Means 16, temizlik yok | 9 | — | — | 1.15 | 38 | 84 | 9 |
| fincan-mum | Median Cut 16 | 7 | ✓ | — | 1.56 | 0 | 37 | 13 |
| fincan-mum | K-Means 8 | 8 | ✓ | — | 1.32 | 0 | 42 | 9 |
| fincan-mum | K-Means 16 + dither | 9 | ✓ | 0.8 | 1.54 | 0 | 38 | 7 |
| gul | K-Means 16 | 10 | ✓ | — | 2.00 | 0 | 33 | 7 |
| gul | K-Means 16, temizlik yok | 10 | — | — | 1.44 | 118 | 179 | 7 |
| gul | Median Cut 16 | 8 | ✓ | — | 2.01 | 0 | 33 | 7 |
| gul | K-Means 8 | 7 | ✓ | — | 1.82 | 0 | 36 | 7 |
| gul | K-Means 16 + dither | 10 | ✓ | 0.8 | 2.07 | 0 | 30 | 8 |
| gunbatimi-daglar | K-Means 16 | 16 | ✓ | — | 2.50 | 4 | 52 | 13 |
| gunbatimi-daglar | K-Means 16, temizlik yok | 16 | — | — | 2.21 | 61 | 124 | 7 |
| gunbatimi-daglar | Median Cut 16 | 16 | ✓ | — | 3.57 | 3 | 50 | 6 |
| gunbatimi-daglar | K-Means 8 | 8 | ✓ | — | 3.48 | 6 | 38 | 6 |
| gunbatimi-daglar | K-Means 16 + dither | 16 | ✓ | 0.8 | 2.58 | 5 | 54 | 6 |
| gunbatiminda-iki-kisi | K-Means 16 | 15 | ✓ | — | 2.56 | 12 | 44 | 11 |
| gunbatiminda-iki-kisi | K-Means 16, temizlik yok | 15 | — | — | 2.35 | 38 | 83 | 10 |
| gunbatiminda-iki-kisi | Median Cut 16 | 15 | ✓ | — | 3.36 | 10 | 48 | 12 |
| gunbatiminda-iki-kisi | K-Means 8 | 8 | ✓ | — | 3.80 | 6 | 27 | 10 |
| gunbatiminda-iki-kisi | K-Means 16 + dither | 15 | ✓ | 0.8 | 2.60 | 14 | 47 | 10 |
| pencerede-kahve | K-Means 16 | 15 | ✓ | — | 2.80 | 4 | 48 | 11 |
| pencerede-kahve | K-Means 16, temizlik yok | 15 | — | — | 2.58 | 45 | 103 | 11 |
| pencerede-kahve | Median Cut 16 | 12 | ✓ | — | 4.54 | 3 | 44 | 11 |
| pencerede-kahve | K-Means 8 | 8 | ✓ | — | 4.06 | 3 | 29 | 9 |
| pencerede-kahve | K-Means 16 + dither | 14 | ✓ | 0.8 | 2.84 | 5 | 47 | 10 |
| uyuyan-kedi | K-Means 16 | 15 | ✓ | — | 2.84 | 7 | 45 | 7 |
| uyuyan-kedi | K-Means 16, temizlik yok | 16 | — | — | 2.46 | 66 | 122 | 6 |
| uyuyan-kedi | Median Cut 16 | 11 | ✓ | — | 3.52 | 6 | 37 | 7 |
| uyuyan-kedi | K-Means 8 | 8 | ✓ | — | 3.85 | 5 | 28 | 7 |
| uyuyan-kedi | K-Means 16 + dither | 15 | ✓ | 0.8 | 2.93 | 7 | 48 | 6 |

**Ortalama (tüm kaynaklar):**

| Yöntem | ΔE₀₀ | Tekil hücre |
|---|---|---|
| K-Means 16 | 2.51 | 4.3 |
| K-Means 16, temizlik yok | 2.17 | 71.5 |
| Median Cut 16 | 3.07 | 4.4 |
| K-Means 8 | 3.43 | 4.2 |
| K-Means 16 + dither | 2.61 | 5.0 |

Görsel karşılaştırma (soldan sağa: K-Means 16 · K-Means 16, temizlik yok · Median Cut 16 · K-Means 8 · K-Means 16 + dither):

![kedi](previews/karsilastirma-renk-uyuyan-kedi.png)

![dağlar](previews/karsilastirma-renk-gunbatimi-daglar.png)

## Monokrom mod

| Kaynak | Eşleme | Dither | Sistem | Ort. ton hatası | Tekil | Dağılım (açık→koyu) |
|---|---|---|---|---|---|---|
| baykus | histogram (varsayılan) | — | classic6 | 0.27 | 84 | 253/481/495/310/242/139 |
| baykus | doğrusal | — | classic6 | 0.26 | 70 | 396/856/193/248/153/74 |
| baykus | gerçek ton | — | classic6 | 0.25 | 69 | 68/239/359/490/524/240 |
| baykus | histogram + Bayer | ordered | classic6 | 0.29 | 288 | 244/483/504/300/264/125 |
| baykus | histogram + Floyd–Steinberg | diffusion | classic6 | 0.29 | 243 | 249/478/498/309/267/119 |
| baykus | histogram, CLAHE/keskinlik yok | — | classic6 | 0.27 | 87 | 261/503/484/317/218/137 |
| baykus | Tarama 8 | — | hatch8 | 0.26 | 122 | 188/317/365/360/210/228/178/74 |
| baykus | Noktalama 6 | — | stipple6 | 0.27 | 84 | 253/481/495/310/242/139 |
| ay-isigi | histogram (varsayılan) | — | classic6 | 0.24 | 17 | 164/157/410/655/619/299 |
| ay-isigi | doğrusal | — | classic6 | 0.22 | 23 | 160/39/72/190/1296/547 |
| ay-isigi | gerçek ton | — | classic6 | 0.23 | 21 | 95/52/21/21/221/1894 |
| ay-isigi | histogram + Bayer | ordered | classic6 | 0.27 | 257 | 161/159/411/646/624/303 |
| ay-isigi | histogram + Floyd–Steinberg | diffusion | classic6 | 0.27 | 238 | 152/164/422/644/617/305 |
| ay-isigi | histogram, CLAHE/keskinlik yok | — | classic6 | 0.25 | 14 | 166/124/399/643/647/325 |
| ay-isigi | Tarama 8 | — | hatch8 | 0.24 | 16 | 148/61/182/341/484/450/400/238 |
| ay-isigi | Noktalama 6 | — | stipple6 | 0.24 | 17 | 164/157/410/655/619/299 |
| uyuyan-kedi | histogram (varsayılan) | — | classic6 | 0.24 | 21 | 85/326/269/433/471/240 |
| uyuyan-kedi | doğrusal | — | classic6 | 0.24 | 32 | 70/217/220/177/649/491 |
| uyuyan-kedi | gerçek ton | — | classic6 | 0.22 | 24 | 50/14/13/172/411/1164 |
| uyuyan-kedi | histogram + Bayer | ordered | classic6 | 0.26 | 166 | 95/317/264/424/491/233 |
| uyuyan-kedi | histogram + Floyd–Steinberg | diffusion | classic6 | 0.26 | 123 | 97/312/280/424/476/235 |
| uyuyan-kedi | histogram, CLAHE/keskinlik yok | — | classic6 | 0.24 | 23 | 81/319/261/383/503/277 |
| uyuyan-kedi | Tarama 8 | — | hatch8 | 0.24 | 48 | 72/216/208/185/289/335/339/180 |
| uyuyan-kedi | Noktalama 6 | — | stipple6 | 0.24 | 21 | 85/326/269/433/471/240 |
| gul | histogram (varsayılan) | — | classic6 | 0.26 | 59 | 295/519/524/322/184/76 |
| gul | doğrusal | — | classic6 | 0.24 | 67 | 700/876/130/85/117/12 |
| gul | gerçek ton | — | classic6 | 0.25 | 52 | 236/353/487/464/232/148 |
| gul | histogram + Bayer | ordered | classic6 | 0.29 | 247 | 285/533/522/319/190/71 |
| gul | histogram + Floyd–Steinberg | diffusion | classic6 | 0.28 | 217 | 284/522/521/336/189/68 |
| gul | histogram, CLAHE/keskinlik yok | — | classic6 | 0.26 | 77 | 294/556/539/283/187/61 |
| gul | Tarama 8 | — | hatch8 | 0.25 | 89 | 211/361/390/378/267/144/130/39 |
| gul | Noktalama 6 | — | stipple6 | 0.26 | 59 | 295/519/524/322/184/76 |

Görsel karşılaştırma (üst sıra: histogram (varsayılan) · doğrusal · gerçek ton · histogram + Bayer; alt sıra: histogram + Floyd–Steinberg · histogram, CLAHE/keskinlik yok · Tarama 8 · Noktalama 6):

![baykuş](previews/karsilastirma-mono-baykus.png)

![ay](previews/karsilastirma-mono-ay-isigi.png)

## Sonuç ve varsayılan seçimler

- **Renkli:** K-Means++ (Lab) Median Cut'tan ortalama ~0,5 ΔE₀₀ daha doğru. Küçük bölge temizliği tekil hücreleri ~%94 azaltırken ΔE'yi yalnızca ~0,3 artırıyor; yüksek kontrastlı ayrıntılar (göz, yıldız) korunuyor. Dither tekil hücreleri artırıyor ve kaliteyi iyileştirmiyor → varsayılan kapalı.
- **Monokrom:** histogram eşitleme açık zeminli konularda (baykuş, fincan) en tanınabilir sonucu ve en dengeli sembol dağılımını veriyor; koyu zeminli sahnelerde (ay, kedi) doğrusal eşleme daha iyi. Floyd–Steinberg ton geçişini yumuşatıyor ama tek hücreli benekleri belirgin artırıyor → boyama için varsayılan kapalı. Ayrıntı: docs/KARARLAR.md (K-6, K-7).

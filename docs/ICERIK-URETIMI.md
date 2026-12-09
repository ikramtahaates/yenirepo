# İçerik üretim yöntemi — mini eserler (v0.6.1 takvim, v0.7.0 Mini Dünya)

## Neden hedef çözünürlükte çizim
16–48 piksellik bir boyamada her piksel bir şekil kararıdır. Fotoğraf ya da sahne görselini
küçültmek (StockCake araştırması, KARARLAR K-25) okunaksız lekeler veriyor. Bu yüzden mini eserler
hedef çözünürlükte **elle, özgün olarak** metin ızgarası şeklinde çizildi. Hiçbir telifli çizim,
oyun karakteri ya da marka kopyalanmadı; Anı Takvimi'nin 31 eseri yeniden kullanılmadı (derleyici
ad çakışmasını reddeder).

## Kaynak biçim (`content-src/mini/<kategori>.txt`)
```
== tavsan|renkli|Pamuk Tavşan|ayna
renk P=#f6c6d6
renk W=#ffffff
....WW..
...WPPW.
nokta 5,3=K
```
- `== anahtar|renkli veya sb|Başlık[|ayna|aynaxy]` — `ayna` satırların sol yarısını sağa aynalar.
- `renk X=#hex` (siyah-beyazda tonlar), `.` saydam.
- `nokta x,y=X` aynalamadan sonra tek piksel (göz, ışıltı).

## Derleme (`npx tsx scripts/build-mini.ts`)
1. Ayrıştırma (`scripts/lib/sprites.ts`, takvimle ortak): boş kenarlar kırpılır, kısa resimler
   en az 16 piksele tamamlanır (`padToMin`).
2. Değiştirilmemiş **Doğal Piksel** motoru bu çözünürlükte birebir dönüştürür; saydam alanlar BLANK
   olur, kullanılmayan renkler atılır.
3. Denetimler (hata varsa derleme durur): her kategoride 10 renkli + 10 siyah-beyaz, benzersiz
   kimlik (`n-<kategori>-<anahtar>`) ve başlık, uzun kenar 16–48, renkli eserde 6–20 renk,
   tanımsız renk yok.
4. Çıktılar: `src/content/generated/mini.json` (tek manifest, 62 KB), `docs/KATALOG-MINI.md`
   (kategori × tür tablosu) ve `docs/katalog/mini-<kategori>.png` (üst sıra renkli, alt sıra
   siyah-beyaz) — görsel denetim bu paftalarla toplu yapılır.

## Kalite döngüsü
Paftalar tek seferde gözden geçirildi; zayıf bulunan 10 eser yeniden çizildi, 1'i değiştirildi
(el yazısı mektup → makas), 11 renkli esere vurgu/gölge tonu eklendi (renk sayısı ≥ 6). Değişmeyen
eserler yeniden incelenmedi.

## Yeni eser eklemek
İlgili `.txt` dosyasına blok ekle → `npx tsx scripts/build-mini.ts` → paftaya bak →
`npx vitest run tests/v070.test.ts`. Kimlik bir kez yayımlandıktan sonra değiştirilmemeli
(ilerleme kimliğe bağlıdır).

# Test raporu — v0.1.0

## Otomatik testler

### Birim testleri (`npm test`) — 44/44 ✓
- Kodlama: RLE ve bit dizisi gidiş-dönüş, uzun koşular, boyut hatası.
- Yerleşik içerik: ≥5+5 şablon, hepsi çözülüyor, benzersiz id, ikiz bağları.
- Oyun mantığı (Board): yanlış renk/BLANK boyanmaz, darbe geri alma/iptal, renk ve resim bitiş
  olayları, kayıtlı ilerlemeden geri yükleme, ipucu araması.
- Viewport: yakınlaştırmada odak sabit, ekran→hücre dönüşümü.
- Renk bilimi: CIEDE2000 Sharma et al. referans çiftleri (3 ondalık), Lab↔sRGB.
- Renk azaltma: K-Means tekrarlanabilirliği, K-Means/Median Cut doğruluğu, küçük bölge temizliğinin
  yüksek kontrastlı ayrıntıyı (göz bebeği) koruması.
- Dönüştürme hatları: en-boy oranı, palet sınırı, sabit palet, saydamlık, K-Means ≥ Median Cut;
  monokrom gradyanda tek yönlü ton, tüm sistem × titreşim kombinasyonları, benek ölçümü.
- Sembol kalibrasyonu: her sistemde mürekkep oranı kesin artan ve hedefe ±0,03; `/` ile `\` farklı gri.
- El çizimi tanıma: nokta, `/` (iki yön), `\`, titrek çizgi, ±30° eğiklik, ×, ✳ (3 ve 4 çizgi),
  ■ karalama, anlamsız karalamanın reddi.
- Kayıt: IndexedDB (fake-indexeddb), favoriler, yedek dışa aktarma ve birleştirerek geri yükleme
  (daha ileri ilerleme kazanır, yeni ilerleme silinmez), şifreli paket (doğru/yanlış parola).

Testler sırasında bulunan ve düzeltilen hatalar:
1. 4 çizgili ✳ yıldızı mürekkep kapsamı yüzünden ■ sanılıyordu → kural sırası düzeltildi.
2. Sembol kalibrasyonu kaba örneklemede hedeften %1,6'ya kadar sapıyordu → örnekleme 80×80.
3. Orta yakınlaştırmada kare süresi 28–35 ms idi (rakam çizimi) → önbellekli numara katmanı, 0,4 ms.
4. Sıra tabanlı histogram eşleme düz alanları yapay olarak bölüyordu → CDF tabanlı eşleme.

### Uçtan uca (`npm run e2e`) — 24/24 ✓
Masaüstü Chromium'da Playwright **cihaz emülasyonu** (iPhone 13, iPad Pro 11 dikey+yatay, Pixel 7),
CDP ile gerçek dokunma (çoklu parmak) ve kalem (`pointerType: pen`) olayları:

| Kontrol | Sonuç |
|---|---|
| Ana ekran, karşılama mesajı, iki dünya | ✓ |
| Renkli dünyada 6 boyama, başlıklar sürprizi bozmuyor | ✓ |
| İki parmakla yakınlaştırma (8,9 → 37,6 px/hücre) ve kıstırmanın boyama yapmaması | ✓ |
| Yanlış renk boyamıyor / doğru renk dokunarak boyuyor | ✓ |
| Parmakla sürükleyerek art arda boyama, geri alma | ✓ |
| İpucu kamerayı ilgili hücreye götürüyor | ✓ |
| Sayfa yeniden yüklenince ilerleme korunuyor | ✓ |
| Tamamlama: kutlama, galeriye düşme, tam ekran görüntüleyici | ✓ |
| Koyu tema | ✓ |
| **İnternet kapalıyken** uygulamanın açılması ve boyama ekranı | ✓ |
| Siyah Beyaz Dünya (5 boyama) | ✓ |
| Kalem: yanlış sembol (`\`) reddediliyor, doğru sembol (`/`) tanınıp işleniyor | ✓ |
| iPad yatay düzen | ✓ |
| Atölye: fotoğraftan iki şablon, cihaza kayıt, Sürprizlerde gizli görünüm | ✓ |
| Kare çizim süresi (56×56 monokrom; 6/14/40 px hücre) | 0,14 / 0,37 / 0,27 ms ✓ |

Ekran görüntüleri: `docs/screenshots/` (gerçek çalışan uygulamadan; konsept çizim değildir).

## YAPILAMAYAN testler (açıkça)

Bu ortamda fiziksel cihaz yoktur. Aşağıdakiler **test edilmedi**; gerçek cihazda denenmeli:

- Gerçek iPhone/iPad'de **Safari** ve ana ekrana eklenmiş PWA (emülasyon Chromium motorudur, WebKit değil).
- Gerçek **Apple Pencil**: basınç/eğim, avuç içi reddinin gerçek kullanımda yeterliliği, çizim gecikmesi,
  el çizimi tanımanın farklı el yazılarındaki başarı oranı.
- Gerçek Android cihazda Chrome kurulumu; düşük donanımlı telefonda akıcılık (ölçümler masaüstü
  CPU'da yazılımsal canvas ile yapıldı).
- iOS'ta depolama silinme davranışı, uzun süreli kullanımda veri kalıcılığı.
- Uygulama güncellemesinin gerçek bir yayın üzerinden akışı (service worker güncellemesi yerel
  önizlemede tetiklenmedi; yalnızca ilk kurulum ve çevrimdışı açılış doğrulandı).
- Ses ve titreşimin gerçek cihazda hissi.
- 15.000 hücrelik “Uzman” şablonlar: henüz bu boyutta yerleşik içerik yok (en büyük 3.136 hücre).

## Gerçek cihaz test listesi (öneri)
1. iPhone Safari → Ana Ekrana Ekle → uçak modu → aç → boya → kapat → aç (ilerleme duruyor mu?).
2. iPad + Pencil → Siyah Beyaz Dünya → “Çiz” → her sembolü 10'ar kez çiz; tanınmayanları not et.
3. Pencil ile çizerken avucunu ekrana koy; istemsiz boyama oluyor mu?
4. İki parmakla hızlı kıstırma yaparken istemsiz hücre boyanıyor mu?
5. Atölye → kendi fotoğrafınla “İkisi” → önizleme kalitesi, yüzlerin durumu.

# v0.8.2 — Aşama 2 görev planı (onay bekliyor)

Dal: `claude/v082-deneyim` (v0.8.1 `616f839` üzerinden). Bu belge onaylanmadan geliştirme başlamaz.
v0.8.1'in canlıya alınması ve v0.8.2'nin yayını ayrı ayrı onaya bağlıdır.

## Değişmeyecekler
- Aşama 1 düzeltmeleri (bölüme giriş yakınlaşması, araç satırı, Keşfet filtre düzeni, Atölye alt çubuğu,
  ad sarma, `--dim` değerleri) geri alınmaz; her görev bunların e2e kontrolleriyle birlikte doğrulanır.
- Boyama motoru (PaintSession, Board, Renderer, InputController), Doğal Piksel ve diğer dönüşüm
  motorları, kayıt sistemi (IndexedDB, sıfırlama kuşağı), yolculuk defterinin hesaplama kuralları,
  eser kimlikleri ve hücre haritaları değişmez. Yalnız görsel katman, düzen ve okuma.
- Yeni bağımlılık, harici sunucu, analitik yok.

## Mevcut durumdan bulgular (kod taraması)
- CSS'te değişken dışı **118** sabit renk satırı; koyu temaya özel yalnız **6** kural. Ay başlıkları,
  madalya yuvaları, mektup kartları, kutlama parçacıkları ve takvim kartları açık renklere sabit.
- **13** farklı kırılım noktası (480/560/640/700/768/820/900/1100 …): tablet düzeni parça parça.
- Tablette boyama paleti yan konuma yalnız ayardan alınabiliyor (varsayılan alt); 900 px altı
  tablet dikeyde yan panel yok; ana sayfa ve kütüphane tablette telefon düzeninin genişletilmişi.
- Yolculuğum: "Son 7 gün" yalnız dakika çubukları (veri yokken büyük boş kutu), "Son 30 gün" ikili
  noktalar; haftalık/aylık eğilim yok; ilk kullanım açıklaması yok.
- **15** animasyon tanımı; süre/eğri değerleri dağınık (0.22–0.45 sn, farklı eğriler); ekran geçişi
  her sayfada aynı kayma; sekme değişiminde ve kart açılışında geçiş yok.

## Görevler ve bağımlılıklar

### G0 · Temel: tasarım belirteçlerinin tamamlanması (diğer bütün görevlerin önkoşulu)
- Kırılım noktalarını 4 belirtece indir: telefon < 600, küçük tablet 600–899, tablet 900–1199,
  geniş ≥ 1200 (yön: `orientation`). Mevcut kuralları bunlara taşı (görünüm değişmeden).
- Sabit renkleri anlamsal değişkenlere taşı (ör. `--paper`, `--seal`, `--medal-*`, `--month-ink`,
  `--chart-*`); her biri için koyu değer.
- Hareket belirteçleri: `--dur-1/2/3` (120/200/320 ms), `--ease-out`, `--ease-in-out`, `--ease-spring`.
- **Kabul:** e2e 251/251 ve önce/sonra paftalarında görünür fark yok (yalnız yeniden düzenleme).

### G1 · iPad ve tablet deneyimi (öncelik 1) — G0'a bağlı
1. **Boyama (en önemli):** ≥ 900 px yatay ve iPad dikeyde (≥ 768 px) palet ve araçlar varsayılan
   olarak tuvalin yanında; Ayarlar'daki "Palet konumu" seçimi saygın kalır ("Alt" seçen alt görür).
   Yan panelde: yöntem, geri al, kaydırma eli, büyük renk ızgarası (3 sütun), kalan sayılar. Tuval
   kalan alanın tamamı; tablette bölüme giriş çalışma ölçeği dokunma yerine Apple Pencil'a uygun
   (daha küçük hücre, ör. 16 px).
2. **Ana sayfa:** ≥ 900 px'te iki sütun: solda karşılama + kaldığın yer + günün boyaması, sağda dünyalar
   (2×2) + ilerleme alanı; ekran tek bakışta sığar.
3. **Keşfet / dünyalar / Albümüm:** sütun sayısı kart genişliğine göre (en az ~170 px), 1366 px'te 6;
   filtre satırı ve arama aynı satıra; alt panel tablette ortada pencere (mevcut) ama genişliği sabit.
4. **Atölye:** ≥ 900 px'te önizleme solda, ayarlar sağda (5 adım korunur); kırpma alanı daha büyük.
5. **Alt gezinme:** tablette yüzen kapsül korunur; yatayda içerik genişliğine ortalanır, boyama ve
   odak adımlarında gizli kalır. Yatay telefon (≤ 500 px yükseklik) için daha alçak çubuk.
6. **Yön değişimi:** dikey ↔ yatay dönüşte tuval yeniden sığdırma/konum koruma, kaydırma konumu.
- **Kabul:** 768×1024, 1024×768, 1024×1366, 1366×1024, 834×1194 (iPad 11) görünümlerinde taşma yok,
  boş büyük alan yok (içerik genişliği oranı ölçülür), boyamada tuval alanı v0.8.1'e göre ≥ %15 büyük,
  dokunma hedefleri ≥ 44 px; iPad'de kalem ve parmak davranışı e2e ile aynı.

### G2 · Koyu tema (öncelik 2) — G0'a bağlı; G1 ile paralel yürür
1. Ekran ekran denetim listesi (22 ekran/durum: ana sayfa, Keşfet, dünyalar, boyama + menü + bölüm
   paneli + tamamlanma, takvim + ay başlıkları, Bize Özel + mektup + özel gün, Hazırla, hediye paketi,
   Albümüm + görüntüleyici, Yolculuğum, Ayarlar + sıfırlama pencereleri, Atölye 5 adım, boş durumlar,
   bildirimler).
2. Ay başlıkları (açık degrade + koyu yazı): koyu temada koyu degrade + açık yazı, motif aynı.
3. Mektup ve zarf: kağıt açık kalır (kasıtlı), çevresindeki örtü ve kart zemini koyuya uyum.
4. Madalya, rozet, mühür, kutlama parçacıkları: koyu zemine göre doygunluk ve parlaklık.
5. Kartın zeminden ayrışması: koyu temada yüzey kademeleri (`--surface` / `-2` / `-3`) arası en az
   ~1.15:1 parlaklık farkı ve ince kenar.
6. Sistem çubukları: `theme-color`, açılış ekranı, iOS durum çubuğu stili koyuda doğru.
- **Kabul:** otomatik kontrast denetimi (aşağıda) iki temada geçer; koyu tema paftası 22 ekranın
  tamamını içerir ve gözle incelenir.

### G3 · Yolculuğum grafikleri (öncelik 3) — G0'a bağlı; G2'den sonra (renkler)
Yalnız kayıtlı veriden; hesaplama kuralları değişmez, yalnız defterdeki günler okunur. Örnek veya
uydurma istatistik gösterilmez.
1. **Son 7 gün:** dakika çubukları + gün başına boyanan hücre; bugünün vurgusu; çubuğa dokununca
   o günün değeri. Veri yoksa küçük, açıklayıcı boş durum ("İlk boyamandan sonra burada günlerin
   görünecek"), kocaman boş kutu değil.
2. **Son 30 gün:** ikili nokta yerine yoğunluk takvimi (4 ton, hücre sayısına göre), hafta başlangıcı
   pazartesi, ay adları.
3. **Haftalık eğilim (yeni, mevcut veriden):** son 8 haftanın toplam dakikası küçük çizgi/çubuk;
   en az 2 haftalık veri yoksa gösterilmez.
4. **Özet kartlarının hiyerarşisi:** tek büyük öne çıkan değer (bu haftanın boyaması), yanında
   seri; diğerleri ikincil satırda.
5. **İlk kullanım:** her bölümde bir cümlelik açıklama, veri gelince kendiliğinden kaybolur.
6. Grafiklerin ekran okuyucu metni ve mobilde (320 px) yatay taşmaması.
- **Kabul:** boş defter, 1 gün, 10 gün, 60 gün verisiyle birim testi (UI toplama işlevleri saf
  fonksiyon olarak `core/`'da) + e2e; grafik değerleri defterle birebir.

### G4 · Animasyon ve geçişler (öncelik 4) — G0'a bağlı; G1–G3'ten sonra
1. Ekran geçişleri: ileri/geri yönüne göre kısa kayma + saydamlık (≤ 200 ms); sekme değişiminde
   yalnız saydamlık; kaydırma konumu korunur.
2. Kart dokunuşu ve basma geri bildirimi tek tip (ölçek 0.97, 120 ms).
3. Alt panel: aşağı sürükleyerek kapatma (telefonda), açılış/kapanış eğrisi tutarlı.
4. Tamamlanma: tuvalden pencereye geçişte resmin büyüyerek yerleşmesi; rozet/madalya bildirimi
   yumuşak giriş-çıkış.
5. Mektup zarfı ve özel gün açılışı: zamanlama ve eğri ince ayarı (içerik değişmez).
6. Bölüm geçişi kamera animasyonu ile G1'deki tablet ölçeğinin uyumu.
- Kurallar: hiçbir animasyon etkileşimi beklettmez (≤ 320 ms; zarf hariç), yalnız `transform` ve
  `opacity` (düzen değiştiren animasyon yok), Hareketi Azalt'ta süre ve gecikme 0.
- **Kabul:** e2e'de Hareketi Azalt açıkken bütün yeni geçişlerin süresi 0; 4× CPU yavaşlatmada geçiş
  sırasında kare aralığı < 50 ms; performans ölçümleri v0.8.1'den kötü değil.

### G5 · Son görsel kalite ve erişilebilirlik (öncelik 5) — G1–G4'e bağlı, en son
1. **Otomatik kontrast denetimi (yeni e2e):** her ekranda görünür metin için ön plan/arka plan
   kontrastı ölçülür: normal metin ≥ 4.5:1, büyük metin ve arayüz bileşenleri (çip kenarı, seçili
   durum, ikon) ≥ 3:1; iki tema.
2. Odak sırası ve görünür odak halkası (klavye/iPad klavyesi), pencere ve alt panellerde odak tuzağı
   ve kapanışta odağın geri dönmesi.
3. Ekran okuyucu: düğme adları, ilerleme göstergeleri, grafik özetleri, canlı bölgeler (bildirim).
4. Yazı boyutu: tarayıcı/iOS metin büyütmede (%130) taşma ve kesilme yok.
5. Tipografi, boşluk ve kart düzeni son geçişi: belirteç dışı boşluk/boyut değerlerinin temizlenmesi,
   başlık hiyerarşisinin ekranlar arası eşitlenmesi, gereksiz kart kaldırma.
6. Performans son ölçümü ve ana paket: gerekirse içerik manifestlerinin ayrı dosyaya alınması
   (ana JS gzip < 134 KB hedefi; davranış değişmez, çevrimdışı önbellekte).
- **Kabul:** kontrast ve odak denetimleri iki temada geçer; 7 genişlik × 2 tema × tüm ekranlar
  taşma denetimi; önce/sonra paftaları (telefon, tablet, koyu) gözle incelenir.

## Bağımlılık sırası
```
G0 ─┬─> G1 (tablet) ──┐
    ├─> G2 (koyu) ────┼─> G3 (Yolculuğum) ─> G4 (animasyon) ─> G5 (kalite + erişilebilirlik) ─> yayın onayı
    └─────────────────┘
```
G1 ve G2 paralel yürüyebilir; G3 renkleri G2'den alır; G4 tablet düzeninin ve grafiklerin üstüne
gelir; G5 en son bütün ekranları birlikte denetler. Her görevin sonunda: tür denetimi, birim, tam e2e,
güncelleme testleri (v0.8.1 → v0.8.2, v0.7.0 → v0.8.2), öne geliş testi ve ara commit.

## Test planı (ek)
- Yeni e2e: iPad yatay/dikey (5 görünüm) boyama yan paneli ve tuval alanı; yön değişimi; koyu tema
  ekran turu; kontrast; odak; Yolculuğum boş/az/çok veri; Hareketi Azalt geçiş süreleri; metin %130.
- Mevcut 251 kontrol ve Aşama 1'in 10 kontrolü her görevde korunur.
- Performans: v0.8.1 referansı (ana sayfa ~388 ms, Renkli Dünya ~471 ms, boyamayı açma ~70 ms,
  ana JS gzip 134 KB), aynı yöntemle dönüşümlü ölçüm.
- Paftalar: `docs/tasarim/v082/` altında telefon / tablet (yatay+dikey) / koyu tema, önce-sonra.

## Riskler
- Tablette paletin varsayılan olarak yana alınması mevcut kullanıcı ayarını değiştirmemeli: yalnız
  ayarı hiç değiştirmemiş kullanıcıda yeni varsayılan ("otomatik") geçerli olur; bu ayar alanına
  yeni bir değer (`auto`) eklemeyi gerektirir — kayıt biçimi geriye uyumlu (bilinmeyen değer = alt).
- Ekran geçiş animasyonları kaydırma konumunu koruma mantığıyla çakışabilir; G4'te ölçülerek yapılır.
- Gerçek iPad ve Apple Pencil davranışı emülasyonla tam doğrulanamaz; cihaz test listesi genişletilir.

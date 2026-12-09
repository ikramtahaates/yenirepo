# Değişiklik günlüğü

## 0.8.1 — Aşama 1: temel kalite ve işlevsel iyileştirmeler (onay bekliyor)

Dal `claude/v081-kalite` (v0.8.0'dan, `def5da2`). v0.8.0 `claude/v080-arayuz` dalında aynen duruyor.
Motor algoritmaları, kayıt biçimi ve eser verileri değişmedi.

### Düzeltildi
- **Bölümlü eserde boş gri alan:** bölüme girişte kamera bölümü sığdırınca büyük eserlerde 2–4 px/hücre
  kalıyor, soluklaştırma katmanı da bölümü griye boğuyordu. Artık bölüme girişte (açılış ve geçişler)
  seçili rengin ilk hücresine okunur bir ölçekte (22 px/hücre) yakınlaşılıyor; kayıtlı yakınlaştırma
  korunuyor. Soluklaştırma hafifletildi.
- Koyu temada soluk hücrelerin numaraları okunmuyordu.
- Güncelleme/çevrimdışı bildirimi boyamada üst çubuğun düğmeleriyle çakışabiliyordu.

### İyileştirildi
- **Boyama ekranı:** Dokun/Boya ikon + metin (360 px ve üstü), etkin yöntem dolu mor; araçlar ikincil,
  palet birincil (52 px renk daireleri, seçili renkte belirgin halka); yakınlaştırma kapsülü + ayrı
  "sığdır"; boyarken sayfa kaydırması ve çekip yenileme kapalı; bölüm göstergesine dokununca dört
  bölümün durumu; üst satır kısaldı, genel ilerleme çubukta.
- **Keşfet:** arama + tek çip satırı (Keşfet'te tür, dünyalarda kategori) + filtre düğmesi; durum,
  yeni sıralama seçenekleri, kategori, tür ve zorluk alt panelde; etkin filtreler satırda
  kaldırılabilir çip.
- **Atölye:** alt düğme çubuğu düz zeminli ve içerik arkasına girmiyor; klavye açıkken gizleniyor;
  zorluk listesi dar ekranda süreyi alta alıyor.
- **Telefon:** eser ve dünya adları kesilmek yerine iki satıra sarılıyor.

### Testler ve ölçümler
Birim 250/250 · uçtan uca 251/251 (10 yeni) · v0.8.0 → v0.8.1 güncelleme 9/9 · v0.7.0 → v0.8.1
güncelleme 9/9 · öne geliş güncellemesi 8/8. Performans v0.8.0 ile aynı (dönüşümlü 3 ölçüm ortancası):
ana sayfa 393 → 388 ms, Renkli Dünya 486 → 471 ms, boyamayı açma 75 → 70 ms; ana JS gzip 134 KB.
Gerçek iPhone/iPad'de test **edilmedi**.

## 0.8.0 — Büyük arayüz ve kullanıcı deneyimi dönüşümü (tasarım onayı bekliyor)

v0.7.0 korunuyor: `claude/surum-v0.7.0`. Motorlar (boyama, Doğal Piksel, Klasik, Sanatsal), 231 yerleşik
eser, kimlikler, hücre haritaları, kayıtlar, sıfırlama kuşağı ve v0.6.2 güncelleme mekanizması değişmedi.

### Yeni
- **Tasarım sistemi:** referans palete dayalı token'lar (kontrast için vurgu bir ton koyulaştırıldı),
  ayrı tasarlanmış koyu tema, gömülü Nunito + Fraunces, ortak bileşenler, 24 px ikon ailesi, özgün piksel
  kapaklar ve ay motifleri, yeni uygulama ikonu ve açılış ekranı. Belge: `docs/TASARIM-SISTEMI.md`.
- **Gezinme:** alt sekmeler Ana Sayfa · Keşfet · Atölye · Albümüm; Ayarlar sağ üstte; boyamada sekme
  çubuğu yok; sekmeler arasında filtre ve kaydırma konumu korunur; tarayıcı geri hareketi çalışır.
- **Ana Sayfa:** karşılama, (varsa) kutlama kartları, kaldığın yerden, günün küçük mutluluğu, dört dünya
  kartı, küçük ilerleme alanı. Eski hızlı düğmeler kalktı.
- **Keşfet:** arama, Tür ve Durum çipleri, kategori/tür/zorluk alt panelde, rastgele eser; telefonda 2–3,
  tablette 4–5 sütun; kartlarda teknik bilgi yok.
- **Önizlemeler:** gri tonlu (renkli, mini, takvim), çizgi (siyah-beyaz koleksiyon), boyanan hücreler
  (devam eden), gerçek sonuç (biten), mühürlü kart (gerçek sürprizler: kişisel gizli eserler, gizemli
  kişisel koleksiyonlar ve koleksiyonun 10 büyük eseri).
- **Boyama ekranı:** ince üst çubuk (geri, ad, ilerleme, favori, ⋯), büyük palet daireleri, onaylı biten
  renkler, alt panelde seyrek seçenekler, odak modu, biten renkleri gizleme, büyük palet.
- **Atölye:** beş adım (fotoğraf, kadraj + döndürme, tür, zorluk + tahmini süre, önizleme); bütün eski
  ayarlar "Gelişmiş ayarlar"da; "Boyamaya başla".
- **Anı Takvimi** ay motifli başlık; **Bize Özel** anı defteri görünümü (zarf kartlar, hazırlık ayrı);
  **Albümüm** (Tamamlananlar/Yarım kalanlar, filtre, sıralama); **Yolculuğum** (Genel/Rozetler/İlerleme);
  **Ayarlar** gruplandırıldı, en altta ayrı "Verileri sıfırla".
- **Önizleme ortamı:** yayın adresi dışında Ayarlar'da "Örnek verilerle dene".

### Düzeltildi
- iPhone fotoğraf adı (ör. `FEE0D2FE-…`) tamamlanma ekranında ve albümde başlık olarak görünüyordu.
- Rozet bildirimi tamamlanma penceresinin düğmelerinin üstüne biniyordu; artık pencere açıkken altta,
  boyamada üst çubuğun düğmeleri arasında.
- Hareketi Azalt açıkken genel kural gecikmeleri sıfırlamıyordu; artık süreler ve gecikmeler sıfır.

### Performans (aynı makine, iPhone 13 emülasyonu, 4× CPU yavaşlatma; 3 ölçümün ortancası)
| | v0.7.0 | v0.8.0 |
|---|---|---|
| Ana JS paketi | 599 KB (gzip 168 KB) | 473 KB (gzip 134 KB) |
| Ana sayfa için indirilen JS | 605 KB | 497 KB |
| Ana sayfanın hazır olması | 518 ms | 371 ms |
| Renkli Dünya'nın açılması | 621 ms | 485 ms |
| Ana sayfadan boyamaya | 133 ms | 127 ms |
| JS belleği (Renkli Dünya'da kaydırınca) | 9.5 MB | 9.5 MB |
| Büyük eserde kare süresi (120.000 hücre) | — | 7–19 ms (< 33 ms) |

### Testler
Birim 250/250 (11 yeni) · uçtan uca 241/241 (16 yeni) · v0.7.0 → v0.8.0 güncelleme 9/9 · öne geliş
güncellemesi 8/8. Gerçek iPhone/iPad'de test **edilmedi**.

## 0.7.0 — Mini Boyama Dünyası, Bize Özel ve romantik kişiselleştirme

v0.6.2 korunuyor: `claude/surum-v0.6.2` dalı. Doğal Piksel motoru, 100 eserlik koleksiyon, Anı Takvimi,
kayıtlar, rozetler, sıfırlama kuşağı ve v0.6.2 güncelleme mekanizması değişmedi; veritabanı şeması
aynı (DB_VERSION 1), yeni veriler `kv` deposunda yeni anahtarlarla tutuluyor.

### Eklendi
- **Mini Boyama Dünyası** (ana ekranda dünyaların altındaki tek giriş): 100 yeni özgün mini eser —
  Minik Dostlar, Tatlı Lezzetler, Çiçekler ve Doğa, Romantik Anlar, Sevimli Nesneler; her kategoride
  10 renkli + 10 siyah-beyaz. Hedef çözünürlükte çizildi (uzun kenar 16–26 piksel), renkli eserlerde
  6–20 renk, saydam alanlar boyanmaz ve sayılmaz. Filtreler: Tümü / Başlanmamış / Devam eden / Biten /
  Favoriler, kategori, tür; rastgele seçim (✦). Başlanmamış eserlerde soluk gri önizleme.
  Galeri, favoriler ve Yolculuğum ile bütünleşik; çevrimdışı çalışır. Katalog: `docs/KATALOG-MINI.md`.
- **Bize Özel** (eski Sürprizler ekranı): kişisel koleksiyonlar, gizli mektuplar, özel günler ve
  hediye paketi içe aktarma. Hazırlamak için sağ üstteki kalem → **Hazırla**.
- **Kişisel koleksiyonlar:** ad, açıklama, tarih, eserler (kişisel boyamalar, Mini Dünya ve ana koleksiyon eserleri),
  sıralama (↑↓), isteğe bağlı gizem (bitene kadar resim ve ad görünmez) ve sırayla açılma, tamamlanma
  mesajı (bir kez kutlanır). Düzenlenebilir, yeniden adlandırılabilir; silinince eserler ve
  ilerlemeleri kaybolmaz.
- **Gizli mektuplar:** yalnız senin yazdığın metin. Açılma koşulları: bir eserin bitmesi, bir
  koleksiyonun bitmesi, bir tarih veya bunların birlikte sağlanması. Kilitliyken içerik görünmez
  ("Mühürlü mektup" + kısa ipucu). İlk açılışta zarf animasyonu ve pastel kalpler, sonra sade yeniden
  okuma. Eser bitince tamamlanma penceresinde "Bir mektup açıldı · Oku".
- **Özel günler:** her yıl ya da bir kez; ana ekranda hediye kartı; bir esere, koleksiyona, mektuba
  veya kısa bir mesaja bağlanabilir. Gelecek sürprizler gizli; kaçırılan sürpriz kaybolmaz
  ("Kaçırdığın bir sürpriz"). 29 Şubat artık olmayan yıllarda 28 Şubat'ta açılır.
- **Ayarlar → Kişiselleştir:** alıcının adı/hitabı, karşılama mesajı (açıp kapatılabilir), daha fazlası
  altında senin adın (mektup imzası), ilişki başlangıcı ("Birlikte X. günümüz"), doğum günü ve
  yıldönümü + mesajları. Boş alan hiçbir yerde görünmez.
- **Hediye paketi (5 adım):** eserler → koleksiyonlar → mektuplar ve özel günler (+ isteğe bağlı
  kişiselleştirme) → koşullar → şifrele ve indir. Şifreleme aynı (AES-GCM 256, PBKDF2-SHA256 210.000
  tur); eski paketler açılmaya devam eder. İçe aktarmada tekrar yok, ilerleme silinmez,
  kişiselleştirme yalnız alıcı açıkça seçerse uygulanır. Alınan mektup ve sürprizler alıcının
  Hazırla ekranında da mühürlü kalır. Rehber: `docs/HEDIYE-PAKETI.md`.
- Yolculuğum: Mini Dünya ve Anı Takvimi sayıları ayrı kutularda.

### Düzeltildi
- Yolculuğum'daki koleksiyon sayacı v0.6.1'den beri takvim eserlerini de sayıyordu ("x/131").
  Artık "Ana koleksiyon · x/100"; Mini Dünya ve takvim ayrı.
- Hazırla/içe aktarma pencerelerinde parola alanları diğer alanlarla aynı görünüyor.

### Testler
- Birim 239/239 (20 yeni), uçtan uca 227/227 (24 yeni), v0.6.2 → v0.7.0 güncelleme 8/8, öne geliş
  güncellemesi 8/8. Ayrıntı: `docs/TEST-RAPORU.md`. Gerçek iPhone/iPad'de test **edilmedi**.

## 0.6.2 — Güncelleme denetimi düzeltmesi

v0.6.1 korunuyor: `claude/surum-v0.6.1` dalı. Yalnız güncelleme bildirimi değişti.

### Düzeltildi
- iPhone'da ana ekran uygulaması arka plandan dönünce sayfa yeniden yüklenmediği ve zamanlayıcılar
  arka planda durduğu için yeni sürüm yalnız uygulama tamamen kapatılıp açılınca fark ediliyordu.
  Artık uygulama öne gelince, odaklanınca ve internet geri gelince de denetlenir (en sık 30 sn'de
  bir; gereksiz istek yok). "Sonra" denen bekleyen sürümün bildirimi bir sonraki öne gelişte yeniden
  çıkar. Yeni test: `scripts/resume-update-test.mjs` (gerçek service worker, sayfa yenilenmeden).

### Eklendi
- **Ayarlar → Diğer → Güncellemeler → Denetle:** beklemeden denetler; sonucu yazar (Uygulama güncel ✓ /
  Yeni bir sürüm hazır ♡ + "Şimdi güncelle" / internet yok). Güncelleme mantığı tek modülde
  (`src/pwa/update.ts`); bildirim ve düğme aynı yerden çalışır.

## 0.6.1 — Anı Takvimi ve Aylık Koleksiyonlar

v0.6.0 korunuyor: `claude/surum-v0.6.0` dalı. Doğal Piksel motoru, 100 eser, kayıtlar, rozetler,
istatistikler ve sıfırlama güvenliği değişmedi.

### Eklendi
- **Anı Takvimi** (ana ekranda "Günün boyaması" başlığının yanındaki bağlantı): ayın tema kartı,
  ilerleme ve madalyalar; belirgin "Bugün" kartı; tarih sırasıyla gün kartları. Geçmiş günler
  açılır; gelecek günler sürpriz (resim ve ad yok, açılmaz). Kaçırılan gün için ceza yok.
  Tamamlananlar renkli ve ✓; devam edenler ilerleme çubuklu; başlanmamış mini eserler soluk gri
  önizlemeli; koleksiyon (gizemli) eserlerinde "?"; kişisel eserler takvime hiç girmez.
  Önceki aylar daraltılabilir kartlar. Telefon ve tablet yerleşimi.
- **Günün boyaması = takvimde bugüne atanan eser.** Bir güne atanan eser kaydedilir ve bir daha
  değişmez; v0.6.0'ın seçtiği günün boyaması da korunur. Çevrimdışı çalışır.
- **12 aylık tema** (Karlar Ülkesi … Kış Masalı): pastel renkler ve küçük süs simgeleri.
- **Aralık 2026 için 31 özgün mini piksel çizim** (16 renkli + 15 siyah-beyaz; 16×16–32×29;
  renkli 6–10 renk, siyah-beyaz 4–5 ton). Saydam alan boyanmaz; ilerlemeye yalnız boyanabilir
  hücreler girer. Koleksiyon dünyalarında görünmezler, 100 eserlik koleksiyonu değiştirmezler.
- **Aylık madalyalar:** Bronz (7 gün), Gümüş (15), Altın (25), Özel (ayın bütün eserleri). Kalıcı,
  Yolculuğum'da görünür; eski ayların madalyaları sonradan da kazanılır; her biri bir kez.
- **Manifest tabanlı içerik:** `content-src/takvim/temalar.json` + `content-src/takvim/<YYYY-AA>/eserler.txt`
  → `npx tsx scripts/build-calendar.ts`. Yeni ay için kod yazılmaz. İçeriği hazırlanmamış aylarda
  günlük eserler 100 eserlik koleksiyondan seçilir (aynı ayda tekrar yok, uzun seviye yok) ve ekranda
  bu açıkça yazar.

### Düzeltildi
- Ayarlar → Uygulamayı sıfırla penceresi korunan eser sayısını takvim eserleriyle karıştırmıyor.

## 0.6.0 — Motivasyon ve İlerleme

v0.5.0 korunuyor: `claude/surum-v0.5.0` dalı. Doğal Piksel motoru, 100 eser, gizem sistemi, kayıtlar,
favoriler ve v0.5.0 kayıt güvenliği değişmedi.

### Eklendi
- **Günün boyaması:** her gün 100 eserden biri; renkli ve siyah-beyaz günler sırayla. Usta ve
  Ekstrem gibi uzun eserler (ve Uzman) günlük görev olmaz. Önce başlanmamış eserler; aynı türdeki
  günlerde havuz bitene kadar her gün farklı eser. Seçim cihaza kaydedilir: uygulama yeniden açılsa ya
  da eser bitse de gün içinde değişmez. Çevrimdışı çalışır; kart gizemli adla ve resim gizli
  görünür. Gün değişince yarım kalan boyamalar silinmez.
- **Boyama serisi:** güncel ve en uzun seri. Yalnız gerçekten hücre boyanan günler sayılır (açmak,
  bakmak, yakınlaştırmak sayılmaz). Yerel takvim günüyle hesaplanır: gece yarısı, yaz saati ve saat
  dilimi değişikliği günleri kaydırmaz. Bugün henüz boyanmadıysa dünkü seri sürer; seri bitince
  olumsuz mesaj yok ("Bir hücre boyayarak yeni bir seri başlatabilirsin").
- **26 başarı rozeti** (istenen 8'i dahil): pastel, uygulamanın renklerinde; kazanılmış ve kilitli
  hâlleri ayrı. Her rozet bir kez verilir, geri alınmaz.
- **Yolculuğum ekranı:** tamamlanan eser (renkli / siyah-beyaz), boyanan hücre, aktif süre, seri,
  koleksiyon yüzdesi, kategori ve zorluk ilerlemesi, son 7 gün (dakika) ve son 30 gün; haftalık hedefler
  ve rozetler. Ana ekranda yalnız "Günün boyaması" başlığının yanında sade bir "Yolculuğum ›" bağlantısı.
- **Haftalık hedefler (isteğe bağlı, varsayılan kapalı):** boyama süresi, hücre, eser; her biri ayrı
  kapatılabilir. Ulaşılamazsa hiçbir şey olmaz (ceza, puan kaybı, uyarı yok).
- **Kutlamalar:** yeni rozette zarif rozet bildirimi, haftalık hedefte küçük bildirim (ayrı ayrı,
  sırayla); dokunuşları engellemez, kendiliğinden kapanır. Tamamlanma kutlaması yumuşak ışıma ve
  salınarak süzülen pastel kalp/yıldız/çiçeklerle yenilendi. "Hareketi Azalt" açıkken parçacık yok,
  bildirim yine okunur.

### Kayıt doğruluğu
- Hücre: eser başına en yüksek boyanmış hücre — geri alma, yeniden boyama, eser sıfırlama ve
  galeriden yeniden boyama sayacı şişirmez. Tamamlanan eser: eser başına bir kez.
- Aktif süre: kısa aralar olduğu gibi, 20 sn–2 dk arası en fazla 20 sn, 2 dakikadan uzun boşluklar ve
  arka planda geçen süre hiç sayılmaz. Her sekme yalnız kendi süresini sayar.
- Defter, ilerleme kaydıyla aynı IndexedDB işleminde ve v0.5.0 sıfırlama kuşağı denetimiyle yazılır:
  çoklu sekmede artışlar ve rozetler iki kez sayılmaz/kutlanmaz.
- Eski kayıtlardan yalnız doğrulanabilenler aktarılır: eser başına boyanmış hücre, tamamlanma ve
  tamamlanma günü, toplam aktif süre (günü bilinmediği için grafiklere girmez). Başka tarih uydurulmaz.
- Yeni veriler yedeğe girer; geri yükleme birleştirir, ikiye katlamaz. Tam sıfırlama yeni verileri
  ve rozetleri de siler.

### Düzeltildi
- v0.4.0'dan beri: bir koleksiyon eseri açılıp çıkıldıktan sonra (sayfa yenilenmeden) aynı eser
  yeniden açılınca boyama ekranı hata veriyordu ("Şablon boyutu uyuşmuyor").

## 0.5.0 — Sıfırlama

v0.4.0 korunuyor: `claude/surum-v0.4.0` dalı. Boyama motoru ve tasarım değişmedi.

### Eklendi
- **Eseri sıfırla:** boyama ekranında üç nokta menüsü (⋯) → *Eseri sıfırla*. Onay penceresi
  silinecekleri (boyanan hücre sayısı, yarım boyanmış hücreler, el çizimleri, bölüm ilerlemesi,
  süre, son görünüm; tamamlanmışsa galerideki hâli) ve korunacakları (eser, favori, ayarlar, diğer
  eserler) açıkça yazar. Renkli, siyah-beyaz, dört bölümlü ve tamamlanmış eserlerde çalışır; bölümlü
  eserde oyun biçimi yeniden sorulur. Gizemli ad korunur (gerçek ad gösterilmez).
- **Uygulamayı sıfırla:** Ayarlar'ın en altında. İki aşamalı onay: 1) silinecek veriler sayılarıyla
  (ilerleme / tamamlanan, Bize Özel eserler, favoriler, ayarlar ve kişiselleştirme) + korunanlar +
  *Önce yedek al*; 2) **SIFIRLA** yazmadan silme düğmesi açılmaz.
- Yerleşik 100 eser, uygulama dosyaları, service worker ve çevrimdışı önbellek **korunur**
  (yalnız IndexedDB'deki kullanıcı verisi silinir, tek işlemde).

### Kayıt tutarlılığı
- Sıfırlanan eserin açık oturumu **kaydetmeden** kapanır; zamanlayıcıda bekleyen veya o an süren
  kayıt bitmeden silme yapılmaz — eski ilerleme geri gelemez.
- Tam sıfırlamadan sonra sayfa yeniden yüklenene kadar hiçbir kayıt yazılmaz; açık diğer sekmeler
  haber alıp kaydetmeden yeniden başlar.
- **Sıfırlama kuşağı:** her kayıt, verisiyle aynı IndexedDB işleminde kuşak numarasını denetler.
  Sıfırlamadan sonra sıraya giren hiçbir kayıt — haberi geç alan, hiç almayan ya da tam o anda
  kaydeden başka bir sekmeden bile — yazılamaz; o sekme farkı ilk kayıt denemesinde anlar ve
  kaydetmeden yeniden başlar. Yedekten geri yükleme de tek işlemde ve aynı denetimle yapılır.
- Kopan IndexedDB bağlantısı (iOS Safari'de arka planda görülebiliyor) yazma sırasında bir kez
  yeniden açılır. Veritabanı şeması değişmedi (sürüm 1): güncellemede eski pencereler açılışı bekletmez.
- Önizleme önbelleği artık güncelleme zamanını da anahtar alır: sıfırlanıp yeniden boyanan eserde
  eski önizleme dönmez.

## 0.4.0 — Büyük Boyama Koleksiyonu

v0.3.2 korunuyor: `claude/surum-v0.3.2` dalı. Doğal Piksel motoru **değiştirilmedi**; eski 11
eserin kimlikleri, hücreleri ve tüm kullanıcı kayıtları aynı.

### Eklendi
- **100 eserlik koleksiyon:** 50 renkli + 50 siyah-beyaz; beş kategori (Romantik Anlar, Minik
  Dostlar, Doğa ve Manzara, Huzurlu Köşeler, Hayal Dünyası), her birinde 10 renkli + 10 siyah-beyaz.
  89 yeni eser StockCake'in CC0 (kamu malı) piksel sanat görsellerinden Doğal Piksel motoruyla
  dönüştürüldü; her eserin kaynağı ve lisansı kayıtlı (`docs/KATALOG-v040.md`).
- **Zorluk dağılımı:** Çok Kolay 10 · Kolay 20 · Orta 30 · Zor 20 · Uzman 12 · Usta 6 · Ekstrem 2.
  Seviye hücre hedefi (1.600 → 160.000), en fazla renk (12 → 72) ve sembol takımı (Ton 6/8/10)
  birlikte belirler. Zor ve üstü dört bölümlü boyamayı sunar.
- **Gizem:** tamamlanmamış eserler hiçbir yerde gösterilmez; her yeni eserin sonucu ele vermeyen
  özgün Türkçe gizemli adı var, gerçek adı yalnız tamamlanınca açılır. Kartlarda hücre sayısı,
  renk/sembol sayısı, zorluk ve ilerleme.
- **Koleksiyon ekranı:** durum filtresi (Tümü / Başlanmamış / Devam eden / Biten / Favoriler),
  kategori ve zorluk seçim kutuları, ✦ rastgele gizemli eser (önce başlanmamışlardan). Eserler
  kategoriye göre gruplu, kolaydan zora sıralı. Kişisel (Bize Özel) eserler eskisi gibi gizli.
- **Performans:** yeni eserlerin hücre verisi ayrı dosyalarda (`public/koleksiyon/*.json`, toplam
  1,9 MB) ve yalnız açılınca yüklenir; bellekte en fazla 24 eser tutulur. Başlanmamış kartlar hücre
  verisi gerektirmez. Ekran dışındaki bölümler çizilmez (`content-visibility`). Tüm dosyalar
  çevrimdışı önbellekte (111 dosya, 2,4 MB).
- `scripts/build-collection.ts`: seçim listesi → Doğal Piksel → şablonlar + inceleme kataloğu.

### Değişti
- Eski 11 eserin **yalnız zorluk etiketi** yeni ölçeğe göre güncellendi (ör. 40×40 → Çok Kolay).

## 0.3.2 — Doğal Piksel Motoru

v0.3.1 korunuyor: `claude/surum-v0.3.1` ve deneysel motor yedeği `claude/deneysel-illustrasyon-motoru`.
Bölümlü boyama, animasyonlar, Apple Pencil, yakınlaştırma, çevrimdışı çalışma, HD çözünürlük ve
tüm kayıtlar değişmedi.

### Eklendi
- **Doğal Piksel motoru (Atölye'de önerilen ve varsayılan):** ImageMagick referans zinciri
  `-filter Box -resize WxH!` + `-quantize Lab +dither -colors N` TypeScript'e taşındı
  (`src/imaging/natural.ts`). ImageMagick 6.9.12 çıktısıyla **hücre hücre aynı** sonuç (16
  görselin 15'inde %100; fark yalnız saydam zeminli çizimlerde). Kontrast, doygunluk, keskinlik,
  ten veya yüz değişikliği, bölge birleştirme yok; titreşim kapalı.
- **Üç motor:** Doğal Piksel — önerilen · Klasik (v0.3.0 doğrudan motor) · Sanatsal — deneysel
  (v0.3.1 iki aşamalı motor). **Hazır illüstrasyonlar** algılanır ve Sanatsal motorda yeniden
  illüstrasyona dönüştürülmez (Doğal Piksel kullanılır, uyarı gösterilir).
- **Tekil hücre temizliği:** Kapalı (varsayılan) / Hafif — yalnız ΔE₀₀ < 4 olan, gözle neredeyse
  görünmeyen tekil hücreler komşusuna katılır; göz bebeği ve ışık yansıması gibi ayrıntılar korunur.
- **Monokrom:** Doğal Piksel'de aynı Box küçültme → algısal parlaklık → gerçek sembol tonları
  (yerel kontrast, keskinleştirme, benek temizliği yok). Ton 6/8/10 korunur.
- Öncelikli boyutlar: 60×80 (en fazla 24 renk), **90×120 (en fazla 32)**, 150×200 (en fazla 40).
- "Motorlar" karşılaştırması: aynı kaynak, çözünürlük ve renk bütçesiyle üç motor yan yana.
- 16 görsellik lisanslı test koleksiyonu (`scripts/fetch-test-images.sh`; dış görseller depoya
  eklenmez), kalite raporu `docs/KALITE-RAPORU-v032.md`, ImageMagick altın dosyaları
  (`tests/fixtures/`).

## 0.3.1 — Akıllı İllüstrasyon Dönüşümü

v0.3.0 korunuyor: `claude/surum-v0.3.0` dalı. Mevcut görüntü işleme motoru, dört parçalı
bölümlü boyama ve tüm kayıtlar değişmedi.

### Eklendi
- **İki aşamalı dönüşüm (Atölye varsayılanı):** 1) fotoğraf → sade illüstrasyon, 2) illüstrasyon
  → mevcut piksel boyama motoru. Hedef: düşük çözünürlükte daha estetik ve boyaması keyifli eser.
- **İllüstrasyon motoru** (`src/imaging/illustrate.ts`, klasik görüntü işleme — yapay zekâ değil):
  kenar koruyan gürültü azaltma, graf tabanlı bölütleme, konu/arka plan ayrımı ve arka plan
  sadeleştirme, çizgi film yüzü (göz, kaş, gülümseme, diş, dudak; ten tonları korunur),
  düzgün hücre gölgesi, ortak uyumlu palet, hücre kalınlığında çizgiler.
- **Beş tarz:** Animasyon İllüstrasyonu, Minimalist Portre, Pastel İllüstrasyon, Retro Piksel
  Sanatı, Siyah Beyaz İllüstrasyon.
- **Öncelikli boyutlar:** 60×80 (12–16 renk), 90×120 (16–24), 150×200 (24–32) tek dokunuşla.
- **Ayrı önizleme:** orijinal fotoğraf · sadeleştirilmiş illüstrasyon · boyama şablonu (tek tek
  veya üçü yan yana).
- **Yöntem karşılaştırması:** illüstrasyon ↔ doğrudan (aynı boyut) ↔ doğrudan Ekstrem (120.000 hücre).
- **Monokrom:** Siyah Beyaz Dünya şablonu da illüstrasyondan üretilebilir (arka plan açılır).
- Şablonlarda `source: 'illustration'` ve `style` alanları (eski kayıtlar etkilenmez).
- Rapor ve araştırma: `docs/ILLUSTRASYON-RAPORU-v031.md`, `docs/ILLUSTRASYON-ARASTIRMA.md`
  (yerel model ve harici API seçenekleri değerlendirildi; **hiçbiri eklenmedi**).

### Düzeltildi
- Renk motoru: ten bölmesi kapalıyken (`skinBoost = 1`, ör. Retro profili) ten hücreleri renk
  azaltmaya hiç katılmıyor, griye düşüyordu.

## 0.3.0 — HD Görüntü İşleme ve Bölümlü Boyama

v0.2.1 korunuyor: `claude/surum-v0.2.1` dalı (+ yerel `v0.2.1` etiketi).

### Eklendi
- **Yeni seviyeler (uzun kenara göre):** Çok Kolay 40 · Kolay 60 · Orta 80 · Zor 120 · Uzman 200 ·
  **Usta 300 · Ekstrem 400**. En-boy oranı korunur (ör. 300×400 = 120.000 hücre). Çözünürlük ve renk
  sayısı birbirinden bağımsız ayarlanır; **en fazla 96 renk**, her seviyede önerilen aralık gösterilir.
- **Renk motoru v2:** Oklab algısal renk uzayı; kenar koruyan (bilateral) ön süzgeç; ayrıntı
  korumalı küçültme (hücrede azınlıkta kalan koyu/kenar ayrıntısı — göz, kaş, dudak, saç teli —
  ortalamada kaybolmaz); ten/yüz bölgesi için ayrı palet payı ve ince ton koruması; ΔE2000 ile
  birleştirme; korunan bölgeleri silmeyen küçük bölge temizliği; aşırı kontrast yok.
- **Altı gerçekten farklı profil:** Gerçekçi Portre, Animasyon İllüstrasyonu, Pastel İllüstrasyon,
  Retro Piksel Sanatı, Manzara, Genel Fotoğraf. Her biri farklı süzgeç, küçültme yöntemi, ton
  eğrisi, doygunluk ve temizlik değerleri kullanır (yapay zekâ stil aktarımı değildir).
- **Monokrom motor v2:** 400 hücreye kadar; yeni **Ton 6 / Ton 8 / Ton 10** sembol sistemleri
  (• / // × ✳ ⊠ ■ tutarlı ilerleme); her sembolün mürekkep oranı ölçülerek ve ekranın gerçek sRGB
  karışımına göre ton sıralaması; CLAHE yerel kontrast, uç tonları koruyan yumuşak diz (portre),
  gürültü/dalgalanma temizliği. Eski Klasik 6 / Tarama 8 / Nokta 6 ve eski kayıtlar aynen çalışır.
- **Bölümlü boyama (Zor ve üstü):** “Bölüm Bölüm Boya” (varsayılan, önerilen) veya “Tüm Resmi
  Boya”. Resim bir kez dönüştürülür, sonra dörde bölünür (sol üst → sağ üst → sol alt → sağ alt; tek
  sayılı boyutlarda hücre kaybı/tekrarı yok). Giriş genel görünümü → kamera bölüme yaklaşır → yalnızca
  etkin bölüm görünür ve boyanır. Bölüm bitince parıltı → “N. bölüm tamamlandı!” → genel görünüm
  (bitenler açık, diğerleri gizemli) → sonraki bölüme yakınlaşma. Final: sınırlar kalkar, tam resim,
  kutlama; galeride **tek eser**. Animasyon sırasında yanlışlıkla boyama yok; azaltılmış hareket
  ayarında kısa geçişler.
- **Bölüm içi arayüz:** palette yalnızca o bölümde kullanılan renkler (global numaralarla), Bölüm x/4,
  bölüm % ve gerçek hücre sayısından genel %, mini harita, kalan hücre sayısı, en yakın hücre ipucu.
- **Atölye yeniden yazıldı:** kırpma, profil, seviye, çözünürlük, renk/sembol sistemi, orijinal ↔
  dönüştürülmüş karşılaştırma, çözünürlük karşılaştırma (120/200/300/400), monokromda Uzak/Yakın
  önizleme (motorun gerçek çıktısı), toplam ve bölüm başına hücre sayısı, bölümlü/tüm resim seçimi.
  Dönüştürme **Web Worker**'da çalışır: ilerleme çubuğu + iptal, arayüz donmaz.
- Kalite raporu: `docs/KALITE-RAPORU-v030.md` (`npx tsx scripts/quality-report.ts`).

### Değişti / performans
- Büyük görseller için çizim: monokromda ayrıntı düzeyli (LOD) sembol karoları (toplam ≤ 10 MP),
  renkli kısmi boyada iki katmanlı sınırlı önbellek (uzakta 1 px/hücre katman, yakında en fazla 160
  karo), yalnızca görünen alanın kopyalanması, gereksiz gölge/yumuşatma maliyetlerinin kaldırılması.
- Kısmi hücre maskeleri yalnızca kısmen boyanmış hücreler için tutulur ve sıkıştırılmış paketle
  kaydedilir (`maskPack`); geri alma 300 adım / 16 MB ile sınırlı.
- Dışa aktarım ve galeri görselleri iOS tuval sınırının (≈16,7 MP) altında kalacak şekilde
  hücre boyutunu otomatik küçültür.
- Paket içe aktarımı 400×400 ve 96 renge kadar kabul eder.
- Yerleşik boyamalar **değişmedi** (eski v0.2.1 dönüştürücü dondurulmuş kopya olarak içerik
  üretiminde kullanılır), böylece mevcut ilerlemeler bozulmaz.

### Düzeltildi
- Monokrom tonlar doğrusal ışıkta hesaplandığı için ekranda olduğundan koyu görünüyordu → sRGB
  karışım modeli.
- Kalem tanıyıcıda ✳ / ⊠ / ■ karışmaları (iç boşluk kontrolü, çizgi başına kapsama, göreli karalama
  reddi).

## 0.2.1 — Gerçek iPhone dokunma hatalarının düzeltmesi

Gerçek iPhone testinde bildirilen üç hata (dokunarak boyama çoğu zaman çalışmıyor, iki parmakla
yakınlaştırma çalışmıyor, iki parmakla kaydırma çalışmıyor) ve kök nedenleri:

### Düzeltildi
- **Kök neden — avuç içi filtresi parmakları yok sayıyordu.** Temas genişliği/yüksekliği > 44 px olan
  her dokunuş avuç içi sayılıp atılıyordu. iOS bu değerleri parmağın temas yarıçapından üretir ve gerçek
  parmaklarda sıklıkla 44 px'i aşar → tek dokunuş, kıstırma ve kaydırma birlikte bozuluyordu. Avuç içi
  artık yalnızca kalem kullanılırken (kalem ekrandayken / yeni kalktıysa) ve tek dokunuş için varsayılır;
  boyut sınırı yalnızca kalem görülmüşse ve > 120 px ise uygulanır.
- **Açılış ekranı** soluklaşırken ~0,5 sn boyunca tüm dokunuşları yutuyordu → `pointer-events: none`
  ve geçiş bitince DOM'dan kaldırma.
- **"Artık internetsiz de kullanılabilir" bildirimi** ilk açılışta 4 sn tuvalin üst kısmını kaplayıp
  oradaki dokunuşları yutuyordu → bilgi bildirimi artık dokunmaya kapalı (yalnızca “Güncelle” tıklanır).
- **Kayıp pointerup koruması:** iOS bir parmağın kalktığını bildirmezse takılı kalan kayıt sonraki her
  dokunuşu “ikinci parmak” sanabiliyordu → yeni dokunma dizisinin ilk parmağı eski kayıtları temizler;
  uygulama arka plana geçince giriş durumu sıfırlanır.
- **iOS'un kendi hareketleri:** tuval üzerinde `touchstart/touchmove/touchend/gesture*` varsayılanı
  engellenir (Pointer Events etkilenmez); sayfa genelinde iOS sayfa yakınlaştırması kapatıldı (iOS
  `user-scalable=no`'yu yok sayar); uzun basma menüsü (`-webkit-touch-callout`) kapatıldı.
- **Parmak titremesi:** dokunuş/sürükleme eşiği 4 → 10 px; iki parmak geldiğinde yarım darbenin geri
  alınma penceresi 160 → 250 ms (kıstırma boya bırakmaz).
- İki parmaktan biri kalkınca kalan parmak kaydırmaya devam eder (boyamaz); kıstırma parmak kimlikleriyle
  izlenir (sıra karışmaz); `pointercancel` darbeyi güvenle kapatır.
- Dokunma alanları: `touch-action: none` yalnızca tuvalde; palet kaydırması `pan-x` / `pan-y`.

### Eklendi (beklenen deneyimin parçası)
- **El (kaydırma) modu:** tuvalin sağındaki ✋ düğmesi; açıkken tek parmak / kalem resmi taşır, boyamaz.
  “Dokun” simgesi bu yüzden dokunma noktası simgesiyle değiştirildi.

### Testler
- `tests/input.test.ts`: 16 olay düzeyi test (gerçek boyutlu parmak, kayıp pointerup, pointercancel,
  blur, kalem + avuç içi, kalem + iki parmak, el modu, yalnızca kalem).
- Uçtan uca testler artık gerçekçi parmak temas boyutlarıyla (22–30 px yarıçap) çalışır; açılıştan
  hemen sonra dokunma, kayıp pointerup, iki parmakla kaydırma, el modu ve monokrom telefon testleri eklendi.
- `npm run test:update`: yayındaki v0.2.0 → v0.2.1 PWA güncelleme testi (bildirim, yeni sürüm, kayıtların
  ve yarım hücrelerin korunması, eski önbelleğin temizlenmesi, çevrimdışı).

## 0.2.0 — Akıllı Manuel Boyama Motoru (Smart Assisted Coloring Engine)

Dal: `claude/akilli-boyama-motoru` · v0.1.0 korunuyor: `claude/surum-v0.1.0` dalı.

### Eklendi
- **Gerçek manuel boyama (renkli):** fırça/kalem izi hücre uzayında değişken yarıçaplı kapsüller
  olarak döşenir; hücreye dokunmak hücreyi doldurmaz, yalnızca kalemin geçtiği alan boyanır.
- **Alt piksel doluluk maskeleri:** hücre başına 32×32 bit (128 bayt), yalnızca kısmen boyanmış
  hücreler için. Doluluk = benzersiz boyanan alan / hücre alanı; tekrar boyama, mesafe ve süre sayılmaz.
- **Akıllı sınır koruması:** mürekkep yalnızca seçili numaradaki uygun hücrelere yazılır; gri,
  farklı numaralı ve tamamlanmış hücreler etkilenmez; yakınlaştırma doğruluğu etkilemez.
- **Otomatik tamamlama:** Rahat %70 · **Dengeli %85 (varsayılan)** · Hassas %95 · Tamamen manuel %100.
  Eşiği geçen hücre %100 dolar, numarası kaybolur, küçük bir geçiş animasyonu oynar, tekrar boyamaya
  kapanır. Aynı hareket içinde eşiği geçen her hücre en yüksek doluluktan başlayarak tamamlanır;
  komşular bağımsızdır.
- **Aktif renk vurgusu:** seçili numaranın hücreleri parlak kalır, diğer tamamlanmamış hücreler gri
  örtü altına girer ve boyamaya kapanır; tamamlanmışlar gerçek rengini korur.
- **Monokrom akıllı çizim:** el çizimi uygun hücrelere kırpılır (Liang–Barsky), beklenen sembolün
  geometrisiyle iki yönlü (isabet + kapsama) karşılaştırılır; sınıflandırıcı kesin farklı sembolü
  reddeder. Tek çizgi bitişik birden çok hücreden geçebilir, her hücre ayrı değerlendirilir; kenar
  sıyırmaları yok sayılır. Açıkça yanlış sembol nazikçe uyarılır ve silinir.
- **Giriş:** birleşik darbe akışı; kalem basıncı (isteğe bağlı), getCoalescedEvents ile ara örnekler,
  havadaki kalem/fare için fırça önizlemesi, “Yalnızca kalem” (Otomatik/Açık/Kapalı), büyük temas
  alanlı dokunuş filtresi, kalem ekrandayken iki parmakla yakınlaştırma (tarayıcı iletiyorsa).
- **Adaptif deneyim:** telefon → dokunarak doldurma, tablet → manuel boyama (yalnızca başlangıç
  tercihi). Boyama ekranında **Dokun / Boya (Çiz)** seçici; seçim kaydedilir, ilerleme korunur.
- **Araçlar:** fırça kalınlığı (ince/orta/kalın), ipucu ve geri al alt araç satırında (tek el);
  geniş ekranlarda palet sağ/sol kenara taşınabilir.
- **Yakınlaştırma:** en az 1×–20× (büyük görsellerde hücre başına 160 px'e kadar); yüksek
  yakınlaştırmada daha büyük numaralar.
- **Kayıt:** tamamlanan hücreler, kısmi maskeler, bekleyen el çizimleri, seçili renk, yakınlaştırma
  ve konum, fırça kalınlığı ve eşik (ayarlar) saklanır.
- **Geri alma:** bir darbenin dokunduğu tüm hücrelerin darbe öncesi anlık görüntüsü; otomatik
  tamamlananlar dahil.
- **Testler:** 75 birim testi (31 yeni), 48 uçtan uca kontrol (22 yeni); 14.700 hücrelik test şablonu.

### Değişti
- Varsayılan boyama yöntemi artık akıllı manuel boyama (tablet); dokunarak doldurma alternatif.
- Monokrom el çizimi artık tüm sembol sistemlerinde (yalnızca Klasik 6 değil) kullanılabilir.
- Vurgu mantığı tersine döndü: seçili numara değil, diğerleri işaretlenir (gri).

### Düzeltildi
- Kalem ekrandayken tek parmakla kaydırma sürerken kalemin yok sayılması (kalem artık önceliklidir).
- Kalem basılıyken kaydırma modunda kalem hareketinin görüntüyü kaydırması.
- Monokromda yanlış çizimin hücrede kalıp sonraki doğru çizimi bozması.

## 0.1.0 — İlk çalışan prototip (Faz 1 + Faz 2/3/4'ün çekirdeği)

### Eklendi
- **Ortak mimari:** tek PWA, iki oyun modu (`color`, `monochrome`), ortak şablon veri modeli
  (`kind`, `geometry` alanları; ileride `dot`/`hex`/mozaik için hazır).
- **Canvas boyama motoru** (her iki mod ortak): önbellek katmanı + görünen alan çizimi,
  önbellekli numara katmanı, seçili numaranın vurgulanması, ızgara, ipucu nabzı, yanlış dokunuş uyarısı.
- **Etkileşim:** dokunarak ve sürükleyerek boyama, iki parmakla yakınlaştırma/kaydırma (boyamayla
  karışmaz: ikinci parmak gelince yarım darbe geri alınır), Apple Pencil (Pointer Events, avuç içi
  reddi, kalem algılanınca tek parmakla kaydırma), fare tekerleği ve trackpad.
- **Oyun özellikleri:** geri alma, ipucu, kalan hücre sayısı, renk tamamlanınca ✓ ve otomatik sonraki
  renk, yüzde, gizemli/normal mod geçişi, tamamlanınca rehberlerin kaybolması, kutlama, kişisel not,
  yüksek çözünürlüklü PNG dışa aktarma (iOS'ta paylaşım sayfası).
- **Monokrom sembol sistemleri:** Klasik 6, Tarama 8, Noktalama 6; mürekkep oranı ikili aramayla
  kalibre edilir (`/` ince, `\` kalın → farklı gri tonlar). Gerçek sembol veya gri önizleme görünümü.
- **Kalemle sembol çizme (deneysel):** el çizimi tanıyıcı (• / \ × ✳ ■), el çizimini koruma seçeneği.
- **Görüntü işleme modülü:** alan ortalamalı küçültme (doğrusal ışık), CIELAB, K-Means++ ve Median Cut,
  CIEDE2000 ile renk birleştirme, kontrastı koruyan küçük bölge temizliği, ten tonu ağırlığı, sabit palet,
  Bayer dither; monokrom için otomatik seviye, CLAHE, keskinleştirme, histogram/doğrusal/ton eşleme,
  Bayer ve Floyd–Steinberg titreşim, benek temizliği.
- **Atölye:** fotoğraftan renkli / monokrom / her ikisi; tüm ayarlar, canlı önizleme, kalite ölçüleri,
  cihaza kaydetme, parolalı (AES-GCM) paket olarak dışa aktarma.
- **İçerik:** 6 renkli + 5 monokrom özgün boyama (1 ortak kaynaklı ikiz).
- **Ekranlar:** ana ekran (karşılama, iki dünya, devam et, günün boyaması), dünya/koleksiyon ekranları,
  galeri (tam ekran, tarih, süre, favori, indirme, yeniden boyama, kolaj), sürprizler (kilitli mektup,
  gizli koleksiyonlar, paket içe aktarma), ayarlar (tema, ses, titreşim, kalem, yedekleme).
- **Kayıt:** IndexedDB (ilerleme, favoriler, ayarlar, özel şablonlar), kalıcı depolama isteği,
  JSON yedek alma / birleştirerek geri yükleme, arka plana geçerken anında kayıt.
- **PWA:** manifest, service worker (tam önbellek, çevrimdışı), simgeler, açılış ekranı, safe-area,
  koyu tema, onaylı güncelleme bildirimi.
- **Testler:** 44 birim testi, 24 uçtan uca kontrol (iPhone/iPad/Android emülasyonu).

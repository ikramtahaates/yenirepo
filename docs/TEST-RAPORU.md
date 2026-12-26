# Test raporu

## v0.9.1 — güncelleme denetimi

Birim 260/260 · uçtan uca 280/281 · v0.9.0 → v0.9.1 11/11 · öne geliş 8/8. Yeni bölüm 21: tarayıcının
güncelleme isteği hiç sonuçlanmazsa "Denetle" yine sonuç veriyor; "Yenile" boyamayı koruyor.
Gerçek iPhone'da denenmedi.

**Geçmeyen kontrol:** "120.000 hücre monokrom < 33 ms" tek başına da 38–63 ms. Eşik değiştirilmedi. Aynı makinede
dönüşümlü 4'er ölçümün en kötüsü: v0.9.0 50,7 ms, v0.9.1 42,8 ms; çizim kodu değişmedi, fark test makinesinden.

## v0.9.0 — Ocak 2027

Birim 260/260 · uçtan uca: bütün bölümler parça parça koştu, düzeltmelerden sonra takvim, metin %130 ve ilgili
bölümler yeniden (27/27, 40/40) · v0.7.0 → v0.9.0 11/11 · v0.8.2 → v0.9.0 11/11 · öne geliş 8/8 ·
Aralık'ın 31 şablonu birebir aynı.

**Geçmeyen kontrol:** "4× CPU'da kare aralığı < 50 ms" 50 / 43 / 17 ms çıktı; eşik değiştirilmedi. Aynı
makinede v0.8.2 ile dönüşümlü 5'er ölçümün ortancası: v0.8.2 83 / 55 / 33 ms, v0.9.0 100 / 38 / 43 ms.
Tutarlı bir gerileme görülmedi, ama eşik iki sürümde de güvenilir biçimde sağlanmıyor.

> Chromium emülasyonu. Gerçek iPhone veya iPad'de test **yapılmadı**.

## v0.8.2 yayın doğrulaması (2026-12-10)

**Yayın öncesi son çalıştırma (`c833ec8`):** tür denetimi ✓ · birim 257/257 ✓ · uçtan uca 274/274 ✓ ·
**v0.7.0 → v0.8.2 doğrudan güncelleme 11/11 ✓** (tema ayarı, boyanmış hücreler 12 → 12, yarım boyanmış
hücre maskesi %33, kayıtlı "Alt" palet tercihi, koleksiyon/mektup/özel gün/favori/rozet ve yolculuk
defteri birebir; eski önbellek temizlendi, tek precache; güncelleme sonrası çevrimdışı çalışıyor) ·
v0.8.1 → v0.8.2 11/11 ✓ · öne geliş güncellemesi 8/8 ✓.

**Yayın:** `claude/akilli-boyama-motoru` `b6953db` → `c833ec8` (hızlı ileri, zorlama yok). Cloudflare
Pages production dağıtımı başarılı; canlı paket `assets/index-CVAAg2Om.js`, yerelde test edilen
derlemeyle aynı karma.

**Canlı adreste (https://renkli-anlar.pages.dev, Chromium iPhone 13 emülasyonu):** service worker etkin ·
Ayarlar'da 0.8.2 · dokuz ana ekran sayfa hatasız açılıyor · boyanan hücre yeniden açılışta korunuyor ·
çevrimdışı ana sayfa ve boyama açılıyor · "Denetle" → "Uygulama güncel ✓" · `sw.js` yeni paketi
önbelleğe alıyor ve `Cache-Control: no-cache` ile sunuluyor (v0.7.0 kullanan cihazlar uygulamayı açınca
ya da öne getirince yeni sürümü bulur ve "Yeni sürüm hazır" bildirimi çıkar).

> Gerçek iPhone veya iPad'de test **yapılmadı**; kullanıcı ayrıca yapacak (CIHAZ-TEST-LISTESI §X).

## v0.8.2 — Aşama 2

**Tür denetimi ✓** · **Birim: 257/257 ✓** (7 yeni) · **Uçtan uca: 274/274 ✓** (23 yeni, bölüm 16–19) ·
**Güncelleme v0.8.1 → v0.8.2: 11/11 ✓** · **v0.7.0 → v0.8.2: 11/11 ✓** (kişisel veriler, yolculuk
defteri ve palet tercihi birebir) · **Öne geliş güncellemesi: 8/8 ✓** · **Kontrast denetimi: iki temada
14 ekran, 0 hata ✓**

> Chromium emülasyonu (iPhone 13, iPhone SE 320 px, iPad 834×1194 / 1194×834 / 1024×1366 / 1366×1024).
> Gerçek iPhone veya iPad'de test **yapılmadı**. Dokunmatik sürükleme CDP dokunma olaylarıyla, Apple
> Pencil davranışı yalnız basınçlı işaretçi olaylarıyla sınandı.

**Yeni kontroller:**
- *Bölüm 16 (tablet, G1):* yatay iPad'de yeni kullanıcıda palet sağda ve eser ≥ %15 büyük · 1194×834 →
  834×1194 dönüşünde palet alta iner, eser görünür, ilerleme korunur · kayıtlı "Alt" tercihi korunur ·
  1366 px'te ana sayfa iki sütun (genişliğin ≥ %85'i), Keşfet arama + filtre tek satır, 6 sütun · dikey
  iPad'de 3–4 sütun, kare eserde palet altta.
- *Bölüm 17 (Yolculuğum, G3):* boş defterde kısa açıklama, grafik ve eğilim yok · 10 günlük defterde 7
  çubuk ve 30 günlük takvim değerleri defterle birebir (dakika, hücre, gün sayısı, toplam) · eski 57 dk
  grafiklere girmiyor, notla açıklanıyor · çubuğa dokununca o günün değeri · tek haftada eğilim yok ·
  320 px'te taşma yok.
- *Bölüm 18 (hareket, G4):* geçiş yönü (sekme/ileri/geri) · alt panel aşağı sürükleyince kapanıyor,
  kısa sürüklemede yerine dönüyor · içerik kaydırılmışken aşağı hareket kaydırıyor, paneli kapatmıyor ·
  4× CPU yavaşlatmada geçiş sırasında en uzun kare aralığı 17–33 ms (< 50) · Hareketi Azalt'ta sayfa,
  panel, çip, kart, çubuk süreleri 0.
- *Bölüm 19 (erişilebilirlik, G5):* kontrast (metin 4.5:1 / büyük 3:1; simge, seçili durum, odak
  halkası 3:1) iki temada · bütün düğme/bağlantı/alan/ilerleme göstergeleri adlandırılmış · alt panelde
  Tab 40 adım içeride, Esc kapatır, odak açan düğmeye döner · onay penceresinde aynı · klavye odağında
  ≥ 2 px halka · metin %130'da 320 ve 390 px'te 14 ekranda taşma/kesilme yok.
- *Birim (tests/v082.test.ts):* boş, 1, 10, 60 günlük defter; eski süre dağıtılmıyor; yalnız tamamlanma
  günü bilinen eski kayıt seviye 1.

**Testlerde yapılan uyarlamalar (beklentiler zayıflatılmadı):**
- v0.5 "iPad yatay: tuval ekranı dolduruyor" kontrolü palet altta varsayıyordu. Otomatik palette tuval
  artık paletin bıraktığı genişliğin tamamını kullanıyor; kontrol "tuval + palet ≥ 1150 px ve tuval
  > 900 px" (palet alttaysa eski eşik > 1100 px aynen) olarak güncellendi.
- "Palet sağ kenara taşınabiliyor" kontrolü döngüye alttan başlıyor (otomatik konum zaten sağdaydı).
- Atölye önizleme seçicisi yeni sarmalayıcıya (`.ws-preview`), Yolculuğum seçicileri yeni özet
  kartlarına uyarlandı.
- Kontrast denetimi `color-mix` sonuçlarını (`color(srgb …)`) da okuyor; ilk sürüm bunları saydam
  sayıyordu.

**Kontrast:** açık temada düzeltilen: ikincil metin (`--ink-3`, sekme etiketleri) 3,44 → 5,0:1;
seçili bölüm düğmesi kapsülü çevresinden 2,14:1 ayrışıyordu → 1,5 px vurgu halkası (≈ 4:1); takvim
"Bugün" etiketi 4,41 → ≥ 4,5. Koyu tema G2'den sonra 0 hata. Palet numaraları eserin kendi rengi
üstünde (değiştirilemez): beyaz/koyu mürekkepten kontrastı yüksek olan seçiliyor (ör. pembe #F05A7A'da
3,26 → 3,9:1); ikisi de 4,5'e ulaşmıyorsa zıt renkte ince hale var — denetimde "hale" olarak ayrı
sayılıyor (örnek eserde 2). Degrade zeminli 24 metin (ay başlığı, kapaklar) ölçülemiyor; gözle
denetlendi.

**Görsel karşılaştırma:** her aşamada 46 → 128 ekran görüntüsü piksel düzeyinde karşılaştırıldı.
G0 (belirteçler) ve G2 (koyu tema) açık temada piksel olarak aynı (yalnız rastlantısal mektup kalbi ve
monokrom döşeme farkları). G1 telefonda yalnız Ayarlar (yeni seçenek) ve boyama tuvalinde 2–3 px
(yükseklik değişince görünümün merkezi korunuyor; önceden sol üst köşe). Paftalar: `docs/tasarim/v082/`.

**Performans** (aynı makine, 4× CPU, iPhone 13 emülasyonu, v0.8.1 ile dönüşümlü 6'şar ölçüm, medyan):

| | v0.8.1 | v0.8.2 |
|---|---|---|
| İlk boyama (FCP) | 74 ms | 78 ms |
| Ana sayfa hazır | 471 ms | 475 ms |
| Renkli Dünya'ya geçiş | 417 ms | 303 ms |
| Boyamayı açma | 86 ms | 81 ms |
| Bellek (JS yığını) | 9,5 MB | 9,5 MB |
| Ana JS (gzip, Vite) | 140,5 kB | 141,5 kB |

Ana JS hedefi (< 134 KB) **tutmadı**: v0.8.1'in aynı yöntemle ölçülen boyutu 140,5 kB (DURUM'daki
134 KB v0.8.0'a ait eski bir değerdi); v0.8.2 +1 kB. İçerik manifestlerini ayrı dosyaya almak ilk
ekranın yükleme davranışını değiştireceğinden yapılmadı (KARARLAR K-49).

## v0.8.1 — Aşama 1

**Tür denetimi ✓** · **Birim: 250/250 ✓** · **Uçtan uca: 251/251 ✓** (10 yeni, bölüm 15) ·
**Güncelleme v0.8.0 → v0.8.1: 9/9 ✓** · **v0.7.0 → v0.8.1: 9/9 ✓** (kişisel veriler ve yolculuk defteri
birebir) · **Öne geliş güncellemesi: 8/8 ✓**

> Chromium emülasyonu (iPhone 13, iPad Pro 11, 320–1366 px). Gerçek iPhone veya iPad'de test **yapılmadı**.

**Yeni kontroller (bölüm 15):** gerçek bölümlü eser (265×151, koleksiyondan) açılışta çalışma ölçeğinde
(≥ 20 px/hücre; sığdırma 2,7 px) ve seçili rengin hücreleri görünür · Bölümler paneli (4 bölüm, durum,
yüzde) · bölüm geçişinde yine çalışma ölçeği · yeniden açılışta bölüm, ilerleme ve kullanıcının kendi
yakınlaştırması korunuyor · 390 px'te Dokun/Boya metinli, etkin araç ayrışık, renk hedefleri ≥ 56 px,
yakınlaştırma düğmeleri birbiriyle ve paletle çakışmıyor, sayfa kaydırması kapalı · 320 px'te yalnız
ikon, düğmeler ≥ 44 px · Keşfet'te arama + tek filtre satırı (≤ 110 px), durum ve sıralama alt
panelde, etkin filtre satırda kaldırılabilir · Atölye'de son zorluk seçeneği alt çubuğun üstünde,
metin alanı odaktayken alt çubuk gizli. Önceki taşma/dokunma hedefi denetimi (7 genişlik × 14 ekran)
yeni düzenle de geçiyor.

**Testlerde yapılan uyarlamalar (beklentiler zayıflatılmadı):**
- Durum filtreleri çipten alt panele taşındığı için seçiciler güncellendi; dünyalarda kategori filtresi
  satıra taşındı.
- Bölümlü eser testleri, bölüme girişteki yakınlaşma animasyonunun bitmesini bekliyor (`playReady`).
  Beklemeden kamerayı elle ayarlayan test, animasyonla çakışıp kalemi yanlış hücreye vuruyordu (ilk tam
  turda 3 hata). Kontrollerin kendisi aynı.
- "Genel ilerleme %25" kontrolü, yüzdenin taşındığı yerde (üst çubuktaki erişilebilir ilerleme göstergesi
  ve Bölümler paneli) doğrulanıyor.
- Yüklü makinede iki zamanlama kırılganlığı giderildi: kayıt yazılmadan sayfa yenilenmesi (1,2 sn
  bekleme, diğer testlerle aynı) ve rozet bildiriminin sabit 700 ms yerine görünmesinin beklenmesi.
  İkisi de tek başına art arda 3 kez geçti.

**Testlerin ve incelemenin yakaladıkları:** koyu temada soluk hücre numaraları okunmuyordu;
`html:has()` seçicisi boyama açılışını ~10–15 ms yavaşlatıyordu (sınıfla değiştirildi).

## v0.8.0 — Arayüz dönüşümü

**Tür denetimi ✓** · **Birim: 250/250 ✓** (11 yeni, `tests/v080.test.ts`) · **Uçtan uca: 241/241 ✓**
(16 yeni, bölüm 14) · **v0.7.0 → v0.8.0 güncelleme: 9/9 ✓** (kişisel veriler ve yolculuk defteri birebir
korunuyor; yeni kontrol) · **Öne geliş güncellemesi: 8/8 ✓**

> Chromium'da iPhone 13, Pixel 7, iPad Pro 11 emülasyonu ve 320–1366 px pencereler. Gerçek iPhone veya
> iPad'de test **yapılmadı**.

**Yeni birim testleri:** önizleme kuralları (biten/mühürlü/devam eden/gri/çizgi), mini ve takvim gri,
gri önizlemede renk ve saydam hücre, çizgi önizlemede yalnız iki ton, büyük eserin küçültülmesi,
10 sürpriz eserin seçimi ve belirlenimciliği, atlasın sürprizleri içermemesi, teknik adların temizlenmesi,
yeni ayarların varsayılanları.

**Yeni uçtan uca kontroller:** 7 genişlik × 14 ekran (98 ekran görünümü): yatay taşma yok, bütün
düğmeler ≥ 44×44 px, sayfa sonunda alt sekme çubuğu içeriği kapatmıyor · dört sekme · sekme dönüşünde
filtre ve kaydırma korunuyor · boyamada sekme çubuğu gizli · tarayıcı geri hareketi · tuval ekranın
≥ %60'ı · ⋯ menüsü · büyük palet · odak modu (palet ve geri al kalıyor) · biten renkleri gizleme ·
teknik kimlik başlık olmuyor · Albümüm sekmeleri · Atölye adımları, sekme gizleme, geri dönüşte
seçimlerin korunması, tahmini süreler, "Boyamaya başla".

**Tasarım kararı nedeniyle güncellenen beklentiler (zayıflatılmadı, yeni kurala göre yazıldı):**
- Koleksiyonda başlanmamış normal eserler artık gerçek adıyla ve gri/çizgi önizlemeyle görünüyor; eski
  testler gizemli ad bekliyordu. Yeni testler: tam 5 renkli ve 5 siyah-beyaz eser mühürlü, adları gizli;
  diğerlerinde gerçek ad; sıfırlanan eser başlanmamış hâline dönüyor.
- Filtreler seçim kutusundan alt panele, durum segmenti çip satırına; Atölye tek sayfadan sihirbaza;
  Yolculuğum üç sekmeye taşındı — seçiciler güncellendi, işlevsel beklentiler aynı.
- Atölye'nin "Üçü / İllüstrasyon / Şablon" görünüm düğmeleri yerine "Fotoğraf ↔ Boyama" karşılaştırması
  ve Gelişmiş ayarlar içinde illüstrasyon önizlemesi var: iki görünüm kontrolü (yalnız illüstrasyon /
  yalnız şablon) bu yüzden kaldırıldı; üç görüntünün ayrı önizlendiği kontrol kaldı.

**Testlerin yakaladığı ve düzeltilen hatalar:**
- Parçalı yüklemede ekran geçişi sırasında tuval geçici 0 boyuta düşüp çizim hatası veriyordu.
- 320–390 px'te boyama yöntemi düğmeleri 42 px'ti (44'e çıkarıldı).
- İlk ölçümde boyama açılışı 444 ms'ye çıkmıştı (Suspense kısıtlaması), 127 ms'ye indirildi;
  Renkli Dünya'da önizlemeler artık yalnız ekrana yaklaşınca üretiliyor.

## v0.7.0 — Mini Boyama Dünyası ve Bize Özel

**Tür denetimi ✓** · **Birim: 239/239 ✓** (20 yeni, `tests/v070.test.ts`) · **Uçtan uca: 227/227 ✓**
(24 yeni, `scripts/e2e.mjs` bölüm 13) · **PWA güncelleme v0.6.2 → v0.7.0: 8/8 ✓**
(`scripts/update-test.mjs 2ba4655`) · **Öne geliş güncellemesi: 8/8 ✓** (`scripts/resume-update-test.mjs`)

> Linux Chromium'da iPhone 13 / iPad Pro **emülasyonu**. Gerçek iPhone veya iPad'de test **yapılmadı**.

**Birim:** 100 mini eser (5 × 10+10, benzersiz kimlik/başlık, takvimle çakışma yok, 16–48 ızgara,
renkli 6–20 renk, kullanılmayan renk yok, boş kenar yok, saydam hücre boyanacaklara girmiyor);
231 yerleşik eser; koleksiyon ilerlemesi ve sırayla açılma; mektup koşulları (eser, koleksiyon,
tarih, birlikte); özel günler (her yıl/bir kez, gece yarısı, saat dilimi, 29 Şubat, kaçırılan gün,
oluşturulmadan önceki yıllar); kayıt CRUD, koleksiyon silinince ilerleme korunuyor; `markOpened`
iki sekmede tek sefer; yedek/geri yükleme yeni verileri birleştiriyor; tam sıfırlama siliyor; eski
kuşaktaki sekme yazamıyor; hediye paketi şifreleme, yanlış parola, bozuk dosya, v1 paket uyumu,
geçersiz alanlar reddi, tekrar içe aktarmada çoğalma yok, ilerleme korunuyor, kişiselleştirme
yalnız seçilince, okunmuş kaydı korunuyor.

**Uçtan uca:** ana ekranda tek Mini girişi; 100 eser gri önizlemeli; kategori/tür/durum filtreleri;
mini eser boyama-kaydetme-yeniden açma; bitince favori, galeri ve Yolculuğum (hücre sayısı tam
boyanabilir hücre kadar; ana koleksiyon 0/100 ayrı); Hazırla'da koleksiyon oluşturma ve sıralama;
mektup ve özel gün oluşturma; Bize Özel'de mühürlü mektup içeriği görünmüyor; gizemli ve sırayla
açılan koleksiyon (doğrudan adresle de açılmıyor); eser bitince "Bir mektup açıldı" → zarf ve
kalpler → yeniden okuma sade; özel gün ana ekran kartı tek sefer; 5 adımlı paket şifreli
indiriliyor (dosyada düz metin yok); başka cihazda yanlış parola, doğru parola, tekrar içe aktarma,
ilerleme korunması, kişiselleştirme seçimi, alıcıda mühür; çevrimdışı Mini ve Bize Özel; tam
sıfırlama; Hareketi Azalt.

**Testlerin yakaladığı ve düzeltilen hatalar (yayın öncesi):**
- Eser bitince "Oku"ya hemen dokunulursa tamamlanma kaydı mağazaya ulaşmadan mektup sayfası açılıyor,
  koşul "hazır değil" görülüp mektup açılmıyordu. Artık koşul sağlandığı anda bir kez açılıyor.
- Hareketi Azalt açıkken mektup kağıdı animasyon gecikmesi (0,55 sn) boyunca görünmezdi; animasyon
  tamamen kapatıldı.
- Eski performans testi kaldırılan "Paket içe aktar" düğmesine bağlıydı; yeni içe aktarma penceresine
  uyarlandı (davranış ve eşikler aynı).
- Görsel denetimde hediye paketi seçim satırları sağa yaslanmış ve parola alanları biçimsizdi;
  düzeltildi.
- Hiçbir başarı eşiği düşürülmedi. Birim testteki "her mini eserde saydam hücre" koşulu, dikdörtgen
  bir eserde (Kalpli Mektup) gerçek gereksinimle çeliştiği için "boş kenar yok + en az 95 eserde saydam
  alan" olarak tanımlandı (KARARLAR K-28).

## v0.6.2 — Güncelleme denetimi

**Öne geliş + Ayarlar güncelleme: 8/8 ✓** (`scripts/resume-update-test.mjs`) · **Birim: 219/219 ✓** ·
**Uçtan uca: 203/203 ✓** · **PWA güncelleme: 8/8 ✓** (yayındaki v0.6.1 → v0.6.2)

> Chromium emülasyonu; iPhone'da gerçek arka plan/ön plan davranışı **test edilmedi**.

- Açılıştan hemen sonra öne gelişte sunucuya gereksiz istek yok (0 istek); 30 sn sonra öne gelişte
  `sw.js` denetleniyor (1 istek) ve sayfa yenilenmeden bildirim çıkıyor; "Sonra" sonrası bir sonraki
  öne gelişte yeniden çıkıyor; "Güncelle" ile yeni sürüme geçiliyor.
- Ayarlar → Denetle: güncelken "Uygulama güncel ✓"; internet yokken açıklayıcı mesaj; sunucuda yeni
  sürüm varken 30 sn beklemeden bulunuyor ve "Şimdi güncelle" ile geçiliyor.
- Uçtan uca testlerden birinde (bölüm 9) boyamadan 0,5 sn sonra sayfa yenileniyordu; kayıt 0,7 sn
  sonra yazıldığı için yüklü makinede bir kez başarısız oldu (kayıt sayfa kapanışında yetişmedi).
  Test 1,2 sn bekleyecek şekilde düzeltildi. Gerçek hayattaki karşılığı: boyadıktan sonra 1 sn
  içinde uygulamayı tamamen kapatmak — bilinen, önceden de var olan uç durum.

## v0.6.1 — Anı Takvimi

**Birim: 219/219 ✓** (21 yeni) · **Uçtan uca: 203/203 ✓** (16 yeni) · **PWA güncelleme: 9/9 ✓ ×2**
(yayındaki v0.6.0 → v0.6.1: önceki günün boyaması takvimde korundu; v0.5.0 → v0.6.1)

> Uçtan uca testler Linux Chromium'da iPhone **emülasyonuyla**; gerçek cihaz testi **yapılmadı**.

- **İçerik:** 31 benzersiz eser, 16 renkli + 15 siyah-beyaz, 16–48 ızgara, renkli 6–20 renk, saydam alan
  var, ilerleme yalnız boyanabilir hücrelerde, kullanılmayan renk yok; 100 eserlik koleksiyon ve
  dünyalar değişmedi; 12 tema adı.
- **Takvim:** ay uzunlukları (şubat, artık yıl, 2100/2000), ay/yıl geçişi; manifestsiz 24 ayda tekrar
  yok, uzun seviye ve kişisel yok, tür dengesi; kayıtlı atama önceliği; v0.6.0 kaydı korunuyor;
  gelecek günler atanmıyor; gece yarısı ve saat dilimi (Tokyo/Los Angeles yılbaşı).
- **Madalyalar:** 7/15/25/tümü, her kademe bir kez; aynı eser bir kez; iki sekmede eşzamanlı
  tamamlamada bir kez; sıfırlayıp yeniden bitirmek saymıyor; eski ay sonradan; yedek birleştirme;
  tam sıfırlama; sıfırlamadan sonra eski sekme yazamıyor.
- **Uçtan uca (bölüm 12):** ana ekranda bugünün mini eseri; takvimde bugün belirgin, 22 gelecek gün
  sürpriz (resim yok, tıklanamaz), 9 geçmiş gün erişilebilir; 1–7. günleri bitirince bronz madalya
  bir kez; tamamlananlar ✓, devam eden çubuklu, 7/31; ertesi gün yarım boyama korunuyor; Ocak 2027:
  Karlar Ülkesi, "henüz hazırlanmadı" notu, gizemli eserde "?", Aralık daraltılmış ve açılınca 31
  gün + kalıcı madalya, atamalar değişmedi; Yolculuğum'da madalyalar; çevrimdışı; tam sıfırlama.

## v0.6.0 — Motivasyon ve İlerleme

**Birim: 198/198 ✓** (29 yeni) · **Uçtan uca: 187/187 ✓** (25 yeni + 1 hata düzeltme testi) ·
**PWA güncelleme: 9/9 ✓ ×2** (yayındaki v0.5.0 → v0.6.0 ve v0.3.2 → v0.6.0; eski ilerleme
çevrimdışı Yolculuğum'a aktarıldı)

> Uçtan uca testler Linux Chromium'da iPhone **emülasyonuyla**; gerçek cihaz testi **yapılmadı**.

- **Tarih (birim):** yaz saati geçişleri, yıl ve artık yıl; pazartesi başlayan hafta; yerel gün
  cihazın saat dilimine göre (UTC+14 / UTC−11); 23:59 → 00:00 iki ayrı gün, seri 2; saat dilimi
  değişikliğinde (İstanbul → New York) günler kaymıyor.
- **Seri:** ardışık günler, boşluk, "bugün henüz boyanmadı", yalnız boyama günleri, ay/yıl geçişi.
- **Şişmeyen sayaçlar:** geri alma, yeniden boyama, eser sıfırlama, sıfırlayıp yeniden bitirme;
  çoklu sekmede aynı kayıt dört kez eşzamanlı → hücre ve tamamlanma bir kez, rozet bir kez kutlanıyor.
- **Aktarım:** yalnız doğrulanabilenler (hücre, tamamlanma ve günü, günsüz süre); favoriler ve
  kayıtlar değişmiyor; aktarılan rozetler sessiz.
- **Rozetler / hedefler / günün boyaması / yedek / sıfırlama:** 26 benzersiz rozet; her biri bir kez;
  hedefler kapalıyken iz yok, haftada bir kez; 60 günde 30 renkli + 30 siyah-beyaz, art arda tür
  değişiyor, hepsi farklı, uzun seviye yok; yedek yeni verileri içeriyor, geri yükleme ikiye
  katlamıyor; tam sıfırlama defteri, rozetleri ve günün seçimini siliyor; sıfırlamadan sonra eski
  sekme defter yazamıyor.
- **Uçtan uca (bölüm 11):** günün boyaması kaydedildi, gizemli, uzun değil, gün türünde, yeniden
  açılışta aynı; ana ekrana yalnız bir bağlantı; açmak/yakınlaştırmak boyama günü sayılmıyor; geri
  alıp yeniden boyamak artırmıyor; aktif süre gerçekçi; rozet ve hedef ayrı ayrı kutlanıyor, bildirim
  dokunuşları geçiriyor ve kendiliğinden kapanıyor; gece yarısından sonra seri 2; sıfırlayıp yeniden
  bitirmek iki kez sayılmıyor ve yeni bildirim yok; ertesi gün farklı tür, dünkü yarım boyama yerinde;
  çevrimdışı çalışıyor; tam sıfırlama her şeyi sıfırlıyor; iki sekmede aynı hücre ve rozet bir kez;
  Hareketi Azalt'ta parçacık yok, bildirim görünür.
- **Hata düzeltmesi:** koleksiyon eseri sayfa yenilenmeden ikinci kez açılıyor (v0.4.0'dan beri
  kaçan hata; birim ve uçtan uca testleri eklendi).

## v0.5.0 — Sıfırlama

**Birim: 169/169 ✓** (16 yeni) · **Uçtan uca: 162/162 ✓** (32 yeni) · **PWA güncelleme: 8/8 ✓ ×2**
(yayındaki v0.4.0 → v0.5.0 ve v0.3.2 → v0.5.0, kayıtlar korunarak)

> Uçtan uca testler Linux Chromium'da iPhone **emülasyonuyla**; gerçek cihaz testi **yapılmadı**.

- **Veri kaybı sınırları (birim):** eser sıfırlama yalnız o kaydı siler (diğer eserler, favori, ayar,
  Bize Özel kalır); tam sıfırlama ilerleme, ayar, favori, kişiselleştirme, sürpriz ve Bize Özel
  eserleri siler, şema kalır; özet sayıları doğru; sıfırlama öncesi yedek her şeyi geri getirir.
- **Kayıt tutarlılığı:** sıfırlamadan sonra gelen kayıtlar yazılmaz; sıfırlamadan hemen önce
  başlamış kayıt da silinir; diğer sekmeye haber gider; yeniden açılışta normal kayıt sürer.
- **Sekmeler arası (birim, her sekme ayrı modül kopyası, aynı veritabanı):** haber ulaşmadan yazmaya
  çalışan sekmenin ilerleme / favori / ayar / Bize Özel kaydı reddediliyor ve sekme yeniden
  başlatılıyor; BroadcastChannel hiç yokken de; 12 turluk eşzamanlı yarışta (sıfırlama, iki
  sekmenin 18 kaydının arasında farklı sıralarda) her turda sonunda hiç veri kalmıyor; bağlantı
  kopup yeniden açılsa da eski sekme yeni kuşağı benimsemiyor; eski sekmeden yedek geri yükleme
  reddediliyor; kuşak yedeğe girmiyor ve yedekten geri alınamıyor; şema sürümü 1.
- **Uçtan uca:** renkli (Vazgeç → veri yerinde; Sıfırla → 0, kayıt yok, yeniden açılışta 0),
  boyadıktan hemen sonra sıfırlama (bekleyen kayıt geri getirmiyor), siyah-beyaz, dört bölümlü
  (1. bölüm bitmişken → kayıt yok, bölüm seçimi yeniden), tamamlanmış (galeriden çıktı, favori
  korundu, gizemli adına döndü). Tam sıfırlama: en altta; 1. onay sayılarla listeliyor; Vazgeç
  güvenli; yanlış sözcükte düğme kapalı; sonra tüm kullanıcı verisi boş, tema ve ad varsayılan,
  ikinci sekmedeki açık oturum ilerlemeyi geri getirmedi; **haber kanalı kapatılmış üçüncü sekme**
  sıfırlamadan sonra boyayıp kaydetmeye çalıştı → kayıt reddedildi, sekme kendiliğinden yeniden
  başladı; 100 eser duruyor, 89 koleksiyon dosyası
  ve service worker önbellekte, internetsiz açılıp boyanıp kaydediliyor.

## v0.4.0 — Büyük Boyama Koleksiyonu

**Birim: 153/153 ✓** (10 yeni) · **Uçtan uca: 130/130 ✓** (18 yeni, 2 güncellendi) ·
**PWA güncelleme: 8/8 ✓** (yayındaki v0.3.2 → v0.4.0, kayıtlar korunarak)

> Uçtan uca testler Linux Chromium'da iPhone/iPad **emülasyonuyla** yapıldı; gerçek cihaz,
> Safari/WebKit ve Apple Pencil testi **yapılmadı**.

### Birim (`tests/v040.test.ts`)
- 100 eser, 50/50, beş kategori × (10 + 10), kimlikler benzersiz.
- Zorluk dağılımı tam 10/20/30/20/12/6/2; seviye ortalama hücre sayıları artan; Zor ve üstü uzun
  kenar ≥ 120 (bölümlü boyama).
- Her koleksiyon eseri: dosyası var, hücre sayısı doğru, kullanılmayan renk yok, CC0 lisansı ve
  kaynak adresi var, gizemli ad gerçek addan farklı; adlar benzersiz.
- Eski 11 eserin kimlik ve hücreleri v0.3.2 (54ffc3b) ile birebir aynı.
- Tembel yükleme: tek istek (eşzamanlı istekler birleşir), LRU 24, çevrimdışı hata mesajı.
- Durum ve rastgele gizem seçimi.

### Uçtan uca (bölüm 9, iPhone 13 emülasyonu)
- Dünya ekranı hiçbir hücre dosyası indirmeden açılıyor; başlanmamış eserlerde gerçek ad yok.
- Kategori, zorluk ve birlikte filtreleme; durum filtreleri (Başlanmamış 49 / Devam eden 1 / Biten 1
  / Favoriler 1); rastgele gizemli eser.
- Koleksiyon eseri ilk açılışta yükleniyor, dokunarak boyanıyor, yeniden açınca ilerleme korunuyor;
  küçük eser tamamlanınca gerçek adı ("Ay Altında Kara Kedi") açılıyor ve favoriye ekleniyor.
- 89 dosya service worker önbelleğinde; internetsiz, daha önce hiç açılmamış siyah-beyaz eser ve
  400×400 Ekstrem eser (bölüm seçimiyle) açılıyor.
- Eski testlerdeki eser sayıları 6 → 50 ve 5 → 50 olarak güncellendi.

## v0.3.2 — Doğal Piksel Motoru

**Birim: 143/143 ✓** (12 yeni) · **Uçtan uca: 112/112 ✓** (9 yeni) · **PWA güncelleme: 8/8 ✓**
(yayındaki v0.3.1 → v0.3.2, kayıtlar korunarak)

> Uçtan uca testler Linux Chromium'da iPhone/iPad **emülasyonuyla** yapıldı; gerçek cihaz,
> Safari/WebKit ve Apple Pencil testi **yapılmadı**.

### ImageMagick eşdeğerliği
- Birim testi: iki altın dosya (`tests/fixtures/im-*.png`, ImageMagick 6.9.12 Q16 ile üretildi) —
  10.800 ve 4.800 hücrenin **hepsi** aynı, renk sayıları aynı.
- Uçtan uca: tarayıcıda (Worker içinde) üretilip IndexedDB'ye kaydedilen şablon, ImageMagick
  çıktısıyla **10.800/10.800** hücre aynı.
- Rapor: 16 görselin 15'inde küçültme ve son çıktı %100 aynı; saydam zeminli 1 çizimde (dağ
  manzarası) %96 — Doğal Piksel saydam alanı boş bırakır, ImageMagick alfayı renge katar.

### Yeni uçtan uca kontroller
Üç motor ve varsayılan Doğal Piksel · 90×120 = 10.800 hücre, en fazla 32 renk (27 gerçek renk;
renkli + monokrom 0,6 sn, en uzun kare aralığı 67 ms) · kaydedilen şablonlarda kaynak bilgisi ·
ImageMagick ile hücre hücre aynılık · Motorlar karşılaştırması · Hafif temizlik · hazır
illüstrasyon Sanatsal motorda yeniden işlenmiyor · Doğal Piksel şablonu telefonda boyanıyor ·
monokrom şablon açılıyor. v0.3.0 ve v0.3.1 testleri yeni motor adlarıyla (Klasik, Sanatsal) geçti.

### Kalite
[KALITE-RAPORU-v032.md](KALITE-RAPORU-v032.md): 16 görsel × 3 motor (aynı kaynak, 10.800 hücre, aynı
renk bütçesi). Doğal Piksel ΔE₀₀'da 16/16 en iyi, SSIM'de 15/16 en iyi (sentetik sakallı portrede Klasik
0,002 önde). Bedeli: daha çok tekil hücre ve bölge (fotoğraf dokusu).

## v0.3.1 — Akıllı İllüstrasyon Dönüşümü

**Birim: 131/131 ✓** (13 yeni) · **Uçtan uca: 102/103** son koşuda (17 yeni kontrolün hepsi ✓; tek ✗ aşağıda, önceki koşularda 1–2 ✗)
· **PWA güncelleme: 8/8 ✓** (v0.3.0 → v0.3.1, kayıtlar korunarak)

> Tüm uçtan uca testler Linux Chromium'da iPhone/iPad **emülasyonuyla** yapıldı; gerçek cihaz,
> Safari/WebKit ve Apple Pencil testi **yapılmadı**.

### Yeni kontroller (hepsi geçti)
Varsayılan yöntem illüstrasyon · beş tarz · üç öncelikli boyut · 90×120 = 10.800 hücre renkli +
monokrom üretim (emülasyonda iki şablon 1,5–2,5 sn) · orijinal / illüstrasyon / şablon ayrı
önizleme ve tek tek görünümler · dönüştürme sırasında arayüz donmuyor (en uzun kare aralığı
83–167 ms) · renk sayısı hedefte · tarz değişimi şablonu değiştiriyor · 60×80 / 14 renk · yöntem
karşılaştırması (illüstrasyon, doğrudan aynı boyut, doğrudan 120.000) · kaydedilen şablonda
`source`/`style` · illüstrasyon şablonu telefonda dokunarak boyanıyor · ilerleme kaydediliyor ·
monokrom illüstrasyon şablonu açılıyor. Birim testleri: yüz hatlarının (iki göz, ağız) hücrelere
geçmesi, ten olmayan bölgede yüz reddi, siyah-beyaz tarzın gri ve sınırlı tonlu olması,
belirlenimcilik, 'flat' küçültmenin ara renk üretmemesi, paket dışa/içe aktarımı, ten havuzu
düzeltmesi.

### Başarısız kontrol: yazılımsal tuvalde kare süresi (v0.3.1 değişikliği değil)
"120.000 hücre monokrom" (ve bazı koşularda "14.655 hücre monokrom") kare süresi kontrolü 33 ms
sınırını yer yer aştı (ör. 2× yakınlaştırmada 21–48 ms; son koşu 40,9 ms). Çizim motoruna v0.3.1'de dokunulmadı. Doğrulamak için
**değişmemiş v0.3.0 derlemesi aynı oturumda dönüşümlü çalıştırıldı:** v0.3.0 da 85/86 ve 84/86
verdi (aynı kontrollerde 38 ms ve 35 ms). Sabah 86/86 geçen ölçüm, şu an sanal makinenin daha
yavaş / gürültülü olmasından etkileniyor. Gerçek cihazda (GPU ile) ölçülmeli: cihaz listesi K2.

### Görüntü kalitesi
[ILLUSTRASYON-RAPORU-v031.md](ILLUSTRASYON-RAPORU-v031.md): başarı ölçütü (10.800 hücre / 24 renk
illüstrasyon ↔ 120.000 hücre doğrudan), tarzlar, öncelikli boyutlar, klasik yöntem karşılaştırması
(A–E), monokrom; boyama keyfi ölçüleriyle (bölge, ortalama bölge, kırıntı, geçiş).

## v0.3.0 — HD Görüntü İşleme ve Bölümlü Boyama

**Birim: 118/118 ✓** (27 yeni) · **Uçtan uca: 86/86 ✓** (27 yeni, v0.3.0 kabul paketi) ·
**PWA güncelleme: 8/8 ✓** (yayındaki v0.2.1 → v0.3.0, eski kayıtlar korunarak)

> **Önemli:** Tüm uçtan uca testler Linux'ta **Chromium** ile, iPhone/iPad **emülasyonunda**
> (dokunma/kalem olayları CDP ile üretilerek) yapıldı. Bunlar gerçek iPhone/iPad testi **değildir**.
> WebKit/Safari motoru, gerçek Apple Pencil verisi ve gerçek GPU ile hiçbir test yapılmadı.
> Gerçek cihaz kontrolleri: [CIHAZ-TEST-LISTESI.md](CIHAZ-TEST-LISTESI.md) bölüm H–L.

### Kabul testleri

| Kabul ölçütü | Sonuç | Nasıl doğrulandı |
|---|---|---|
| 400 hücreye kadar dönüştürme | ✓ | birim (400×400 renk + 4 mono sistem), e2e Atölye 300×400 |
| 96 renge kadar | ✓ | birim (96 renk), e2e Atölye 84 renk (> 64) |
| 120.000 hücreli görseli açma | ✓ | e2e: 159–226 ms |
| Büyük görselde boyama, zoom, kaydırma | ✓ | e2e: kalemle alan bazlı boyama; iki parmak 60 → 20 px/hücre, boya bırakmadan |
| Telefonda dokunma | ✓ (emülasyon) | v0.2.1 gerçekçi parmak boyutlu testleri (25/35 px temas) tekrar geçti |
| Tablette kalem | ✓ (emülasyon) | basınç, gri hücreye taşmama, otomatik tamamlama, sembol tanıma |
| Dört bölüm sırayla | ✓ | e2e + birim: 1 → 2 → 3 → 4, sol üst → sağ üst → sol alt → sağ alt |
| Bölümler arası taşma yok | ✓ | birim (sınır hücreleri) + e2e (diğer bölümlerde boyanan = 0) |
| Kamera geçişleri | ✓ | yakınlaşma 2,4 → 4,7 px/hücre, uzaklaşma genel görünüm, sonraki bölüme yakınlaşma |
| Geçişte yanlışlıkla boyama yok | ✓ | animasyon sırasında dokunuş/kalem → boyanan = 0 |
| Son hücre kaydı | ✓ | geçiş animasyonundan **önce** IndexedDB'de aktif bölüm = 2 |
| Yeniden açılışta doğru bölüm | ✓ | animasyon yarıda kesilip sayfa yenilendi → 3. bölümden devam; kısmi maske, renk, zoom korunuyor |
| Geri alma tutarlılığı | ✓ | tamamlanan bölüm geri alınamaz; 300 adım / 16 MB sınırı (birim) |
| Monokrom sembol tanıma | ✓ | Ton 10 “/” kalemle (e2e); Ton 6 kabul/ret matrisi (birim) |
| Kusursuz birleşme | ✓ | final: bölüm sınırları kalkıyor, tam resim |
| Final + galeri | ✓ | kutlama; galeride **1 eser** |
| Eski kayıtlar | ✓ | v0.2.1 kayıtları (boyanan hücre, %33 kısmi maske, tema) güncellemeden sonra aynen |
| Çevrimdışı | ✓ | ağ kapalı açılış + boyama; güncelleme sonrası da |
| PWA güncelleme | ✓ | “Güncelle” bildirimi, yeni sürüm, eski önbellek temizlendi |

### Performans (yazılımsal Chromium, GPU yok, emülasyon)

Ölçüm yöntemi değişti (K-32): çizim `getImageData` ile zorlanarak ölçüldü. Eski raporlardaki
< 1,5 ms değerleri yalnızca komut kaydını ölçüyordu.

| Senaryo | 1× | 2–3× | 4× | 8× | 20× |
|---|---|---|---|---|---|
| 14.650 hücre renkli | 5,4 ms | 9,3 ms | — | 8,5 ms | 8,9 ms |
| 14.655 hücre monokrom | 18,3 ms | 17,3 ms | — | 26,5 ms | 8,8 ms |
| **120.000 hücre monokrom** | 9,4 ms | 30,7 ms | 32,3 ms | 19,5 ms | 7,5 ms |

- 120.000 hücre monokrom farklı koşularda 4×'te 27–33 ms arasında değişti; 33 ms sınırına yakın
  (yazılımsal tuval). Gerçek cihazda GPU ile daha hızlı olması beklenir ama **ölçülmedi**.
- 120.000 hücre renkli için ayrı kare süresi ölçülmedi (1 px/hücre önbellek + karolar; monokromdan
  hafif). Boyama/zoom testleri sorunsuz geçti.
- Fırça segmenti başına işlem: 0,05 ms.
- Dönüştürme (Worker, 300×400, iki şablon): 1,6–2,7 s; bu sırada en uzun arayüz kare aralığı 133 ms.
- Görsel açılış: 120.000 hücre 159–226 ms.

### Bellek analizi (120.000 hücre)
Bkz. K-30: hücre/boyandı dizileri ≈ 240 KB; kısmi maskeler 128 B × kısmi hücre sayısı (10.000 kısmi
hücre ≈ 1,3 MB); geri alma ≤ 16 MB; mono LOD karoları ≤ 10 MP (≈ 40 MB); renkli kısmi boya ≤ 160 karo
(≈ 40 MB) + 0,5 MB genel katman. Gerçek iPhone bellek kullanımı **ölçülmedi** (Safari Web
Inspector ile kontrol: cihaz listesi L2).

### Görüntü kalitesi
[KALITE-RAPORU-v030.md](KALITE-RAPORU-v030.md): 6 görselli test koleksiyonu (portre, anime, hayvan,
karmaşık arka plan, nesne, manzara), ΔE₀₀, SSIM, kenar korelasyonu, tekil hücre, süre, görsellerle.

## v0.2.1 — Gerçek iPhone dokunma hataları

**Birim: 91/91 ✓** (16 yeni giriş testi) · **Uçtan uca: 59/59 ✓** (gerçekçi parmak boyutlarıyla)
· **PWA güncelleme: 8/8 ✓** (yayındaki v0.2.0 → v0.2.1)

### Kök neden analizi
Önce hata, düzeltilmemiş v0.2.0 kodunda gerçekçi parmak temas boyutlarıyla yeniden üretildi:

| Temas yarıçapı (PointerEvent.width) | Dokunarak boyama | Kıstırma | İki parmak kaydırma |
|---|---|---|---|
| 4 px (8) — eski testlerin kullandığı | ✓ | ✓ | ✓ |
| 20 px (40) | ✓ | ✓ | ✓ |
| **25 px (50)** | **✗** | **✗** | **✗** |
| **35 px (70)** | **✗** | **✗** | **✗** |

Neden: avuç içi filtresi `width > 44 || height > 44` olan her dokunuşu atıyordu. iOS bu değerleri
parmağın temas yarıçapından üretir; gerçek bir parmak çoğu zaman bu sınırın üzerindedir. Bu tek hata
bildirilen üç belirtiyi birlikte açıklıyor. Küçük temaslı dokunuşlar ara sıra geçtiği için hata
“çoğu zaman” görülüyordu. v0.2.1'de aynı tablo tüm satırlarda ✓.

İnceleme sırasında bulunan ek sorunlar (hepsi düzeltildi ve testlendi):
- Açılış ekranı ~0,5 sn dokunuşları yutuyordu (ölçüm: `elementFromPoint` açılış ekranını döndürüyordu).
- İlk açılışta 4 sn görünen “internetsiz kullanılabilir” bildirimi tuvalin üst kısmındaki dokunuşları yutuyordu.
- Kayıp `pointerup` olursa sonraki dokunuşlar ikinci parmak sayılabiliyordu.
- 4 px hareket eşiği parmak titremesine göre çok düşüktü; iOS sayfa yakınlaştırması ve uzun basma menüsü açıktı.

### Eski testler bu hataları neden yakalayamadı?
1. **Gerçek dışı girdi:** CDP dokunuşları 4 px yarıçapla (width = 8) gönderiliyordu. Gerçek parmak
   ~40–70 px. Filtrenin eşiğine hiç yaklaşılmadı. → Artık tüm dokunuşlar 22–30 px yarıçaplı.
2. **Zamanlama:** testler sayfa açıldıktan sonra bekleyip (ve önce yakınlaştırıp) dokunuyordu; açılış
   ekranı ve ilk açılış bildirimi bu sürede kayboluyordu. → “Açılıştan hemen sonra dokunma” testi eklendi.
3. **Yalnızca “mutlu yol” olay dizileri:** iOS'ta görülen kayıp `pointerup`, `pointercancel`, kalem
   + avuç içi gibi anormal diziler hiç beslenmemişti. → `tests/input.test.ts` bunları doğrudan besler.
4. **Motor farkı:** emülasyon Chromium (Blink) motoruyla çalışır, iPhone ise WebKit kullanır.
   `touch-action`, sayfa yakınlaştırması, uzun basma ve olay sıralaması motorlar arasında farklıdır.
   Bu ortamda WebKit motoru bulunmuyor; bu nedenle **gerçek cihaz testi hâlâ zorunludur**.
5. **Kapsama boşluğu:** “dokunuş gerçekten tuvale ulaşıyor mu” (hedef öğe) kontrol edilmiyordu.
   → Kayıp `pointerup` testi artık dokunma noktasındaki öğeyi raporluyor; bildirim sorunu bu sayede bulundu.

### Hâlâ yalnızca gerçek cihazda doğrulanabilecekler
WebKit'e özgü `touch-action` / hareket davranışı, iOS'un gerçek width/height değerleri, Apple Pencil
basıncı ve avuç içi, Safari'de kalem basılıyken dokunma olaylarının iletilip iletilmediği (K-17).

---

## v0.2.0 — Akıllı Manuel Boyama Motoru

**Birim testleri: 75/75 ✓** (31 yeni: `tests/smart.test.ts`, yakınlaştırma aralığı)
**Uçtan uca: 48/48 ✓** (22 yeni; iPad Pro 11 emülasyonu, CDP ile gerçek `pointerType: pen` + basınç
ve çoklu dokunma olayları). v0.1.0'ın tüm kontrolleri regresyon olarak yeniden çalıştırıldı ve geçti.

### Kabul kriterleri (istenen 10 senaryo)

| # | Senaryo | Birim | Uçtan uca | Sonuç |
|---|---|---|---|---|
| 1 | %84 boyanan hücre otomatik tamamlanmıyor | 860/1024 bit → tamamlanmaz | %63 kısmi hücre tamamlanmaz | ✓ |
| 2 | %85 boyanan hücre otomatik tamamlanıyor | 871/1024 bit → tamamlanır (+%70/%95/%100 sınırları) | Kalemle zikzak → A tamamlandı | ✓ |
| 3 | Aynı alan tekrar boyandığında doluluk artmıyor | 20× ve 50× zikzak, bit sayısı sabit | Aynı zikzak 3 kez: %62,5 sabit | ✓ |
| 4 | Kalem gri hücreye taştığında gri hücre boyanmıyor | Satır boyunca darbe, farklı numaralı hücrelerde maske yok | A'dan D'ye çizgi: D %0 | ✓ |
| 5 | Yan yana iki uygun hücre bağımsız ilerliyor | A tamam, B ≈%31; öncelik en dolu hücrede | A tamamlandı, B %47 kaldı | ✓ |
| 6 | Zoom sırasında yanlış hücre boyanmıyor | Yarım darbe iptali | Kıstırma öncesi/sonrası maske kümesi aynı | ✓ |
| 7 | Kısmen boyanmış hücreler uygulama kapatılınca kaybolmuyor | Maske dışa/içe aktarma birebir | Yeniden yükleme: %79 korundu; seçili renk ve yakınlaştırma da | ✓ |
| 8 | Otomatik tamamlanan hücre geri alınabiliyor | A ve B darbe öncesi hâline döner | “Geri al”: A tamamlanmamış, maske eski değerinde | ✓ |
| 9 | Kalemle çizim sırasında iki parmakla zoom | — | Kalem basılıyken iki parmak: 80 → 20 px/hücre | ✓ **yalnızca Chromium'da**; iPadOS Safari'de doğrulanmadı (K-17) |
| 10 | Büyük görsellerde kabul edilebilir performans | — | 14.650 hücre: kare 0,07–0,39 ms, fırça 0,04 ms/segment | ✓ (aşağıdaki nota bakın) |

Ek kontroller: telefonda varsayılan “Dokun”, tablette “Boya/Çiz”. Kalem görüldükten sonra tek parmak
kaydırıyor ve boyamıyor. Yöntem değişince kısmi hücre korunuyor ve dokunarak tamamlanıyor; seçim
kaydediliyor. Basınç sırası (hafif < nötr < güçlü). Palet sağa ve sola taşınabiliyor. Monokromda tek
çizgi bitişik üç “/” hücresini ayrı ayrı tamamlıyor. Monokrom yanlış/doğru sembol (eski test)
geçiyor. Sembol karışıklık matrisi (6×6) tam köşegen. Kenar sıyırma filtresi çalışıyor.

### Performans notu (dürüst)
Ölçümler masaüstü CPU'da, GPU'suz (yazılımsal) Chromium canvas ile yapıldı:
- Önbellekli kare: 14.650 hücrede 1×/3×/8×/20× yakınlaştırmada 0,07–0,39 ms.
- **En kötü durum:** hareket durduğunda numara katmanının yeniden üretimi 18–26 ms (tek kare).
  Gerçek iPad'in GPU destekli canvas'ında daha hızlı olması beklenir ama **ölçülmedi**.
- Renk seçimi (gri örtü yenileme) 0,1 ms; tüm resmin yeniden çizimi 1,7 ms.

### Bulunan ve düzeltilen hatalar (v0.2.0)
1. Kalın semboller (× / ✳ / ■) tek F1 skoruyla birbirine karışıyordu → iskelet tabanlı isabet + kapsama.
2. Tek dokunuşla konan “•” kapsama ölçüsünde düşük kalıyordu → nokta için merkez kapsaması.
3. Monokromda açıkça yanlış çizim hücrede kalıp sonraki doğru çizimi bozuyordu → uyarı + silme.
4. Bir çizgi komşu hücrenin köşesini sıyırınca yanlış uyarı veriyordu → sıyırma filtresi.
5. Tek parmakla kaydırma sürerken kalem yok sayılıyordu; kalem basılıyken kaydırma modunda kalem
   görüntüyü kaydırıyordu → kalem önceliği.

### v0.2.0'da gerçek cihazda test edilemeyenler
- iPadOS Safari'de Apple Pencil basıncı, havadaki kalem önizlemesi (hover), avuç içi davranışı.
- Kalem ekrandayken iki parmak hareketi (Safari dokunmayı engelleyebilir; K-17).
- Gerçek elle çizilmiş sembollerin tanınma oranı (sentetik çizimlerle test edildi).
- Gerçek cihazda kare süreleri ve pil tüketimi.

---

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

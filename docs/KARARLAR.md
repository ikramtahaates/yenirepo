# Teknik karar kaydı

Her karar: bağlam → seçim → gerekçe. Yeni sohbetlerde projeye buradan devam edilebilir.

**K-1 · Tek PWA, iki mod, ortak motor.** Monokrom sonradan eklenen bir yan özellik değil: veri
modelinde `kind`, çizimde `CellPainter` soyutlaması baştan var. Ortak: Viewport, Board, Renderer,
InputController, kayıt, galeri, dışa aktarma. Farklı: palet, hücre çizimi, dönüştürme hattı, kalem tanıma.

**K-2 · React + Vite + Canvas 2D; Tailwind yok, WebGL yok.** Ölçümler Canvas 2D'nin yeterli
olduğunu gösterdi (kare < 1,5 ms, 3.136 hücre). WebGL/OffscreenCanvas ancak 15.000+ hücrede gerçek
cihazda takılma görülürse düşünülecek.

**K-3 · Hash yönlendirme ve göreli `base: './'`.** Her statik barındırmada ve alt klasörde sunucu
ayarı gerektirmeden çalışır; iOS standalone modunda yenilemede 404 olmaz.

**K-4 · Boyamada yanlış hücre hiç boyanmaz.** Sürüklemede yanlış hücreler sessizce atlanır; yalnızca
tek dokunuşta yanlışsa kırmızı parlama + (destekleniyorsa) titreşim. Sürüklemeyi akıcı tutar.

**K-5 · İki parmak / boyama ayrımı.** İlk parmak hemen boyar (gecikmesiz his); 160 ms içinde ikinci
parmak gelirse veya ilk parmak kıpırdamamışsa o darbe geri alınır ve kıstırmaya geçilir. Kalem
ekrandayken dokunuşlar yok sayılır (avuç içi). Kalem görüldükten sonra tek parmak kaydırır (ayarlanabilir).

**K-6 · Renkli dönüştürme varsayılanı: K-Means++ (Lab) + ΔE₀₀<4 birleştirme + kontrastı koruyan
küçük bölge temizliği (< 3 hücre, ΔE₀₀ > 22 ise korunur).** Ölçüm (6 görsel ortalaması): K-Means
ΔE 2,51 / Median Cut 3,07. Temizlik tekil hücreleri 71,5 → 4,3'e indirirken ΔE'yi yalnızca 0,34
artırıyor. Dither varsayılan kapalı (dağınık tek hücreler üretir; boyama deneyimini bozar).
Yüz koruma: ten tonu pikselleri K-Means'te ×3 ağırlık alır → ten tonlarına daha çok palet rengi düşer.

**K-7 · Monokrom eşleme.** Atölye varsayılanı **CDF tabanlı histogram eşitleme** (%60, doğrusal
%40 ile karışık): açık zeminli görsellerde (baykuş, fincan) belirgin şekilde daha tanınabilir ve
sembol dağılımı dengeli. Eşit parlaklıklar aynı seviyede kalır (sıra tabanlı yöntem düz alanları
bölüyordu; düzeltildi). Koyu zeminli görsellerde (ay, kedi) doğrusal eşleme daha iyi → yerleşik
içerikte görsel başına seçildi; Atölye'de kullanıcı değiştirebilir. Titreşim varsayılan kapalı.

**K-8 · Sembol tonu kalibrasyonu.** `/` ve `\` aynı uzunlukta tek çizgi olduğundan aynı gri olurdu.
Her sembolün kalınlık/yarıçapı ikili aramayla hedef mürekkep oranına ayarlanır (Klasik 6: %7, 17,
30, 45, 63, 100). Aynı geometri hem canvas'ta hem SVG palette hem kapsama hesabında kullanılır.

**K-9 · El çizimi tanıma kurallı (ML değil).** Küçük, açıklanabilir, çevrimdışı, toleranslı
(±32° açı, yönsüz, titreme toleransı). Hücre başına çizgiler 650 ms beklemeden ya da başka hücreye
geçilince değerlendirilir. Yalnızca Klasik 6 sisteminde etkin.

**K-10 · Kayıt.** IndexedDB; boyanan hücreler bit dizisi (3.136 hücre ≈ 400 bayt). Değişiklikten
700 ms sonra + sekme gizlenince + `pagehide`'da kaydedilir. `navigator.storage.persist()` istenir.
Şema yükseltmeleri asla veri silmez.

**K-11 · Kişisel fotoğraflar depoya girmez.** Cihazda işlenir; paylaşım `.renkli.json` paketiyle,
isteğe bağlı AES-GCM-256 + PBKDF2 (210.000 tur) şifreleme. `.gitignore`: `private/`, `*.renkli`.

**K-12 · Güncelleme `prompt` modunda.** Yeni sürüm kendiliğinden sayfayı yenilemez (boyama
ortasında kesinti olmasın); kullanıcı “Güncelle”ye basar. İlerleme IndexedDB'de olduğundan etkilenmez.

**K-14 · Akıllı manuel boyama varsayılan (v0.2.0).** K-4'ün yerine geçer: tablette varsayılan
yöntem gerçek manuel boyamadır, telefonda dokunarak doldurma. Cihaz algılama (kısa kenar ≥ 600 CSS px)
yalnızca başlangıç tercihidir; boyama ekranındaki Dokun/Boya seçimi kaydedilir ve hep önceliklidir.

**K-15 · Doluluk modeli: 32×32 bit maske, kapsül döşeme, hücre uzayı.** 64×64 de değerlendirildi:
4 kat bellek (512 B/hücre) ve 4 kat döşeme maliyeti; %85 eşiği için 1/1024 çözünürlük (≈%0,1) fazlasıyla
yeterli. Maske yalnızca kısmen boyanmış hücrede tutulur, tamamlanınca silinir. Koordinatlar hücre
uzayında olduğundan yakınlaştırma/kaydırma veriyi hiç etkilemez. Ölçüm: 0,04 ms/segment.

**K-16 · Fırça kalınlığı hücreye oranla.** Ekran pikseline göre fırça, uzakta tek dokunuşla hücreyi
doldururdu (gerçek boyama hissini bozar). Varsayılan çap hücrenin %42'si (ince %28, kalın %62); çok
uzakta en az ~3 px. Basınç: r × (0,45 + 1,1 × basınç).

**K-17 · Apple Pencil / PWA sınırları (araştırma).** Safari'de Pointer Events kalem için
`pointerType: 'pen'` ve 0–1 basınç sağlar; 240 Hz örnekler `getCoalescedEvents()` ile alınır. Ancak:
(1) Avuç içi reddi tarayıcıya ve iPadOS'a bağlıdır; web sayfası native PencilKit düzeyinde ret
yapamaz. Uygulama, kalem ekrandayken tek dokunuşları ve büyük temas alanlı dokunuşları yok sayar.
(2) iPadOS Safari'de kalem basılıyken dokunma olaylarının engellendiği bildirilmiştir. Bu durumda
"kalem ekrandayken iki parmakla yakınlaştırma" gerçek cihazda çalışmayabilir; çalışan yol, kalemi
kaldırıp parmaklarla yakınlaştırmaktır ("Yalnızca kalem" modunda tek parmak da kaydırır).
(3) Basınç olmayan cihazlarda fırça sabit kalınlıktadır. Bunlar gerçek iPad'de doğrulanmalıdır.

**K-18 · Monokrom eşleştirme: iskelet tabanlı isabet + kapsama.** Tek F1 skoru kalın sembolleri
(×, ✳, ■) birbirinden ayıramıyordu. İki ayrı eşik kullanılır: çizimin beklenen iskelete yakınlığı
(yanlış yön/fazla çizgi) ve iskeletin çizimle kapsanması (eksik/kısa çizgi). Klasik 6'da kural tabanlı
sınıflandırıcı kesin farklı sembolü veto eder. Sentetik karışıklık matrisi tam köşegen. Tarama 8'de
eksik çizime toleranslıdır (bilinen sınır). Tolerans otomatik tamamlama ayarına bağlıdır.

**K-19 · Gri örtü ve kırpılmış çizim.** Gri hücreler hücre başına 1 piksellik maske olarak tek
`drawImage` ile çizilir (renk seçimi 0,1 ms). Kısmi boya 8×8 hücrelik karolarda (256×256 px) tutulur;
yalnızca değişen hücre `putImageData` ile güncellenir. Yumuşatma kapalı tutulur, çünkü bilinear
filtre bir alt pikseli komşu hücreye sızdırırdı. Monokrom bekleyen çizim hücre dikdörtgenine `clip()`
ile çizilir.

**K-20 · Web Worker / WebGL yok (ölçüme dayalı).** 14.700 hücrede kare süresi < 0,4 ms (önbellekli),
fırça segmenti 0,04 ms. Tek pahalı adım, hareket bitince numara katmanının yeniden üretimidir
(yazılımsal Chromium'da ~20 ms, tek kare). Gerçek cihazda takılma görülürse ilk aday bu katmanın
karolara bölünmesidir.

**K-21 · Avuç içi reddi boyuta değil bağlama dayanır (v0.2.1).** Gerçek iPhone'da PointerEvent
width/height parmaklar için sıklıkla 44 px'i aşar; boyut tabanlı filtre normal parmakları atıyordu.
Yeni kural: avuç içi yalnızca kalem kullanılırken anlamlıdır (kalem ekranda veya son 300 ms'de kalktı
→ tek dokunuş yok sayılır); boyut ancak kalem görülmüşse ve > 120 px ise kullanılır. Telefonda hiçbir
dokunuş boyutundan dolayı atılmaz.

**K-22 · Tuvali örten katmanlar dokunuş yakalamaz.** Açılış ekranı ve bilgi bildirimleri
`pointer-events: none`; yalnızca etkileşimli düğmeler dokunuş alır. Yeni bir kaplama eklenirken
e2e'deki “hedef öğe” kontrolü (elementFromPoint) bu kuralı doğrular.

**K-23 · iOS hareketleri.** Tuval üzerinde dokunma olaylarının varsayılanı engellenir ve sayfa
genelinde `gesturestart` engellenir. Erişilebilirlik bedeli: metin sayfalarında da iOS sayfa
yakınlaştırması kapalıdır (uygulamanın kendi yazı boyutları büyük tutulmuştur).

**K-24 · Yerleşik içerik için eski dönüştürücü dondurulur (v0.3.0).** `colorPipelineV1.ts` /
`monoPipelineV1.ts` v0.2.1'in birebir kopyasıdır ve yalnızca `scripts/build-content.ts` kullanır.
Yeni motor yerleşik şablonları değiştirseydi kayıtlı hücre ilerlemesi yanlış hücrelere düşerdi.

**K-25 · Renk motoru Oklab + ten bölmesi.** Kümeleme ve atama Oklab'da; ten/yüz hücreleri kendi
palet payını alır. Ölçüm: bölme olmadan 36 renkte yüz griye kayıyordu. Yüz bölgesi bir
**sezgiseldir** (ten rengi + konum), makine öğrenmesi değildir; ten rengine yakın turuncu/bej
nesneler yanılabilir (sınırlar daraltıldı).

**K-26 · Monokrom tonu ekrandaki sRGB karışımına göre.** Tarayıcı/ekran sembol mürekkebini sRGB'de
karıştırır: hücrenin görünen grisi `248·(1−ink)+31·ink`. Tüm ton eşlemesi ve önizleme bu modeli
kullanır (`inkToGraySrgb`). Doğrusal ışık modeli görüntüyü belirgin biçimde koyulaştırıyordu.

**K-27 · Ton 6/8/10 sistemleri.** Tutarlı, çizilebilir ilerleme: ince nokta → nokta → / → // → × →
çift × → ✳ → kalın ✳ → ⊠ → ■. Izgara (⊠) %78 mürekkepte tutulur; %87'de dolgudan ayırt edilmiyordu.
Eski sistemler ve kayıtlar korunur.

**K-28 · Tanıyıcı kuralları.** İskelet kesinlik/duyarlılık (G=24, tolerans 2) + çizgi başına
duyarlılık + iç boşluk kontrolü (⊠'yi ■ ve ✳'dan ayırır) + göreli karalama reddi (beklenenden
%22'den fazla kaplama → karalama). Mutlak karalama eşiği ⊠'nin kendisini reddettiği için bırakıldı.

**K-29 · Bölümler: bir kez dönüştür, sonra böl.** Bölümler sadece görüntüleme/boyama sınırıdır;
şablon tektir, galeri tek eser saklar. Bölme `floor(w/2)`, `floor(h/2)` ile; tek boyutlarda sağ/alt
bölüm bir sıra fazla alır. Bölüm geçişinde **önce kayıt, sonra animasyon**; uygulama animasyonda
kapanırsa sonraki bölümden devam edilir. Tamamlanan bölüm geri alınamaz (geri alma yığını mühürlenir).
Bölümlü mod uzun kenar ≥ 120 olduğunda sunulur.

**K-30 · Bellek sınırları (120.000 hücre).** Hücre + boyandı dizileri ≈ 120 KB'şar; kısmi maske
yalnızca kısmi hücrelerde (128 B/hücre, 32×32 bit); geri alma ≤ 300 adım ve ≤ 16 MB; monokrom LOD
karoları ≤ 10 MP (≈ 40 MB); renkli kısmi boya: 1 px/hücre genel katman (≈ 0,5 MB) + en fazla 160
karo × 256 KB (≈ 40 MB). Önceki sınırsız karo düzeni en kötü durumda ≈ 480 MB'a çıkabiliyordu.

**K-31 · iOS tuval alanı sınırı.** iOS Safari ≈ 16,7 MP üstü tuvalleri sessizce boş çizer. Dışa
aktarım ve galeri `safeCellPx` ile ≤ 16 MP'de kalır (120k mono dışa aktarım 32 px/hücre yerine
otomatik daha küçük).

**K-32 · Performans ölçüm yöntemi.** Yazılımsal Chromium tuvali çizimi erteler; `drawImage`
süresi yalnızca komut kaydını ölçer. v0.3.0'dan itibaren kare süresi `getImageData(1×1)` ile
çizim zorlanarak ölçülür. v0.2.x raporlarındaki < 1,5 ms gibi değerler bu nedenle iyimserdi.

**K-33 · İllüstrasyon klasik görüntü işlemeyle (v0.3.1).** Yapay zekâ modeli eklenmedi:
yerel modellerin lisansı/boyutu/üslup taklidi ve harici API'lerin gizlilik/ücret sorunları
nedeniyle karar sana bırakıldı (ILLUSTRASYON-ARASTIRMA.md). Arayüzde "yapay zekâ değildir"
açıkça yazar.

**K-34 · Eşikler hücre biriminde.** Çalışma görüntüsü hücre başına F×F piksel (≈ 200 bin piksel);
bölütleme ölçeği, en küçük bölge, çizgi kalınlığı hücre cinsinden. 60×80 ile 150×200 aynı görünür
sadeleşmeyi verir; telefonda süre sınırlı kalır.

**K-35 · Yüz özel işlenir, bölütlenmez.** Bölütleme yüzde ya ayrıntıyı siliyor ya lekeli
bırakıyordu. Yüz derisi maskesi + uyarlamalı yüzdelik ton sınıfları (ten, gölge, ışık, koyu hat,
dudak, diş) çizgi film yüzü verir. Ağız bölgesindeki koyu hatlar dudak tonuna, burundakiler ten
gölgesine çevrilir ("bıyık" etkisi önlenir). Yüz, göz hizasında iki koyu hat yoksa kabul edilmez.

**K-36 · Yüz tonları paletin sabit üyeleri.** Ortak K-Means paletinde ten arka plana/kıyafete
karışıp griye dönüyordu. Ten, yüz hattı, dudak ve (18+ renkte) diğer yüz tonları sabit; az renkte
ten ışığı ana tene katılır; yüze komşu bölgeler (saç) palette öncelikli.

**K-37 · Konu yoksa arka plan ayrıca sadeleşmez.** Yüz bulunmadığında (manzara, nesne) tüm resim
aynı ölçüde sadeleşir; güçlü arka plan sadeleştirme yalnız belirgin bir konu (kişi) varken.

**K-38 · 2. aşamada 'flat' küçültme.** İllüstrasyon renkleri aynen korunur (ara renk yok), en az
%24 kaplayan belirgin koyu renk (çizgi, göz) hücreyi alır. Böylece şablon paleti illüstrasyon
paletiyle aynıdır.

**K-39 · Doğal Piksel = ImageMagick'in birebir taşınması (v0.3.2).** Gerçek iPhone testinde en
doğal sonuç ImageMagick zinciriyle alındı. Bağımlılık eklemek yerine ImageMagick 6.9.12 kaynak
kodundaki algoritmalar (resize.c Box süzgeci, quantize.c renk ağacı, colorspace.c Lab dönüşümü)
TypeScript'e taşındı; ölçüm: hücre hücre aynı çıktı. Önemli ayrıntılar: küçültme sRGB (gamma)
değerlerinde ve iki geçişli (ara sonuç 16 bit); Lab nicemleri L/100, a/255+½, b/255+½ (açıklık,
renk tonuna göre ≈ 2,5 kat ağırlıklı — yüz hatları bu yüzden korunuyor); ağaç renk sayısı aşılınca
log4(N)+1 derinliğe budanır; düğüm hatası düğüm merkezine uzaklıkların toplamı; budama yalnız
düğüm sayısı N'den fazlayken; atama en derin düğümün üst düğümü altında en yakın renk;
gri görüntüde tam derinlik; 16 → 8 bit kesme ile.

**K-40 · Motorlar silinmez, seçilir.** Klasik (v0.3.0) ve Sanatsal (v0.3.1) aynen duruyor; varsayılan
Doğal Piksel. Hazır illüstrasyonlar (düz renkli, gürültüsüz) Sanatsal motorda yeniden işlenmez.

**K-41 · Tekil hücre temizliği varsayılan kapalı.** Doğal Piksel daha fazla tekil hücre üretir
(fotoğrafın dokusu); bunları silmek görsel sadakati düşürür. "Hafif" seçeneği yalnız ΔE₀₀ < 4
farkları birleştirir (ölçülen etki: ΔE değişmiyor, tekil hücre %0–13 azalıyor).

**K-42 · Kişisel fotoğraf yok; dış test görselleri depoda değil.** Test koleksiyonu kamu malı,
CC0, CC BY 2.0 ve özgün çizimlerden oluşur; gerçek kişi fotoğrafları PyPI paketlerinden betikle
çıkarılır, depoya eklenmez (raporda yalnız küçük karşılaştırma görüntüleri).

**K-13 · Yayın önerisi: Cloudflare Pages (+ istenirse Cloudflare Access).** Ayrıntı: YAYINLAMA.md.

**K-14 · v0.4.0 koleksiyonu: StockCake CC0 önizlemeleri, Doğal Piksel ile.** Kaynak: StockCake
(tamamı yapay zekâ ile üretilmiş, CC0 1.0; `get_license_info` ile doğrulandı). StockCake sayfaları
bot doğrulaması arkasında; MCP aramasıyla aday toplandı, önizleme dosyaları `images.stockcake.com`
üzerinden indirildi. Tam çözünürlük için oturum gerekiyor ve açılamadı. Kullanım koşulları: rakip
stok servisi kurmak için toplu derleme ve StockCake'in onayı izlenimi yasak — boyama uygulaması
stok görsel dağıtmaz; görseller yalnız boyama şablonu olarak (hücre verisi) kullanılır, ham JPEG'ler
yayınlanan uygulamada yok (depoda yalnız yeniden üretim için, `content-src/koleksiyon/kaynak/`). 179 aday temaslı sayfalarda gözle elendi (yazı, piksel olmayan, el, kalabalık,
benzer tekrarlar, bilinen yapılara benzerlik).

**K-15 · Zorluk = hücre hedefi + renk + sembol.** Uzun kenar yerine hücre hedefi (Çok Kolay 1.600,
Kolay 3.600, Orta 6.400, Zor 14.400, Uzman 40.000, Usta 90.000, Ekstrem 160.000) en-boy oranından
bağımsız tutarlı zorluk verir. En-boy 9:16…16:9 korunur; Ekstrem 3:4…4:3'e kırpılır (hedefe ulaşmak
için). Uzman ve üstünde yalnız görünmez (ΔE₀₀ < 4) tekil hücre temizliği.

**K-16 · Tembel yükleme.** Üst bilgi (`catalog.json`, 85 KB) pakette; hücreler eser başına ayrı
JSON. Liste ekranı hiçbir hücre dosyası indirmez; başlanmamış kart hücresiz "kağıt" önizlemesi
gösterir. Dosyalar service worker önbelleğinde (çevrimdışı), bellekte LRU 24. Eski 11 eser
`templates.json`'da değişmeden kalır (kayıt uyumluluğu).

**K-17 · Siyah-beyazda zayıf eserler değiştirildi.** Çok koyu ya da küçük boyutta okunmayan 9 eser
QC'de elendi; yerlerine güçlü siluetli CC0 eserler kondu. Üç koyu sahnede kaynağa gama uygulandı
(motor değil, kaynak hazırlığı; katalogda "gama" notu).

**K-18 · Sıfırlama veri sınırları.** Kullanıcı verisinin tamamı IndexedDB'de (`progress`, `kv`,
`custom`); yerleşik eserler uygulama paketinde, koleksiyon dosyaları ve uygulama Cache Storage'da.
Tam sıfırlama yalnız bu üç mağazayı tek `readwrite` işlemde temizler (`deleteDatabase` değil: açık
bağlantılar onu bekletir ve şema yeniden kurulmak zorunda kalır). Cache Storage ve service worker'a
dokunulmaz → çevrimdışı çalışma sürer. Tamamen sıfırlamada favoriler ve kişiselleştirme de gider;
eser sıfırlamada favori kalır (tercih, ilerleme değil).

**K-19 · "Eski ilerleme geri gelmesin" garantisi.** Boyama oturumu sayfa gizlenince, ekrandan
çıkınca ve 0,7 sn'lik zamanlayıcıyla kaydeder. Eser sıfırlamada `PaintSession.discard()` oturumu
kaydetmeden kapatır ve süren kaydı bekler; silme ondan sonra yapılır (IndexedDB işlem sırası). Tam
sıfırlamada depolama katmanı yazmayı kapatır (`writesBlocked`), BroadcastChannel ile diğer sekmeler
de kapatır ve yeniden yüklenir. Motora eklenen tek şey `discard()` (birkaç satır).

**K-20 · Sekmeler arası kesin koruma: sıfırlama kuşağı.** Haber kanalı eşzamansızdır; haber
ulaşmadan yazılan bir kayıt silinmiş veriyi geri getirebilirdi. Çözüm: `kv.__resetGen` sayacı.
Sekme açılışta kuşağı okur (sayfa ömrü boyunca bir kez); **her** yazma (ilerleme, ayar, favori,
Bize Özel eser, yedekten geri yükleme) verisiyle aynı `readwrite` işleminde kuşağı denetler, farklıysa
işlemi iptal eder. Tam sıfırlama temizliği ve kuşak artışını tek işlemde yapar. IndexedDB çakışan
işlemleri oluşturulma sırasıyla yürüttüğü için iki durum vardır: kayıt sıfırlamadan önce sıradaysa
sıfırlama onu siler; sonraysa kuşak farkı nedeniyle reddedilir. Arada üçüncü bir durum yoktur;
haberin zamanlaması önemsizleşir. Kuşak `kv` içinde tutuldu (ayrı mağaza değil): şema yükseltmesi,
güncelleme anında açık eski bir pencere yüzünden yeni sürümün açılışını bekletebilirdi. Kuşak
kullanıcı verisi sayılmaz; yedeğe girmez, yedekten gelmez.

**K-21 · Yolculuğum defteri (v0.6.0).** `kv.journey`: eser başına en yüksek hücre (hw) ve ilk
tamamlanma; gün başına yeni hücre, aktif saniye, tamamlanma ve "gerçekten boyandı" işareti; rozetler;
hedefler. Olay günlüğü değil durum karşılaştırması: her ilerleme kaydında, AYNI işlemde veritabanındaki
defterle karşılaştırılarak artış bulunur — geri alma/yeniden boyama/sıfırlama/çoklu sekme sayacı
şişiremez, sekmeler aynı rozeti iki kez kazanamaz. Süre sekmenin kendi gözlemi (başka sekmenin süresi
sayılmaz). Motor değişmeden: kayıt katmanı `saveProgress` içinde. Şablon bilgisi (kategori, zorluk,
kişisel) uygulama tarafından `setTemplateInfo` ile verilir (döngüsel bağımlılık yok).

**K-22 · Tarih.** Gün anahtarı yerel takvim günü (YYYY-AA-GG, o anki saat dilimi); seri ve hafta,
takvim günü numaralarıyla hesaplanır (UTC gün sayısı) — yaz saati ve saat dilimi değişikliği
ardışıklığı bozmaz. Hafta pazartesi başlar.

**K-23 · Günün boyaması kaydedilir.** Belirlenimci seçim tek başına "aynı gün aynı eser"i sağlar ama
durum (başlanmamış/bitmiş) değiştikçe kayabilirdi. Seçim `kv.daily`'ye yazılır; aynı gün her açılışta
ve her sekmede aynıdır. Havuz Çok Kolay–Zor (80 eser); Uzman, Usta, Ekstrem ve kişisel eserler yok.

**K-24 · Aktif süre kuralı.** Motor süreyi yalnız başarılı boyama hareketinde ekler. v0.6.0'dan önce
aralar 20 sn ile sınırlanıyordu (5 dk boşluk da 20 sn sayılıyordu). Artık 2 dakikadan uzun boşluk hiç
sayılmaz (`PaintSession.touchActive`, tek satır).

**K-25 · Anı Takvimi içeriği: hedef çözünürlükte özgün çizim.** StockCake MCP ile kar küresi, eldiven,
penguen, kardan adam, kakao, hediye, mum, tilki ve ikon setleri arandı; sonuçlar arka planlı
sahnelerdi. En uygun dört aday otomatik arka plan ayırma + kırpma + Doğal Piksel ile 24/32 piksele
dönüştürüldü: mum ve hediye ancak kabul edilebilir, kar küresi ve diğerleri okunaksız. Gerçek mini
piksel sanat hedef çözünürlükte çizilir; 31 eser `eserler.txt` içinde metin ızgarası olarak çizildi
(simetrik olanlar aynalanır) ve değişmemiş Doğal Piksel motorundan geçirildi (bu çözünürlükte birebir).
Saydam alan BLANK. Siyah-beyazlar ton sembolleriyle okunsun diye 24 pikselde, beyaz iç alanlı ve kalın
hatlı çizildi.

**K-26 · Takvim ataması kalıcı.** `kv.calendar.assign[gün]` bir kez yazılır, değişmez (v0.6.0'ın
`kv.daily` kaydı da atanmış sayılır). Öncelik: kayıt > ayın manifesti > koleksiyondan durumdan bağımsız
dönen seçim (renkli/siyah-beyaz sırayla, her türde 40 aday ⇒ aynı ayda tekrar yok). Gelecek günler
atanmaz ve gösterilmez. Atama kayıt katmanının kuşak denetimli yazmasıyla yapılır.

**K-27 · Aylık madalyalar defterde.** Ayın gün gün eserlerinden tamamlanmış farklı eser sayısı (eser
başına bir kez) 7/15/25/tümü eşiklerini geçince, ilerleme kaydıyla aynı işlemde `journey.medals[ay]`
yazılır: çoklu sekmede bir kez, sıfırlayıp yeniden bitirmek ikinci kez saymaz, eski aylar sonradan
kazanılabilir. Tam sıfırlama siler; yedek birleştirir.

**K-28 · Mini Boyama Dünyası ayrı bir içerik türü.** `miniCategory` alanı taşıyan 100 eser
`mini.json` manifestinden gelir; `templatesOf`/koleksiyon sayıları onları (ve takvimi) dışarıda
tutar, böylece "100 eserlik koleksiyon" ve dünyaların sayıları değişmez. İlerleme aynı `progress`
deposunda, kimlikle ayrık (`n-<kategori>-<anahtar>`); Yolculuğum ana/mini/takvim sayılarını ayrı
gösterir. Çizim yöntemi K-25 ile aynı (ayrıntı: ICERIK-URETIMI.md); ortak ayrıştırıcı
`scripts/lib/sprites.ts` (takvim çıktısı bayt bayt aynı kaldı). Saydamlık kuralı: eserlerde boş kenar olmaz ve 100 eserin en az 95'inde
saydam alan bulunur; zarf gibi doğası gereği dikdörtgen eserler tam doludur (Kalpli Mektup).

**K-29 · Kişisel veriler `kv` anahtarlarında, şema değişmeden.** `pcollections`, `letters`,
`specialDays`, `surpriseLog` {letters, days, collections}. Her yazma kuşak denetimli `write()`
içinde; "bir kez kutla" kaydı (`markOpened`) aynı işlemde oku-yaz yapar, çoklu sekmede tek sefer.
DB_VERSION 1 kaldı: yükseltme gerekmedi, v0.6.2'ye geri dönüşte veri bozulmaz.

**K-30 · Mektup koşulları VE ile birleşir.** Eser, koleksiyon ve tarih koşullarından seçilenlerin
hepsi sağlanınca açılır; koşulsuz mektup hemen açıktır. Kilitliyken başlık ve metin hiç gösterilmez,
yalnız ipucu ("bir boyama tamamlanınca"). Uygulama hiçbir romantik metni kendisi üretmez; yalnız
kullanıcının yazdığı gösterilir. Eski tek mektup (`personal.letter`) yalnız varsayılandan farklıysa
görünür.

**K-31 · Özel günler kaçırılmaz.** Her yıl tekrarlayan gün için son gerçekleşme hesaplanır;
açılmamışsa "Kaçırdığın bir sürpriz" olarak kalır (oluşturulmadan önceki yıllar sayılmaz). Açılış
`surpriseLog.days[<id>@<yıl>]` ile bir kez. 29 Şubat artık olmayan yılda 28 Şubat. Gelecek günlerin
içeriği gösterilmez.

**K-32 · Hediye paketi biçimi 2.** Dış sarmalayıcı aynı (sürüm 1, AES-GCM 256, PBKDF2-SHA256 210.000);
iç yükte `format: 2` ve isteğe bağlı collections/letters/specialDays/personal. Eski paketler format
alanı olmadan açılır. İçe aktarma tek işlem: var olan şablon korunur, öğeler kimlikle birleştirilir
(tekrar yok), gelen öğeler `sealed: true` (alıcının düzenleyicisinde de mühürlü), kişiselleştirme
yalnız açık seçimle ve yalnız dolu alanlarla. Doğrulama tüm yeni alanların türünü, uzunluğunu ve
tarih biçimini denetler; bozuk paket hiçbir şey yazmaz.

**K-33 · Kilitler güvenlik değil.** Tarih kilitleri cihaz saatine bağlıdır ve istemci tarafındadır;
arayüz ve belgeler bunu "sürpriz koruması" olarak anlatır, güvenlik garantisi olarak değil.

**K-34 · v0.6.1 Yolculuğum sayaç hatası.** Koleksiyon kataloğu takvim eserlerini de sayıyordu
("x/131"). `builtIn` artık takvim ve mini eserleri dışarıda tutar; regresyon uçtan uca testte.

**K-35 · Önizleme kuralları ve gerçek sürprizler.** v0.7.0'a kadar 100 eserlik koleksiyonun bütün
başlanmamış eserleri "?" ve gizemli adla görünüyordu; keşif zayıftı. v0.8.0: tamamlanan → gerçek
sonuç; devam eden → soluk taban + boyanan hücreler; başlanmamış renkli, mini ve takvim → soluk gri;
başlanmamış siyah-beyaz koleksiyon → çizgi (4 ton basamağında sınırlar; tonları ele vermez); gizemli →
mühürlü kart. Gizem topluca kaldırılmadı: kişisel gizli eserler, gizemli kişisel koleksiyon eserleri ve
koleksiyonda **her kategori ve türün en büyük eseri** (10 eser, `content/surprise.ts`, belirlenimci)
gerçek sürpriz olarak kalır. Boyama ekranındaki "Gizemli mod" (tuvalde soluk önizleme) ayarı ayrıdır,
değişmedi.

**K-36 · Önizleme atlası.** 79 koleksiyon eserinin başlanmamış önizlemesi derlemede tek PNG atlasa
çizilir (`scripts/build-previews.ts`, gri+alfa, 128 KB, çevrimdışı önbellekte). Böylece Keşfet her eser
için ayrı dosya indirmez; sürpriz eserler atlasa hiç girmez. Diğer önizlemeler cihazda üretilir,
bellekte (en çok 400) tutulur ve yalnız ekrana yaklaşınca hesaplanır.

**K-37 · Gezinme.** Dört sekme: Ana Sayfa, Keşfet, Atölye, Albümüm. Ayarlar ana sayfanın sağ üstünde;
Anı Takvimi ve Bize Özel ana sayfadaki kartlardan; Yolculuğum ana sayfadaki ilerleme alanından ve
Albümüm'den. Boyama ekranında sekme çubuğu yok; Atölye'nin 2–5. adımlarında gizlenir. Eski adresler
(`#/dunya/color`, `#/mini`, `#/galeri` …) çalışmaya devam eder. Hash yönlendirici korunur; ekran başına
kaydırma konumu ve filtreler oturum içinde saklanır.

**K-38 · Kod bölme ve Suspense kısıtlaması.** Ana sayfa dışındaki ekranlar ayrı parçalar; boyama ve
kütüphane açılıştan hemen sonra, diğerleri boşta hazırlanır (hepsi çevrimdışı önbellekte). React 19'un
Suspense içerik gösterimini ~300 ms kısma davranışı ilk ölçümde boyama açılışını 121 → 444 ms'ye
çıkardı; yüklenmiş parçalar artık askıya alınmadan doğrudan çiziliyor (127 ms).

**K-39 · Teknik adlar.** iPhone fotoğraf adları (ör. `FEE0D2FE-…`, `IMG_1234`) ve iç kimlikler hiçbir
yerde başlık olarak gösterilmez (`core/title.ts`); Atölye'de dosya adı yalnız anlamlıysa önerilir, yoksa
"Bize Özel Bir Anı". Kayıtlı veri değişmez, yalnız görünüm.

**K-40 · Motorlara dokunulmadı.** Boyama, Doğal Piksel, Klasik ve Sanatsal motorlar aynen kaldı. Boyama
ekranında yalnız görsel katman değişti (araçların yeri, ⋯ menüsü, odak modu, büyük palet, biten renkleri
gizleme — son ikisi yalnız görünüm ayarı). "Yeniden yap" motor desteği gerektirdiğinden eklenmedi.
Ekran geçişinde tuvalin geçici 0 boyuta düşmesi (yeni parçalı yüklemede) arayüz katmanında yok sayılır.

**K-41 · v0.8.1/v0.8.2 iki aşama.** Kullanıcı isteğiyle iyileştirmeler iki sürüme bölündü. v0.8.1 (dal
`claude/v081-kalite`): işlevsel ve mobil kalite. v0.8.2 (ayrı dal, kullanıcı onayından sonra): iPad,
koyu tema tutarlılığı, Yolculuğum grafikleri, animasyonlar, son görsel denetim. Hiçbiri onaysız yayına
geçmez.

**K-42 · Bölümlü eserde "boş gri alan" — kök neden ve çözüm.** Hata yükleme, bölüm geometrisi ya da
çizimde değil; örnek veriden de kaynaklanmıyor. Oyun aşamasına girerken kamera etkin bölümün tamamını
sığdırıyor; büyük ya da yatay eserlerde bu telefonda 2–4 px/hücre demek (ör. 265×151 eserin 133×76'lık
bölümü 390 px ekranda 2,7 px). Bu ölçekte numaralar çizilmez, hücreye dokunulamaz ve "seçili renk
dışındakiler soluk" katmanı (`--dim`, %62 opak gri) bütün bölümü düz gri bir kutuya çevirir. v0.7.0'da da
aynıydı. Çözüm (motor algoritması değişmeden, `Paint.tsx`): bölüme girişte (açılış ya da geçiş) kamera
sığdırma konumundaysa ve ölçek 12 px/hücrenin altındaysa, seçili rengin bölümdeki ilk boyanabilir
hücresine 22 px/hücre ölçekte yakınlaşılır (Hareketi Azalt'ta animasyonsuz). Kullanıcının kayıtlı
yakınlaştırmasıyla açılışta dokunulmaz. Soluklaştırma hafifletildi (açık %42; koyu temada daha açık bir gri %46 — eskiden koyu temada soluk hücrelerin numaraları okunmuyordu). Bölümler tasarım
gereği sırayla açılır (v0.3.0); bölüm göstergesine dokununca dört bölümün durumu ve yüzdesi görünür.

**K-43 · Keşfet filtre düzeni.** Arama + tek satır: Keşfet'te tür (Tümü/Renkli/Siyah-Beyaz/Mini),
dünyalarda kategori çipleri ve filtre düğmesi. Durum, sıralama (Önerilen, Kolaydan zora, Zordan kolaya,
Ada göre, Son boyanan), kategori (Keşfet), tür (Mini/Tümü) ve zorluk alt panelde. Etkin filtreler aynı
satırda kaldırılabilir çip olarak görünür; böylece gizli bir filtre unutulmaz. Hiçbir filtre kaldırılmadı.

**K-44 · Boyamada yanlışlıkla çıkma.** Sekme çubuğu zaten gizli. Boyarken sayfa kaydırması, lastik bant
ve çekip yenileme kapatıldı (`html.paint-open { overflow: hidden; overscroll-behavior: none }`). iOS
Safari sekmesinde kenardan geri kaydırma tarayıcıya aittir ve engellenemez; ana ekran uygulamasında bu
hareket yoktur. İlerleme her durumda kaydedildiği için çıkış veri kaybettirmez.


**K-45 · Otomatik palet konumu ve geri uyumluluk (v0.8.2).** `paletteSide` artık `'auto' | 'bottom' |
'left' | 'right'`; yeni kurulumun varsayılanı `auto`. Otomatik: genişlik < 900 px ise alt; değilse eserin
yan panelle (200 px) ve alt panelle (~150 px) sığma ölçekleri karşılaştırılır, yan panel %4'ten fazla
büyütüyorsa sağ. Eski kayıtlar ayarların tamamını yazdığı için "Alt"ı bilerek seçen kullanıcıyla hiç
dokunmamış kullanıcı ayırt edilemiyor; kullanıcı kararı gereği kayıtlı değer tahminle değiştirilmez
(yalnız kaydı olmayan yeni kurulum otomatik başlar). Güncelleme testleri (v0.7.0 ve v0.8.1'den) kayıtlı
"Alt"ın korunduğunu doğrular. Paletteki "taşı" düğmesi çözülen konumdan döngüye girer.

**K-46 · Yön ve boyut değişiminde görünüm (v0.8.2).** Motor değiştirilmedi; Paint ekranındaki
ResizeObserver mevcut `renderer.resize / vp.centerOn / clamp / viewMoved` çağrılarını kullanır:
görünüm sığdırma konumundaysa (ölçek sığdırmanın %2'si içinde) yeniden sığdırılır, kullanıcı
yakınlaştırmışsa ekranın ortasındaki hücre ortada kalır. Kamera animasyonu sürerken ve boyut aynıyken
eski davranış. Yan etkisi: telefonda tuval yüksekliği değişince görünüm 2–3 px ortaya göre kayar
(önce sol üste göreydi).

**K-47 · Yolculuğum grafiklerinin veri ilkeleri (v0.8.2).** Toplamalar `core/journeyCharts.ts`'de saf
işlevler; yalnız `j.days` (günü kayıtlı) okunur, journey.ts'deki hesaplama kuralları değişmez.
`legacySec` (v0.6.0 öncesi, günü bilinmeyen süre) hiçbir güne/haftaya dağıtılmaz; toplam süreye
eklenmeye devam eder ve grafiğin altında notla açıklanır. Kayıtsız gün çubuksuz / boş çerçeve.
Yoğunluk tonu penceredeki en yoğun güne oranla (> %75, > %50, > %25, diğer); hücresiz ama tamamlama
kaydı olan gün (eski kayıttan tamamlanma günü) en açık ton. Eğilim en az iki farklı haftada gerçek
veri olmadan gösterilmez. Tek seri olduğundan açıklama kutusu yok; değerler dokununca alt satırda ve
ekran okuyucu metninde.

**K-48 · Hareket ilkeleri (v0.8.2).** Süreler `--dur-1/2/3` (120/200/320 ms), yalnız `transform` ve
`opacity`; ilerleme çubukları genişlik yerine `clip-path` ile. Ekran geçişi yönü yönlendiricide
(`data-nav`: fwd/back/tab; tarayıcı geri/ileri = geri). Mektup zarfı süre sınırının tek bilinçli
istisnası (0,8 sn, etkileşimi beklettmez, kapatılabilir). Alt panel sürükleyerek kapatma yalnız
telefon düzeninde, dokunma olaylarıyla: içerik en üstteyken ve hareket aşağı + ağırlıkla dikeyse
sürükleme başlar (`preventDefault` yalnız o zaman); kaydırılmış içerikte, yukarı ya da yatay
harekette tarayıcı kaydırır; bir hareket ortasında mod değişmez. Panelin kapanışı diğer yollarla
(arka plan, Esc, düğme) anında; çıkış animasyonu testlerin ve etkileşimin beklemesini önlemek için
yalnız sürüklemede. Hareketi Azalt: genel kural bütün süre ve gecikmeleri sıfırlar, JS kamera
animasyonu da 0 ms.

**K-49 · Ana paket boyutu (v0.8.2).** Plan hedefi "< 134 KB gzip" eski bir v0.8.0 değerine dayanıyordu;
v0.8.1'in aynı yöntemle ölçümü 140,5 kB, v0.8.2 141,5 kB. Ana sayfa, Keşfet ve Yolculuğum ilk
ekranda katalog/mini/takvim manifestlerine ihtiyaç duyduğundan bunları ayrı dosyaya almak yükleme
sırasını değiştirir (ilk ekranda bekleme durumu gerekir). Açılış ve gezinme ölçümleri v0.8.1'le aynı
ya da daha iyi olduğu için yapılmadı; v0.9 için aday.

**K-50 · Erişilebilirlik yaklaşımı (v0.8.2).** Kontrast denetimi (`scripts/contrast-audit.mjs`, e2e
bölüm 19) gerçek zemini üst öğelerin düz arka planlarını bindirerek hesaplar; degrade/resim zeminli
metin ölçülemez sayılır ve gözle denetlenir. Palet numaraları eserin kendi renginde olduğundan renk
değiştirilemez: daha yüksek kontrastlı mürekkep seçilir, yine de 4,5:1 altıysa zıt renkte hale
eklenir ve denetimde ayrı raporlanır. Pencere/panel açılınca odak kutunun kendisine gider (ilk alana
değil: telefonda klavye kendiliğinden açılmasın), Tab içeride döner, kapanınca odak açan öğeye döner;
bütün pencereler Esc ile kapanır (işlem sürerken kapanmayanlar hariç). Seçili bölüm düğmesi yalnız
beyaz kapsülle ayrışmıyordu (2,1:1); 1,5 px vurgu halkası eklendi.

**K-51 · Kırılım noktaları (v0.8.2 G0).** 13 değer envanterlendi (styles.css başı). Kullanıcı kararı
gereği sayı hedef değil; aynı değerdeki blokları birleştirmek kaskad sırasını bozduğu için (ör. 360 px'te
`.ours-hero` geçersiz kılması temel kuraldan sonra gelmeli) bileşen yanında bırakıldı. Yeni tablet
kuralları yalnız 768 / 900 / 1200 ölçeğini kullanır.

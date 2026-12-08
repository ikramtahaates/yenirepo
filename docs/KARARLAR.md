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

**K-13 · Yayın önerisi: Cloudflare Pages (+ istenirse Cloudflare Access).** Ayrıntı: YAYINLAMA.md.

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

**K-13 · Yayın önerisi: Cloudflare Pages (+ istenirse Cloudflare Access).** Ayrıntı: YAYINLAMA.md.

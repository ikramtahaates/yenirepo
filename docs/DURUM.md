# Proje durumu

**Sürüm:** 0.9.1 — Ocak 2027 takvimi, takılan güncelleme denetimi düzeltmesi (2026-12-26; yayın dalı `claude/akilli-boyama-motoru` → https://renkli-anlar.pages.dev). Şubat içeriği ve arayüz araştırması beklemede; Şubat'tan önce takvim ay ay ayrı yüklenmeli.

v0.8.1 ayrıca yayımlanmadı (bütün iyileştirmeleri v0.8.2'de). v0.9.0 `claude/v090-gelistirme` dalında;
iş paketlerini ayrı bir değerlendirici oturumu seçer ve denetler ([DEGERLENDIRICI.md](DEGERLENDIRICI.md)). Yayın yalnız proje sahibinin onayıyla.
Korunan sürümler: `claude/surum-v0.1.0` … `claude/surum-v0.7.0`, `claude/surum-v0.8.0` (`def5da2`, yayımlanmadı),
`claude/surum-v0.8.1` (`616f839`, yayımlanmadı), `claude/surum-v0.8.2` (yayındaki sürüm). Geliştirme dalları
`claude/v080-arayuz`, `claude/v081-kalite`, `claude/v082-deneyim` olduğu gibi duruyor.

## Yol haritası (iki aşama, K-41)
- **v0.8.1 Aşama 1:** boyama ergonomisi, bölümlü eserler, Keşfet filtreleri, Atölye mobil uyum,
  telefon taşma/kesilme, kayıt ve çevrimdışı güvencesi, kritik performans. ✓ (gerçek cihaz testi kullanıcıda)
- **v0.8.2 Aşama 2 (yayında):** G0 tasarım belirteçleri · G1 iPad/tablet düzeni ve otomatik palet ·
  G2 koyu tema · G3 Yolculuğum grafikleri · G4 hareket · G5 kontrast, odak, ekran okuyucu, metin %130. ✓
  Her görev ayrı commit: `3076668` · `e91341b` · `9bdb882` · `0d602d9` · `570484c` · `93676b9`.
- Yayın: v0.8.2 kullanıcı onayıyla 2026-12-10'da yayımlandı; v0.8.1 ayrıca yayımlanmadı.

## v0.8.2 bilinen eksikler
- Gerçek iPhone/iPad'de test **edilmedi** (Chromium emülasyonu). Liste: CIHAZ-TEST-LISTESI §X.
- Ana JS 141,5 kB gzip; < 134 KB hedefi tutmadı (v0.8.1 de 140,5 kB'ydı; K-49).
- Otomatik palet yalnız yeni kurulumda varsayılan; daha önce herhangi bir ayarı değiştirmiş
  kullanıcıda kayıtlı "Alt" korunur (bilerek, K-45). İsteyen Ayarlar'dan "Otomatik"i seçebilir.
- Alt panel yalnız sürüklemede çıkış animasyonuyla kapanır; arka plan/Esc/düğmeyle anında kapanır.
- Palet numaralarının bir kısmı (orta tonlu eser renkleri) 4,5:1'e ulaşamaz; haleyle okunur (K-50).
- Degrade zeminli metinler (ay başlığı, dünya kapakları) otomatik ölçülemiyor; gözle denetlendi.
- iOS'ta "Metni Büyüt" sistem ayarı web içeriğini her zaman büyütmez; %130 testi kök yazı boyutuyla
  yapıldı.

## v0.8.1 bilinen eksikler
- Gerçek iPhone/iPad'de test edilmedi (CIHAZ-TEST-LISTESI §W).
- Bölümler tasarım gereği sırayla açılır; kullanıcı bölüm atlayamaz (v0.3.0 kararı; panel yalnız durum gösterir).
- Bölüme giriş yakınlaşması (0,5 sn) sürerken iki parmakla yakınlaştırma animasyonla çakışabilir
  (motorun diğer kamera animasyonlarında da böyle; motor değiştirilmedi).
- iOS Safari sekmesinde kenardan geri kaydırma engellenemez (ana ekran uygulamasında bu hareket yok);
  ilerleme her durumda kayıtlı.
- iPad yan palet, koyu tema genel tutarlılığı, Yolculuğum boş grafikleri Aşama 2'ye bırakıldı.

## v0.8.0 özeti
Büyük arayüz dönüşümü: merkezi tasarım sistemi, dört sekmeli alt gezinme, yeni ana sayfa, Keşfet
kütüphanesi, yeniden düzenlenen boyama ekranı, beş adımlı Atölye, yenilenen Anı Takvimi, Bize Özel
(anı defteri), Albümüm, Yolculuğum ve Ayarlar; yeni önizleme kuralları ve özgün piksel kapaklar.
Motorlar, eser kimlikleri, hücre haritaları ve kayıt biçimi değişmedi. Tasarım sistemi:
TASARIM-SISTEMI.md · paftalar: `docs/tasarim/`.

## v0.8.0 bilinen eksikler
- Gerçek iPhone/iPad'de test **edilmedi** (Chromium emülasyonu). Liste: CIHAZ-TEST-LISTESI §V.
- Motorda "yeniden yap" yok; arayüzde yalnız "geri al" var (motor bu sürümde değiştirilmedi).
- Telefonda (≤ 400 px) boyama yöntemi düğmeleri yalnız ikonla görünür; etiketler ekran okuyucuda var.
- Ana JS paketi 473 KB (gzip 134 KB): içerik manifestleri (koleksiyon kataloğu, mini, takvim ≈ 190 KB)
  hâlâ ilk pakette; ana sayfa bunlara ihtiyaç duyuyor. v0.9'da manifestler ayrı dosyaya alınabilir.
- 22 mini/takvim eseri zayıf bulundu, hücreleri değiştirilmedi (KALITE-RAPORU-v080.md).
- Tarih kilitleri sürpriz korumasıdır, güvenlik değil (v0.7.0'dan beri aynı).

## v0.7.0 özeti
Mini Boyama Dünyası (100 özgün mini eser, 5 kategori), Bize Özel: kişisel koleksiyonlar, gizli
mektuplar, özel günler; Ayarlar'da genişletilmiş kişiselleştirme; 5 adımlı şifreli hediye paketi.
Yerleşik eser sayısı 231 (100 koleksiyon + 31 takvim + 100 mini).

## v0.7.0 bilinen eksikler
- Gerçek iPhone/iPad'de test **edilmedi** (yalnız Chromium emülasyonu). Liste: CIHAZ-TEST-LISTESI §U.
- Tarih ve koşul kilitleri sürpriz korumasıdır, güvenlik değil: cihaz saati ileri alınırsa tarih
  kilidi açılır; cihazdaki veri geliştirici araçlarıyla okunabilir.
- Özel gün ve doğum günü/yıldönümü bildirimleri yalnız uygulama açılınca görünür (anlık bildirim
  yok — sunucu gerektirirdi).
- Ana JS paketi ≈ 614 KB (gzip ≈ 173 KB); Mini manifest (62 KB) ana pakete dahil. Büyüme sürerse
  v0.8.0'da tembel yüklemeye alınmalı.
- Ana ekrandaki hızlı düğme hâlâ "Sürprizler" yazıyor, ekran başlığı "Bize Özel" (büyük arayüz
  değişikliği v0.8.0'a bırakıldı).
- Kişisel koleksiyona yerleşik eser eklenince gizem/sıra yalnız o koleksiyonun görünümünde ve
  boyama ekranında uygulanır; aynı eser Mini Dünya'da normal görünür.

## v0.6.1 özeti
Anı Takvimi: aylık temalar, günlük eser takvimi, Aralık 2026 için 31 özgün mini piksel çizim, aylık
madalyalar, manifest tabanlı içerik sistemi.

## v0.6.1 bilinen eksikler
- Yalnız Aralık 2026'nın kendi içeriği var; diğer aylar 100 eserlik koleksiyondan seçiliyor (ekranda
  yazıyor). Her ay için `content-src/takvim/<YYYY-AA>/eserler.txt` eklenmeli.
- StockCake'te mini boyamaya uygun (tek nesne, düz arka plan, 16–48 piksel) görsel bulunamadı:
  araştırılan görseller sahne türündeydi ve 24–32 piksele küçültülünce okunaksızlaştı (deneme
  yapıldı). Bu yüzden 31 mini eser hedef çözünürlükte özgün olarak çizildi.
- Koleksiyondan seçilen bir eser takvim gününden önce tamamlanmışsa o ayın madalya ilerlemesine
  sayılır.
- Gerçek cihazda test edilmedi.

## v0.6.0 özeti
Günün boyaması, boyama serisi, 26 rozet, Yolculuğum (istatistikler + rozetler), isteğe bağlı haftalık
hedefler, kutlamalar. Sayaçlar şişmez (geri alma / yeniden boyama / sıfırlama / çoklu sekme).

## v0.6.0 bilinen eksikler
- v0.6.0 öncesine ait günlük etkinlik bilinmiyor: eski süreler yalnız toplamda, eski tamamlanmalar
  yalnız tamamlanma gününde görünür.
- "Tamamlanan eser" ve koleksiyon yüzdesi "en az bir kez tamamlanan"ı sayar; sıfırlanan bir eser
  galeriden çıkar ama istatistikte tamamlanmış kalır (rozetler geri alınmadığı gibi).
- Aynı eser aynı anda iki sekmede boyanırsa ikisinin farklı hücreleri tek sekmenin sayısı kadar
  sayılır (eksik sayar, asla fazla saymaz).
- Gerçek cihazda test edilmedi (iOS Hareketi Azalt dahil).

## v0.5.0 özeti
Eseri sıfırla (boyama ekranı ⋯ menüsü) ve Uygulamayı sıfırla (Ayarlar'ın en altı, iki aşamalı onay).
Yerleşik eserler ve çevrimdışı çalışma korunur; gecikmiş kayıtlar silinen ilerlemeyi geri getiremez.

## v0.5.0 bilinen eksikler
- Sıfırlama geri alınamaz; tek güvence onay öncesi *Önce yedek al*.
- Sıfırlama kuşağı yalnız v0.5.0 ve sonrasında var: sıfırlama sırasında başka bir pencerede hâlâ
  **güncellenmemiş eski sürüm** (≤ 0.4.0) açıksa, o pencere korumasızdır. Güncelleme bildirimine
  dokunulan her pencere v0.5.0'a geçer; iPhone'da ana ekran uygulaması tek pencere çalışır.
- Gerçek cihazda test edilmedi.

## v0.4.0 özeti
100 eserlik koleksiyon (50 renkli + 50 siyah-beyaz, beş kategori × 10 + 10), istenen zorluk
dağılımı, gizemli adlar, durum/kategori/zorluk filtreleri, rastgele gizemli eser, tembel yükleme ve
tam çevrimdışı önbellek. Motor değişmedi. Katalog: `docs/KATALOG-v040.md`.

## v0.4.0 bilinen eksikler
- Kaynaklar StockCake'in **önizleme** boyutundaki görselleri (uzun kenar 640–944 px). Tam çözünürlük
  indirme StockCake hesabıyla oturum açmayı gerektiriyor; MCP üzerinden oturum açılamadı. Bu yüzden
  Usta (300) ve Ekstrem (400) eserlerde hücre sayısı kaynağın gerçek ayrıntısından fazla: ek hücreler
  daha fazla ayrıntı değil, daha geniş renk alanları ve JPEG kaynaklı tekil hücreler demek.
- Renkli Uzman ve üstünde tekil hücre oranı %8–22 (piksel sanatın ince dokusu + JPEG); "Hafif"
  temizlik açık ama bilinçli olarak yalnız görünmez farkları birleştirir.
- Altı koyu gece sahnesinde tonlar zayıftı; üçü daha aydınlık eserlerle değiştirildi, üçünde kaynakta
  gölgeler açıldı (gama 1,6; yalnız siyah-beyaz, motor değil kaynak hazırlığı).
- Favori, eskisi gibi yalnız tamamlanan eserde (yeni düğme eklenmedi).
- Eski 4 siyah-beyaz "Orta" eser 2.632–3.136 hücre; yeni Orta eserler ~6.400 hücre (eski eserlerin
  hücreleri değiştirilmedi).
- Gerçek cihazda test edilmedi.

## v0.3.2 özeti
Gerçek iPhone testinde illüstrasyon motoru yüzleri bozduğu için ana motor değişti: **Doğal Piksel**
(ImageMagick Box + Lab renk azaltma zincirinin birebir TypeScript karşılığı) varsayılan; Klasik ve
Sanatsal seçenek olarak duruyor. Monokrom da doğal yaklaşımla. 16 görsellik lisanslı koleksiyonla
karşılaştırıldı.

## v0.3.2 bilinen eksikler
- Doğal Piksel'de tekil hücre ve bölge sayısı fazla (fotoğraf dokusu); "Hafif" temizlik bunu çok az
  azaltır — bilinçli tercih (sadakat önce).
- Saydam zeminli görsellerde ImageMagick'ten farklı (saydam alan boş bırakılır).
- Gerçek çift fotoğrafı ve gerçek sakallı portre yok (birleştirilmiş ve sentetik görsellerle test edildi).
- ChatGPT'nin yaptığı kırpma bilinmiyor: aynı sonucu almak için aynı kırpma gerekir (N2).
- Gerçek cihazda test edilmedi.

## v0.3.1 özeti
İki aşamalı illüstrasyon dönüşümü (klasik görüntü işleme): beş tarz, üç öncelikli boyut, orijinal /
illüstrasyon / şablon ayrı önizleme, yöntem karşılaştırması, monokrom kaynağı. Portrelerde 10.800
hücre / 24 renk illüstrasyon, 120.000 hücreli doğrudan dönüşümden çok daha sakin ve az parçalı
(bölge 4.366 → 165). Yapay zekâ seçenekleri araştırıldı, eklenmedi (karar sende).

## v0.3.1 bilinen eksikler
- Yüz bulma sezgisel; yan profil, karanlık, çok küçük veya birden çok yüzde zayıf.
- Gerçek fotoğrafla gözlük/sakal testi yapılamadı (yalnız sentetik portre).
- Hayvan, nesne ve sahnelerde estetik kazanç tartışmalı; ince yapılar (kule, tel, bıyık kılı) kaybolur.
- Yüzde bazen yanak kıvrımı koyu çizgi olarak kalır.
- Gerçek cihazda dönüştürme süresi ve kare süresi ölçülmedi.

## v0.3.0 özeti
HD dönüştürme (400 hücre, 96 renk, 6 profil, Oklab, ten/yüz koruması), monokrom v2 (Ton 6/8/10,
ekranda ölçülmüş ton), dört bölümlü boyama (kamera geçişleri, bölüm içi palet/HUD/mini harita),
Worker'da Atölye, 120.000 hücre için LOD ve bellek sınırları. Testler: birim 118/118, e2e 86/86,
güncelleme 8/8 (emülasyon; gerçek cihazda test edilmedi).

## v0.3.0 bilinen eksikler
- **Gerçek iPhone/iPad, WebKit ve Apple Pencil testi yapılmadı**; tüm ölçümler yazılımsal Chromium.
- 120.000 hücre monokromda orta zoom (2–4×) yazılımsal tuvalde 27–33 ms/kare (33 ms sınırına yakın).
- Yüz bölgesi sezgisel (ten rengi + konum), makine öğrenmesi değil; ten rengine yakın nesneler yanılabilir.
- Profiller parametre setleridir, yapay zekâ stil aktarımı değildir.
- Monokromda yüksek çözünürlükte “uzak SSIM” ölçüsü hafif düşüyor (0,77 → 0,70) ama görsel olarak yüz
  ayrıntısı belirgin artıyor; ölçü sembol dokusunu gürültü sayıyor.
- Renkli çıktıda tekil hücre sayısı v0.2.1'den fazla (ayrıntı koruma bedeli; ör. portre 42 → 294).
- Tarama 8 eksik çizime hâlâ fazla toleranslı; Ton sistemleri gerçek el yazısıyla ayarlanmadı.
- Kalem ekrandayken iki parmak zoom Safari'de doğrulanmadı (K-17).
- Gerçek cihaz bellek kullanımı ölçülmedi.
- Yerleşik boyamalar v0.3.0 motoruyla yeniden üretilmedi (ilerlemeyi korumak için, K-24).

## Teknik fizibilite değerlendirmesi

| Hedef | Fizibilite | Durum |
|---|---|---|
| Canvas boyama motoru, telefonda akıcı | Yüksek | ✓ çalışıyor, kare < 1,5 ms (emülasyon) |
| İki mod, ortak altyapı | Yüksek | ✓ |
| Çevrimdışı PWA, ana ekrana yükleme | Yüksek | ✓ (gerçek iOS'ta doğrulanmalı) |
| Apple Pencil ile boyama | Yüksek | ✓ Pointer Events (gerçek cihazda doğrulanmalı) |
| Akıllı manuel boyama (alt piksel doluluk, sınır koruması, %85 otomatik tamamlama) | Yüksek | ✓ v0.2.0 — kabul kriterleri otomatik testte geçti |
| Elle sembol çizme + geometrik eşleştirme | Orta | ✓ tüm sistemlerde; gerçek el yazısıyla ayarlanmalı |
| Kalem ekrandayken iki parmak zoom | Düşük–Orta (iPadOS Safari kısıtı) | Chromium'da ✓; Safari'de doğrulanmalı |
| Fotoğraftan otomatik şablon | Yüksek (illüstrasyon) / Orta (yüzlü fotoğraf) | ✓ çalışıyor; kişisel fotoğraflarla kalite ayarı gerekecek |
| 50+50 kaliteli özgün içerik | Orta (en çok emek gerektiren kısım) | 6+5 |
| Gerçek erişim kontrolü | Yüksek (Cloudflare Access) | belgelendi, kurulum sizde |

## Faz durumu

| Faz | Durum |
|---|---|
| 1 — MVP (mimari, ana ekran, motor, zoom/pan, kayıt, 5 boyama) | ✅ tamam (5+5 hedefi aşıldı: 6+5) |
| 2 — UX (arayüz, koleksiyonlar, favoriler, galeri, ipucu, geri alma, animasyon) | ✅ çekirdek tamam |
| 3 — Görsel üretim (algoritma, zorluk, kalite testleri, 20+20 içerik) | 🟡 algoritma + ölçümler tamam; içerik 6+5/20+20 |
| 4 — PWA (manifest, SW, çevrimdışı, simge, yayın) | 🟡 teknik tamam; yayın sizin hesabınızla |
| 5 — Kişiselleştirme (mesajlar, fotoğraflar, gizli koleksiyonlar, tarihler, mektup) | 🟡 altyapı tamam; içerik (gerçek mesajlar/fotoğraflar) sizde |
| 6 — Profesyonelleştirme (50+50, geometriler, optimizasyon, cihaz testleri) | ⬜ |

## Bilinen eksikler

- İçerik sayısı: 6 renkli + 5 monokrom. Hedef 50 + 50.
- “Çok kolay” (100–300 hücre) ve “Uzman” (5.000–15.000) seviyesinde yerleşik boyama yok.
- Kare dışı geometriler (nokta, altıgen, üçgen, mozaik, organik bölge) yok — mimari hazır.
- Sembol eşleştirici gerçek Apple Pencil verisiyle ayarlanmadı; Tarama 8'de eksik çizime fazla toleranslı.
- Hareket durunca numara katmanı yeniden üretimi büyük görsellerde ~20 ms (yazılımsal ölçüm).
- Kısmi boya alt piksel kenarları çok yakınlaştırınca basamaklı görünür (32×32; bilinçli tercih, K-19).
- Kalem ekrandayken iki parmak zoom gerçek iPad'de çalışmayabilir (K-17).
- Atölye ana iş parçacığında çalışıyor (1024 px'e küçültme sayesinde < 100 ms); çok yavaş cihazda
  kısa donma olabilir → gerekirse Web Worker.
- İlk açılışta “Ana ekrana ekle” rehberi yok (belgede var).
- Rahatlatıcı arka plan sesleri yok (yalnızca kısa geri bildirim sesleri).
- Özel tarihler `personal.ts` içinde elle tanımlanıyor; uygulama içi düzenleyici yok.
- Galeride kolaj düzeni sabit (2 veya 3 sütun).

## Sonraki aşama (öneri sırası)

0. **Gerçek iPad + Apple Pencil testi** (kontrol listesi: docs/TEST-RAPORU.md) → eşik ve tanıma ayarı.
1. **Sizden gerekenler** (aşağıya bakın) → kişisel içerik (ertelendi).
2. İçerik üretimi: 20+20 hedefi için yeni özgün SVG sahneler; “Çok kolay” ve “Uzman” örnekleri.
3. Gerçek cihaz testleri → kalem tanıyıcı eşiklerini ayarlama.
4. Cloudflare Pages yayını (+ isteğe bağlı Access).
5. İlk açılış rehberi, rahatlatıcı ses seçenekleri, uygulama içi özel tarih düzenleyici.
6. Nokta/altıgen geometri (GeometryAdapter).

## Sizden gerekenler

- Sevgilinizin uygulamada görünecek **ismi/hitabı**, açılış ve mektup metni (uygulama içinden de girilebilir).
- **Özel tarihler** (yıldönümü, doğum günü…) ve o günlerde açılmasını istediğiniz mesajlar.
- “Bize Özel” için **fotoğraflar** — depoya değil, Atölye üzerinden sizin cihazınızda işlenecek.
- Yayın için bir **Cloudflare hesabı** (ve isterseniz Access için onun e-posta adresi; bu bilgi
  yalnızca Cloudflare panelinde girilir, depoya yazılmaz).

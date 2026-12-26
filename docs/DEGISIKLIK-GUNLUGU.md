# Değişiklik günlüğü (v0.8.1 ve sonrası)

Önceki sürümlerin ayrıntılı geçmişi: [CHANGELOG.md](../CHANGELOG.md).

## 0.9.1 (yayın onayı bekliyor)
- **Güncellemeleri denetle** "Denetleniyor…"da kalmıyor: tarayıcının isteği yanıtsız kalsa da süre sınırı var.
  Proje sahibinin iPhone'unda görüldü (0.8.2). "Güncel" yalnız sunucudaki sürüm (`surum.json`) aynıysa denir.
- Yeni sürüm inmiyorsa "Yenile" düğmesi uygulamayı ağdan açar; boyamalar ve mektuplar korunur.

## 0.9.0 (2026-12-26)

### Anı Takvimi · Ocak 2027 "Karlar Ülkesi"
- 31 özgün eser (15 renkli, 16 siyah-beyaz). Haftanın her gününün bir konusu var: dostlar, sofra, bahçe,
  eşya, ikimiz, manzara, motif. Aralık'taki hiçbir nesne tekrar edilmedi.
- Daha ayrıntılı: hafta içi 494–705, hafta sonu 625–1.200 boyanır hücre (Aralık 83–574). 700 hücreyi aşanlar "kolay".
- Çizimler ortak kitle üretiliyor (`scripts/lib/cizim.mjs`, `scripts/takvim-cizim/2027-01.mjs`).
- Aralık'ın 31 şablonu birebir aynı; önceden yedek eser atanmış gün değişmiyor.
- Takvim kartında gün numarası çizimin üstüne binmiyor. Güncelleme ve çevrimdışı bildirimi ekran başlığını
  örtmüyor, sekme çubuğunun üstünde duruyor.
- Bilinen maliyet: ana JS 141,5 → 152,1 kB gzip. Şubat eklenmeden takvim içeriği ay ay ayrı yüklenmeli.

## 0.8.2 — Aşama 2: deneyim, tablet, koyu tema, grafikler, hareket, erişilebilirlik (yayında, 2026-12-10)

v0.7.0'dan doğrudan v0.8.2'ye geçildi; v0.8.1'in bütün iyileştirmeleri bu sürümde (v0.8.1 ayrıca yayımlanmadı).

Dal `claude/v082-deneyim` (v0.8.1'den, `616f839`). v0.8.1 ve yayın dalı değişmedi. Boyama motoru,
dönüştürme motorları, kayıt biçimi, yolculuk hesaplama kuralları, eser kimlikleri ve hücre haritaları
değişmedi. Aşama 1 düzeltmeleri korunuyor. Plan: [PLAN-v082.md](PLAN-v082.md).

### Eklendi
- **Otomatik palet konumu** (yeni kullanıcı varsayılanı): yatay iPad'de eser yan palette daha büyük
  görünüyorsa palet sağa, değilse alta. Ayarlar'da Otomatik / Alt / Sol / Sağ. Kayıtlı tercih (Alt,
  Sol, Sağ) olduğu gibi korunur; eski kayıtlar tahminle değiştirilmez.
- **Yolculuğum grafikleri:** "Bu hafta" öne çıkan değer + seri; son 7 gün dakika/hücre çubukları
  (dokununca o günün değerleri); son 30 gün yoğunluk takvimi (pazartesi başlangıçlı, 4 ton); en az iki
  haftalık veriyle 8 haftalık eğilim. Yalnız günü kayıtlı veri; günü bilinmeyen eski süre grafiklere
  dağıtılmaz; kayıtsız gün boş görünür. Veri yoksa kısa açıklama.
- **Alt panel aşağı sürükleyerek kapanır** (telefon); kaydırmayla çakışmaz.
- Pencere ve alt panellerde odak tuzağı, Esc ile kapanış, kapanınca odak açan öğeye döner.

### İyileştirildi
- **iPad/tablet düzeni:** geniş ekranda ana sayfa iki sütun; Keşfet arama + filtre tek satır, kart
  sütunları genişliğe göre (1366 px'te 6, dikey iPad'de 4); Atölye sonuç adımı iki sütun, zorluk iki
  sütun; boyamada yan panel 216 px. Yön değişiminde boyama görünümü korunur (sığdırma konumundaysa
  yeniden sığdırılır, yakınlaştırılmışsa bakılan nokta ortada kalır). Alçak yatay ekranda ince sekme
  çubuğu.
- **Koyu tema:** ay başlığı, madalya yuvaları, mektup kartı/zarfı/kâğıdı gece tonunda; gri ve çizgi
  önizlemelerin kâğıt beyazı yumuşatıldı; ay vurgusu metin olarak koyu zeminde açılır; kutlama
  ışıması koyuya uyarlandı. Bileşenlerdeki sabit renkler anlamsal belirteçlere taşındı (118 → 15
  bilinçli sabit).
- **Hareket:** ekran geçişi yöne göre (ileri sağdan, geri soldan, sekme yalnız saydamlık; 200 ms);
  basma geri bildirimi tek tip; pencere/panel aynı eğri ailesi; tamamlanınca eser pencereye büyüyerek
  yerleşir; mektup zarfı biraz kısaldı; ilerleme çubukları genişlik yerine kırpmayla (düzen değiştiren
  animasyon kalmadı). Sistem "Hareketi Azalt" açıkken bütün süreler 0.
- **Erişilebilirlik:** açık temada ikincil metin rengi 3,4 → 5,0:1; seçili bölüm düğmesinde ince vurgu
  halkası; palet numarasında kontrastı yüksek mürekkep, orta tonlarda ince hale; ilerleme çubuklarına ad;
  boyama bildirimi canlı bölge. Metin %130 büyütmede (320–390 px) taşma ve kesilme yok.
- **Tasarım sistemi:** anlamsal renk, hareket (`--dur-*`, `--ease-*`) ve küçük/büyük yazı belirteçleri
  (`--fs-2xs`, `--fs-3xl`); kırılım noktaları envanteri.

### Testler ve araçlar
- e2e 251 → 274 kontrol (bölüm 16–19: tablet ve yön, Yolculuğum değerleri, hareket, erişilebilirlik);
  birim 250 → 257 (grafik toplamları). `scripts/contrast-audit.mjs` (iki tema, metin + arayüz
  bileşeni). `ui-shots` koyu temada bütün ekranlar + yatay tablet.

## 0.8.1 — Aşama 1: temel kalite ve işlevsel iyileştirmeler (ayrıca yayımlanmadı; v0.8.2'ye dahil)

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


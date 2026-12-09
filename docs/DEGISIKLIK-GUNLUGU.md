# Değişiklik günlüğü (v0.8.1 ve sonrası)

Önceki sürümlerin ayrıntılı geçmişi: [CHANGELOG.md](../CHANGELOG.md).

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


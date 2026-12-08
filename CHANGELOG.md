# Değişiklik günlüğü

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

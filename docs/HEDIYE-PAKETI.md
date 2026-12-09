# Hediye paketi rehberi (v0.7.0)

Hediye paketi, senin cihazında hazırladığın kişisel boyamaları, koleksiyonları, mektupları ve özel
günleri tek bir `.renkli.json` dosyasında toplar. Dosya **yalnız senin cihazında** oluşturulur ve
indirilir; hiçbir sunucuya (GitHub, Cloudflare ya da başka bir yere) yüklenmez. Dosyayı ona sen
iletirsin (ör. doğrudan mesajla).

## Hazırlayan: adım adım

1. **Kişisel boyamaları oluştur (isteğe bağlı):** Atölye → fotoğraf seç → dönüştür → kaydet.
   Fotoğrafın kendisi hiçbir yere kaydedilmez; yalnız numaralı şablon cihazda saklanır.
2. **Bize Özel → sağ üstteki kalem (Hazırla):**
   - **Koleksiyonlar:** Yeni koleksiyon → ad, açıklama, tarih (isteğe bağlı) → eser ekle (kişisel
     boyamalar, Mini Dünya ve 100 eserlik koleksiyondan) → ↑↓ ile sırala → "Gizemli" ve "Sırayla açılsın" seçimleri →
     tamamlanma mesajı → Kaydet.
   - **Mektuplar:** Yeni mektup → başlık ve **kendi yazdığın** metin → açılma koşulları: bir eser
     bitince, bir koleksiyon bitince, bir tarihte veya sonra. Birden fazla koşul seçersen **hepsi**
     sağlanınca açılır. Koşul seçmezsen hemen okunabilir.
   - **Özel günler:** Yeni özel gün → ad, tarih, "Her yıl tekrar etsin" → kısa mesaj ve isteğe bağlı
     olarak bir eser, koleksiyon veya mektup bağla.
3. **Hediye paketi sekmesi (5 adım):**
   1. Eserleri seç (kişisel boyamalar).
   2. Koleksiyonları seç — içindeki kişisel boyamalar pakete kendiliğinden girer.
   3. Mektupları ve özel günleri seç; istersen "Kişiselleştirmeyi de ekle" (isim, karşılama, özel
      tarihler — alıcı isterse uygular).
   4. Açılma koşulları: mektup ve özel günlerin koşulları kendi düzenleme ekranlarında belirlenir ve
      pakete aynen girer; sıralama ve sırayla açılma da öyle.
   5. Paket adı, kısa not, **parola** (iki kez) → "Paketi hazırla ve indir".
4. Dosyayı gönder; **parolayı ayrı bir kanaldan** (ör. sesli ya da başka bir uygulamadan) ilet.

> Parolasız paket de hazırlanabilir ama dosyayı ele geçiren herkes açabilir; uygulama bunun için uyarır.

## Alan kişi

1. Ana ekran → **Sürprizler** (ekranın adı: Bize Özel) → **Hediye paketi içe aktar**.
2. Dosya seç → parola → **Aç**. Paket adı, not ve içerik özeti görünür.
3. Pakette kişiselleştirme varsa bir onay kutusu çıkar: **"Kişiselleştirmeyi de uygula"**.
   İşaretlenmezse mevcut ayarlar değişmez. İşaretlenirse paketteki dolu alanlar mevcutların üzerine
   yazılır (boş alanlar dokunulmaz).
4. **İçe aktar.** Sonuç mesajı ne eklendiğini ve zaten var olanları yazar.

## Güvenceler

- **Tekrar yok:** Aynı paketi yeniden içe aktarmak hiçbir şeyi çoğaltmaz; aynı kimlikli öğe
  güncellenir, var olan boyama şablonu korunur.
- **İlerleme silinmez:** Boyama ilerlemesi, galeri, favoriler, rozetler ve okunmuş mektup kayıtları
  korunur. İçe aktarma tek bir veritabanı işleminde yapılır; yarım kalmaz.
- **Mühürlü içerik:** Paketten gelen mektup ve özel gün içerikleri alıcının Hazırla ekranında da
  "Mühürlü mektup (hediye)" / "Sürpriz (hediye)" olarak görünür; koşulu sağlanmadan okunamaz.
- **Yanlış parola veya bozuk dosya:** "Parola yanlış ya da dosya bozuk." — hiçbir şey eklenmez.
- **Eski paketler:** v0.3–v0.6'da hazırlanan paketler (yalnız boyama içeren) aynen açılır.
- **Şifreleme:** AES-GCM 256 bit, anahtar PBKDF2-SHA256 ile 210.000 turda paroladan türetilir
  (v0.6.2 ile aynı).

## Dürüst sınırlar

- Tarih ve koşul kilitleri **güvenlik garantili kilitler değildir**; sürprizi korumak içindir.
  Cihazın saatini ileri almak tarih kilidini açar; teknik bilgisi olan biri tarayıcı geliştirici
  araçlarıyla cihazdaki veriyi okuyabilir. Paket şifresi dosyayı yolda korur; içe aktarıldıktan
  sonra veri o cihazdadır.
- Tam sıfırlama (Ayarlar → Uygulamayı sıfırla) koleksiyonları, mektupları ve özel günleri de siler.
  Önce Ayarlar → Yedek al ile yedek alınabilir; yedek bu yeni verileri de içerir.

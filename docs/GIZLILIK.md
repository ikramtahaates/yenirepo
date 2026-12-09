# Gizlilik

## İlke

Kişisel fotoğraflar **hiçbir zaman** git deposuna, herkese açık bir sunucuya veya üçüncü taraf
bir hizmete gönderilmez. Uygulama hiçbir analiz, reklam, takip veya dış yazı tipi isteği yapmaz.

## Akış

1. Hazırlayan, kendi telefonunda/bilgisayarında **Atölye**'yi açar ve fotoğrafı seçer.
   Görsel tarayıcı içinde 1024 px'e küçültülüp işlenir; orijinal dosya hiçbir yere kaydedilmez,
   yalnızca numaralı şablon (renk/sembol matrisi) saklanır.
2. “Paket olarak indir” ya da (v0.7.0) Bize Özel → Hazırla → Hediye paketi → isteğe bağlı parola →
   `isim.renkli.json`. Koleksiyon, mektup ve özel günler de pakete girebilir (bkz. HEDIYE-PAKETI.md).
3. Dosya özel bir kanaldan (ör. doğrudan mesaj) gönderilir; **parola ayrı bir kanaldan** iletilir.
4. Alan kişi: Sürprizler (Bize Özel) → “Hediye paketi içe aktar”. Şablon yalnızca onun cihazında (IndexedDB) durur.

## Sürprizi koruma

- “Önizlemeyi tamamen gizle”: galeride ve kartlarda tamamlanana kadar hiçbir hücre görünmez.
- Başlık “Bize Özel Bir Anı” olarak görünür; gerçek başlık tamamlanınca açılır.
- Dosya adları ve id'ler (`u-<zaman>-c`) içerik hakkında bilgi vermez.

## Sınırlar (dürüst not)

- Şablon verisi istemcide olduğu için teknik bilgisi olan biri geliştirici araçlarıyla resmi
  çözebilir. Bu bir **sürpriz koruması**dır, güvenlik mekanizması değildir.
- Parolasız paketi ele geçiren biri açabilir. Parolalı paket AES-GCM-256 ile korunur; parolanın
  gücü önemlidir.
- Yayınlanan uygulama adresi “gizli bağlantı” olarak paylaşılsa bile erişim güvenliği sağlamaz.
  Yerleşik içerikte kişisel veri yoktur; yine de isterseniz Cloudflare Access ile e-posta doğrulamalı
  erişim eklenebilir (bkz. YAYINLAMA.md).
- `src/config/personal.ts` içine yazılan isim/mektup derlenmiş koda girer. Depo herkese açıksa
  bunları koda değil, uygulama içi Ayarlar → Kişiselleştir'e yazın.
- (v0.7.0) Mektup ve özel gün kilitleri cihaz saatine bağlıdır; saati ileri almak tarih kilidini
  açar. Mektup metinleri, isimler ve tarihler yalnız cihazda (IndexedDB) ve senin oluşturduğun paket
  dosyasında bulunur; hiçbir servise gönderilmez.

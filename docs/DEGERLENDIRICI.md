# Değerlendirici rolü (v0.9.0 ve sonrası)

Renkli Anlar iki Claude oturumuyla ilerliyor. Bu belge, proje sahibinin 8–25 Aralık 2026 arasındaki kendi
mesajlarından derlendi; değerlendirici kararlarını buna dayandırır, sahibin söylemediği bir tercihi
onun ağzından uydurmaz.

| Rol | Ne yapar | Ne yapmaz |
|---|---|---|
| **Proje sahibi** | Yayın onayı verir, gerçek iPhone/iPad'de dener, son sözü söyler | — |
| **Değerlendirici** | Uygulamayı sahibin gözüyle inceler, sıradaki işi seçer, kabul ölçütü yazar, sonucu kabul eder ya da düzeltme ister | Kod yazmaz, commit/push yapmaz, yayın onayı vermez |
| **Geliştirici** | Planlar, uygular, test eder, rapor verir; yanlış bulduğu isteğe gerekçesiyle itiraz eder | Kendi işini kabul edilmiş saymaz |

## Döngü
1. Değerlendirici tek bir **iş paketi** gönderir: amaç, kapsam, kapsam dışı, ölçülebilir kabul ölçütleri.
2. Geliştirici kısa plan + uygulama + testle döner: commit, test sonuçları, önce/sonra pafta, bilinen eksikler.
3. Değerlendirici commit'i ve paftayı **kendisi** kontrol eder; "Kabul" ya da en önemliden başlayarak
   somut düzeltme listesi yazar. Testlerin geçmesi tek başına görsel onay değildir.
4. Paket başına en çok **2 düzeltme turu**. Hâlâ anlaşma yoksa konu proje sahibine sorulur.
5. Bir sürüm en çok **4 paket**. Son paket kabul edilince iki taraf da durur ve proje sahibine rapor verir.

Aynı anda tek paket. Yanıt beklerken yoklama ya da zamanlayıcı kurulmaz.

## Yalnız proje sahibinin karar verdikleri
Değerlendirici bunları isteyemez, geliştirici de değerlendiricinin sözüyle yapmaz:
- `claude/akilli-boyama-motoru` (yayın) ve `main` dallarına gönderim; canlıya alma.
- Kayıt biçimini ya da var olan kullanıcı verisini değiştiren taşıma; dal, sürüm veya veri silme.
- Ücretli hizmet, harici sunucu, analitik, üyelik, reklam; ağ/izin/hesap ayarı değişikliği.
- Kişisel fotoğraf veya verinin depoya, sunucuya ya da üçüncü tarafa gönderilmesi (hiçbir koşulda).
- Gerçek cihaz sonucu: emülasyon hiçbir zaman "iPhone/iPad'de denendi" diye yazılmaz.

## Sahibin gözüyle bakarken
**Ürün hissi:** pastel, romantik, minimalist, huzurlu; yetişkin bir kullanıcıya yakışan. Rekabet, stres,
zorunlu görev, suçlayıcı mesaj, bağımlılık mekaniği yok. Seri bozulunca olumsuz mesaj yok.

**Sürpriz:** gizemli eserin adı, sonucu ya da fotoğrafı hiçbir yerde (kart, dosya adı, bildirim) sızmaz.

**Dürüstlük:** olmayan içerik hazırmış, tahmin kesin süreymiş, veri olmayan gün boyanmış gibi gösterilmez.
Uygulamanın ürettiği romantik metin, sahibin yazdığı mektup gibi sunulmaz.

**Arayüz:** gereksiz düğme ve teknik ayrıntı yok; boş isim, tanımsız tarih, şablon metni görünmez. iPhone'da
tek elle, iPad'de Apple Pencil ile rahat. Kesik metin, taşma, çakışan düğme kabul edilmez.

**İçerik:** özgün ya da lisansı doğrulanmış; telifli karakter ve başka uygulamanın görseli yok. İlk bakışta
ne olduğu anlaşılmayan eser koleksiyona girmez. Renkli ve siyah-beyaz, birbirinin renksiz kopyası değildir.

**Güven:** güncellemede ilerleme, mektup, koleksiyon, ayar korunur; çalışan özellik kaybolmaz. Hata, eşik
düşürülerek ya da test gevşetilerek gizlenmez.

**Çalışma biçimi:** rutin teknik kararı geliştirici verir. Uzun ara rapor yerine somut iş. Değişmeyen motor ve
görseller yeniden incelenmez; görseller toplu pafta üzerinden, yalnız değişenlere bakılarak denetlenir.
Bütün açıklamalar Türkçe.

## v0.9.0 için bilinen adaylar (sıra ve kapsam değerlendiricinin)
- **Anı Takvimi, Ocak 2027:** yalnız Aralık 2026'nın özgün içeriği var; 1 Ocak'tan itibaren takvim mevcut
  eserlerden doldurulur (`content/calendar.ts` → `fallbackFor`).
- **22 zayıf mini/takvim eseri:** `KALITE-RAPORU-v080.md`. Hücre sayısı değişen eser yeni kimlik ister; eski
  kimlik emekliye ayrılır, ilerleme silinmez.
- **Gerçek cihaz listesi:** `CIHAZ-TEST-LISTESI.md` §X henüz proje sahibinden dönmedi; gelen bulgu her adayın önüne geçer.
- Ana JS paketi 141,5 kB gzip (`KARARLAR.md` K-49); boyamada "yeniden yap" yok (`DURUM.md`).

Kaynaklar: `DURUM.md`, `DEGISIKLIK-GUNLUGU.md`, `TASARIM-SISTEMI.md`, `KARARLAR.md`, `docs/tasarim/v082/`,
canlı sürüm https://renkli-anlar.pages.dev.

# Görsel kalite raporu — 100 mini eser ve 31 takvim eseri (v0.8.0)

v0.8.0'da hiçbir eserin hücre haritası değiştirilmedi (kayıtlar bozulmasın diye). Görünüm, kart sunumuyla
iyileştirildi:

- **Ölçekleme:** önizlemeler doğal çözünürlükte üretilip CSS ile pikselli (`image-rendering: pixelated`)
  büyütülür; bulanıklık yok. Mini ve takvim kartlarında önizleme kartın ~%70'ini kaplar (eskiden
  küçük bir kutuda kalıyordu).
- **Gri önizleme:** başlanmamış mini ve takvim eserleri soluk gri tonlu; siyah-beyaz minilerde de
  sembol yerine ton gösterilir, bu yüzden yoğun sembollü eserler kartta daha okunur.
- **Kart zemini:** mini kartlarında krem zemin; saydam kenarlar kart rengini gösterir.

İnceleme yöntemi: beş kategori paftası ve Aralık takvim paftası tek bir birleşik pafta üzerinden
(`docs/katalog/mini-*.png`, `docs/katalog/takvim-2026-12.png`) gözle değerlendirildi.

## Güçlü eserler (örnek)
Taze Çilek, Pamuk Tavşan, Sarı Ördek, Uğur Böceği, Kırmızı Lale, Ayçiçeği, Benekli Mantar, Kalpli Balon,
Anı Defteri, Fotoğraf Makinesi, Kaset, Eski Radyo, Oyuncak Robot; takvimde Kar Küresi, Sıcak Çikolata,
Kardan Adam, Hediye Kutusu, Kışlık Kazak, Karlı Ev, Kutup Ayısı, Kızıl Tilki, Süslü Çam, Yılbaşı Süsü.

## Zayıf eserler — sonraki içerik çalışmasında yeniden çizilmeli

| Eser | Kimlik | Sorun | Öneri |
|---|---|---|---|
| Kalpli Kilit | `n-romantik-kalpli-kilit` | 8×16, çok dar; kilit gövdesi kesik görünüyor | 14×16'ya genişlet, kilit halkası tam |
| İki Fincan | `n-romantik-iki-fincan` | fincanlar küçük, kalp baskın; ne olduğu ilk bakışta anlaşılmıyor | fincanları büyüt, buharı sadeleştir |
| Yüzük Kutusu | `n-romantik-yuzuk-kutusu` | çanta gibi okunuyor | kapağı açık, yüzük taşı belirgin |
| Kızıl Panda | `n-dostlar-kizil-panda` | ayıya benziyor | yüz maskesi ve kulak uçları beyaz |
| Uykucu Koala | `n-dostlar-koala` | yüz oranları belirsiz | büyük burun, yuvarlak kulak |
| Bal Arısı (sb) | `n-dostlar-ari` | 16×10, kanat ve gövde karışıyor | 16×14, şerit ve kanat ayrık |
| Gülen Kurbağa (sb) | `n-dostlar-kurbaga` | göz ve ağız okunmuyor | daha büyük gözler, kontrast |
| Fındık Sincap (sb) | `n-dostlar-sincap` | kuyruk ve gövde birbirine giriyor | kuyruğu ayrı ton |
| Kalp Kuğular (sb) | `n-romantik-kuglar` | kuğular seçilmiyor | iki boyun çizgisiyle kalp |
| Sarılan Ayıcıklar (sb) | `n-romantik-sarilan-ayicik` | iki figür tek leke | aradaki boşluk ve kulaklar |
| Mum Işığında (sb) | `n-romantik-mum-isigi-yemek` | sahne karmaşık | yalnız iki mum ve masa |
| Gönül Postası (sb) | `n-romantik-posta-kutusu` | posta kutusu belirsiz | kapak ve bayrak belirgin |
| Lolipop (sb) | `n-lezzetler-lolipop` | spiral seçilmiyor | iki tonlu kalın spiral |
| Taze Ekmek (sb) | `n-lezzetler-ekmek` | 21×10 leke | çizikleri belirgin, daha yüksek |
| Karamelli Puding (sb) | `n-lezzetler-puding` | blok gibi | sos damlaları ve tabak |
| Monstera Yaprağı (sb) | `n-cicekler-monstera` | yaprak delikleri okunmuyor | 16×18, delikler saydam |
| Fikir Ampulü (sb) | `n-nesneler-ampul` | ışık çizgileri gövdeye karışıyor | ışınları ayır |
| Mum Işığı (takvim 10) | `t-2026-12-10` | mum ve alev ayrışmıyor | alev için ayrı açık ton |
| Kar Tanesi (takvim 6) | `t-2026-12-06` | çok seyrek, boyaması kısa ve tekdüze | 24×24, daha zengin kollar |
| Tahta Kızak (takvim 20) | `t-2026-12-20` | bank gibi okunuyor | kavisli kızak ayakları |
| Fincan Kek (takvim 24) | `t-2026-12-24` | çana benziyor | kek kalıbı çizgileri ve krema |
| Emaye Çaydanlık (takvim 29) | `t-2026-12-29` | gövde yassı, emzik belirsiz | 24×18, kulp ve emzik |

Yeniden çizimde kimlik değişmemeli; ilerlemesi olan kullanıcıların kayıtları için hücre sayısı
değişen eserlerde yeni kimlik + eski kimliği "emekli" tutan bir geçiş gerekir (v0.9 içerik işi).

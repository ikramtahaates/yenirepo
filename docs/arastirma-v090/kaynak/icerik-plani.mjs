// 365 günlük içerik planı (2027). Çalıştır: node docs/arastirma-v090/kaynak/icerik-plani.mjs
// Ocak–Kasım 334 yeni başlık; Aralık'ın 31 eseri v0.6.1'den beri uygulamada.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

/** Haftanın ritmi: her günün bir konusu var (0 = pazartesi). */
export const RITIM = [
  { gun: 'Pazartesi', konu: 'Dostlar', tur: 'renkli', boy: '32×32' },
  { gun: 'Salı', konu: 'Sofra', tur: 'renkli', boy: '32×32' },
  { gun: 'Çarşamba', konu: 'Bahçe', tur: 'renkli', boy: '32×32' },
  { gun: 'Perşembe', konu: 'Eşya ve anılar', tur: 'siyah-beyaz', boy: '32×32' },
  { gun: 'Cuma', konu: 'İkimiz', tur: 'renkli', boy: '32×32' },
  { gun: 'Cumartesi', konu: 'Manzara', tur: 'renkli', boy: '48×40' },
  { gun: 'Pazar', konu: 'Motif', tur: 'dönüşümlü', boy: '33×33' },
];
const L = (s) => s.split('|').map((x) => x.trim());
export const AYLAR = {
  1: [L('Bereli Fok|Kar Baykuşu|Kutup Tilkisi|Atkılı Fino|Kış Uykusundaki Ayı'), L('Salep Fincanı|Közde Kestane|Mercimek Çorbası|Portakal Dilimleri|Kabak Tatlısı'), L('Kardelen|Kırmızı Kokina|Buz Tutmuş Dal|Kış Yasemini|Çam İğnesi'), L('Yün Yumağı ve Şişler|Eski Gaz Lambası|Sıcak Su Torbası|Kızak Çanı|Örgü Sepeti'), L('İki Eldiven Bir Kalp|Aynı Battaniyede|Camdaki Kalp|Kar Meleği|El Ele Patenler'), L('Karlı Kasaba Gecesi|Donmuş Göl|Dağ Evinde Işık|Kar Altında Köprü|Kutup Işığı Çadırı'), L('Kar Kristali Motifi|Kış Kilimi|Buz Çinisi|Örgü Deseni|Yıldız Karosu')],
  2: [L('Aşk Kuşları|Kalp Burunlu Kedi|Sarılan Penguenler|Gül Taşıyan Köpek|Kumru Çifti'), L('Çilekli Çikolata|Kalpli Pasta|Kırmızı Kadife Dilim|Gül Lokumu|İki Kaşık Sufle'), L('Kırmızı Karanfil|Camelya|Mimoza Dalı|Sümbül Saksısı|Badem Çiçeği'), L('Mühürlü Zarf|Tüy Kalem ve Hokka|Eski Aşk Romanı|Kalpli Madalyon|Dans Ayakkabıları'), L('İlk Mektup|Sinema Koltukları|Köprüde Asma Kilit|Yağmurda Tek Şemsiye|Kalp Şeklinde Ay'), L('Paris Çatıları|Gül Bahçesinde Bank|Venedik Gondolu|Fener Gecesi|Pembe Gün Batımı Kıyısı'), L('Kalp Örgüsü|Gül Çinisi|Telkâri Desen|Dantel Motifi|Karanfil Karosu')],
  3: [L('Göçten Dönen Leylek|Yavru Kuzu|Meraklı Serçe|Uyanan Tosbağa|Bahar Tavşanı'), L('Taze Bezelye|Ispanaklı Börek|Bahar Salatası|Nane Limon|Mimoza Keki'), L('Nergis|Menekşe|Erguvan Dalı|Çiğdem|Sarı Forsiya'), L('Sulama Kabı|Bahçe Eldiveni|Tohum Zarfları|Tel Kuş Kafesi|Hasır Sepet'), L('Çimende İki Uçurtma|Papatya Falı|Bisiklette İki Kişi|Çiçek Tacı|Aynı Kulaklık'), L('Erguvanlı Boğaz|Değirmenli Tepe|Bahar Çayırı|Taş Köprüde Bahar|Lale Tarlası'), L('Lale Çinisi|Bahar Kilimi|Sarmaşık Bordürü|Göz Motifi|Ebru Dalgası')],
  4: [L('Yağmurluklu Ördek|Çizmeli Kurbağa|Islak Kirpi|Kuş Evindeki Baştankara|Su Birikintisinde Kedi'), L('Zencefilli Çay|Sıcak Çörek|Enginar|Limonlu Kek|Simit ve Peynir'), L('Yağmur Damlalı Yaprak|Zambak|Eğrelti Otu|Mor Salkım|Frezya'), L('Kırmızı Lastik Çizme|Pencere Sürgüsü|Eski Barometre|Porselen Demlik|Kurmalı Saat'), L('Şemsiye Altında Öpücük|Buğulu Camda İki İsim|Tramvayda Yan Yana|Yağmurlu Durak|Paylaşılan Atkı'), L('Yağmurlu Sokak Lambaları|Galata Rüzgârı|Gökkuşaklı Vadi|Sisli İskele|Şelale Patikası'), L('Damla Deseni|Dalga Çinisi|Yağmur Kilimi|Rüzgârgülü Motifi|Balık Pulu Karosu')],
  5: [L('Arı ile Papatya|Turuncu Kelebek|Sinek Kuşu|Bahçedeki Tavus|Çiçekli Yavru Kedi'), L('Çilek Reçeli|Gül Şerbeti|Erik Tabağı|Mantarlı Omlet|Yaprak Sarma'), L('Şakayık|Hanımeli|Ortanca|İris|Gelincik'), L('Çiçek Presi|Seramik Vazo|Bahçe Makası|Piknik Örtüsü|Eski Kamera Kayışı'), L('Bahçede Dans|Saçında Gelincik|Piknikte Şiir|Çiçekli Salıncak|El Yazısı Not'), L('Gelincik Tarlası|Sera İçi|Çiçekli Balkon|Kır Evi Yolu|Göl Kıyısında Söğüt'), L('Gelincik Motifi|Çiçekli Kilim|Oya Bordürü|Hatayi Deseni|Kelebek Simetrisi')],
  6: [L('Güneşlenen Kedi|Hasır Şapkalı Köpek|Uğur Böceği Ailesi|Flamingo|Yavru Yunus'), L('Kavun Dilimi|Naneli Limonata Sürahisi|Mısır Koçanı|Kayısı|Soğuk Karpuz Çorbası'), L('Lavanta Tarlası|Begonvil|Zeytin Dalı|Japon Gülü|Sardunya'), L('Güneş Gözlüğü|Bisiklet Zili|Plak Kılıfı|Hamak|Pusulalı Harita'), L('Gün Batımında Dondurma|Çatıda Yıldız Seyri|Kumda İki İsim|Vespa Turu|Ateş Böceği Kavanozu'), L('Lavanta Yolu|Beyaz Badanalı Sokak|Zeytinlikte Öğle|Yaz Sineması|Balon Vadisi'), L('Güneş Motifi|Begonvil Karosu|Yaz Kilimi|Portakal Dilimi Deseni|Zeytin Bordürü')],
  7: [L('Deniz Kaplumbağası|Sakallı Yengeç|Ahtapot|Denizatı|Martı ve Simit'), L('Balık Ekmek|Vişne Suyu|Dondurmalı Waffle|Şeftali|Midye Tabağı'), L('Mercan Dalı|Kum Zambağı|Palmiye|Nilüfer|Deniz Yosunu'), L('Çapa|Dürbün|Şişedeki Mektup|Deniz Feneri Maketi|Dümen'), L('Kumsalda Ayak İzleri|Yelkenlide İki Kişi|Deniz Kabuğu Yüzük|İskelede Ayaklar Suda|Yakamozda Yüzmek'), L('Yelkenli Koy|Mercan Resifi|Renkli Kabinler|Ada Vapuru|Kayalıklı Kıyı'), L('Dalga Kilimi|Balık Çinisi|Deniz Kabuğu Spirali|Yelken Deseni|Çapa Bordürü')],
  8: [L('Ay Işığında Baykuş|Yarasa Yavrusu|Yıldız Sayan Tilki|Uyuyan Kuğu|Ateş Böceği'), L('Böğürtlen|İncir|Közde Mısır|Buzlu Kahve|Karadut Şerbeti'), L('Akşamsefası|Yıldız Çiçeği|Gece Kaktüsü|Ay Çiçeği Tarlası|Yasemin'), L('Teleskop|Kâğıt Fener|Yıldız Haritası|Kamp Feneri|Müzikli Gece Lambası'), L('Kayan Yıldıza Dilek|Çadırda Fısıltı|Ay Tutulması|Gece Pikniği|Samanyolu Altında'), L('Samanyolu Vadisi|Kapadokya Gecesi|Fenerli Göl|Çölde Yıldızlar|Uzaydan Dünya'), L('Takımyıldız Motifi|Hilal Çinisi|Gece Kilimi|Gezegen Simetrisi|Yıldız Örgüsü')],
  9: [L('Meşe Sincabı|Göçmen Kırlangıç|Yaprakta Kirpi|Okul Çantalı Ayı|Bağdaki Karatavuk'), L('Üzüm Salkımı|Nar|Tarçınlı Elma|Balkabağı Çorbası|Ceviz'), L('Akçaağaç Yaprağı|Kasımpatı|Buğday Başağı|Kuşburnu|Sarı Gingko'), L('Okul Çanı|Kurşun Kalemler|Hasır Şapka|Eski Bavul|Dolma Kalem'), L('Yaprak Yığınında Kahkaha|Trende Yan Yana|Bağ Bozumu|Aynı Kazak|Kitap Ayracı Notu'), L('Üzüm Bağları|Sonbahar Treni|Buğday Tarlası|Kızıl Orman Gölü|Eski Değirmen'), L('Yaprak Kilimi|Üzüm Bordürü|Başak Örgüsü|Nar Çinisi|Sonbahar Karosu')],
  10: [L('Orman Perisi Sincap|Mantar Altında Salyangoz|Bilge Geyik|Kara Kedi|Peri Tozlu Tavşan'), L('Balkabaklı Turta|Mantar Sote|Elma Şekeri|Baharatlı Çay|Böğürtlenli Muffin'), L('Kırmızı Şapkalı Mantar|Sarmaşıklı Kapı|Ökse Otu|Yosunlu Taş|Meşe Palamudu Dalı'), L('Büyü Kitabı|Cam İksir Şişesi|Orman Feneri|Kristal Küre|Süpürge ve Şapka'), L('Peri Işığında Dans|Ağaç Gövdesinde Kalp|Gizli Geçit|Dilek Kuyusu|Kale Balkonunda'), L('Mantar Evler|Büyülü Köprü|Işıklı Ağaç Kovuğu|Sisli Kale|Ejderha Dağı'), L('Mantar Deseni|Orman Kilimi|Kelt Düğümü|Baykuş Simetrisi|Dolunay Mandalası')],
  11: [L('Kitap Okuyan Kedi|Kucakta Kaniş|Pencerede Serçe|Uykucu Baykuş|Battaniyeli Tavşan'), L('Türk Kahvesi|Tarçınlı Rulo|Sıcak Sahlepli Kek|Ayva Tatlısı|Fındıklı Kurabiye'), L('Kurutulmuş Çiçek|Pencere Kaktüsü|Sukulent|Ayva Dalı|Sarı Krizantem'), L('Bakır Cezve|Okuma Lambası|Kahve Değirmeni|Daktilo|Kitap Yığını'), L('Aynı Sayfada|Kahve Köpüğünde Kalp|Omuzda Uyku|Eski Plakla Dans|Şömine Başında'), L('Sahaf Dükkânı|Yağmurlu Kafe Camı|Tren Garı|Kütüphane Merdiveni|Kasım Sokağı'), L('Kahve Çekirdeği Deseni|Kitap Sırtı Şeridi|Kasım Kilimi|Halı Göbeği|Ekose Örgü')],
};
/** Sabit tarihli günler: o günün konusunun yerine geçer. */
export const OZEL = { '2027-01-01': 'Yılın İlk Sabahı', '2027-02-14': 'Kalbimin Haritası', '2027-04-23': 'Rengârenk Balonlar', '2027-05-19': 'Uçurtmalı Tepe', '2027-10-29': 'Işıklı Köprü Gecesi' };

export function plan() {
  const temalar = JSON.parse(readFileSync(here('../../../content-src/takvim/temalar.json'), 'utf8'));
  const tak = JSON.parse(readFileSync(here('../../../src/content/generated/takvim.json'), 'utf8'));
  const T = Array.isArray(temalar) ? temalar : temalar.temalar ?? tak.themes;
  const out = []; let motif = 0;
  for (let ay = 1; ay <= 12; ay++) {
    const say = Array(7).fill(0), gunler = new Date(Date.UTC(2027, ay, 0)).getUTCDate();
    for (let g = 1; g <= gunler; g++) {
      const tarih = `2027-${String(ay).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
      const hg = (new Date(tarih + 'T00:00:00Z').getUTCDay() + 6) % 7;
      const tema = (T.find((t) => t.ay === ay) ?? {}).ad ?? '';
      if (ay === 12) { const t = tak.templates[g - 1]; out.push({ tarih, gun: RITIM[hg].gun, tema, konu: 'Aralık koleksiyonu', baslik: t.title, tur: t.kind === 'color' ? 'renkli' : 'siyah-beyaz', boy: `${t.width}×${t.height}`, durum: 'uygulamada' }); continue; }
      const r = RITIM[hg]; let baslik = AYLAR[ay][hg][say[hg]++], konu = r.konu;
      if (OZEL[tarih]) { baslik = OZEL[tarih]; konu = 'Özel gün'; }
      const tur = OZEL[tarih] ? 'renkli' : hg === 6 ? (motif++ % 2 ? 'siyah-beyaz' : 'renkli') : r.tur;
      out.push({ tarih, gun: r.gun, tema, konu, baslik, tur, boy: r.boy, durum: 'yeni' });
    }
  }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = plan(), k = ['tarih', 'gun', 'tema', 'konu', 'baslik', 'tur', 'boy', 'durum'];
  writeFileSync(here('../icerik-plani-365.csv'), '\ufeff' + [k.join(';'), ...p.map((x) => k.map((c) => x[c]).join(';'))].join('\r\n') + '\r\n');
  const norm = (s) => (s ?? 'YOK').toLocaleLowerCase('tr-TR').trim();
  const eski = ['mini', 'takvim'].flatMap((f) => JSON.parse(readFileSync(here(`../../../src/content/generated/${f}.json`), 'utf8')).templates).concat(JSON.parse(readFileSync(here('../../../src/content/generated/catalog.json'), 'utf8')), JSON.parse(readFileSync(here('../../../src/content/generated/templates.json'), 'utf8'))).map((t) => norm(t.title));
  const yeni = p.filter((x) => x.durum === 'yeni'), n = yeni.map((x) => norm(x.baslik)), sayac = (a, f) => a.reduce((o, x) => ((o[f(x)] = (o[f(x)] ?? 0) + 1), o), {});
  console.log('gün', p.length, 'yeni', yeni.length, 'eksik', p.filter((x) => !x.baslik).length);
  console.log('kendi içinde tekrar', n.filter((x, i) => n.indexOf(x) !== i), '| eskiyle çakışan', n.filter((x) => eski.includes(x)));
  console.log(sayac(p, (x) => x.konu), sayac(p, (x) => x.tur));
}

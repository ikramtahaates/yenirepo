# İllüstrasyon dönüşümü: klasik yöntemler ve yapay zekâ seçenekleri (v0.3.1)

Bu belge iki şeyi **ayrı ayrı** ele alır:

1. **v0.3.1'de uygulanan:** cihaz üzerinde çalışan **klasik görüntü işleme** ile fotoğraftan
   sade illüstrasyon. Öğrenilmiş model yok, internet yok, fotoğraf cihazdan çıkmaz.
2. **Değerlendirilen ama eklenmeyen:** gerçek **yapay zekâ** destekli illüstrasyon için yerel
   model ve harici API seçenekleri. Hiçbiri onayın olmadan eklenmedi (ücretli API veya
   fotoğrafların harici sunucuya yüklenmesi söz konusu olduğu için).

Görsel karşılaştırmalar ve ölçümler: [ILLUSTRASYON-RAPORU-v031.md](ILLUSTRASYON-RAPORU-v031.md).

---

## 1. Klasik görüntü işleme ile ulaşılan kalite

### Hat (src/imaging/illustrate.ts)
| Adım | Yöntem | Amaç |
|---|---|---|
| Gürültü | Oklab'da bilateral süzgeç (2 tur, tablo ağırlıklı) | Sensör gürültüsü, JPEG artığı, cilt dokusu |
| Yüz | Kaba ızgarada ten bölgesi + **yüz doğrulaması** (göz hizasında solda ve sağda koyu hat) | Ten renkli nesnelere (kahve köpüğü, ahşap) yüz muamelesi yapılmaz |
| Yüz tonları | Yüz derisi maskesi (ten rengi tonu; saç ve duvar ayrılır) → uyarlamalı yüzdelik eşiklerle ana ten / gölge / ışık / koyu yüz hattı / dudak / diş | Çizgi film yüzü: göz, kaş, gülümseme, dişler korunur; düzensiz gölge yerine temiz tonlar |
| Bölütleme | Felzenszwalb–Huttenlocher graf bölütlemesi (8 komşu, açıklık farkı az ağırlıklı) | Geniş, temiz renk alanları; ışık lekeleri bölgeyi bölmez |
| Konu/arka plan | Kenar önseli jeodezik belirginlik + kişi kutusu + gövde sütunu + yüze komşuluk | Arka plan sadeleşir; saç, gömlek, gözlük konu olarak kalır |
| Birleştirme | Bölge komşuluk grafı, tarza göre eşikler | Küçük kırıntılar birleşir; çok belirgin küçük yapılar (ışık) korunur |
| Gölge | Düşük frekanslı ışık haritasından 2–3 tonlu hücre gölgesi | Fotoğrafın düzensiz gölgesi yerine düzgün gölge alanları |
| Renk uyumu | Ortak palet (Oklab K-Means++); yüz tonları paletin sabit üyeleri | Az renkte ten griye kaçmaz; tüm resim aynı uyumlu paleti kullanır |
| Çizgi | Kontur / siluet / yalnız yüz hatları / yumuşak; kalınlık hücre biriminde | Hücreye dönüşünce çizgiler kaybolmaz |
| 2. aşama | Mevcut piksel motoru, yeni **'flat'** küçültme (renkler aynen, ince koyu çizgi korunur) | İllüstrasyon paletinden fazla renk üretilmez |

### Ölçülen sonuç (rapordan, 90×120 = 10.800 hücre, 24 renk)
- **Portre (astronot):** 120.000 hücreli doğrudan dönüşüme göre bölge sayısı 4.366 → 165,
  ortalama bölge 27,5 → 65,5 hücre, kırıntı %2,1 → %0,8, komşu renk değişimi %23,1 → %16,5.
  Aynı hücre bütçesindeki doğrudan dönüşüme göre (729 bölge, %5,6 kırıntı) çok daha sakin.
  Yüz: gözler, kaşlar, gülümseme ve dişler okunuyor; saç rengi korunuyor.
- **Sentetik portre (gözlük + sakal):** gözlük çerçevesi, sakal, bıyık, saç, gömlek ve yaka
  korunuyor; kitaplıklı arka plan sade bir zemine dönüşüyor.
- **Kedi, kahve, roket:** bölge sayısı ve kırıntı belirgin şekilde azalıyor, ama **estetik
  kazanç tartışmalı**: kedi tüyünün dokusu ve göz rengi, roketin ince kuleleri ve ışıkları
  kayboluyor. Bu tür görsellerde "Doğrudan fotoğraf" yöntemi daha iyi olabilir.

### Klasik yöntemlerin sınırları (dürüst değerlendirme)
- Yüz bulma **sezgiseldir** (ten rengi + konum + göz hizası doğrulaması). Yandan çekilmiş,
  çok karanlık, ters ışıklı veya çok küçük yüzlerde yüz bulunamayabilir; birden fazla kişide
  yalnız en büyük/merkezî yüz özel işlenir.
- Gözlük çerçevesi, sakal ve saç **renk ve parlaklık farkı** varsa korunur; ten renginde
  ince çerçeveli gözlük veya açık renk sakal kaybolabilir.
- İnce yapılar (kule, tel, bıyık kılı, kirpik) bölütleme ölçeğinin altında kalır.
- Ten tonu korunur ama **beyaz dengesi bozuk** fotoğrafta (sarı iç mekân ışığı) ten de
  o tonda kalır; renk düzeltme yapılmaz.
- Gerçek fotoğrafla gözlük/sakal testi yapılamadı: bu oturumda kamuya açık bu tür portre
  indirilemedi (ağ kısıtı); bu nedenle özgün **sentetik** bir portre çizildi.
  Kendi fotoğraflarınızla deneme listesi: CIHAZ-TEST-LISTESI.md bölüm M.

Sonuç: Klasik yöntemle **sade, düzenli, boyaması keyifli bir posterleştirme / çizgi film
görünümü** elde edilebiliyor. Bir ressamın yorumuna (yüzü yeniden çizme, karakteristik
abartı, akıllı arka plan yeniden tasarımı) **ulaşılamaz**; bu ancak öğrenilmiş modellerle olur.

---

## 2. Gerçek yapay zekâ seçenekleri (eklenmedi, karar sende)

### 2a. Cihaz üzerinde (fotoğraf yüklenmez, ücretsiz)

| Seçenek | Ne yapar | Boyut / hız | Lisans ve uyarılar |
|---|---|---|---|
| **MediaPipe Face Landmarker + Image Segmenter** (selfie multiclass: saç, yüz derisi, beden, giysi, arka plan) | Stil aktarımı **değil**; yüz noktaları ve kesin maskeler. Bu sürümdeki ten/yüz/arka plan sezgilerinin yerini alır | Model ≈ 3–10 MB, tarayıcıda WASM/WebGL; tek fotoğraf için yeterince hızlı | Apache-2.0. iOS Safari'de çok sınıflı modelde GPU modunda kategori karışıklığı bildirilmiş; CPU modu önerilir |
| **White-box Cartoonization** (CVPR 2020) | Gerçek "çizgi film" stil dönüşümü | ≈ 1,5 MB (TF.js); GPU'suz tarayıcıda 5–10 sn | CC BY-NC-SA 4.0: yalnız ticari olmayan kullanım (kişisel hediye uygun olabilir) |
| **AnimeGANv2 / v3** | Fotoğraf → anime | 2,4–8,6 MB (ONNX) | v3 yalnız ticari olmayan kullanım; belirli stüdyoların film karelerinden eğitildiği için o stüdyoların üslubunu taklit eder (özgünlük kuralımızla çelişebilir) |
| Tarayıcıda difüzyon (SD 1.5 / Turbo + ControlNet) | En esnek yapay zekâ illüstrasyonu | ≈ 2 GB ağırlık; iPhone'da bellek yetersizliğiyle çökme riski | PWA için pratik değil |

- Çalıştırma ortamı: onnxruntime-web (MIT) WASM veya WebGPU. **iOS 26 Safari'de WebGPU
  varsayılan olarak açık**; daha eski iOS'ta yalnız WASM (yavaş).
- **Öneri (sonraki adım):** MediaPipe maskelerini mevcut klasik stilleştirmeye eklemek.
  Fotoğraf cihazdan çıkmaz, ücret yok, yüz/saç/giysi/arka plan ayrımı güvenilir hale gelir.
  Uygulamaya ≈ 5–10 MB model dosyası eklenir (çevrimdışı önbelleğe).

### 2b. Harici API (fotoğraf sunucuya yüklenir, ücretli)

| Servis | Yaklaşık fiyat (görsel başına) | Not |
|---|---|---|
| OpenAI görsel düzenleme (gpt-image ailesi) | 1024 px: ≈ 0,01 $ (düşük) · 0,04 $ (orta) · 0,17 $ (yüksek) + girdi görseli | gpt-image-1'in 23.10.2026'da kapatılacağı bildiriliyor; yeni modele geçilmeli |
| Google Gemini 2.5 Flash Image | ≈ 0,039 $ (toplu işte ≈ 0,02 $) | 15.03.2027'de emekliye ayrılacağı bildiriliyor |
| FLUX Kontext pro / Qwen düzenleme | ≈ 0,03–0,04 $ / düzenleme | Üçüncü taraf barındırma üzerinden |

- Artıları: gerçek illüstrasyon kalitesi, yüzü yeniden çizebilme, tarza sadakat.
- Eksileri: **kişisel fotoğraflar üçüncü taraf sunucuya gider** (gizlilik ilkemizle çelişir);
  API anahtarı herkese açık bir PWA'ya konamaz → anahtarı saklayan küçük bir ara sunucu
  (ör. erişim korumalı Cloudflare Worker) gerekir; görsel başına ücret; internet gerekir;
  hizmet koşulları ve fiyatlar sık değişir (yukarıdaki fiyatlar üçüncü taraf derlemelerinden,
  doğrulanmalı).
- Eklenecekse önerilen kurallar: her fotoğraf için açık onay, yalnız senin hesabınla, ara
  sunucu erişim korumalı, sonuç yalnız cihaza kaydedilir, sunucuda saklama kapalı.

### 2c. Kod gerektirmeyen ara yol (şimdi kullanılabilir)
Güvendiğin bir yapay zekâ aracıyla (ör. kendi bilgisayarında) illüstrasyonu üret, sonra
Atölye'de aç: "Doğrudan fotoğraf" + **Animasyon İllüstrasyonu** profili, zaten illüstrasyon
olan görselleri piksel boyamaya çevirmek için tasarlandı. Bu yolda fotoğrafı hangi servise
vereceğine sen karar verirsin; uygulama hiçbir yere yüklemez.

---

## Kaynaklar
- WebGPU, iOS 26 Safari: [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status), [iDownloadBlog](https://www.idownloadblog.com/?p=1042326)
- onnxruntime-web: [npm](https://npmjs.com/package/onnxruntime-web)
- AnimeGANv3: [GitHub](https://www.github.com/TachibanaYoshino/AnimeGANv3), AnimeGANv2 ONNX: [Hugging Face](https://huggingface.co/akhaliq/AnimeGANv2-ONNX/tree/refs%2Fpr%2F40)
- White-box Cartoonization: [cartoonizer-with-tfjs](https://github.com/pratapvardhan/cartoonizer-with-tfjs), [Gramener demo](https://gramener.com/cartoonizer/), [lisans kopyası](https://github.com/rrmina/White-box-Cartoonization)
- MediaPipe: [Face Landmarker (Web)](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker/web_js), [Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter/index), [iOS Safari GPU sorunu](https://github.com/google-ai-edge/mediapipe/issues/6142)
- Tarayıcıda difüzyon: [Web Stable Diffusion](https://websd.mlc.ai/), [Google on-device diffusion](https://research.google/blog/speed-is-all-you-need-on-device-acceleration-of-large-diffusion-models-via-gpu-aware-optimizations/)
- Fiyatlar: [OpenAI gpt-image-1](https://developers.openai.com/api/docs/models/gpt-image-1.md), [pricepertoken](https://pricepertoken.com/gpt-image-pricing), [invideo fiyat derlemesi](https://invideo.io/blog/ai-image-model-pricing/), [Gemini 2.5 Flash Image](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/2-5-flash-image), [Nano Banana fiyatları](https://www.myarchitectai.com/blog/nano-banana-api-pricing)

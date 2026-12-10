# Renkli Anlar tasarım sistemi (v0.8.0, v0.8.2 güncellemeleriyle)

Bütün ekranlar tek bir sistemden beslenir: `src/ui/styles.css` (token'lar ve bileşen stilleri),
`src/ui/kit.tsx` (ortak React bileşenleri), `src/ui/components/Icon.tsx` (ikon ailesi) ve
`src/ui/art.ts` (özgün piksel sanatı). Paftalar: `docs/tasarim/`.

## Kimlik
Huzur, romantizm, sıcaklık, merak, samimiyet. Yetişkin bir kullanıcıya yakışan zarif, sevimli ve modern
bir görünüm; çocuksu, aşırı renkli ya da oyuncak görünümlü değil. Reklam, abonelik, jeton, rekabet ve
zorunlu görev yok.

## Renkler
| Token | Açık | Koyu | Kullanım |
|---|---|---|---|
| `--bg` | `#FDF6F9` | `#19141E` | Ana zemin |
| `--surface` | `#FFFFFF` | `#241E2B` | Kartlar |
| `--surface-2` | `#FFF9F2` (krem) | `#2B2433` | Önizleme ve alan zemini |
| `--blush` | `#F9E8F0` (pudra) | `#3A2A37` | Romantik vurgu zeminleri |
| `--accent-soft` | `#EDDAF3` (açık lila) | `#3A2F45` | Seçili öğe zemini |
| `--lilac` / `--lilac-2` | `#DBC4EB` / `#BFA8D6` | `#4A3C58` / `#6B5880` | Süs, sınırlar |
| `--accent-ref` | `#9E80B4` | `#B394CF` | İlerleme çubukları, süs |
| `--accent` | `#866A9D` | `#C3A6DD` | Birincil düğme dolgusu |
| `--accent-ink` | `#765A8D` | `#D3BCE8` | Vurgulu metin ve ikon |
| `--peach` | `#F8D9A6` | `#5A4630` | Seri simgesi |
| `--mint` | `#C9E8CF` | `#2E4535` | Tamamlandı işaretleri |
| `--ink` / `--ink-2` / `--ink-3` | `#382A3D` / `#6B5B70` / `#8F8194` | `#F3EBF5` / `#C4B6C9` / `#9A8CA0` | Metin |

**Erişilebilirlik ayarı:** referans vurgu `#9E80B4` beyaz yazıyla 3.5:1 kontrast verir (küçük metinde
yetersiz). Düğme dolgusu bir ton koyulaştırıldı (`#866A9D`, beyazla 4.6:1); vurgulu metin `#765A8D`
(zeminde 5.4:1). Referans renk ilerleme çubuğu ve süslerde aynen kullanılır.

**Koyu tema** açığın tersi değil: gece moru zemin, zeminden açık kartlar, gölge yerine ince çizgi,
açık lila vurgu ve koyu yazılı düğmeler. **Boyama tuvalindeki eser renkleri** temadan etkilenmez;
yalnız tuvalin çevresi değişir.

## Tipografi
Uygulamayla gömülü iki yazı tipi (dış sunucu yok, Türkçe karakterli alt kümeler):
- **Nunito** (yuvarlak, okunaklı): arayüz metni, düğmeler, bölüm başlıkları (800).
- **Fraunces**: yalnız ekran başlıkları, karşılama, mektup ve eser adı gibi duygusal anlar.

Ölçek: 12 · 14 · 16 · 18 · 22 · 28 px. Ekran başlığı 22–28 px; açıklamalar 14 px'in altına inmez
(yalnız ikincil bilgi 12 px).

## Boşluk, köşe, gölge
4 · 8 · 12 · 16 · 20 · 24 · 32 px boşluk; köşeler 8 · 12 · 16 · 22 · 28 px. Kartlar kalın çerçevesiz;
iki kademe hafif gölge (koyu temada ince çizgi). Aşırı gradyan ve cam efekti yok (yalnız dünya
kapaklarında yumuşak iki renkli zemin).

## Bileşenler (`kit.tsx` + CSS)
- **Düğmeler:** birincil (`.btn.primary`), ikincil (`.btn.soft`), hayalet, tehlike; ikon düğmesi
  (`.icon-btn`). En küçük dokunma hedefi 44×44 px.
- **Üst başlık** (`TopBar`, büyük başlık seçeneği) · **Bölüm başlığı** (`SectionHead`, "Tümü ›" bağlantısı).
- **Eser kartı** (`TemplateCard`): büyük kare önizleme, altında yalnız ad; devam edende ince ilerleme
  çizgisi, bitende küçük nane onay, favoride kalp. Teknik bilgi yok.
- **Koleksiyon kartı** (`.pcol`), **kaldığın yerden** (`.continue-card`), **günün boyaması**
  (`.daily-card`), **dünya kartı** (`.world`, piksel kapaklı), **kutlama kartı** (`.gift-card`).
- **İlerleme çubuğu** (`Bar`) · **Rozet ve madalya** (`BadgeMedal`, `Medal`).
- **Seçimler:** segment (`Segmented`), çip (`Chips`, yatay kayar), arama çubuğu.
- **Açılır alt panel** (`Sheet`): telefonda alttan, tablette ortada; filtreler, ⋯ menüsü, sıralama.
- **Onay penceresi** (`Dialog`), **boş durum** (`Empty`, piksel görselli), **liste grubu**
  (`Group`/`Row`, iOS ayarları düzeni), **bildirim** (`.toast-top`, `.cheer`), **yüklenme** (`Loading`).
- **Alt sekme çubuğu** (`.tabbar`): Ana Sayfa · Keşfet · Atölye · Albümüm; tablette yüzen kapsül.

## İkonlar
24×24 ızgara, 1.75 çizgi, yuvarlak uçlar, tek dosya: ana sayfa, keşfet (pusula), atölye (asa), albüm,
takvim, kalp, mektup, mühür, hediye, ayarlar, başarımlar (kupa), güneş (seri), boyama araçları (fırça,
kalem, dokun, el, geri al, sığdır, odak, ampul), arama, filtre, karıştır, kırp, döndür, paylaş vb.
Emoji temel ikon olarak kullanılmaz.

## Piksel sanatı (`art.ts`)
Özgün, kodda tanımlı ve çalışma anında çizilen görseller: logo kalbi, Renkli Dünya balonu, Siyah Beyaz
Dünya hilali (mürekkep tonları), Mini Dünya kedisi, Bize Özel mühürlü zarfı, fotoğraf çerçevesi,
albüm çerçevesi ve 12 ay motifi (kar tanesi, kalp, filiz, şemsiye, papatya, güneş, yelkenli, yıldız,
yaprak, mantar, fincan, çam). Uygulama ikonu ve açılış ekranı aynı piksel kalple.

## Hareket
Kısa ve amaçlı: ekran girişi (0.32 sn), düğme basma (ölçek 0.97), kart açılışı, alt panel, zarf
açılışı, rozet ve kutlama. Sürekli animasyon yok. "Hareketi Azalt" açıkken süreler **ve gecikmeler**
sıfırlanır; zarf ve kalpler hiç gösterilmez.

## Önizleme kuralları
Bkz. `src/core/preview.ts` ve KARARLAR K-35: tamamlanan → gerçek sonuç; devam eden → soluk taban +
boyananlar; başlanmamış → gri (renkli, mini, takvim) ya da çizgi (siyah-beyaz koleksiyon); gizemli →
mühürlü kart.

## v0.8.1 güncellemeleri (Aşama 1)
- **Boyama araç satırı:** yöntem düğmeleri ikon + kısa metin (360 px ve üstü; daha darda yalnız ikon);
  etkin yöntem dolu vurgu rengi ve beyaz yazı. Araçlar zeminsiz ikincil düğmeler; palet ile aralarında
  ince ayırıcı. Renk daireleri 52 px (büyük palette 62 px), seçili renkte vurgu halkası ve kalan sayı.
- **Görünüm denetimleri:** yakınlaştır/uzaklaştır tek kapsülde, sığdır ayrı; tuvalin sağ alt köşesinde.
- **Soluklaştırma** (`--dim`): açık temada %42, koyu temada daha açık bir gri %46 (önce %62 / %72). Tuval kâğıdı her iki temada açık olduğundan, koyu temada da soluk hücrelerdeki numaralar okunur.
- **Keşfet:** arama + tek çip satırı + filtre düğmesi (etkin filtre sayısı rozetli); etkin filtreler
  kaldırılabilir çip (`.chip.active-filter`).
- **Atölye alt çubuğu:** düz zemin ve üst gölge; içerik altta 112 px + güvenli alan boşluk bırakır;
  metin alanı odaktayken gizlenir.
- **Metin kesilmesi:** eser ve dünya adları iki satıra kadar sarılır.
- **Bildirim** (`.toast-top`): güncelleme/çevrimdışı bildirimi ortak bileşene taşındı; boyamada üst
  çubuğun altında.


## v0.8.2 güncellemeleri (Aşama 2)
**Anlamsal renk belirteçleri.** Bileşenler sabit renk yerine anlamsal belirteç kullanır; her biri açık
ve koyu temada ayrı tanımlıdır (koyu tema tersine çevrilmiş değil, ayrı seçilmiştir):
`--shadow-rgb`, `--accent-glow(-strong)`, `--on-strong`, `--knob`, `--scrim(-soft/-strong)`,
`--cover-{color,mono,mini,ours}-a/b` (dünya kapakları), `--hero-a/b/c/ink`, `--mono-paper/ink/line`
(sembol kâğıdı, temadan bağımsız), `--month-ink(-2)/track/veil` (ay başlığı; koyuda pastel degradenin
üstüne `--month-veil` örtüsü), `--medal-*`, `--letter-paper/ink(-2)/flap(-read)`, `--wax-read`,
`--paper-btn(-ink)`, `--env-flap-a/b`, `--heart-1..3`, `--glow-1/2`, `--preview-dim` (koyuda gri/çizgi
önizlemelere `brightness(0.8)`). Bilinçli sabitler (15): kırpma dikdörtgeni, maske `#000`, iç gölgeler.
Açık temada ikincil metin `--ink-3` `#75677A` (5,0:1; önce `#8F8194`).

**Yazı ölçeği.** 11,2 (`--fs-2xs`, yalnız küçük etiketler: grafik ekseni, gün numarası, rozet altı) ·
12 · 14 · 16 · 18 · 22 · 28 · 36 px (`--fs-3xl`: "Bu hafta" değeri, geniş ekran karşılama). px
değerler bilinçli: form alanları 16 px (iOS yakınlaştırmasın), süs glifleri.

**Hareket.** `--dur-1` 120 ms (basma, renk), `--dur-2` 200 ms (ekran geçişi, pencere/panel zemini),
`--dur-3` 320 ms (pencere, panel, tamamlanma); `--ease-out` varsayılan, `--ease-spring` yalnız eserin
pencereye yerleşmesinde. Ekran geçişi: ileri sağdan 14 px, geri soldan, sekme yalnız saydamlık.
Basma: kart ve düğme `scale(0.97)`, simge düğmesi `scale(0.92)`. Yalnız `transform`/`opacity`
(çubuklar `clip-path`). Alt panel telefonda aşağı sürükleyerek kapanır (K-48).

**Tablet.** Ölçek 768 / 900 / 1200. Telefonda sarmalayıcılar `display: contents` (telefon düzeni
değişmez). ≥ 900: ana sayfa iki sütun (`.home-main` / `.home-side`), Keşfet arama 320 px + filtre
satırı, Atölye sonuç iki sütun, zorluk iki sütun, boyamada yan panel 216 px. Kart ızgarası
`auto-fill, minmax(180px, 1fr)` (sık ızgara 140 px). Otomatik palet: K-45.

**Grafikler (Yolculuğum).** Tek seri, tek ton: çubuklar `--accent-ref` (seçili tam, diğerleri %70),
yoğunluk takvimi `--accent`'in 4 karışımı (açıkta %20/42/65/100, koyuda %22/45/80/100; gün numarası her
tonda ≥ 4,5:1). Kayıtsız gün: çubuksuz taban çizgisi / boş çerçeve. Değer etiketi yalnız seçili
çubukta; ayrıntı alt satırda (`.chart-cap`, canlı bölge). Açıklama kutusu yok (tek seri).

**Erişilebilirlik kalıpları.** `useFocusTrap(ref)` (kit): pencere, alt panel, mektup, görüntüleyici.
Seçili bölüm düğmesi: beyaz kapsül + 1,5 px `--accent` halkası. Palet numarası: kontrastı yüksek mürekkep,
yetmezse `.halo`. `Bar` her zaman adlı (`label`). Metin %130'da satır kırma: `.progress-strip` ve
`.segmented.block` yalnız sığmayınca kırılır; dünya adları 3 satıra kadar.

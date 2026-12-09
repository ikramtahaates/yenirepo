# Mimari

## Teknoloji yığını

| Katman | Seçim | Neden |
|---|---|---|
| Arayüz | React 19 + TypeScript | Ekranlar/durum için olgun; motor React'tan bağımsız |
| Derleme | Vite 8 | Hızlı, statik çıktı, PWA eklentisi |
| PWA | vite-plugin-pwa (Workbox, generateSW, `prompt`) | Manifest + tam önbellek + onaylı güncelleme |
| Çizim | HTML5 Canvas 2D | Binlerce DOM öğesi yerine tek tuval; WebGL'e şimdilik gerek yok (ölçüm: kare < 1,5 ms) |
| Kayıt | IndexedDB (`idb`, ~1 KB) | Büyük ikili ilerleme verisi, localStorage sınırı yok |
| Stil | Düz CSS + CSS değişkenleri | Tailwind'e gerek görülmedi: tema değişkenleri tek dosyada, sıfır çalışma zamanı |
| Yazı tipi | Fraunces + Nunito (gömülü, OFL) | Çevrimdışı, dış istek yok (gizlilik) |
| Test | Vitest + fake-indexeddb, Playwright (emülasyon) | |

Bilinçli olarak **eklenmeyenler:** Web Worker (dönüştürme 1024 px'e küçültülmüş görselde < 100 ms),
OffscreenCanvas, WebAssembly, PixiJS. Gerekirse eklenecek yerler aşağıda işaretli.

## Klasör yapısı

```
src/
  core/            Veri modeli (types.ts) ve kodlama (RLE, bit dizisi, zorluk)
  engine/          ORTAK MOTOR — React'tan bağımsız
    Viewport.ts      yakınlaştırma/kaydırma matematiği
    Board.ts         oyun durumu: maskeler, otomatik tamamlama, darbe bazlı geri alma, ipucu
    coverage.ts      32×32 bit doluluk maskeleri, kapsül döşeme, popcount
    device.ts        cihaza göre başlangıç yöntemi (telefon: dokun, tablet: boya)
    Renderer.ts      canvas çizimi (önbellek katmanı, vurgu maskesi, numara katmanı)
    InputController  Pointer Events: dokunma/kalem/fare, kıstırma, avuç içi reddi
    painters.ts      MODA ÖZGÜ hücre çizimi (ColorPainter, MonoPainter) ← yeni tür = yeni painter
    PaintSession.ts  hepsini bağlar + kayıt + kalem tanıma
    export.ts        PNG ve kolaj
    feedback.ts      Web Audio sesleri, titreşim
  modes/mono/      Sembol sistemleri + kalibrasyon, el çizimi tanıyıcı
  imaging/         GÖRÜNTÜ İŞLEME (saf TS; tarayıcıda ve Node'da çalışır)
    color.ts         sRGB/Lab, CIEDE2000
    image.ts         kırpma, doğrusal ışıkta alan ortalamalı küçültme
    quantize.ts      K-Means++, Median Cut, renk birleştirme
    cleanup.ts       bölge etiketleme, küçük bölge temizliği
    colorPipeline.ts renkli şablon hattı
    monoPipeline.ts  monokrom hattı (CLAHE, eşleme, dither)
    preview.ts       canvas'sız önizleme (betikler/testler)
  storage/         IndexedDB (db.ts), kişisel paketler (pack.ts, AES-GCM)
  content/         koleksiyonlar, kayıt defteri, generated/templates.json
  config/          personal.ts — kişiselleştirme
  ui/              React ekranları ve bileşenleri, styles.css
content-src/       yerleşik özgün çizimlerin SVG kaynakları + katalog
scripts/           içerik üretimi, simgeler, e2e, algoritma karşılaştırma
tests/             birim testleri
docs/              belgeler, önizlemeler, ekran görüntüleri
```

## Veri modeli (özet)

```ts
Template { id, kind: 'color'|'monochrome', geometry: 'square'|..., width, height,
           cells: base64(RLE(palet indeksi | 255=numarasız)), palette,
           title, mysteryTitle?, collection, revealMessage?, unlockDate?, hidden?, twinId? }
ColorTemplate.palette = [{ hex }]
MonoTemplate.palette  = [{ symbol, ink }], symbolSet
Template.miniCategory?, calendarDay?   // v0.7.0 / v0.6.1
kv: pcollections, letters, specialDays, surpriseLog   // v0.7.0
Progress { templateId, kind, painted: base64(bit dizisi), ink?, seconds, mystery, completedAt? }
```

İki modun ilerlemesi, favorisi ve galerisi doğal olarak bağımsızdır: aynı kaynaktan üretilmiş ikizler
farklı `id` taşır (`c-…`, `m-…`) ve yalnızca `twinId` ile birbirini gösterir.

## Çizim motoru

- **Önbellek katmanı:** tüm resim hücre başına R piksel (renkli: 1, monokrom: 8–24) ekran dışı
  bir canvas'ta. Boyanan hücre yalnızca kendi kutusunu yeniden çizer. Her kare tek `drawImage`.
- **Yakın plan:** ölçek R×1,25'i geçince görünen hücreler vektörel çizilir (keskin semboller).
- **Vurgu:** hücre başına 1 piksellik maske, tema rengine boyanıp ölçeklenir.
- **Numaralar:** rakam atlası → ekran boyutlu katman; hareket sırasında eski katman dönüştürülür,
  hareket bitince (~140 ms) keskin hâli üretilir; boyanan hücre katmandan silinir.
  Ölçüm (56×56, yazılımsal Chromium): 28 ms → 0,4 ms/kare.
- Çizim yalnızca değişiklik olduğunda `requestAnimationFrame` ile yapılır (pil dostu).

## Akıllı Manuel Boyama Motoru (v0.2.0)

```
Pointer Events ──► InputController ──► darbe akışı (start / move[coalesced] / end / revert)
                                          │  ekran → hücre uzayı (Viewport)
                    ┌─────────────────────┴───────────────────────┐
              renkli, 'brush'                               monokrom, 'brush'
   Board.stampSegment(A→B kapsül, seçili numara)      inkSegment: Liang–Barsky ile uygun
     • yalnızca uygun hücreler (sınır koruması)        hücrelere kırp → Board.pending
     • 32×32 bit maske, benzersiz alan sayımı          600 ms bekleme / başka hücreye geçiş
     • eşiği geçenler: en dolu önce, tamamla           → matchSymbol (isabet + kapsama)
                    └─────────────────────┬───────────────────────┘
                     Board olayları → Renderer.updateCells (yalnızca etkilenen hücreler)
                     önbellek katmanı · kısmi boya karoları · gri örtü · numara katmanı
```

Geri alma kaydı = darbenin dokunduğu her hücrenin darbe öncesi anlık görüntüsü (tamamlandı mı,
maske, bekleyen çizim, el mürekkebi). Bu yüzden otomatik tamamlamalar da dahil her şey tek adımda geri döner.

## Koleksiyon ve tembel yükleme (v0.4.0)

```
content-src/koleksiyon/secim.txt        kategori|tür|kaynak|seviye|başlık|gizemli başlık|not
content-src/koleksiyon/kaynaklar.json   lisans + kaynak adresi
content-src/koleksiyon/kaynak/*.jpg     CC0 kaynak görseller
        │  npx tsx scripts/build-collection.ts   (Doğal Piksel: convertNatural, değişmeden)
        ▼
src/content/generated/catalog.json      üst bilgi (cells: '', lazy: true) → pakette
public/koleksiyon/<id>.json             { cells } → yalnız açılınca, service worker önbelleğinde
docs/KATALOG-v040.md + docs/katalog/    inceleme kataloğu (önizlemeler yalnız belgede)
```

`registry.ensureTemplate(t)` hücreleri yükler (eşzamanlı istekler birleşir, LRU 24). `Paint`,
`Thumb`, `Gallery` bunu kullanır. Kategoriler `content/categories.ts`; eski koleksiyon kimlikleri
kategorilere eşlenir. Filtre yardımcıları `content/pick.ts` (durum, rastgele gizem).

## Doğal Piksel motoru (v0.3.2)

- `src/imaging/natural.ts` — ImageMagick 6.9.12 algoritmalarının TypeScript karşılığı:
  `boxResizeSrgb` (resize.c, Box, iki geçiş, 16 bit ara sonuç), `srgb8ToLabQ` / `labQToSrgb8`
  (colorspace.c, gem-private.h), `quantizeLabIM` (quantize.c: sınıflandırma, budama, renk haritası,
  en yakın renk ataması).
- `src/imaging/naturalPipeline.ts` — `convertNatural(kind, img, opts)` (renkli + monokrom şablon),
  `lightSingletonCleanup`, `naturalColorsFor`, `looksLikeIllustration`.
- `worker.ts` `opts.natural` ile çalıştırır. Atölye motor seçimi: `natural` | `photo` (Klasik) |
  `illustration` (Sanatsal; hazır illüstrasyonda `natural`'a düşer).
- Doğrulama: `tests/v032.test.ts` (altın dosyalar), `scripts/natural-report.ts` (ImageMagick ile
  canlı karşılaştırma; `convert` gerekir).

## İllüstrasyon dönüşümü (v0.3.1)

- `src/imaging/illustrate.ts` — 1. aşama (klasik): `illustrate(img, crop, cw, ch, { style, colors })`
  → `{ image, F, info, bgMask }`. Tarzlar `STYLES`, ön ayarlar `ILLUSTRATION_PRESETS`,
  önerilen renkler `illustrationColorsFor`. İçeride: `bilateralLab`, `coarseFace`, `faceToon`,
  `felzenszwalb`, bölge grafı (`buildRegions`, `saliency`, `mergeRegions`), `kuwahara`
  (yalnız karşılaştırma için).
- `src/imaging/illustrationPipeline.ts` — iki aşamayı birleştirir: `convertIllustrated(kind, img, opts)`;
  1. aşama sonucu önbelleğe alınır ("İkisi" seçilince renkli ve monokrom aynı illüstrasyonu kullanır).
- `downscale.ts` yeni `'flat'` yöntemi; `worker.ts` `opts.illustration` ile iki aşamalı işi çalıştırır
  ve illüstrasyon görüntüsünü de döndürür.
- Veri: `Template.source` (`'photo' | 'illustration'`), `Template.style`.
- Rapor: `scripts/illustration-report.ts`.

## HD dönüştürme ve bölümlü boyama (v0.3.0)

**Görüntü işleme (`src/imaging/`)**
- `worker.ts` / `workerClient.ts` — dönüştürme Web Worker'da; ilerleme mesajları, iptal = `terminate()`.
- `oklab.ts`, `prefilter.ts` (bilateral), `downscale.ts` (alan / ayrıntı / mod), `profiles.ts`
  (6 profil × renk + mono parametreleri, seviyeler, sınırlar 400 / 96).
- `colorPipeline.ts` v2: süzgeç → ayrıntı korumalı küçültme → ton ayarı → ten/yüz/koruma maskesi →
  ten ve diğer hücreler için ayrı K-Means++ → ΔE2000 birleştirme → atama → korumalı temizlik.
- `monoPipeline.ts` v2: parlaklık → CLAHE → diz/gamma → ekranda ölçülmüş sembol tonlarına eşleme →
  gürültü ve dalgalanma temizliği.
- `colorPipelineV1.ts`, `monoPipelineV1.ts` — yalnızca yerleşik içerik üretimi için dondurulmuş v0.2.1.
- `metrics.ts` — ΔE, SSIM, kenar korelasyonu (kalite raporu ve testler).

**Motor (`src/engine/`)**
- `Board` — bölümler: `enableSections`, `sectionOf`, `sectionDone`, `remainingIn`, `usedInView`;
  boyanabilirlik etkin bölümle sınırlanır; `onSectionDone` olayı; `sealUndo`; maske paketi.
- `Viewport` — sınırlar (`setBounds`) ve `fitTarget` ile kamera bölüme kilitlenir.
- `Renderer` — bölüm katmanları (gizem örtüsü, numara rozetleri, parıltı), Promise tabanlı kamera
  animasyonu, mono LOD karoları, renkli kısmi boya için iki katmanlı sınırlı önbellek.
- `PaintSession` — evreler `intro → play → transition → … → final`; geçişte önce kayıt
  (`flush`), sonra animasyon; giriş denetleyicisi geçişte kilitlidir (`locked()`).
- `export.ts` — `safeCellPx` ile iOS tuval sınırı.

**Veri:** `Template.playMode` (`sections` | `whole`), `Template.profile`; `Progress.maskPack`
(kısmi hücre maskeleri, sıkıştırılmış) ve `Progress.sections` (etkin bölüm + bitenler). Eski
`masks` alanı okunmaya devam eder.

## Mini Dünya ve Bize Özel (v0.7.0)

- **İçerik:** `content-src/mini/*.txt` → `scripts/build-mini.ts` (+ `scripts/lib/sprites.ts`) →
  `src/content/generated/mini.json`. `registry.ts`: `MINI_TEMPLATES`, `MINI_CATEGORIES`;
  `allTemplates()` = koleksiyon + takvim + mini + kişisel.
- **Mantık (saf, test edilebilir):** `src/core/personal.ts` — koleksiyon ilerlemesi, sırayla açılma
  (`itemUnlocked`), mektup koşulları (`letterReady`, `letterHint`), özel gün hesapları
  (`dueDays`, `upcomingDays`, `nextOccurrence`, artık yıl), birleştirme (`mergeById`, `mergeLog`).
- **Depolama:** `src/storage/db.ts` — `getPersonalData`, `savePersonalCollection`/`delete…`,
  `saveLetter`/`delete…`, `saveSpecialDay`/`delete…`, `markOpened`, `importGift`; yedek/geri yükleme
  ve tam sıfırlama yeni anahtarları kapsar. `src/storage/pack.ts` biçim 2 doğrulaması.
- **Arayüz:** `screens/Mini.tsx` (`#/mini`), `screens/Surprises.tsx` (Bize Özel, `#/surprizler`,
  `#/mektup/<id>`), `screens/PersonalCollection.tsx` (`#/koleksiyon/<id>`), `screens/Prepare.tsx`
  (`#/hazirla`), `components/LetterView.tsx`. Mağaza (`store.tsx`): `pdata`, `refreshPersonal`,
  `mysteryIds`. `Thumb`/`TemplateCard`: gri önizleme, gizem ve sıra kilidi.

## Arayüz mimarisi (v0.8.0)

- **İskelet** `src/ui/App.tsx`: `Shell` (rota → ekran, alt sekme çubuğu, odak modu), ekran parçaları
  (`part`/`screen`: ilk ihtiyaçta yükle, yüklüyse askıya almadan çiz).
- **Tasarım sistemi** `src/ui/styles.css` (token'lar → bileşenler → ekranlar), `src/ui/kit.tsx`
  (TopBar, SectionHead, Bar, Sheet, Dialog, Empty, Loading, Group/Row, Segmented, Chips, useSticky),
  `src/ui/components/Icon.tsx`, `src/ui/art.ts` (piksel sanatı), `src/ui/focus.ts` (sekme gizleme).
- **Önizleme** `src/core/preview.ts` (kurallar, saf), `src/content/surprise.ts`,
  `src/ui/components/Thumb.tsx` (atlas, bellek önbelleği, yakınlaşınca üretim),
  `src/content/generated/previews.json` + `public/onizleme/koleksiyon.png`.
- **Ekranlar:** Home, Library (Keşfet + Renkli/Siyah Beyaz/Mini dünyaları), Paint, Workshop (5 adım),
  Calendar, Surprises (Bize Özel), Prepare, PersonalCollection, Gallery (Albümüm), Journey, Settings.
- **Önizleme ortamı:** `src/ui/sample.ts` — yayın adresi dışında Ayarlar'da "Örnek verilerle dene".

## Yeni bir oyun türü eklemek

1. `core/types.ts` → `GameKind`/`Geometry`'ye ekle.
2. `engine/painters.ts` → yeni `CellPainter`.
3. Kare dışı geometri için `Viewport.cellIndexAt` ve `Renderer.drawGrid` geometriye göre soyutlanır
   (şu an yalnızca kare; hex/üçgen için `GeometryAdapter` arayüzü önerilir).
4. `imaging/` → yeni dönüştürme hattı, Atölye'ye seçenek.

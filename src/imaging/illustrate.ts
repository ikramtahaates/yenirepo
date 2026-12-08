/**
 * Akıllı illüstrasyon dönüşümü — 1. aşama (v0.3.1).
 *
 * Fotoğrafı, piksel boyamaya uygun sade bir illüstrasyona çevirir. Ardından
 * illüstrasyon mevcut piksel boyama motoruyla (colorPipeline / monoPipeline)
 * hücrelere dönüştürülür (illustrationPipeline.ts).
 *
 * Bu modül TAMAMEN KLASİK görüntü işlemedir; öğrenilmiş bir model (yapay zekâ)
 * kullanmaz, internete bağlanmaz. Adımlar:
 *
 *  1. Çalışma çözünürlüğü: hücre başına F×F piksel (F = 3..8, ≈ 200 bin piksel).
 *     Tüm eşikler HÜCRE birimiyle tanımlanır, böylece 60×80 ile 150×200 aynı
 *     "görünür" sadeleşmeyi verir.
 *  2. Gürültü azaltma: Oklab'da kenar koruyan (bilateral) süzgeç, 1–3 tur.
 *  3. Yüz / ten / yüz hattı haritaları: ten rengi (Oklab), en büyük merkezî ten
 *     bölgesi (yüz tahmini), yüz içinde yerel olarak koyu ince yapılar (göz, kaş,
 *     burun deliği, ağız çizgisi, gözlük çerçevesi) ve dudak (kırmızı ton).
 *  4. Graf tabanlı bölütleme (Felzenszwalb–Huttenlocher 2004): komşu pikseller
 *     benzerse aynı bölgeye katılır; eşik yüzde daha düşük (ayrıntı kalır), yüz
 *     hatlarında çok düşük, arka planda yüksek (sadeleşir). Açıklık farkı (ΔL) renk
 *     farkından az ağırlıklıdır: düzensiz gölgeler ve ışık lekeleri bölgeyi bölmez.
 *  5. Konu / arka plan ayrımı: yüzden türetilen kişi kutusu + kenar önsel
 *     (boundary prior) jeodezik belirginlik. Alt kenar konu sayılabilir (portre).
 *  6. Bölge birleştirme (bölge komşuluk grafı): benzer komşular ve çok küçük
 *     bölgeler birleşir; yüz hatları korunur.
 *  7. Düz renk + stil tonlaması: her bölge tek renk; tarz (anime / minimal /
 *     pastel / retro / siyah-beyaz) açıklık, doygunluk, arka plan sadeleştirme
 *     ve ten koruma kurallarını belirler.
 *  8. Hücre gölgelendirme (cel shading): büyük bölgelerde düşük frekanslı ışık
 *     haritasından 1–3 temiz ton (düzensiz gölge yerine düzgün gölge alanı).
 *  9. Renk uyumu: tüm bölge/gölge renkleri hedef renk sayısına (Oklab K-Means++)
 *     ortak bir palette toplanır; aynı palet tüm resimde kullanılır.
 * 10. Çizgiler: tarza göre kontur, siluet, yalnız yüz hatları veya yumuşak
 *     çizgi; kalınlık hücre biriminde (çizgiler hücreye dönüşünce kaybolmaz).
 */
import { resizeArea, type CropRect, type RgbaImage } from './image';
import { srgbToLinear } from './color';
import { isSkinOklab, linToOklab, oklabToSrgb, type Oklab } from './oklab';
import { faceRegion, kmeansOk, type ProgressFn } from './colorPipeline';

export type StyleId = 'anime' | 'minimal' | 'pastel' | 'retro' | 'siyahbeyaz';

export interface IllustrationStyle {
  id: StyleId;
  name: string;
  description: string;
  /** Bilateral tur sayısı (0..3). */
  smooth: number;
  /** Bölütleme ölçeği (hücre alanı biriminde; büyük → daha az, daha büyük bölge). */
  segK: number;
  /** Yüz içinde ölçek çarpanı (<1 → yüzde daha fazla ayrıntı). */
  faceK: number;
  /** Arka planda ölçek çarpanı (>1 → arka plan sadeleşir). */
  bgK: number;
  /** Bölge benzerliğinde açıklık farkının ağırlığı (<1 → gölge/ışık lekelerine toleranslı). */
  wL: number;
  /** Bölge birleştirme eşikleri (Oklab ×100): konu, yüz, arka plan. */
  merge: number;
  mergeFace: number;
  mergeBg: number;
  /** En küçük bölge (hücre²): konu ve arka plan. */
  minCells: number;
  bgMinCells: number;
  /** Gölgelendirme ton sayısı: 1 düz, 2 ışık+gölge, 3 + parlama. */
  shade: 1 | 2 | 3;
  shadeT: number;
  shadeDL: number;
  /** Gölgeleri soğuk tona kaydırma (Oklab b ekseninde). */
  coolShadow: number;
  /** Konu doygunluk çarpanı ve açıklık ayarları. */
  chroma: number;
  contrast: number;
  /** Açık tonlara sıkıştırma (pastel): L' = lift + (1-lift)·L. */
  lift: number;
  /** Arka plan: doygunluk çarpanı, açığa yaklaştırma (0..1), düz renk sayısı (0 = serbest). */
  bgChroma: number;
  bgLight: number;
  bgFlat: number;
  line: 'none' | 'soft' | 'features' | 'contour' | 'silhouette';
  /** Kontur için en az renk farkı (Oklab ×100). */
  lineT: number;
  /** Çizgi kalınlığı (hücre). */
  lineW: number;
  /** Çizgi açıklığı (Oklab L). */
  lineL: number;
  /** Yüz hatlarını (göz, kaş…) koyulaştırma 0..1. */
  featureDarken: number;
  /** Siyah-beyaz illüstrasyon: gri ton sayısı (0 = renkli). */
  gray: number;
  /** Aşama 2 (hücreler): küçük bölge temizliği eşiği (hücre). */
  cellMinRegion: number;
}

const S = (p: Partial<IllustrationStyle> & Pick<IllustrationStyle, 'id' | 'name' | 'description'>): IllustrationStyle => ({
  smooth: 2, segK: 3, faceK: 0.45, bgK: 2.5, wL: 0.6, merge: 7, mergeFace: 5, mergeBg: 12, minCells: 2, bgMinCells: 6,
  shade: 2, shadeT: 0.035, shadeDL: 0.09, coolShadow: 0.012, chroma: 1.08, contrast: 0.06, lift: 0,
  bgChroma: 0.75, bgLight: 0.2, bgFlat: 0, line: 'contour', lineT: 14, lineW: 0.8, lineL: 0.27, featureDarken: 0.5,
  gray: 0, cellMinRegion: 3, ...p,
});

export const STYLES: Record<StyleId, IllustrationStyle> = {
  anime: S({
    id: 'anime', name: 'Animasyon İllüstrasyonu',
    description: 'Düz renk alanları, iki tonlu temiz gölge, koyu konturlar, belirgin göz ve kaş.',
  }),
  minimal: S({
    id: 'minimal', name: 'Minimalist Portre',
    description: 'Az ve geniş renk alanı, tek renkli sade arka plan, yalnız yüz hatları çizgili.',
    segK: 5, faceK: 0.5, bgK: 6, wL: 0.45, merge: 10, mergeFace: 6.5, mergeBg: 40, minCells: 3, bgMinCells: 40,
    shade: 2, shadeT: 0.05, shadeDL: 0.07, coolShadow: 0.006, chroma: 0.9, contrast: 0.02,
    bgChroma: 0.45, bgLight: 0.45, bgFlat: 1, line: 'features', lineL: 0.3, featureDarken: 0.6, cellMinRegion: 4,
  }),
  pastel: S({
    id: 'pastel', name: 'Pastel İllüstrasyon',
    description: 'Açık ve yumuşak tonlar, düşük doygunluk, ince yumuşak çizgiler, hafif gölge.',
    segK: 3.5, bgK: 3, wL: 0.5, merge: 8, mergeBg: 16, shade: 2, shadeT: 0.045, shadeDL: 0.06, coolShadow: 0.008,
    chroma: 0.62, contrast: -0.1, lift: 0.3, bgChroma: 0.5, bgLight: 0.35, line: 'soft', lineT: 12, lineW: 0.7,
    lineL: 0.55, featureDarken: 0.35, cellMinRegion: 3,
  }),
  retro: S({
    id: 'retro', name: 'Retro Piksel Sanatı',
    description: 'Sınırlı palet, üç tonlu basamaklı gölge (soğuk gölge, sıcak ışık), siluet çizgisi.',
    segK: 3, bgK: 3, wL: 0.55, merge: 8, mergeBg: 14, shade: 3, shadeT: 0.03, shadeDL: 0.11, coolShadow: 0.025,
    chroma: 1.18, contrast: 0.12, bgChroma: 0.8, bgLight: 0.1, line: 'silhouette', lineT: 16, lineW: 1, lineL: 0.2,
    featureDarken: 0.7, cellMinRegion: 2,
  }),
  siyahbeyaz: S({
    id: 'siyahbeyaz', name: 'Siyah Beyaz İllüstrasyon',
    description: 'Mürekkep çizimi gibi: sınırlı gri tonlar, koyu konturlar, sade açık arka plan.',
    segK: 3.5, bgK: 3.5, wL: 1, merge: 7, mergeBg: 16, shade: 3, shadeT: 0.035, shadeDL: 0.1, coolShadow: 0,
    chroma: 0, contrast: 0.1, bgChroma: 0, bgLight: 0.5, line: 'contour', lineT: 13, lineW: 0.8, lineL: 0.16,
    featureDarken: 0.7, gray: 5, cellMinRegion: 3,
  }),
};

/** İllüstrasyon modunda uzun kenara göre önerilen renk aralığı (öncelikli kalite hedefleri). */
export function illustrationColorsFor(longSide: number): [number, number] {
  if (longSide <= 64) return [10, 14];
  if (longSide <= 96) return [12, 16];
  if (longSide <= 150) return [16, 24];
  if (longSide <= 220) return [24, 32];
  return [32, 48];
}

/** Öncelikli kalite hedefleri (Atölye ön ayarları). */
export const ILLUSTRATION_PRESETS = [
  { id: 'kucuk', label: '60×80', longSide: 80, colors: 14, range: '12–16 renk' },
  { id: 'orta', label: '90×120', longSide: 120, colors: 20, range: '16–24 renk' },
  { id: 'buyuk', label: '150×200', longSide: 200, colors: 28, range: '24–32 renk' },
] as const;

export interface IllustrationResult {
  image: RgbaImage;
  /** Hücre başına piksel. */
  F: number;
  info: { regions: number; face: boolean; subject: number; colors: number; ms: number };
  /** Arka plan pikselleri (1) — monokromda arka planı açmak için. */
  bgMask: Uint8Array;
  debug?: RgbaImage;
}

export interface IllustrateOptions {
  style: StyleId | IllustrationStyle;
  /** Hedef renk sayısı (palet bu sayıya toplanır). */
  colors: number;
  /** Çizgiler/gölge kapatılarak yöntem karşılaştırması için. */
  disable?: { lines?: boolean; shading?: boolean; subject?: boolean; harmony?: boolean; face?: boolean };
  /** Konu (yüz/ten) korumasını kapatma: karşılaştırma için. */
  noFace?: boolean;
  /** Tanı görüntüsü üret (yüz kutusu, yüz hatları, arka plan). */
  debug?: boolean;
}

// ---------------------------------------------------------------------------

export function illustrate(img: RgbaImage, crop: CropRect, cw: number, ch: number, o: IllustrateOptions, onProgress?: ProgressFn): IllustrationResult {
  const t0 = performance.now();
  let st: IllustrationStyle = typeof o.style === 'string' ? STYLES[o.style] : o.style;
  const P = (f: number, s: string) => onProgress?.(Math.min(1, f), s);
  // hücre başına F×F piksel; çalışma görüntüsü ≈ 200 bin pikseli aşmaz (telefonda hız)
  const F = Math.max(3, Math.min(8, Math.round(Math.sqrt(200_000 / (cw * ch)))));
  const W = cw * F, H = ch * F, n = W * H;
  const cellA = F * F;

  // 1–2) Çalışma çözünürlüğü + gürültü azaltma
  P(0.02, 'İllüstrasyon: hazırlanıyor');
  const work = resizeArea(img, crop, W, H);
  let lab: Float32Array = new Float32Array(n * 3);
  const alpha = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = work.data;
    const ok = linToOklab(srgbToLinear(d[i * 4]), srgbToLinear(d[i * 4 + 1]), srgbToLinear(d[i * 4 + 2]));
    lab[i * 3] = ok[0]; lab[i * 3 + 1] = ok[1]; lab[i * 3 + 2] = ok[2];
    alpha[i] = d[i * 4 + 3];
  }
  const rad = Math.min(3, Math.max(2, Math.round(F / 2.5)));
  for (let k = 0; k < st.smooth; k++) {
    lab = bilateralLab(lab, W, H, rad, 0.045 + 0.01 * k);
    P(0.03 + ((k + 1) / Math.max(1, st.smooth)) * 0.22, 'İllüstrasyon: gürültü azaltma');
  }

  // 3) Ten, yüz, yüz hatları
  P(0.27, 'İllüstrasyon: yüz ve ten');
  const skin = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (isSkinOklab(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2])) skin[i] = 1;
  // Yüz kutusu sabit kaba ızgarada aranır (uzun kenar ≈ 96): ince çözünürlükte ten maskesi
  // saça/arka plana sızıp kutuyu bozmaz; sonuç seçilen hücre sayısından bağımsızdır.
  const face0 = o.noFace || o.disable?.face ? null : coarseFace(skin, W, H);
  let fb = [0, 0, 0, 0];
  const feat = new Uint8Array(n);
  // Yüz: gerçek yüz derisi maskesi + uyarlamalı ton sınıfları (çizgi film yüzü)
  let faceCls: Int8Array | null = null;
  let face = face0;
  if (face) {
    fb = bbox(face, W, H);
    const ft = faceToon(lab, W, H, fb, F);
    // ten renkli ama yüz olmayan bölge (göz hizasında iki koyu hat yok): yüz kabul edilmez
    if (ft && !ft.valid) face = null;
    else if (ft) {
      faceCls = ft.cls;
      // az renkte (< 18) ten ışığı ayrı renk olmaz: ana tene katılır (gri/beyaz leke oluşmaz)
      if (o.colors < 18) for (let i = 0; i < n; i++) if (faceCls[i] === 3) faceCls[i] = 0;
      for (let i = 0; i < n; i++) if (ft.cls[i] >= 0) feat[i] = ft.cls[i] === 1 ? 1 : ft.cls[i] === 2 ? 2 : 0;
    }
  }

  // 4) Graf tabanlı bölütleme
  P(0.32, 'İllüstrasyon: bölgeler');
  // Kişi kutusu: yüzün altında gövde, üstünde saç
  const person = new Uint8Array(n);
  if (face) {
    const fw = fb[2] - fb[0] + 1, fh = fb[3] - fb[1] + 1;
    const x0 = Math.max(0, Math.round(fb[0] - fw * 0.9)), x1 = Math.min(W - 1, Math.round(fb[2] + fw * 0.9));
    const y0 = Math.max(0, Math.round(fb[1] - fh * 0.55));
    // gövde sütunu: yüzün altında, yüz genişliğinin ~1,2 katı (değer 2)
    const tx0 = Math.max(0, Math.round(fb[0] - fw * 0.1)), tx1 = Math.min(W - 1, Math.round(fb[2] + fw * 0.1));
    for (let y = Math.min(H - 1, fb[3] + Math.round(fh * 0.15)); y < H; y++) for (let x = tx0; x <= tx1; x++) person[y * W + x] = 2;
    for (let y = y0; y < H; y++) {
      // gövde aşağıda genişler
      const grow = y > fb[3] ? Math.min(1, (y - fb[3]) / (fh * 1.2)) : 0;
      const xa = Math.max(0, Math.round(x0 - grow * fw * 0.5)), xb = Math.min(W - 1, Math.round(x1 + grow * fw * 0.5));
      for (let x = xa; x <= xb; x++) if (!person[y * W + x]) person[y * W + x] = 1;
    }
  }
  // Yüz yoksa (manzara, nesne, sahne) belirgin bir konu yok: arka plan ayrıca
  // sadeleştirilmez, tüm resim aynı ölçüde sadeleşir (kuleler, ışıklar kaybolmaz)
  if (!face && st.bgFlat === 0) st = { ...st, bgK: 1, mergeBg: st.merge * 1.15, bgMinCells: st.minCells * 1.5, bgChroma: Math.max(st.bgChroma, Math.min(1, st.chroma)), bgLight: 0 };
  const kmap = new Float32Array(n);
  const base = st.segK * cellA * 6; // Felzenszwalb k (piksel ×100 ΔE birimi)
  for (let i = 0; i < n; i++) {
    let k = base;
    if (face) k *= person[i] ? 1 : st.bgK;
    if (face && face[i]) k *= st.faceK;
    if (feat[i]) k *= 0.12;
    kmap[i] = k;
  }
  const minSize = new Float32Array(n);
  for (let i = 0; i < n; i++) minSize[i] = feat[i] ? Math.max(2, cellA * 0.3) : Math.max(4, cellA * 0.8);
  const seg = felzenszwalb(lab, W, H, kmap, minSize, st.wL, feat);
  // Yüz içi: bölütleme yerine ton sınıfları (her sınıf tek renk alanı)
  if (faceCls) {
    const base0 = seg.count;
    for (let i = 0; i < n; i++) if (faceCls[i] >= 0) seg.labels[i] = base0 + faceCls[i];
    seg.count += 6;
  }

  // 5–6) Bölge grafı, konu/arka plan, birleştirme
  P(0.5, 'İllüstrasyon: sadeleştirme');
  const seedRows = face ? Math.max(Math.round(H * 0.2), fb[3]) : Math.round(H * 0.4);
  const R = buildRegions(seg.labels, seg.count, lab, W, H, face, feat, person, seedRows);
  if (faceCls) for (let c = 0; c < 6; c++) { const r = seg.count - 6 + c; R.locked[r] = R.area[r] > 0 ? 1 : 0; R.faceCls[r] = c; if (!R.area[r]) R.alive[r] = 0; }
  const subjectScore = saliency(R, !!face && !o.disable?.subject, st.wL);
  for (let r = 0; r < R.count; r++) R.bg[r] = o.disable?.subject ? 0 : subjectScore[r] < 0.5 ? 1 : 0;
  mergeRegions(R, st, cellA);

  // 7) Düz renk + stil tonlaması
  P(0.66, 'İllüstrasyon: renkler');
  const regColor = new Float32Array(R.count * 3);
  const alive = R.alive;
  let bgMeanL = 0, bgW = 0;
  for (let r = 0; r < R.count; r++) if (alive[r] && R.bg[r]) { bgMeanL += R.sL[r]; bgW += R.area[r]; }
  bgMeanL = bgW ? bgMeanL / bgW : 0.8;
  for (let r = 0; r < R.count; r++) {
    if (!alive[r]) continue;
    let L = R.sL[r] / R.area[r], a = R.sa[r] / R.area[r], b = R.sb[r] / R.area[r];
    const isSkin = R.skin[r] / R.area[r] > 0.5;
    const isFeat = R.feat[r] / R.area[r] > 0.4;
    let nearFace = false;
    if (R.bg[r]) for (const [nb] of R.adj[r]) if (R.locked[nb]) { nearFace = true; break; }
    if (R.bg[r] && !nearFace) {
      a *= st.bgChroma; b *= st.bgChroma;
      const target = Math.max(0.7, bgMeanL);
      L = L + (target - L) * st.bgLight;
    } else {
      const cm = isSkin ? Math.max(0.85, Math.min(1.06, st.chroma)) : st.chroma; // ten doğal kalır
      a *= cm; b *= cm;
      L = 0.6 + (L - 0.6) * (1 + (isSkin ? st.contrast * 0.5 : st.contrast));
      if (R.faceCls[r] === 1) L = L - (L - st.lineL) * Math.min(1, st.featureDarken + 0.3);
      else if (R.faceCls[r] === 5) { L = Math.max(L, 0.86); a *= 0.5; b *= 0.5; }
      else if (isFeat && R.featKind[r] === 1) L = L - (L - st.lineL) * st.featureDarken;
      if (R.faceCls[r] === 2) { L -= 0.04; a = a * 1.2 + 0.01; b *= 1.05; }
      else if (isFeat && R.featKind[r] === 2) { a *= 1.12; b *= 1.05; }
      if (isFeat && R.featKind[r] === 3) L = Math.min(0.97, L + 0.04);
    }
    if (st.lift > 0) L = st.lift + (1 - st.lift) * L;
    regColor[r * 3] = clamp01(L); regColor[r * 3 + 1] = a; regColor[r * 3 + 2] = b;
  }
  // Minimalist: arka plan tek (veya birkaç) düz renk
  if (st.bgFlat > 0) {
    let L = 0, a = 0, b = 0, w = 0;
    for (let r = 0; r < R.count; r++) if (alive[r] && R.bg[r]) { L += regColor[r * 3] * R.area[r]; a += regColor[r * 3 + 1] * R.area[r]; b += regColor[r * 3 + 2] * R.area[r]; w += R.area[r]; }
    if (w) for (let r = 0; r < R.count; r++) if (alive[r] && R.bg[r]) { regColor[r * 3] = L / w; regColor[r * 3 + 1] = a / w; regColor[r * 3 + 2] = b / w; }
  }

  // Yüz tonları: gölge ve ışık ana tenden türetilir (tutarlı hücre gölgesi; gri/kahve leke yok)
  if (faceCls) {
    const fr = (c: number) => { const r = R.count - 6 + c; return R.alive[r] && R.area[r] > 0 ? r : -1; };
    const b0 = fr(0);
    if (b0 >= 0) {
      const L0 = regColor[b0 * 3], a0 = regColor[b0 * 3 + 1], c0 = regColor[b0 * 3 + 2];
      const sh = fr(4), li = fr(3);
      if (sh >= 0) { regColor[sh * 3] = clamp01(L0 - st.shadeDL * 0.8); regColor[sh * 3 + 1] = a0 * 1.08 + 0.006; regColor[sh * 3 + 2] = c0 * 1.02; }
      if (li >= 0) { regColor[li * 3] = clamp01(L0 + Math.max(0.05, st.shadeDL * 0.6)); regColor[li * 3 + 1] = a0 * 0.88; regColor[li * 3 + 2] = c0 * 0.88; }
    }
  }

  // Piksel → (kök bölge) etiketleri
  const lbl = new Int32Array(n);
  for (let i = 0; i < n; i++) lbl[i] = R.find(seg.labels[i]);

  // 8) Hücre gölgelendirme: düşük frekanslı ışık haritası, bölge ortalamasına göre
  P(0.74, 'İllüstrasyon: gölgelendirme');
  const shadeIdx = new Int8Array(n); // -1 gölge, 0 ana, 1 parlama
  if (st.shade > 1 && !o.disable?.shading) {
    const Lc = new Float32Array(n);
    for (let i = 0; i < n; i++) Lc[i] = lab[i * 3];
    const Lb = boxBlur(Lc, W, H, Math.max(2, Math.round(F * 1.4)));
    const minShadeArea = cellA * 10;
    for (let i = 0; i < n; i++) {
      const r = lbl[i];
      if (R.area[r] < minShadeArea || (R.bg[r] && st.bgFlat > 0)) continue;
      if (R.feat[r] / R.area[r] > 0.4 || R.locked[r]) continue;
      const rel = Lb[i] - R.sL[r] / R.area[r];
      if (rel < -st.shadeT) shadeIdx[i] = -1;
      else if (st.shade === 3 && rel > st.shadeT * 1.2) shadeIdx[i] = 1;
    }
    // Gölge lekelerini temizle: bölge içinde hücre ölçeğinde çoğunluk süzgeci
    majority3(shadeIdx, lbl, W, H, Math.max(1, Math.round(F * 0.6)));
  }

  // Renk listesi: bölge × gölge tonu
  const colorOf = (r: number, s: number): Oklab => {
    let L = regColor[r * 3], a = regColor[r * 3 + 1], b = regColor[r * 3 + 2];
    const isSkin = R.skin[r] / R.area[r] > 0.5;
    if (s < 0) {
      L -= st.shadeDL * (isSkin ? 0.75 : 1);
      if (isSkin) { a += 0.012; b += 0.002; } // ten gölgesi sıcak (gri değil)
      else { b -= st.coolShadow; a += st.coolShadow * 0.3; }
      a *= 1.04; b *= 1.04;
    } else if (s > 0) {
      L += st.shadeDL * 0.7;
      if (!isSkin) { b += st.coolShadow * 0.5; }
      a *= 0.94; b *= 0.94;
    }
    return [clamp01(L), a, b];
  };
  const keyOf = (r: number, s: number) => r * 3 + (s + 1);
  const used = new Map<number, number>();
  for (let i = 0; i < n; i++) { const k = keyOf(lbl[i], shadeIdx[i]); used.set(k, (used.get(k) ?? 0) + 1); }

  // Siyah-beyaz: açıklığı sınırlı gri tonlara topla
  const lineOn = st.line !== 'none' && !o.disable?.lines;
  const K = Math.max(3, Math.min(96, o.colors) - (lineOn ? 1 : 0));
  const keys = [...used.keys()];
  const cols = keys.map((k) => colorOf((k / 3) | 0, (k % 3) - 1));
  let centers: Oklab[];
  let assign: number[];
  if (st.gray > 0) {
    const levels = Math.max(2, Math.min(st.gray, K));
    // ağırlıklı yüzdeliklere göre eşit dağılımlı gri seviyeleri
    const pairs = keys.map((k, j) => ({ L: cols[j][0], w: used.get(k)! })).sort((p, q) => p.L - q.L);
    const tot = pairs.reduce((s2, p) => s2 + p.w, 0);
    const lv: number[] = [];
    let acc = 0, next = 0;
    for (const p of pairs) { acc += p.w; while (next < levels && acc >= ((next + 0.5) / levels) * tot) { lv.push(p.L); next++; } }
    while (lv.length < levels) lv.push(pairs[pairs.length - 1]?.L ?? 0.9);
    // seviyeleri birbirinden ayır (en az 0.1 L)
    lv.sort((x, y) => x - y);
    for (let j = 1; j < lv.length; j++) if (lv[j] - lv[j - 1] < 0.1) lv[j] = Math.min(0.97, lv[j - 1] + 0.1);
    centers = lv.map((L) => [L, 0, 0] as Oklab);
    assign = cols.map((c) => nearestL(c[0], lv));
  } else if (o.disable?.harmony) {
    centers = cols; assign = cols.map((_, j) => j);
  } else {
    const m = cols.length;
    const sLab = new Float32Array(m * 3), sW = new Float32Array(m);
    keys.forEach((k, j) => {
      const r = (k / 3) | 0;
      sLab.set(cols[j], j * 3);
      // ten, yüz hatları ve konu palette daha fazla yer bulur; arka plan daha az
      let w = used.get(k)!;
      if (R.skin[r] / R.area[r] > 0.5) w *= 3;
      if (R.feat[r] / R.area[r] > 0.4) w *= 6;
      if (R.locked[r]) w *= 4;
      else for (const [nb] of R.adj[r]) if (R.locked[nb]) { w *= 3; break; } // saç, kulak, boyun
      if (R.bg[r]) w *= 0.5;
      sW[j] = w;
    });
    // Yüz ton alanlarının renkleri paletin sabit üyeleridir (ten arka plana veya
    // kıyafete karışmaz); kalan renkler K-Means++ ile seçilir.
    const fixed: Oklab[] = [];
    const fixedOf = new Map<number, number>();
    // az renkte yalnız temel yüz tonları (ten, yüz hattı, dudak) sabit; diğerleri yüksek ağırlıkla havuzda
    const essential = (c: number) => c === 0 || c === 1 || c === 2 || c === 4 || K >= 18;
    keys.forEach((k, j) => { const r = (k / 3) | 0; if (R.locked[r] && (k % 3) === 1 && essential(R.faceCls[r])) { fixedOf.set(j, fixed.length); fixed.push(cols[j]); } });
    const free = Math.max(2, Math.min(K, m) - fixed.length);
    const idx = keys.map((_, j) => j).filter((j) => !fixedOf.has(j));
    const fLab = new Float32Array(idx.length * 3), fW = new Float32Array(idx.length);
    idx.forEach((j, q) => { fLab.set(sLab.subarray(j * 3, j * 3 + 3), q * 3); fW[q] = sW[j]; });
    centers = [...fixed, ...(idx.length ? kmeansOk(fLab, fW, idx.length, Math.min(free, idx.length), 11, undefined, 25) : [])];
    assign = cols.map((c, j) => {
      if (fixedOf.has(j)) return fixedOf.get(j)!;
      const r = (keys[j] / 3) | 0;
      const wab = R.skin[r] / R.area[r] > 0.5 ? 2.5 : 1.4;
      let best = 0, bd = Infinity;
      centers.forEach((cc, q) => { const d = (c[0] - cc[0]) ** 2 + wab * ((c[1] - cc[1]) ** 2 + (c[2] - cc[2]) ** 2); if (d < bd) { bd = d; best = q; } });
      return best;
    });
  }
  const slot = new Map<number, number>();
  keys.forEach((k, j) => slot.set(k, assign[j]));
  const pix = new Int32Array(n);
  for (let i = 0; i < n; i++) pix[i] = slot.get(keyOf(lbl[i], shadeIdx[i]))!;

  // 10) Çizgiler
  P(0.86, 'İllüstrasyon: çizgiler');
  const LINE = centers.length;
  if (lineOn) {
    const lineMark = new Uint8Array(n);
    const dist = (p: number, q: number) => {
      const a2 = centers[pix[p]], b2 = centers[pix[q]];
      return Math.hypot(a2[0] - b2[0], a2[1] - b2[1], a2[2] - b2[2]) * 100;
    };
    const rp = (i: number) => lbl[i];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        for (const q of [x < W - 1 ? p + 1 : -1, y < H - 1 ? p + W : -1]) {
          if (q < 0) continue;
          const r1 = rp(p), r2 = rp(q);
          if (r1 === r2) continue;
          const bg1 = R.bg[r1], bg2 = R.bg[r2];
          const f1 = R.feat[r1] / R.area[r1] > 0.4, f2 = R.feat[r2] / R.area[r2] > 0.4;
          let draw = false;
          if (R.locked[r1] && R.locked[r2]) {
            // yüz içinde yalnızca ağız/diş çevresine çizgi (gülümseme belirgin olur); diğer ton
            // geçişleri çizgisiz kalır
            const c1 = R.faceCls[r1], c2 = R.faceCls[r2];
            const mouthEdge = (c1 === 5) !== (c2 === 5) && c1 !== 1 && c2 !== 1 && c1 !== 2 && c2 !== 2;
            if (!mouthEdge || st.line === 'none' || st.line === 'soft' || true) continue;
            const pc = centers[pix[p]][0] <= centers[pix[q]][0] ? p : q;
            lineMark[pc === p ? (c1 === 5 ? q : p) : (c2 === 5 ? p : q)] = 1;
            continue;
          }
          let d = dist(p, q);
          // ten bölgeleri arasındaki gölge geçişine çizgi çekilmez (yüzü bölen çizgi olmaz)
          if (R.skin[r1] / R.area[r1] > 0.5 && R.skin[r2] / R.area[r2] > 0.5 && !f1 && !f2) d *= 0.4;
          switch (st.line) {
            case 'contour': draw = !(bg1 && bg2) && d > st.lineT; break;
            case 'soft': draw = !(bg1 && bg2) && d > st.lineT; break;
            case 'silhouette': draw = (bg1 !== bg2 && d > st.lineT * 0.5) || (!bg1 && !bg2 && d > st.lineT * 1.6) || ((f1 || f2) && d > st.lineT * 0.7); break;
            case 'features': draw = (f1 || f2) && R.featKind[f1 ? r1 : r2] === 1 && d > st.lineT * 0.6; break;
          }
          if (!draw) continue;
          // koyu tarafa çiz (çizgi açık bölgeye taşmaz)
          lineMark[centers[pix[p]][0] <= centers[pix[q]][0] ? p : q] = 1;
        }
      }
    const t = Math.max(1, Math.round(st.lineW * F));
    const thick = t > 1 ? dilate(lineMark, W, H, Math.floor(t / 2), t % 2 === 0) : lineMark;
    // Çizgi rengi: konunun baskın tonuna yakın koyu renk (saf siyah yerine)
    let ha = 0, hb = 0, hw = 0;
    for (let r = 0; r < R.count; r++) if (alive[r] && !R.bg[r]) { ha += R.sa[r]; hb += R.sb[r]; hw += R.area[r]; }
    const tint = hw ? 0.35 : 0;
    const lc: Oklab = st.gray > 0 ? [st.lineL, 0, 0] : [st.lineL, (ha / Math.max(1, hw)) * tint, (hb / Math.max(1, hw)) * tint];
    centers.push(lc);
    for (let i = 0; i < n; i++) if (thick[i]) pix[i] = LINE;
  }

  // Çıktı
  const out = new Uint8ClampedArray(n * 4);
  const rgb = centers.map((c) => oklabToSrgb(c[0], c[1], c[2]));
  for (let i = 0; i < n; i++) {
    const c = rgb[pix[i]];
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = alpha[i];
  }
  let regions = 0, subj = 0;
  for (let r = 0; r < R.count; r++) if (alive[r]) { regions++; if (!R.bg[r]) subj += R.area[r]; }
  P(0.9, 'İllüstrasyon: hazır');
  let debug: RgbaImage | undefined;
  if (o.debug) {
    const d = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      const g = Math.round(lab[i * 3] * 200);
      let c = [g, g, g];
      if (R.bg[lbl[i]]) c = [g * 0.4, g * 0.4, g * 0.9];
      if (face && face[i]) c = [Math.min(255, g + 60), g, g * 0.7];
      if (faceCls && faceCls[i] >= 0) c = [[230, 170, 120], [255, 0, 255], [0, 200, 0], [0, 220, 255], [150, 90, 40], [255, 255, 255]][faceCls[i]];
      if (feat[i] === 1) c = [255, 0, 255];
      if (feat[i] === 2) c = [0, 220, 0];
      if (feat[i] === 3) c = [0, 220, 255];
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    debug = { width: W, height: H, data: d };
  }
  const bgMask = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (R.bg[lbl[i]] && pix[i] !== LINE) bgMask[i] = 1;
  return {
    bgMask,
    debug,
    image: { width: W, height: H, data: out },
    F,
    info: { regions, face: !!face, subject: subj / n, colors: new Set(pix).size, ms: Math.round(performance.now() - t0) },
  };
}

// ---------------------------------------------------------------------------
// Yardımcılar

function clamp01(v: number) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function nearestL(L: number, lv: number[]) { let b = 0; for (let j = 1; j < lv.length; j++) if (Math.abs(lv[j] - L) < Math.abs(lv[b] - L)) b = j; return b; }

function bbox(m: Uint8Array, W: number, H: number): number[] {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}

/** Ayrılabilir kutu bulanıklığı (kayan toplam), kenarlar kırpılır. */
export function boxBlur(src: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    let s = 0, c = 0;
    for (let x = -r; x <= r; x++) if (x >= 0 && x < W) { s += src[y * W + x]; c++; }
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = s / c;
      const xo = x - r, xi = x + r + 1;
      if (xo >= 0) { s -= src[y * W + xo]; c--; }
      if (xi < W) { s += src[y * W + xi]; c++; }
    }
  }
  for (let x = 0; x < W; x++) {
    let s = 0, c = 0;
    for (let y = -r; y <= r; y++) if (y >= 0 && y < H) { s += tmp[y * W + x]; c++; }
    for (let y = 0; y < H; y++) {
      out[y * W + x] = s / c;
      const yo = y - r, yi = y + r + 1;
      if (yo >= 0) { s -= tmp[yo * W + x]; c--; }
      if (yi < H) { s += tmp[yi * W + x]; c++; }
    }
  }
  return out;
}

function dilate(m: Uint8Array, W: number, H: number, r: number, extraRight: boolean): Uint8Array {
  const out = new Uint8Array(W * H);
  const r1 = extraRight ? r - 1 : r; // çift kalınlıkta sağ/alt bir eksik
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!m[y * W + x]) continue;
      for (let dy = -r; dy <= r1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -r; dx <= r1; dx++) { const xx = x + dx; if (xx >= 0 && xx < W) out[yy * W + xx] = 1; }
      }
    }
  return out;
}

/** Bölge içinde üç değerli (−1/0/1) çoğunluk süzgeci. */
function majority3(v: Int8Array, lbl: Int32Array, W: number, H: number, r: number) {
  const src = Int8Array.from(v);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, L = lbl[i];
      let c0 = 0, c1 = 0, c2 = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= H) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= W) continue;
          const j = yy * W + xx; if (lbl[j] !== L) continue;
          const s = src[j]; if (s < 0) c0++; else if (s > 0) c2++; else c1++;
        }
      }
      v[i] = c0 > c1 && c0 >= c2 ? -1 : c2 > c1 && c2 > c0 ? 1 : 0;
    }
}

/**
 * Felzenszwalb–Huttenlocher graf bölütlemesi. 8 komşuluk, kenar ağırlığı
 * Oklab uzaklığı ×100 (açıklık wL ile ağırlıklı). Eşik k piksel başına (kmap).
 * group verilirse (yüz hatları) gruplar arası kenar ana geçişte kesilir: göz/kaş
 * pikselleri küçükken tene karışmaz; yalnızca çok küçük kırıntılar temizlikte birleşir.
 */
export function felzenszwalb(lab: Float32Array, W: number, H: number, kmap: Float32Array, minSize: Float32Array, wL: number, group?: Uint8Array): { labels: Int32Array; count: number } {
  const n = W * H;
  const maxE = n * 4;
  const ea = new Int32Array(maxE), eb = new Int32Array(maxE), ew = new Float32Array(maxE);
  let m = 0;
  const add = (p: number, q: number) => {
    const dl = (lab[p * 3] - lab[q * 3]) * wL, da = lab[p * 3 + 1] - lab[q * 3 + 1], db = lab[p * 3 + 2] - lab[q * 3 + 2];
    ea[m] = p; eb[m] = q; ew[m] = Math.sqrt(dl * dl + da * da + db * db) * 100; m++;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (x < W - 1) add(p, p + 1);
      if (y < H - 1) add(p, p + W);
      if (x < W - 1 && y < H - 1) add(p, p + W + 1);
      if (x > 0 && y < H - 1) add(p, p + W - 1);
    }
  // Sayma sıralaması (0.05 ΔE çözünürlük)
  const NB = 4096, Q = 20;
  const cnt = new Int32Array(NB + 1);
  const bk = new Int32Array(m);
  for (let e = 0; e < m; e++) { const b = Math.min(NB - 1, (ew[e] * Q) | 0); bk[e] = b; cnt[b + 1]++; }
  for (let b = 0; b < NB; b++) cnt[b + 1] += cnt[b];
  const order = new Int32Array(m);
  for (let e = 0; e < m; e++) order[cnt[bk[e]]++] = e;

  const parent = new Int32Array(n), size = new Int32Array(n), internal = new Float32Array(n), kk = new Float32Array(n), ms = new Float32Array(n);
  for (let i = 0; i < n; i++) { parent[i] = i; size[i] = 1; kk[i] = kmap[i]; ms[i] = minSize[i]; }
  const find = (x: number) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a: number, b: number, w: number) => {
    if (size[a] < size[b]) { const t = a; a = b; b = t; }
    parent[b] = a;
    kk[a] = (kk[a] * size[a] + kk[b] * size[b]) / (size[a] + size[b]);
    ms[a] = Math.min(ms[a], ms[b]);
    size[a] += size[b];
    internal[a] = w;
  };
  for (let j = 0; j < m; j++) {
    const e = order[j];
    const a = find(ea[e]), b = find(eb[e]);
    if (a === b) continue;
    const w = ew[e];
    if (group && group[ea[e]] !== group[eb[e]]) continue;
    if (w <= Math.min(internal[a] + kk[a] / size[a], internal[b] + kk[b] / size[b])) union(a, b, w);
  }
  for (let j = 0; j < m; j++) {
    const e = order[j];
    const a = find(ea[e]), b = find(eb[e]);
    if (a !== b && (size[a] < ms[a] || size[b] < ms[b])) union(a, b, Math.max(internal[a], internal[b], ew[e]));
  }
  const labels = new Int32Array(n);
  const map = new Int32Array(n).fill(-1);
  let count = 0;
  for (let i = 0; i < n; i++) { const r = find(i); if (map[r] < 0) map[r] = count++; labels[i] = map[r]; }
  return { labels, count };
}

interface Regions {
  count: number;
  area: Float64Array; sL: Float64Array; sa: Float64Array; sb: Float64Array;
  skin: Float64Array; face: Float64Array; feat: Float64Array; featKind: Uint8Array; person: Float64Array;
  border: Float64Array; torso: Float64Array; bottom: Float64Array; bg: Uint8Array; alive: Uint8Array; locked: Uint8Array; faceCls: Int8Array;
  adj: Map<number, number>[];
  parent: Int32Array;
  find(r: number): number;
}

function buildRegions(labels: Int32Array, count: number, lab: Float32Array, W: number, H: number, face: Uint8Array | null, feat: Uint8Array, person: Uint8Array, seedRows: number): Regions {
  const R: Regions = {
    count,
    area: new Float64Array(count), sL: new Float64Array(count), sa: new Float64Array(count), sb: new Float64Array(count),
    skin: new Float64Array(count), face: new Float64Array(count), feat: new Float64Array(count), featKind: new Uint8Array(count), person: new Float64Array(count),
    border: new Float64Array(count), torso: new Float64Array(count), bottom: new Float64Array(count), bg: new Uint8Array(count), alive: new Uint8Array(count).fill(1), locked: new Uint8Array(count), faceCls: new Int8Array(count).fill(-1),
    adj: Array.from({ length: count }, () => new Map<number, number>()),
    parent: Int32Array.from({ length: count }, (_, i) => i),
    find(r: number) { const p = this.parent; while (p[r] !== r) { p[r] = p[p[r]]; r = p[r]; } return r; },
  };
  const kindCnt = [new Float64Array(count), new Float64Array(count), new Float64Array(count)];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, r = labels[i];
      R.area[r]++; R.sL[r] += lab[i * 3]; R.sa[r] += lab[i * 3 + 1]; R.sb[r] += lab[i * 3 + 2];
      if (isSkinOklab(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2])) R.skin[r]++;
      if (face && face[i]) R.face[r]++;
      if (feat[i]) { R.feat[r]++; kindCnt[feat[i] - 1][r]++; }
      if (person[i]) R.person[r]++;
      if (person[i] === 2) R.torso[r]++;
      if (y === H - 1) R.bottom[r]++;
      // kenar önseli: üst kenar ve yan kenarların üst kısmı (yüz hizasına kadar);
      // alt kısım portrede genellikle konudur (omuz, gövde)
      if (y === 0 || ((x === 0 || x === W - 1) && y < seedRows)) R.border[r]++;
      if (x < W - 1 && labels[i + 1] !== r) link(R, r, labels[i + 1]);
      if (y < H - 1 && labels[i + W] !== r) link(R, r, labels[i + W]);
    }
  for (let r = 0; r < count; r++) {
    if (!R.feat[r]) continue;
    const k = kindCnt[0][r] >= kindCnt[1][r] && kindCnt[0][r] >= kindCnt[2][r] ? 1 : kindCnt[1][r] >= kindCnt[2][r] ? 2 : 3;
    R.featKind[r] = k;
  }
  return R;
}
function link(R: Regions, a: number, b: number) {
  R.adj[a].set(b, (R.adj[a].get(b) ?? 0) + 1);
  R.adj[b].set(a, (R.adj[b].get(a) ?? 0) + 1);
}

function regDist(R: Regions, a: number, b: number, wL: number): number {
  const dl = (R.sL[a] / R.area[a] - R.sL[b] / R.area[b]) * wL;
  const da = R.sa[a] / R.area[a] - R.sa[b] / R.area[b];
  const db = R.sb[a] / R.area[a] - R.sb[b] / R.area[b];
  return Math.sqrt(dl * dl + da * da + db * db) * 100;
}

/**
 * Konu skoru 0..1: kenar önseli jeodezik belirginlik (Wei vd. 2012) — üst/sol/sağ
 * kenara renk değişimi az bir yoldan ulaşan bölge arka plandır. Yüz bulunduysa kişi
 * kutusu da konu sayılır.
 */
function saliency(R: Regions, useFace: boolean, wL: number): Float32Array {
  const n = R.count;
  const dist = new Float64Array(n).fill(Infinity);
  // ikili yığın yerine basit kova kuyruğu (ağırlıklar ≤ ~150)
  const heap: number[][] = [];
  const push = (r: number, d: number) => { const b = Math.min(2999, Math.round(d * 10)); (heap[b] ??= []).push(r); };
  for (let r = 0; r < n; r++) if (R.border[r] > 0) { dist[r] = 0; push(r, 0); }
  for (let b = 0; b < 3000; b++) {
    const q = heap[b];
    if (!q) continue;
    while (q.length) {
      const r = q.pop()!;
      if (Math.round(dist[r] * 10) !== b && Math.min(2999, Math.round(dist[r] * 10)) !== b) continue;
      for (const [s] of R.adj[r]) {
        const d = dist[r] + Math.max(0, regDist(R, r, s, wL) - 3);
        if (d < dist[s]) { dist[s] = d; push(s, d); }
      }
    }
  }
  let faceArea = 0;
  for (let r = 0; r < n; r++) if (R.locked[r]) faceArea += R.area[r];
  const out = new Float32Array(n);
  const vals = Array.from(dist).filter(Number.isFinite).sort((a, b) => a - b);
  const p90 = Math.max(8, vals[Math.floor(vals.length * 0.9)] ?? 8);
  for (let r = 0; r < n; r++) {
    let s = Number.isFinite(dist[r]) ? Math.min(1, dist[r] / (p90 * 0.6)) : 1;
    if (useFace) {
      const pf = R.person[r] / R.area[r];
      // kişi kutusu yalnızca zayıf bir ipucu: kenara bağlı olmayan, kutunun içindeki bölge konu
      if (pf > 0.85 && s > 0.25) s = Math.max(s, 0.6);
      // yüze komşu ve kişi alanında kalan bölge (saç, kulak, boyun) konudur
      if (pf > 0.7 && R.area[r] < faceArea * 3 && R.border[r] < Math.sqrt(R.area[r]) * 0.5) for (const [nb] of R.adj[r]) if (R.locked[nb]) { s = Math.max(s, 0.7); break; }
      // gövde: yüzün altındaki sütunu dolduran ve alt kenara inen bölge (gömlek, ceket…)
      if (R.torso[r] > R.area[r] * 0.2 && R.bottom[r] > 0) s = Math.max(s, 0.75);
      if (R.face[r] / R.area[r] > 0.5 || R.locked[r]) s = 1;
    }
    out[r] = s;
  }
  return out;
}

function mergeRegions(R: Regions, st: IllustrationStyle, cellA: number) {
  const isFeat = (r: number) => R.feat[r] / R.area[r] > 0.4;
  const isFace = (r: number) => R.face[r] / R.area[r] > 0.5;
  const merge = (a: number, b: number) => {
    // b → a
    R.parent[b] = a;
    R.alive[b] = 0;
    R.area[a] += R.area[b]; R.sL[a] += R.sL[b]; R.sa[a] += R.sa[b]; R.sb[a] += R.sb[b];
    R.skin[a] += R.skin[b]; R.face[a] += R.face[b]; R.feat[a] += R.feat[b]; R.person[a] += R.person[b]; R.border[a] += R.border[b]; R.torso[a] += R.torso[b]; R.bottom[a] += R.bottom[b];
    if (R.featKind[a] === 0) R.featKind[a] = R.featKind[b];
    for (const [s, len] of R.adj[b]) {
      if (s === a) continue;
      R.adj[a].set(s, (R.adj[a].get(s) ?? 0) + len);
      const m = R.adj[s];
      m.set(a, (m.get(a) ?? 0) + len);
      m.delete(b);
    }
    R.adj[a].delete(b);
    R.adj[b].clear();
  };
  for (let pass = 0; pass < 12; pass++) {
    let merged = 0;
    const order = Array.from({ length: R.count }, (_, i) => i).filter((r) => R.alive[r]).sort((p, q) => R.area[p] - R.area[q]);
    for (const r of order) {
      if (!R.alive[r] || R.locked[r]) continue;
      const bg = R.bg[r];
      // yüzde küçük ama belirgin parçalar (göz, kaş, burun deliği) zorla birleştirilmez
      const minA = (isFeat(r) || isFace(r) ? 0.35 : bg ? st.bgMinCells : st.minCells) * cellA;
      let best = -1, bd = Infinity, bestLen = 0;
      for (const [s, len] of R.adj[r]) {
        if (!R.alive[s]) continue;
        let d = regDist(R, r, s, st.wL);
        if (R.locked[s]) d *= 3; // yüz ton alanlarına yalnız çok benzer kırıntılar katılır
        // konu ile arka plan birbirine zor karışır; yüz hatları korunur
        if (R.bg[s] !== bg) d *= 1.8;
        if (isFeat(r) !== isFeat(s)) d *= 2.2;
        if (d < bd || (d === bd && len > bestLen)) { bd = d; best = s; bestLen = len; }
      }
      if (best < 0) continue;
      const thr = bg && R.bg[best] ? st.mergeBg : isFace(r) || isFace(best) ? st.mergeFace : st.merge;
      // küçük ama çok belirgin yapı (ışık, direk, ince kule) zorla silinmez
      const salientSmall = bd > 28 && R.area[r] >= 0.5 * cellA;
      if (bd < thr || (R.area[r] < minA && !salientSmall)) {
        const keep = R.locked[best] || R.area[best] >= R.area[r] ? best : r, drop = keep === best ? r : best;
        // arka plan/konu etiketi büyük bölgeden gelir
        merge(keep, drop);
        merged++;
      }
    }
    if (!merged) break;
  }
}


/**
 * Çizgi film yüzü: yüz derisini (saçtan ayırarak) bulur ve uyarlamalı eşiklerle ton
 * sınıflarına ayırır: 0 ana ten, 1 koyu yüz hattı (göz, kaş, burun deliği, ağız
 * çizgisi, gözlük), 2 dudak, 3 ten ışığı, 4 ten gölgesi, 5 yerel parlak (diş, göz akı).
 * Dönen cls: yüz dışı −1.
 */
function faceToon(lab: Float32Array, W: number, H: number, fbIn: number[], F: number): { cls: Int8Array; valid: boolean } | null {
  let fb = fbIn;
  const n = W * H;
  const fw = fb[2] - fb[0] + 1, fh = fb[3] - fb[1] + 1;
  if (fw < F * 6 || fh < F * 6) return null; // yüz çok küçük: hücrelerde ayrıntı zaten taşınamaz
  // 1) Referans ten: kutunun orta bölgesindeki ten piksellerinin medyanı
  const Ls: number[] = [], As: number[] = [], Bs: number[] = [];
  for (let y = Math.round(fb[1] + fh * 0.35); y <= Math.round(fb[1] + fh * 0.7); y++)
    for (let x = Math.round(fb[0] + fw * 0.25); x <= Math.round(fb[2] - fw * 0.25); x++) {
      const i = y * W + x;
      if (isSkinOklab(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2])) { Ls.push(lab[i * 3]); As.push(lab[i * 3 + 1]); Bs.push(lab[i * 3 + 2]); }
    }
  if (Ls.length < 30) return null;
  const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  const ref = [med(Ls), med(As), med(Bs)];
  // 2) Komşuluğu tene benzeyen pikseller (göz/kaş tenin içinde kalır, saç kalmaz)
  const ch = [0, 1, 2].map((c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = lab[i * 3 + c]; return a; });
  const rb = Math.max(2, Math.round(fw / 10));
  const bl = ch.map((a) => boxBlur(a, W, H, rb));
  const x0 = Math.max(0, fb[0] - Math.round(fw * 0.1)), x1 = Math.min(W - 1, fb[2] + Math.round(fw * 0.1));
  const y0 = Math.max(0, fb[1] - Math.round(fh * 0.1)), y1 = Math.min(H - 1, fb[3] + Math.round(fh * 0.05));
  const m = new Uint8Array(n);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      // renk tonu (a,b) belirleyici; açıklık az ağırlıklı (yüzdeki gölgeler dışarıda kalmaz).
      // Açık gri/bej duvar ve saç, ten doygunluğunu taşımadığı için ayrılır.
      const dl = (bl[0][i] - ref[0]) * 0.25, da = bl[1][i] - ref[1], db = bl[2][i] - ref[2];
      const cRef = Math.hypot(ref[1], ref[2]), cB = Math.hypot(bl[1][i], bl[2][i]);
      if (Math.sqrt(dl * dl + da * da + db * db) < 0.038 && cB > cRef * 0.6) m[i] = 1;
    }
  // 3) Merkezi içeren en büyük bileşen + iç boşlukları doldur
  const cx = Math.round((fb[0] + fb[2]) / 2), cy = Math.round(fb[1] + fh * 0.55);
  let seed = -1;
  for (let rr = 0; rr < fw / 3 && seed < 0; rr++)
    for (const [dx, dy] of [[0, 0], [rr, 0], [-rr, 0], [0, rr], [0, -rr]]) { const i = (cy + dy) * W + cx + dx; if (m[i]) { seed = i; break; } }
  if (seed < 0) return null;
  const comp = new Uint8Array(n);
  const st: number[] = [seed];
  comp[seed] = 1;
  while (st.length) {
    const p = st.pop()!, x = p % W, y = (p / W) | 0;
    for (const q of [x > x0 ? p - 1 : -1, x < x1 ? p + 1 : -1, y > y0 ? p - W : -1, y < y1 ? p + W : -1])
      if (q >= 0 && m[q] && !comp[q]) { comp[q] = 1; st.push(q); }
  }
  // boşluk doldurma: kutu kenarından ulaşılamayan maske dışı pikseller yüzün içidir
  const out = new Uint8Array(n);
  const st2: number[] = [];
  for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) { const i = y * W + x; if (!comp[i] && !out[i]) { out[i] = 1; st2.push(i); } }
  for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) { const i = y * W + x; if (!comp[i] && !out[i]) { out[i] = 1; st2.push(i); } }
  while (st2.length) {
    const p = st2.pop()!, x = p % W, y = (p / W) | 0;
    for (const q of [x > x0 ? p - 1 : -1, x < x1 ? p + 1 : -1, y > y0 ? p - W : -1, y < y1 ? p + W : -1])
      if (q >= 0 && !comp[q] && !out[q]) { out[q] = 1; st2.push(q); }
  }
  const cls = new Int8Array(n).fill(-1);
  let area = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!out[i]) { cls[i] = 0; area++; } }
  if (area < fw * fh * 0.25) return null;
  // Konum ölçüleri saç dahil kutudan değil, yüz derisinin kendisinden (alın → çene)
  const mb = (() => { let a0 = W, b0 = H, a1 = 0, b1 = 0; for (let i = 0; i < n; i++) if (cls[i] >= 0) { const x = i % W, y = (i / W) | 0; if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; } return [a0, b0, a1, b1]; })();
  fb = mb;
  const fw2 = mb[2] - mb[0] + 1, fh2 = mb[3] - mb[1] + 1;
  // 4) Uyarlamalı eşikler (yüzün kendi dağılımından; fotoğrafın ışığından bağımsız).
  //    Yüz hatları: küçük ölçek − büyük ölçek farkı (yerel olarak koyu ince yapılar).
  const rs = Math.max(1, Math.round(F * 0.35)), rbig = Math.max(3, Math.round(fw2 / 12));
  const Lsm = boxBlur(ch[0], W, H, rs), Lbg = boxBlur(ch[0], W, H, rbig);
  const Asm = boxBlur(ch[1], W, H, rs), Abg = boxBlur(ch[1], W, H, rbig);
  const vD: number[] = [], vB: number[] = [], vR: number[] = [];
  for (let i = 0; i < n; i++) if (cls[i] === 0) { vD.push(Lbg[i] - Lsm[i]); vB.push(Lsm[i] - Lbg[i]); vR.push(Asm[i] - Abg[i]); }
  const pq = (v: number[], t: number) => { const c = v.slice().sort((a, b) => a - b); return c[Math.min(c.length - 1, Math.floor(c.length * t))]; };
  const tD = Math.max(0.025, pq(vD, 0.9)), tB = Math.max(0.045, pq(vB, 0.96)), tR = Math.max(0.01, pq(vR, 0.94));
  // Ton bantları: hücre ölçeğinde yumuşatılmış açıklığın yüz içindeki yüzdelikleri
  // (çizer gibi: gölge, ana ten, ışık, en parlak = diş / göz akı / parlama)
  const Lmid = boxBlur(ch[0], W, H, Math.max(1, Math.round(F * 0.45)));
  const vM: number[] = [];
  for (let i = 0; i < n; i++) if (cls[i] === 0) vM.push(Lmid[i]);
  const tSh = pq(vM, 0.22), tLi = pq(vM, 0.8), tHi = Math.max(pq(vM, 0.965), pq(vM, 0.5) + 0.07);
  const cRef = Math.hypot(ref[1], ref[2]);
  void tB;
  for (let i = 0; i < n; i++) {
    if (cls[i] < 0) continue;
    const y = (i / W) | 0, rel = (y - fb[1]) / fh2;
    const d = Lbg[i] - Lsm[i];
    const mouth = rel > 0.66 && rel < 0.95 && Math.abs((i % W) - (fb[0] + fb[2]) / 2) < fw2 * 0.24;
    if (d > tD) cls[i] = 1;
    else if (rel > 0.6 && Asm[i] - Abg[i] > tR) cls[i] = 2;
    else if (Lmid[i] > tHi && Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) < cRef * 0.7 && rel > 0.22 && rel < 0.52) cls[i] = 3; // göz akı → açık ton
    // ağız bölgesi: ince diş bandı (gülümseme) — az yumuşatılmış açıklıkla
    else if (mouth && Lsm[i] > tLi && Lsm[i] - Lbg[i] > 0.03) cls[i] = 5;
    else if (Lmid[i] < tSh) cls[i] = 4;
    else if (Lmid[i] > tLi) cls[i] = 3;
  }
  // 5) Şekil temizliği: hücre ölçeğinde çoğunluk süzgeci (2 tur) ve küçük kırıntılar
  const r = Math.max(1, Math.round(F * 0.45));
  for (let pass = 0; pass < 2; pass++) {
    const src = Int8Array.from(cls);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        if (src[i] < 0) continue;
        const c = [0, 0, 0, 0, 0, 0];
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const j = (y + dy) * W + x + dx; if (y + dy >= 0 && y + dy < H && x + dx >= 0 && x + dx < W && src[j] >= 0) c[src[j]]++; }
        let b = src[i];
        for (let k = 0; k < 6; k++) if (c[k] > c[b]) b = k;
        // koyu yüz hatları inceltilmez: çoğunluk yalnızca onları büyütmez/silmez dengesinde
        // ince yüz hatları (koyu çizgi, dudak, diş bandı) çoğunluk süzgecinde silinmez
        if ((src[i] === 1 || src[i] === 2 || src[i] === 5) && c[src[i]] * 3 >= c[b]) b = src[i];
        cls[i] = b;
      }
  }
  removeSmallClass(cls, W, H, 1, Math.max(3, F * F * 0.3));
  removeSmallClass(cls, W, H, 3, Math.max(3, F * F * 0.5));
  removeSmallClass(cls, W, H, 4, Math.max(3, F * F * 1.5));
  removeSmallClass(cls, W, H, 2, Math.max(3, F * F * 0.6));
  removeSmallClass(cls, W, H, 5, Math.max(3, F * F * 0.4));
  // diş bandı yalnızca dudağa komşuysa diştir; değilse yanak/çene parlaması (açık ten)
  keepIfNear(cls, W, H, 5, 2, Math.max(2, Math.round(F * 0.8)), 3);
  // Ağız ve burun: koyu hatlar orada siyah çizgi değil — ağızda koyu dudak tonu, burunda
  // yumuşak ten gölgesi (aksi halde ağız + burun deliği "bıyık" gibi okunur)
  const fcx = (fb[0] + fb[2]) / 2;
  for (let i = 0; i < n; i++) {
    if (cls[i] !== 1) continue;
    const y = (i / W) | 0, rel = (y - fb[1]) / fh2, dx = Math.abs((i % W) - fcx) / fw2;
    if (rel > 0.68 && rel < 0.95 && dx < 0.26) cls[i] = 2;
    else if (rel > 0.5 && rel <= 0.68 && dx < 0.14) cls[i] = 4;
  }
  // 6) Tenden belirgin farklı renkler (yeşil/mavi göz bebeği, renkli gözlük, takı) ten
  //    tonlarına boyanmaz: bölütlemeye bırakılır (kendi renkleriyle kalır)
  for (let i = 0; i < n; i++) {
    if (cls[i] < 0 || cls[i] === 1 || cls[i] === 2) continue;
    const da = lab[i * 3 + 1] - ref[1], db = lab[i * 3 + 2] - ref[2];
    if (Math.hypot(da, db) > 0.07) cls[i] = -1;
  }
  // 7) Yüz doğrulaması (yüz tanıma değildir): göz hizasında solda ve sağda birer koyu
  //    yüz hattı (göz/kaş) yoksa bu ten bölgesi yüz sayılmaz (kahve köpüğü, ahşap, kum…)
  const fcx2 = (fb[0] + fb[2]) / 2;
  let left = 0, right = 0;
  for (let i = 0; i < n; i++) {
    if (cls[i] !== 1) continue;
    const y = (i / W) | 0, rel = (y - fb[1]) / fh2, dx = ((i % W) - fcx2) / fw2;
    if (rel < 0.18 || rel > 0.6) continue;
    if (dx < -0.08 && dx > -0.5) left++;
    else if (dx > 0.08 && dx < 0.5) right++;
  }
  const minEye = F * F * 0.6;
  if (left < minEye || right < minEye || Math.min(left, right) < Math.max(left, right) * 0.2) return { cls, valid: false };
  return { cls, valid: true };
}

function removeSmallClass(cls: Int8Array, W: number, H: number, k: number, minA: number) {
  const seen = new Uint8Array(W * H);
  for (let s0 = 0; s0 < cls.length; s0++) {
    if (cls[s0] !== k || seen[s0]) continue;
    const comp: number[] = [s0];
    seen[s0] = 1;
    for (let j = 0; j < comp.length; j++) {
      const p = comp[j], x = p % W, y = (p / W) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1])
        if (q >= 0 && cls[q] === k && !seen[q]) { seen[q] = 1; comp.push(q); }
    }
    if (comp.length < minA) for (const p of comp) cls[p] = 0;
  }
}

/** k sınıfının bileşenlerinden, r piksel içinde near sınıfına değmeyenleri fallback sınıfına çevirir. */
function keepIfNear(cls: Int8Array, W: number, H: number, k: number, near: number, r: number, fallback: number) {
  const seen = new Uint8Array(W * H);
  for (let s0 = 0; s0 < cls.length; s0++) {
    if (cls[s0] !== k || seen[s0]) continue;
    const comp: number[] = [s0];
    seen[s0] = 1;
    let touch = false;
    for (let j = 0; j < comp.length; j++) {
      const p = comp[j], x = p % W, y = (p / W) | 0;
      if (!touch)
        for (let dy = -r; dy <= r && !touch; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && xx < W && yy >= 0 && yy < H && cls[yy * W + xx] === near) { touch = true; break; }
          }
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1])
        if (q >= 0 && cls[q] === k && !seen[q]) { seen[q] = 1; comp.push(q); }
    }
    // diş bandı yatay bir şerittir (gülümseme); yuvarlak parlak leke diş değildir
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const p of comp) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const wide = x1 - x0 + 1 >= 1.6 * (y1 - y0 + 1);
    if (!touch || !wide) for (const p of comp) cls[p] = fallback;
  }
}

/** Oklab dizisi üzerinde hızlı bilateral süzgeç (aralık ağırlığı tablodan; dönüşüm yok). */
export function bilateralLab(lab: Float32Array, W: number, H: number, r: number, sigma: number): Float32Array {
  const out = new Float32Array(lab.length);
  const ss = 2 * (r / 1.5) ** 2;
  const sp: number[] = [], ox: number[] = [], oy: number[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { sp.push(Math.exp(-(dx * dx + dy * dy) / ss)); ox.push(dx); oy.push(dy); }
  // aralık tablosu: d² ∈ [0, 9σ²] → 1024 adım
  const maxD = 9 * sigma * sigma, Q = 1024 / maxD;
  const lut = new Float32Array(1025);
  for (let q = 0; q <= 1024; q++) lut[q] = Math.exp(-(q / Q) / (2 * sigma * sigma));
  const T = sp.length;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, L0 = lab[i * 3], a0 = lab[i * 3 + 1], b0 = lab[i * 3 + 2];
      let sL = 0, sa = 0, sb = 0, sw = 0;
      const inner = x >= r && x < W - r && y >= r && y < H - r;
      for (let t = 0; t < T; t++) {
        let xx = x + ox[t], yy = y + oy[t];
        if (!inner) { xx = xx < 0 ? 0 : xx >= W ? W - 1 : xx; yy = yy < 0 ? 0 : yy >= H ? H - 1 : yy; }
        const j = (yy * W + xx) * 3;
        const dL = lab[j] - L0, da = lab[j + 1] - a0, db = lab[j + 2] - b0;
        const d2 = dL * dL + da * da + db * db;
        if (d2 >= maxD) continue;
        const w = sp[t] * lut[(d2 * Q) | 0];
        sL += lab[j] * w; sa += lab[j + 1] * w; sb += lab[j + 2] * w; sw += w;
      }
      out[i * 3] = sL / sw; out[i * 3 + 1] = sa / sw; out[i * 3 + 2] = sb / sw;
    }
  return out;
}

/**
 * Klasik Kuwahara süzgeci (yalnızca yöntem karşılaştırması için): her pikselde dört
 * çeyrek pencereden varyansı en düşük olanın ortalaması — "boyalı" düz alanlar üretir.
 */
export function kuwahara(img: RgbaImage, r: number): RgbaImage {
  const { width: W, height: H, data } = img;
  const out = new Uint8ClampedArray(data.length);
  // toplamlı alan tabloları (R, G, B, Y²)
  const S = (W + 1) * (H + 1);
  const sr = new Float64Array(S), sg = new Float64Array(S), sb = new Float64Array(S), sy = new Float64Array(S), sy2 = new Float64Array(S);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, k = (y + 1) * (W + 1) + x + 1;
      const Y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sr[k] = data[i] + sr[k - 1] + sr[k - W - 1] - sr[k - W - 2];
      sg[k] = data[i + 1] + sg[k - 1] + sg[k - W - 1] - sg[k - W - 2];
      sb[k] = data[i + 2] + sb[k - 1] + sb[k - W - 1] - sb[k - W - 2];
      sy[k] = Y + sy[k - 1] + sy[k - W - 1] - sy[k - W - 2];
      sy2[k] = Y * Y + sy2[k - 1] + sy2[k - W - 1] - sy2[k - W - 2];
    }
  const box = (t: Float64Array, x0: number, y0: number, x1: number, y1: number) => t[(y1 + 1) * (W + 1) + x1 + 1] - t[y0 * (W + 1) + x1 + 1] - t[(y1 + 1) * (W + 1) + x0] + t[y0 * (W + 1) + x0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let best = Infinity, br = 0, bg = 0, bb = 0;
      for (const [qx0, qy0, qx1, qy1] of [[x - r, y - r, x, y], [x, y - r, x + r, y], [x - r, y, x, y + r], [x, y, x + r, y + r]]) {
        const x0 = Math.max(0, qx0), y0 = Math.max(0, qy0), x1 = Math.min(W - 1, qx1), y1 = Math.min(H - 1, qy1);
        const n = (x1 - x0 + 1) * (y1 - y0 + 1);
        const m = box(sy, x0, y0, x1, y1) / n, v = box(sy2, x0, y0, x1, y1) / n - m * m;
        if (v < best) { best = v; br = box(sr, x0, y0, x1, y1) / n; bg = box(sg, x0, y0, x1, y1) / n; bb = box(sb, x0, y0, x1, y1) / n; }
      }
      const i = (y * W + x) * 4;
      out[i] = br; out[i + 1] = bg; out[i + 2] = bb; out[i + 3] = data[i + 3];
    }
  return { width: W, height: H, data: out };
}

/** Ten maskesinden yüz kutusu: kaba ızgarada (uzun kenar ≈ 96) blok çoğunluğu + faceRegion. */
function coarseFace(skin: Uint8Array, W: number, H: number): Uint8Array | null {
  const k = Math.max(1, Math.round(Math.max(W, H) / 96));
  const gw = Math.ceil(W / k), gh = Math.ceil(H / k);
  const g = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      let c = 0, t = 0;
      for (let y = gy * k; y < Math.min(H, gy * k + k); y++) for (let x = gx * k; x < Math.min(W, gx * k + k); x++) { c += skin[y * W + x]; t++; }
      g[gy * gw + gx] = c * 2 > t ? 1 : 0;
    }
  const f = faceRegion(g, gw, gh);
  if (!f) return null;
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (f[Math.min(gh - 1, (y / k) | 0) * gw + Math.min(gw - 1, (x / k) | 0)]) out[y * W + x] = 1;
  return out;
}

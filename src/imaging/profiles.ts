/**
 * Dönüştürme profilleri ve zorluk seviyeleri (v0.3.0).
 *
 * Profiller yalnızca isim değildir: her biri küçültme yöntemini, kenar koruyan
 * yumuşatmanın gücünü, ince koyu detay eşiklerini, ten / kenar / yüz
 * ağırlıklarını, ton ve doygunluk ayarlarını, renk birleştirme ve bölge temizliği
 * eşiklerini ve monokrom ton eşlemesini AYRI AYRI belirler.
 *
 * Not: Bu bir yapay zekâ stil dönüştürmesi değildir; tamamen kurallı, cihaz
 * üzerinde çalışan görüntü işlemedir.
 */

export type ProfileId = 'portre' | 'anime' | 'pastel' | 'retro' | 'manzara' | 'genel';

export interface ColorProfileParams {
  /** Kenar koruyan yumuşatma (bilateral) gücü 0..1 (0 = kapalı). */
  smooth: number;
  downscale: 'area' | 'detail' | 'mode' | 'flat';
  minorityMin: number;
  darkDelta: number;
  edgeDelta: number;
  /** Palet seçiminde kenar/detay hücrelerine ek ağırlık. */
  edgeWeight: number;
  /** Ten tonu hücrelerine ek ağırlık (yüze daha çok renk ayrılır). */
  skinBoost: number;
  /** En büyük merkezî ten bölgesine (yüz tahmini) ek ağırlık çarpanı. */
  faceBoost: number;
  contrast: number;
  saturation: number;
  brightness: number;
  /** Gölgeleri yumuşakça açma (0..0.3): sert, simsiyah gölge bantlarını önler. */
  shadowLift: number;
  mergeDelta: number;
  minRegion: number;
  protectDelta: number;
  /** Detay hücrelerinde (göz, kaş…) koruma için daha düşük ΔE eşiği. */
  protectDetail: number;
}

export interface MonoProfileParams {
  smooth: number;
  clahe: number;
  sharpen: number;
  /** Hücre içi ince koyu/açık detayın vurgulanması 0..1. */
  detailBias: number;
  mapping: 'tone' | 'equalize' | 'uniform';
  /** Orta ton eğrisi (<1 açar, >1 koyulaştırır). */
  gamma: number;
  /** Yüzdelik germe uçları. */
  lowPct: number;
  highPct: number;
  /** Benek temizliği gücü: 0 kapalı, 1 tekil, 2 tekil + çizgisel salınım. */
  despeckle: 0 | 1 | 2;
  /** Parlak ve koyu uçlarda yumuşak sıkıştırma (0 kapalı .. 1 güçlü): yüzde patlamış beyaz ve
   *  simsiyah düz alanları önler; tonlar uçlarda kırpılmak yerine kademelenir. */
  knee: number;
  symbolSet: string;
}

export interface Profile {
  id: ProfileId;
  name: string;
  description: string;
  color: ColorProfileParams;
  mono: MonoProfileParams;
}

const C = (p: Partial<ColorProfileParams>): ColorProfileParams => ({
  smooth: 0.35, downscale: 'detail', minorityMin: 0.2, darkDelta: 0.12, edgeDelta: 0.09,
  edgeWeight: 1.5, skinBoost: 2, faceBoost: 1, contrast: 0, saturation: 0, brightness: 0, shadowLift: 0,
  mergeDelta: 3, minRegion: 3, protectDelta: 22, protectDetail: 10, ...p,
});
const Mo = (p: Partial<MonoProfileParams>): MonoProfileParams => ({
  smooth: 0.35, clahe: 0.25, sharpen: 0.3, detailBias: 0.5, mapping: 'tone', gamma: 1, lowPct: 0.01, highPct: 0.99,
  despeckle: 2, symbolSet: 'ton8', knee: 0.25, ...p,
});

export const PROFILES: Record<ProfileId, Profile> = {
  portre: {
    id: 'portre', name: 'Gerçekçi Portre',
    description: 'Ten yumuşatma, göz/kaş/dudak detay koruma, yüze daha fazla renk, doğal gölgeler.',
    color: C({ smooth: 0.6, minorityMin: 0.17, darkDelta: 0.095, edgeDelta: 0.085, edgeWeight: 2.5, skinBoost: 3, faceBoost: 2.2, saturation: 0, shadowLift: 0, mergeDelta: 2.5, minRegion: 3, protectDetail: 7 }),
    mono: Mo({ smooth: 0.55, clahe: 0.18, sharpen: 0.4, detailBias: 0.75, gamma: 0.95, lowPct: 0.005, highPct: 0.995, knee: 0.55 }),
  },
  anime: {
    id: 'anime', name: 'Animasyon İllüstrasyonu',
    description: 'Düz renk alanları, keskin konturlar, gözlerdeki parlamalar korunur.',
    color: C({ smooth: 0.12, minorityMin: 0.14, darkDelta: 0.07, edgeDelta: 0.05, edgeWeight: 2, skinBoost: 1.5, faceBoost: 1.4, contrast: 0.04, saturation: 0.04, mergeDelta: 5, minRegion: 3, protectDetail: 6 }),
    mono: Mo({ smooth: 0.1, clahe: 0.1, sharpen: 0.2, detailBias: 0.8, despeckle: 2, symbolSet: 'ton6' }),
  },
  pastel: {
    id: 'pastel', name: 'Pastel İllüstrasyon',
    description: 'Yumuşak geçişler, düşük doygunluk, açık tonlar; sert gölge yok.',
    color: C({ smooth: 0.3, minorityMin: 0.22, darkDelta: 0.14, edgeWeight: 1.2, skinBoost: 2, contrast: -0.06, saturation: -0.12, brightness: 0.02, shadowLift: 0.05, mergeDelta: 4.5, minRegion: 4 }),
    mono: Mo({ smooth: 0.3, clahe: 0.15, sharpen: 0.15, detailBias: 0.4, gamma: 0.85, symbolSet: 'ton6' }),
  },
  retro: {
    id: 'retro', name: 'Retro Piksel Sanatı',
    description: 'En sık renk ile küçültme: piksel blokları ve sınırlı palet aynen korunur.',
    color: C({ smooth: 0, downscale: 'mode', edgeWeight: 0.5, skinBoost: 1, faceBoost: 1, mergeDelta: 1.5, minRegion: 1, protectDetail: 0 }),
    mono: Mo({ smooth: 0, clahe: 0, sharpen: 0, detailBias: 0, mapping: 'equalize', despeckle: 0, symbolSet: 'ton6', knee: 0 }),
  },
  manzara: {
    id: 'manzara', name: 'Manzara',
    description: 'Gökyüzü geçişleri dengeli; ağaç, bina ve ufuk detayları korunur.',
    color: C({ smooth: 0.35, darkDelta: 0.15, edgeWeight: 1.3, skinBoost: 1, saturation: 0.06, contrast: 0.03, mergeDelta: 3, minRegion: 3 }),
    mono: Mo({ smooth: 0.3, clahe: 0.4, sharpen: 0.3, detailBias: 0.4, symbolSet: 'ton8' }),
  },
  genel: {
    id: 'genel', name: 'Genel Fotoğraf',
    description: 'Her tür fotoğraf için dengeli ayarlar.',
    color: C({}),
    mono: Mo({}),
  },
};

export interface Level {
  id: 'cok-kolay' | 'kolay' | 'orta' | 'zor' | 'uzman' | 'usta' | 'ekstrem';
  name: string;
  longSide: number;
  colors: [number, number];
  /** Bu seviyede bölüm bölüm boyama sunulur. */
  sections: boolean;
}

export const LEVELS: Level[] = [
  { id: 'cok-kolay', name: 'Çok Kolay', longSide: 40, colors: [8, 12], sections: false },
  { id: 'kolay', name: 'Kolay', longSide: 60, colors: [12, 16], sections: false },
  { id: 'orta', name: 'Orta', longSide: 80, colors: [16, 24], sections: false },
  { id: 'zor', name: 'Zor', longSide: 120, colors: [24, 36], sections: true },
  { id: 'uzman', name: 'Uzman', longSide: 200, colors: [32, 48], sections: true },
  { id: 'usta', name: 'Usta', longSide: 300, colors: [48, 64], sections: true },
  { id: 'ekstrem', name: 'Ekstrem', longSide: 400, colors: [64, 96], sections: true },
];

export const MAX_LONG_SIDE = 400;
export const MAX_COLORS = 96;

/** Uzun kenara göre seviye (bağımsız ayarlanmış çözünürlükler için en yakın seviye). */
export function levelFor(longSide: number): Level {
  let best = LEVELS[0];
  for (const l of LEVELS) if (longSide >= l.longSide) best = l;
  return best;
}

/** Bölümlü boyama bu boyuttan itibaren sunulur (Zor ve üstü). */
export function sectionsAvailable(w: number, h: number): boolean {
  return Math.max(w, h) >= 120;
}

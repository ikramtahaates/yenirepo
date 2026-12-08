/**
 * Renkli Anlar — ortak veri modeli.
 *
 * İki oyun modu (color / monochrome) aynı şablon yapısını paylaşır:
 * bir hücre matrisi + bir palet. Fark yalnızca paletin ne anlattığındadır
 * (renk mi, sembol mü) ve hücrenin nasıl çizildiğindedir.
 */

/** Oyun türü. Yeni türler (ör. 'mosaic') buraya eklenir. */
export type GameKind = 'color' | 'monochrome';

/** Hücre geometrisi. MVP: yalnızca 'square'. Mimari diğerlerine hazır. */
export type Geometry = 'square' | 'dot' | 'hex' | 'triangle';

export type Difficulty = 'cok-kolay' | 'kolay' | 'orta' | 'zor' | 'uzman';

/** Boyanmayacak (kağıt rengi, numarasız) hücre değeri. */
export const BLANK = 255;

export interface ColorEntry {
  /** #rrggbb */
  hex: string;
}

export interface SymbolEntry {
  /** Sembol kimliği; modes/mono/symbols.ts içindeki tanıma karşılık gelir. */
  symbol: string;
  /** 0 = beyaz, 1 = siyah; tamamlanmış görüntüdeki ortalama mürekkep yoğunluğu. */
  ink: number;
}

export type PaletteEntry = ColorEntry | SymbolEntry;

export interface TemplateBase {
  id: string;
  kind: GameKind;
  geometry: Geometry;
  /** Tamamlandıktan sonra görünen başlık. */
  title: string;
  /** Tamamlanmadan önce görünen başlık (sürprizi bozmamak için). */
  mysteryTitle?: string;
  collection: string;
  width: number;
  height: number;
  /** Hücre değerleri: palet indeksi (0..n-1) veya BLANK. base64 + RLE kodlu. */
  cells: string;
  difficulty?: Difficulty;
  /** Tamamlanınca açılan kişisel not. */
  revealMessage?: string;
  /** ISO tarih (YYYY-MM-DD). Bu tarihten önce kilitli görünür. */
  unlockDate?: string;
  /** Galeride önizlemeyi tamamen gizle (kişisel fotoğraflar için). */
  hidden?: boolean;
  /** Aynı kaynak görselden üretilmiş diğer moddaki şablonun id'si. */
  twinId?: string;
  /** Kaynak/izin bilgisi. */
  credit?: string;
  /** Kullanıcı tarafından cihazda eklendiyse true. */
  custom?: boolean;
}

export interface ColorTemplate extends TemplateBase {
  kind: 'color';
  palette: ColorEntry[];
}

export interface MonoTemplate extends TemplateBase {
  kind: 'monochrome';
  /** Sembol sistemi kimliği (classic6, hatch8, stipple6 ...). */
  symbolSet: string;
  palette: SymbolEntry[];
}

export type Template = ColorTemplate | MonoTemplate;

/** Çözülmüş şablon: hücreler bellekte Uint8Array olarak. */
export interface DecodedTemplate<T extends Template = Template> {
  meta: T;
  cells: Uint8Array;
  /** Her palet girdisi için toplam hücre sayısı. */
  counts: Uint32Array;
  /** Boyanabilir (BLANK olmayan) hücre sayısı. */
  total: number;
}

/** Elle çizilmiş mürekkep: hücreye göre normalize (0..255) noktalar. */
export type InkStroke = number[]; // [x0,y0,x1,y1,...] 0..255

export interface Progress {
  templateId: string;
  kind: GameKind;
  /** Boyanmış hücreler, bit dizisi base64. */
  painted: string;
  paintedCount: number;
  total: number;
  /** Elle çizilmiş semboller (yalnızca monokrom + "el çizimini koru"). */
  ink?: Record<number, InkStroke[]>;
  /** Saniye cinsinden toplam aktif boyama süresi. */
  seconds: number;
  mystery: boolean;
  startedAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  sound: boolean;
  haptics: boolean;
  autoAdvance: boolean;
  /** Yeni boyamalar varsayılan olarak gizemli modda mı açılsın. */
  mysteryDefault: boolean;
  celebrations: boolean;
  /** Kalem algılandığında tek parmak sürükleme ekranı kaydırır. */
  penPansWithFinger: boolean;
  /** Monokrom: kalemle çizim modu ('tap' = otomatik yerleştirme). */
  monoInput: 'tap' | 'draw';
  keepHandInk: boolean;
  penWidth: number;
  /** Monokrom tamamlanmış görüntü: gerçek semboller veya gri önizleme. */
  monoPreview: 'symbols' | 'gray';
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  sound: true,
  haptics: true,
  autoAdvance: true,
  mysteryDefault: true,
  celebrations: true,
  penPansWithFinger: true,
  monoInput: 'tap',
  keepHandInk: true,
  penWidth: 1,
  monoPreview: 'symbols',
};

export function isColor(t: Template): t is ColorTemplate {
  return t.kind === 'color';
}
export function isMono(t: Template): t is MonoTemplate {
  return t.kind === 'monochrome';
}

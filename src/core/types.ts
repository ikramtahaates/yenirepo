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

export type Difficulty = 'cok-kolay' | 'kolay' | 'orta' | 'zor' | 'uzman' | 'usta' | 'ekstrem';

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
  /** Büyük şablonlar için varsayılan oyun biçimi (Atölye'de seçilir). */
  playMode?: 'sections' | 'whole';
  /** Atölye'de kullanılan dönüştürme profili (bilgi amaçlı). */
  profile?: string;
  /** v0.3.1: 'illustration' = iki aşamalı illüstrasyon dönüşümü; style = illüstrasyon tarzı.
   *  v0.3.2: 'natural' = Doğal Piksel motoru. */
  source?: 'photo' | 'illustration' | 'natural';
  style?: string;
  /** v0.7.0: Mini Boyama Dünyası kategorisi (dostlar, lezzetler, cicekler, romantik, nesneler). */
  miniCategory?: string;
  /** v0.6.1: Anı Takvimi günlük mini eseri — atandığı gün (YYYY-AA-GG). Koleksiyon dünyalarında görünmez. */
  calendarDay?: string;
  /** v0.4.0: koleksiyon kategorisi (yoksa eski collection alanından türetilir). */
  category?: CategoryId;
  /** v0.4.0: hücre verisi ayrı dosyada; gerektiğinde yüklenir (cells boş gelir). */
  lazy?: boolean;
  /** v0.4.0: kaynak bilgisi (lisans, yazar, bağlantı). */
  license?: string;
  author?: string;
  sourceUrl?: string;
}

export type CategoryId = 'romantik' | 'minik-dostlar' | 'doga' | 'huzurlu' | 'hayal';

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
  /** v0.2.x: kısmen boyanmış hücre maskeleri (hücre başına base64). Okunur, yazılmaz. */
  masks?: Record<number, string>;
  /** v0.3.0: kısmi maskelerin kompakt ikili paketi. */
  maskPack?: { idx: string; bits: string; n: number };
  /** Bölüm bölüm boyama: etkin bölüm (0..3); tamamlanınca 4. */
  sections?: { enabled: boolean; active: number };
  /** Henüz tanınmamış el çizimleri (monokrom manuel çizim). */
  pending?: Record<number, InkStroke[]>;
  /** Son seçili palet girdisi. */
  selected?: number;
  /** Son görünüm: hücre uzayında merkez ve "ekrana sığdır" ölçeğine göre yakınlaştırma. */
  view?: { cx: number; cy: number; zoom: number };
  startedAt: number;
  updatedAt: number;
  completedAt?: number;
}

/** Boyama yöntemi: akıllı manuel boyama (fırça/kalem) veya dokunarak doldurma. */
export type InputMode = 'brush' | 'tap';

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  sound: boolean;
  haptics: boolean;
  autoAdvance: boolean;
  /** Yeni boyamalar varsayılan olarak gizemli modda mı açılsın. */
  mysteryDefault: boolean;
  celebrations: boolean;
  /** 'auto' = cihaza göre (tablet: brush, telefon: tap). Kullanıcı seçimi her zaman önceliklidir. */
  inputMode: 'auto' | InputMode;
  /** Otomatik tamamlama eşiği: 0.7 rahat, 0.85 dengeli, 0.95 hassas, 1 tamamen manuel. */
  autoFill: number;
  /** Fırça çapı, hücre kenarına oranla (yakınlaştırmadan bağımsız). */
  brushSize: number;
  /** Kalem basıncı fırça kalınlığını etkilesin (destekleyen cihazlarda). */
  pressure: boolean;
  /** Yalnızca kalem: parmaklar asla boyamaz, yalnızca kaydırır/yakınlaştırır. */
  pencilOnly: 'auto' | 'on' | 'off';
  /** Geniş ekranlarda palet konumu. v0.8.2: 'auto' = eserin tuvale en büyük sığdığı konum (yalnız
   *  ayar kaydı olmayan yeni kullanıcıda varsayılan; kayıtlı 'bottom' korunur). */
  paletteSide: 'auto' | 'bottom' | 'left' | 'right';
  keepHandInk: boolean;
  /** Monokrom el çizimi mürekkep kalınlığı çarpanı. */
  penWidth: number;
  /** Monokrom tamamlanmış görüntü: gerçek semboller veya gri önizleme. */
  monoPreview: 'symbols' | 'gray';
  /** v0.8.0: bitmiş renkler paletten gizlensin (yalnız görünüm; motor değişmez). */
  hideDoneColors: boolean;
  /** v0.8.0: büyük palet daireleri (çok renkli eserlerde ve tablette rahat seçim). */
  bigPalette: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  sound: true,
  haptics: true,
  autoAdvance: true,
  mysteryDefault: true,
  celebrations: true,
  inputMode: 'auto',
  autoFill: 0.85,
  brushSize: 0.42,
  pressure: true,
  pencilOnly: 'auto',
  paletteSide: 'auto',
  keepHandInk: true,
  penWidth: 1,
  monoPreview: 'symbols',
  hideDoneColors: false,
  bigPalette: false,
};

export const AUTO_FILL_LEVELS: { value: number; label: string; hint: string }[] = [
  { value: 0.7, label: 'Rahat', hint: '%70' },
  { value: 0.85, label: 'Dengeli', hint: '%85' },
  { value: 0.95, label: 'Hassas', hint: '%95' },
  { value: 1, label: 'Tamamen manuel', hint: '%100' },
];

export function isColor(t: Template): t is ColorTemplate {
  return t.kind === 'color';
}
export function isMono(t: Template): t is MonoTemplate {
  return t.kind === 'monochrome';
}

/** v0.4.0 koleksiyon kategorileri. Eski koleksiyonlar (v0.1–v0.3) kategorilere eşlenir; kimlikleri değişmez. */
import type { CategoryId, Template } from '../core/types';

export interface Category { id: CategoryId; name: string; description: string }

export const CATEGORIES: Category[] = [
  { id: 'romantik', name: 'Romantik Anlar', description: 'Gün batımları, buluşmalar, küçük aşk sahneleri' },
  { id: 'minik-dostlar', name: 'Minik Dostlar', description: 'Kediler, köpekler, tavşanlar ve sevimli dostlar' },
  { id: 'doga', name: 'Doğa ve Manzara', description: 'Dağlar, göller, çiçekler, deniz ve kar' },
  { id: 'huzurlu', name: 'Huzurlu Köşeler', description: 'Kahve, kitaplar, yağmurlu pencere, sıcak ev' },
  { id: 'hayal', name: 'Hayal Dünyası', description: 'Büyülü ormanlar, şatolar, ay ve yıldızlar' },
];

const LEGACY: Record<string, CategoryId> = {
  doga: 'doga', cozy: 'huzurlu', hayvanlar: 'minik-dostlar', sanat: 'hayal', romantik: 'romantik',
  'm-hayvanlar': 'minik-dostlar', 'm-botanik': 'doga', 'm-cozy': 'huzurlu', 'm-sanat': 'hayal',
};

/** Şablonun kategorisi; kişisel (Bize Özel) şablonlar kategorisizdir. */
export function categoryOf(t: Template): CategoryId | undefined {
  return t.category ?? LEGACY[t.collection];
}

export const categoryById = (id: string) => CATEGORIES.find((c) => c.id === id);

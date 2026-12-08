import type { GameKind } from '../core/types';

export interface Collection {
  id: string;
  kind: GameKind;
  name: string;
  description: string;
  /** Kişisel/gizli koleksiyon: önizlemeler her zaman gizli */
  private?: boolean;
}

export const COLLECTIONS: Collection[] = [
  { id: 'doga', kind: 'color', name: 'Doğa ve Manzaralar', description: 'Gün batımları, deniz fenerleri, gökyüzü' },
  { id: 'cozy', kind: 'color', name: 'Cozy Yaşam', description: 'Kahve, kitap ve yağmurlu günler' },
  { id: 'hayvanlar', kind: 'color', name: 'Sevimli Hayvanlar', description: 'Kediler, tavşanlar ve dostları' },
  { id: 'sanat', kind: 'color', name: 'Sanatsal', description: 'Vitray, geometri ve fantastik dünyalar' },
  { id: 'romantik', kind: 'color', name: 'Romantik', description: 'İkimize dair küçük sahneler' },
  { id: 'bize-ozel', kind: 'color', name: 'Bize Özel', description: 'Fotoğraflarımızdan gizemli boyamalar', private: true },
  { id: 'm-hayvanlar', kind: 'monochrome', name: 'Hayvanlar', description: 'Mürekkeple kediler, baykuşlar' },
  { id: 'm-botanik', kind: 'monochrome', name: 'Botanik', description: 'Güller, yapraklar, buketler' },
  { id: 'm-cozy', kind: 'monochrome', name: 'Cozy Yaşam', description: 'Kahve, mum ve kitaplar' },
  { id: 'm-sanat', kind: 'monochrome', name: 'Sanat ve Manzara', description: 'Ay ışığı, mimari, eskizler' },
  { id: 'm-bize-ozel', kind: 'monochrome', name: 'Bize Özel', description: 'Anılarımızın siyah-beyaz hâli', private: true },
];

export const collectionById = (id: string) => COLLECTIONS.find((c) => c.id === id);

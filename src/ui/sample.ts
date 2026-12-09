/**
 * v0.8.0 önizleme ortamı için örnek veriler. Yalnız yayın adresi dışındaki adreslerde (Cloudflare dal
 * önizlemesi, yerel sunucu) Ayarlar'da sunulur; kişisel hiçbir veri içermez. Yerleşik eserlerde gerçek
 * kayıt katmanıyla (kuşak denetimli saveProgress) ilerleme yazar; metinler açıkça "örnek" diye etiketlidir.
 */
import { decodeTemplate, encodeBits } from '../core/codec';
import { BLANK, type Progress, type Template } from '../core/types';
import { CALENDAR_TEMPLATES } from '../content/calendar';
import { collectionTemplates, ensureTemplate, MINI_TEMPLATES } from '../content/registry';
import { getFavorites, saveLetter, savePersonalCollection, saveProgress, toggleFavorite } from '../storage/db';

export const PRODUCTION_HOST = 'renkli-anlar.pages.dev';
export const isPreviewHost = () => typeof location !== 'undefined' && location.hostname !== PRODUCTION_HOST;

function progressFor(t: Template, fraction: number, now: number): Progress {
  const d = decodeTemplate(t);
  const bits = new Uint8Array(d.cells.length);
  const paintable: number[] = [];
  for (let i = 0; i < d.cells.length; i++) if (d.cells[i] !== BLANK) paintable.push(i);
  const n = Math.round(paintable.length * fraction);
  for (let k = 0; k < n; k++) bits[paintable[k]] = 1;
  const done = n >= paintable.length;
  return {
    templateId: t.id, kind: t.kind, painted: encodeBits(bits), paintedCount: n, total: paintable.length,
    seconds: Math.round(n * 0.6), mystery: false, startedAt: now - 3600_000, updatedAt: now, ...(done ? { completedAt: now } : {}),
  };
}

export async function loadSampleData(): Promise<number> {
  const now = Date.now();
  const minis = MINI_TEMPLATES;
  const picks: [Template, number][] = [
    [minis.find((t) => t.id === 'n-dostlar-uyuyan-kedi')!, 1],
    [minis.find((t) => t.id === 'n-lezzetler-cilek')!, 1],
    [minis.find((t) => t.id === 'n-cicekler-lale')!, 1],
    [minis.find((t) => t.id === 'n-romantik-kalpli-balon')!, 0.45],
    [minis.find((t) => t.id === 'n-nesneler-kitap')!, 1],
    [CALENDAR_TEMPLATES[0], 1],
    [CALENDAR_TEMPLATES[2], 0.6],
  ].filter(([t]) => !!t) as [Template, number][];
  const coll = collectionTemplates().filter((t) => !t.lazy).slice(0, 2);
  if (coll[0]) picks.push([coll[0], 1]);
  if (coll[1]) picks.push([coll[1], 0.3]);
  const lazy = collectionTemplates().find((t) => t.lazy && t.kind === 'color' && t.width * t.height < 6000);
  if (lazy) picks.push([await ensureTemplate(lazy), 0.25]);
  let k = 0;
  for (const [t, f] of picks) await saveProgress(progressFor(t, f, now - (picks.length - k++) * 60_000));
  const fav = await getFavorites();
  for (const t of [picks[0][0], picks[1][0]]) if (!fav.includes(t.id)) await toggleFavorite(t.id);
  await savePersonalCollection({ id: 'ornek-koleksiyon', name: 'Örnek koleksiyon', description: 'Önizleme için örnek veri', items: [minis[3].id, minis[12].id, minis[25].id], mystery: false, sequential: true, createdAt: now, updatedAt: now });
  await saveLetter({ id: 'ornek-mektup', title: 'Örnek mektup', body: 'Bu, tasarımı denemek için eklenmiş örnek bir metindir.\nGerçek mektuplar yalnız senin yazdıklarındır.', unlock: {}, createdAt: now });
  await saveLetter({ id: 'ornek-muhurlu', title: 'Örnek mühürlü mektup', body: 'Örnek', unlock: { templateId: minis[3].id }, createdAt: now });
  return picks.length;
}

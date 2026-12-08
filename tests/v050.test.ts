/** v0.5.0 — Sıfırlama: veri kaybı sınırları, kayıt tutarlılığı, gecikmiş kayıtların engellenmesi. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../src/storage/db';
import type { Progress, Template } from '../src/core/types';
import templates from '../src/content/generated/templates.json';

const prog = (id: string, painted: number, extra: Partial<Progress> = {}): Progress => ({
  templateId: id, kind: 'color', painted: '', paintedCount: painted, total: 100, seconds: 10, mystery: true,
  startedAt: 1, updatedAt: 2, ...extra,
});

async function seed() {
  await db.saveProgress(prog('c-balonlar', 12));
  await db.saveProgress(prog('k-m-4030920', 5, { kind: 'monochrome', pending: { 3: [] } as never, maskPack: { idx: 'AA', bits: 'AA', n: 1 } }));
  await db.saveProgress(prog('k-c-4300726', 900, { sections: { enabled: true, active: 2 } }));
  await db.saveProgress(prog('c-uyuyan-kedi', 1280, { completedAt: 3 }));
  await db.kvSet('settings', { theme: 'dark', sound: false });
  await db.kvSet('favorites', ['c-uyuyan-kedi', 'k-c-4300726']);
  await db.kvSet('personal', { recipientName: 'X' });
  await db.kvSet('surprises', ['s1']);
  await db.saveCustomTemplate({ ...(templates as Template[])[0], id: 'ozel-1', collection: 'bize-ozel', hidden: true });
}

beforeEach(async () => {
  // her test temiz bir veritabanıyla başlar
  (await db.db()).close(); // açık bağlantı silmeyi engellemesin
  db._resetDb();
  await new Promise<void>((ok, err) => { const r = indexedDB.deleteDatabase('renkli-anlar'); r.onsuccess = () => ok(); r.onerror = () => err(r.error); });
  db._resetDb();
});

describe('eseri sıfırla (tek kayıt)', () => {
  it('yalnız o eserin ilerlemesi silinir; diğer eserler, favoriler, ayarlar ve Bize Özel eserler kalır', async () => {
    await seed();
    await db.deleteProgress('k-c-4300726'); // dört bölümlü eser
    expect(await db.getProgress('k-c-4300726')).toBeUndefined();
    expect((await db.allProgress()).map((p) => p.templateId).sort()).toEqual(['c-balonlar', 'c-uyuyan-kedi', 'k-m-4030920']);
    expect(await db.getFavorites()).toContain('k-c-4300726');
    expect((await db.getSettings()).theme).toBe('dark');
    expect((await db.customTemplates()).length).toBe(1);
  });

  it('monokrom eserin bekleyen çizimleri ve kısmi maskeleri kayıtla birlikte gider', async () => {
    await seed();
    await db.deleteProgress('k-m-4030920');
    const after = await db.getProgress('k-m-4030920');
    expect(after).toBeUndefined();
  });
});

describe('uygulamayı sıfırla', () => {
  it('özet silinecekleri doğru sayar', async () => {
    await seed();
    expect(await db.dataSummary()).toEqual({ progress: 4, completed: 1, custom: 1, favorites: 2 });
  });

  it('tüm ilerleme, ayar, favori, kişiselleştirme, sürpriz ve Bize Özel eserler silinir; şema kalır', async () => {
    await seed();
    await db.resetAllData();
    expect(await db.allProgress()).toEqual([]);
    expect(await db.customTemplates()).toEqual([]);
    expect(await db.getFavorites()).toEqual([]);
    expect(await db.kvGet('personal', null)).toBeNull();
    expect(await db.kvGet('surprises', null)).toBeNull();
    expect((await db.getSettings()).theme).toBe('system'); // varsayılan
    expect(await db.dataSummary()).toEqual({ progress: 0, completed: 0, custom: 0, favorites: 0 });
    const d = await db.db();
    expect([...d.objectStoreNames].sort()).toEqual(['custom', 'kv', 'progress']);
  });

  it('sıfırlamadan sonra gecikmiş kayıtlar (açık oturum, sayfa kapanışı) eski ilerlemeyi geri getiremez', async () => {
    await seed();
    await db.resetAllData();
    expect(db.writesAreBlocked()).toBe(true);
    await db.saveProgress(prog('c-balonlar', 12));
    await db.kvSet('favorites', ['c-balonlar']);
    await db.saveCustomTemplate({ ...(templates as Template[])[0], id: 'ozel-2' });
    expect(await db.allProgress()).toEqual([]);
    expect(await db.getFavorites()).toEqual([]);
    expect(await db.customTemplates()).toEqual([]);
  });

  it('sıfırlamadan hemen önce başlamış kayıt da silinir (IndexedDB işlem sırası)', async () => {
    const pending = db.saveProgress(prog('c-balonlar', 40)); // beklenmeden
    await db.resetAllData();
    await pending;
    expect(await db.getProgress('c-balonlar')).toBeUndefined();
  });

  it('diğer sekmeye haber verilir; o sekme de yazmayı kapatır', async () => {
    const got: string[] = [];
    const stop = db.onExternalReset(() => got.push('reset'));
    await db.resetAllData();
    await new Promise((r) => setTimeout(r, 50));
    stop();
    expect(got).toEqual(['reset']);
  });

  it('yeniden açılışta (yeni sekme) veritabanı boş ve yazılabilir: yeni ilerleme normal kaydedilir', async () => {
    await seed();
    await db.resetAllData();
    (await db.db()).close();
    db._resetDb(); // sayfa yeniden yüklendi
    expect(await db.allProgress()).toEqual([]);
    await db.saveProgress(prog('c-balonlar', 1));
    expect((await db.getProgress('c-balonlar'))?.paintedCount).toBe(1);
  });

  it('sıfırlama öncesi alınan yedek her şeyi geri getirebilir', async () => {
    await seed();
    const backup = await db.exportBackup(true);
    await db.resetAllData();
    (await db.db()).close();
    db._resetDb();
    const r = await db.importBackup(backup);
    expect(r).toEqual({ progress: 4, custom: 1 });
    expect(await db.getFavorites()).toEqual(['c-uyuyan-kedi', 'k-c-4300726']);
  });
});

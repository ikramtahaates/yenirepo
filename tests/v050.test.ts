/** v0.5.0 — Sıfırlama: veri kaybı sınırları, kayıt tutarlılığı, gecikmiş kayıtların engellenmesi. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    expect(d.version).toBe(1); // şema yükseltmesi yok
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
    vi.resetModules();
    const B = await import('../src/storage/db'); // ayrı sekme
    await B.db();
    const got: string[] = [];
    const stop = B.onExternalReset(() => got.push('reset'));
    await db.resetAllData();
    await new Promise((r) => setTimeout(r, 50));
    stop();
    expect(got).toEqual(['reset']);
    expect(B.writesAreBlocked()).toBe(true);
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

describe('diğer sekmelerden gecikmeli kayıt (sıfırlama kuşağı)', () => {
  /** Ayrı bir sekme: depolama modülünün bağımsız bir kopyası, aynı veritabanı. */
  async function tab() {
    vi.resetModules();
    const m = await import('../src/storage/db');
    await m.db();
    return m;
  }

  it('haber hiç ulaşmasa da: sıfırlamadan sonra diğer sekmenin kaydı yazılmaz ve sekme yeniden başlatılır', async () => {
    await seed();
    const B = await tab();
    const stale: string[] = [];
    B.onExternalReset(() => stale.push('yeniden yükle'));
    await db.resetAllData();
    // B haberi henüz almadı (BroadcastChannel eşzamansız); doğrudan yazmayı dener
    expect(B.writesAreBlocked()).toBe(false);
    await B.saveProgress(prog('c-balonlar', 99));
    await B.kvSet('favorites', ['c-balonlar']);
    await B.saveCustomTemplate({ ...(templates as Template[])[0], id: 'ozel-b' });
    await B.toggleFavorite('x');
    expect(await db.allProgress()).toEqual([]);
    expect(await db.customTemplates()).toEqual([]);
    expect(await db.getFavorites()).toEqual([]);
    expect(B.writesAreBlocked()).toBe(true);
    expect(stale.length).toBeGreaterThanOrEqual(1);
  });

  it('BroadcastChannel hiç yokken de koruma çalışır', async () => {
    await seed();
    const BC = globalThis.BroadcastChannel;
    // @ts-expect-error: haber kanalı olmayan tarayıcı benzetimi
    globalThis.BroadcastChannel = undefined;
    try {
      const B = await tab();
      let stale = 0;
      B.onExternalReset(() => stale++);
      await db.resetAllData();
      await new Promise((r) => setTimeout(r, 30));
      await B.saveProgress(prog('k-c-4300726', 900, { sections: { enabled: true, active: 2 } }));
      expect(await db.getProgress('k-c-4300726')).toBeUndefined();
      expect(stale).toBe(1);
    } finally { globalThis.BroadcastChannel = BC; }
  });

  it('eşzamanlı yarış: kayıtlar sıfırlamayla aynı anda sıraya girse de sonunda hiçbiri kalmaz', async () => {
    for (let round = 0; round < 12; round++) {
      await seed();
      const B = await tab();
      const C = await tab();
      const jobs: Promise<unknown>[] = [];
      for (let k = 0; k < 6; k++) {
        if (k === round % 6) jobs.push(db.resetAllData());
        jobs.push(B.saveProgress(prog(`b-${k}`, k + 1)), C.saveProgress(prog(`c-${k}`, k + 1)), B.kvSet('settings', { theme: 'dark' }));
      }
      await Promise.all(jobs);
      // Sıfırlamadan sonra kaydı yazılmış sekme kalmamalı: önce yazılanlar silindi, sonra gelenler reddedildi
      const left = await db.allProgress();
      expect(left, `tur ${round}`).toEqual([]);
      expect(await db.kvGet('settings', null), `tur ${round}`).toBeNull();
      // sonraki tur için temiz başlangıç
      (await db.db()).close(); db._resetDb();
    }
  });

  it('sıfırlamadan sonra açılan yeni sekme yeni kuşakta normal yazar; eski sekme yazamaz', async () => {
    const Old = await tab();
    await db.resetAllData();
    const Fresh = await tab();
    await Fresh.saveProgress(prog('c-balonlar', 3));
    await Old.saveProgress(prog('c-deniz-feneri', 7));
    expect((await Fresh.allProgress()).map((p) => p.templateId)).toEqual(['c-balonlar']);
  });

  it('bağlantı kapanıp yeniden açılsa da eski sekme yeni kuşağı benimsemez', async () => {
    const B = await tab();
    await db.resetAllData();
    // B'nin bağlantısı (ör. sürüm değişikliği isteğiyle) kapanır ve yeniden açılır
    (await B.db()).close();
    await new Promise<void>((ok) => { const r = indexedDB.open('renkli-anlar', 1); r.onsuccess = () => { r.result.close(); ok(); }; });
    await B.saveProgress(prog('c-balonlar', 5));
    expect(await db.getProgress('c-balonlar')).toBeUndefined();
    expect(B.writesAreBlocked()).toBe(true);
  });

  it('eski sekmeden yedek geri yükleme reddedilir, veri karışmaz', async () => {
    await seed();
    const backup = await db.exportBackup(true);
    const B = await tab();
    await db.resetAllData();
    await expect(B.importBackup(backup)).rejects.toThrow(/başka bir pencerede sıfırlandı/);
    expect(await db.allProgress()).toEqual([]);
  });

  it('sıfırlama kuşağı kullanıcı verisi değildir: yedeğe girmez, yedekten de gelmez', async () => {
    await seed();
    await db.resetAllData();
    (await db.db()).close(); db._resetDb();
    const b = await db.exportBackup(true);
    expect(Object.keys(b.kv)).toEqual([]);
    expect(b.progress).toEqual([]);
    expect(await db.kvGet(db.GEN_KEY, 0)).toBe(1);
    // Kuşak taşıyan sahte bir yedek kuşağı geri alamaz
    await db.importBackup({ ...b, kv: { [db.GEN_KEY]: 0, settings: { theme: 'dark' } } });
    expect(await db.kvGet(db.GEN_KEY, 0)).toBe(1);
    expect((await db.getSettings()).theme).toBe('dark');
  });
});


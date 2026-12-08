import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import * as db from '../src/storage/db';
import { createPack, openPack, packNeedsPassword } from '../src/storage/pack';
import templates from '../src/content/generated/templates.json';
import type { Progress, Template } from '../src/core/types';

const prog = (id: string, painted: number, done = false): Progress => ({
  templateId: id, kind: 'color', painted: '', paintedCount: painted, total: 100, seconds: 10, mystery: true,
  startedAt: 1, updatedAt: 2, ...(done ? { completedAt: 3 } : {}),
});

describe('IndexedDB kayıt', () => {
  it('ilerleme kaydet/oku, ayarlar varsayılanla birleşir', async () => {
    await db.saveProgress(prog('a', 5));
    expect((await db.getProgress('a'))?.paintedCount).toBe(5);
    await db.kvSet('settings', { sound: false });
    const s = await db.getSettings();
    expect(s.sound).toBe(false);
    expect(s.autoAdvance).toBe(true);
  });
  it('favori aç/kapa', async () => {
    expect(await db.toggleFavorite('x')).toContain('x');
    expect(await db.toggleFavorite('x')).not.toContain('x');
  });
  it('yedek: dışa aktar → birleştirerek geri yükle (daha ileri ilerleme kazanır)', async () => {
    await db.saveProgress(prog('b', 50));
    const backup = await db.exportBackup();
    await db.saveProgress(prog('b', 10)); // cihazda gerileme simülasyonu
    await db.saveProgress(prog('c', 70)); // yedekte olmayan yeni ilerleme
    const r = await db.importBackup(backup);
    expect(r.progress).toBeGreaterThanOrEqual(1);
    expect((await db.getProgress('b'))?.paintedCount).toBe(50);
    expect((await db.getProgress('c'))?.paintedCount).toBe(70); // silinmedi
  });
  it('yanlış dosya reddedilir', async () => {
    await expect(db.importBackup({} as never)).rejects.toThrow();
  });
});

describe('kişisel paket', () => {
  const t = (templates as Template[]).slice(0, 2);
  it('şifresiz paket gidiş-dönüş', async () => {
    const text = await createPack({ name: 'Biz', templates: t });
    expect(packNeedsPassword(text)).toBe(false);
    expect((await openPack(text)).templates.length).toBe(2);
  });
  it('şifreli paket: doğru parola açar, yanlış parola açamaz, içerik okunmaz', async () => {
    const text = await createPack({ name: 'Gizli', templates: t }, 'kahve-ve-yagmur');
    expect(packNeedsPassword(text)).toBe(true);
    expect(text).not.toContain(t[0].title);
    expect((await openPack(text, 'kahve-ve-yagmur')).name).toBe('Gizli');
    await expect(openPack(text, 'yanlis')).rejects.toThrow('Parola');
  });
});

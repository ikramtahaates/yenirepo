/**
 * Koleksiyon paketleri (.renkli.json): kişisel boyamaları sunucuya yüklemeden
 * paylaşmanın yolu. Hazırlayan Atölye'de üretir, dosyayı özel bir kanaldan
 * (ör. mesajla) gönderir; alan kişi Sürprizler → Paket içe aktar ile ekler.
 *
 * İsteğe bağlı şifreleme: AES-GCM 256, anahtar PBKDF2-SHA256 (210.000 tur) ile
 * paroladan türetilir. Parolasız paketi ele geçiren herkes açabilir.
 */
import { base64ToBytes, bytesToBase64 } from '../core/codec';
import type { Template } from '../core/types';
import type { Letter, PersonalCollection, SpecialDay } from '../core/personal';

/**
 * v0.7.0 hediye paketi: v1 alanlarına (ad, not, eserler) ek olarak kişisel koleksiyonlar, gizli
 * mektuplar, özel günler ve isteğe bağlı kişiselleştirme taşır. Dış dosya biçimi ve şifreleme aynıdır
 * (eski uygulama yeni paketteki eserleri yine okur; yeni alanları yok sayar). Eski paketler okunur.
 */
export interface PackPayload {
  name: string;
  note?: string;
  templates: Template[];
  format?: 2;
  collections?: PersonalCollection[];
  letters?: Letter[];
  specialDays?: SpecialDay[];
  personal?: Record<string, unknown>;
}

interface PackFile {
  app: 'renkli-anlar-paket';
  version: 1;
  encrypted: boolean;
  payload?: PackPayload;
  salt?: string;
  iv?: string;
  data?: string;
}

async function keyFrom(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 210_000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function createPack(payload: PackPayload, passphrase?: string): Promise<string> {
  if (!passphrase) return JSON.stringify({ app: 'renkli-anlar-paket', version: 1, encrypted: false, payload } satisfies PackFile);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(passphrase, salt);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload))));
  return JSON.stringify({ app: 'renkli-anlar-paket', version: 1, encrypted: true, salt: bytesToBase64(salt), iv: bytesToBase64(iv), data: bytesToBase64(data) } satisfies PackFile);
}

export function packNeedsPassword(text: string): boolean {
  try { return !!(JSON.parse(text) as PackFile).encrypted; } catch { return false; }
}

export async function openPack(text: string, passphrase?: string): Promise<PackPayload> {
  let f: PackFile;
  try { f = JSON.parse(text); } catch { throw new Error('Dosya okunamadı.'); }
  if (f.app !== 'renkli-anlar-paket') throw new Error('Bu bir Renkli Anlar paketi değil.');
  if (!f.encrypted) return validate(f.payload!);
  if (!passphrase) throw new Error('Bu paket parola korumalı.');
  try {
    const key = await keyFrom(passphrase, base64ToBytes(f.salt!));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(f.iv!) as BufferSource }, key, base64ToBytes(f.data!) as BufferSource);
    return validate(JSON.parse(new TextDecoder().decode(plain)));
  } catch {
    throw new Error('Parola yanlış ya da dosya bozuk.');
  }
}

const str = (x: unknown, max: number) => typeof x === 'string' && x.length <= max;
function validate(p: PackPayload): PackPayload {
  if (!p || !Array.isArray(p.templates)) throw new Error('Paket içeriği geçersiz.');
  const bad = () => { throw new Error('Paket içeriği geçersiz.'); };
  for (const c of p.collections ?? []) if (!str(c.id, 80) || !str(c.name, 200) || !Array.isArray(c.items) || !c.items.every((i) => str(i, 120))) bad();
  for (const l of p.letters ?? []) if (!str(l.id, 80) || !str(l.title, 200) || !str(l.body, 20_000) || typeof l.unlock !== 'object') bad();
  for (const d of p.specialDays ?? []) if (!str(d.id, 80) || !str(d.title, 200) || !/^(\d{4}-)?\d{2}-\d{2}$/.test(d.date)) bad();
  if (p.personal !== undefined && (typeof p.personal !== 'object' || Array.isArray(p.personal))) bad();
  for (const t of p.templates) {
    if (!t.id || !t.cells || !t.palette || !(t.width > 0) || !(t.height > 0) || (t.kind !== 'color' && t.kind !== 'monochrome'))
      throw new Error('Pakette geçersiz bir boyama var.');
    if (t.width > 400 || t.height > 400 || t.palette.length > 96) throw new Error('Pakette desteklenmeyen boyutta bir boyama var.');
  }
  return p;
}

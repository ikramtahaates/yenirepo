export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** iOS'ta "Fotoğraflara kaydet" için paylaşım sayfası; yoksa indirme. */
export async function shareOrDownload(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch { /* iptal */ }
  }
  downloadBlob(blob, name);
}

export function formatDuration(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 1) return '1 dakikadan az';
  if (m < 60) return `${m} dakika`;
  return `${Math.floor(m / 60)} saat ${m % 60} dakika`;
}

export function slug(s: string) {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', İ: 'i' };
  return s.toLowerCase().replace(/[çğıöşüİ]/g, (c) => map[c] ?? c).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'boyama';
}

export function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

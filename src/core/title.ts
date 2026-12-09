/** v0.8.0: kullanıcıya görünen adlar. Teknik kimlik ve dosya adları hiçbir zaman başlık olarak görünmez. */
// Teknik dosya adları (iPhone fotoğraf kimlikleri, IMG_1234…) hiçbir zaman başlık olarak görünmez
export const TECH = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}.*|[0-9a-f]{16,}|(?:img|dsc|dscn|pxl|mvimg|photo|image|screenshot|ekran resmi|whatsapp image|signal)[\s_-]*\d[\w\s.()-]*|[\d_\s.-]+|u-[a-z0-9]+(?:-[cm])?|k-[cm]-\d+|n-[a-z]+-[a-z-]+|t-\d{4}-\d{2}-\d{2})$/i;
export function cleanTitle(title: string | undefined, fallback = 'Bize Özel Bir Anı'): string {
  const s = (title ?? '').trim();
  return !s || TECH.test(s) ? fallback : s;
}


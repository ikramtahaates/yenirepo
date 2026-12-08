/**
 * Cihaza göre başlangıç tercihi. Yalnızca ilk varsayılanı belirler;
 * kullanıcının boyama ekranındaki seçimi her zaman önceliklidir ve kaydedilir.
 *
 *  - Kısa kenarı 600 CSS pikselden küçük ekran (telefon, yatay telefon dahil) → 'tap'
 *  - Tablet / masaüstü → 'brush' (akıllı manuel boyama)
 */
import type { InputMode } from '../core/types';

export function shortSide(): number {
  if (typeof window === 'undefined') return 1024;
  return Math.min(window.innerWidth || 1024, window.innerHeight || 1024);
}

export function isTabletLike(): boolean {
  return shortSide() >= 600;
}

export function deviceDefaultMode(): InputMode {
  return isTabletLike() ? 'brush' : 'tap';
}

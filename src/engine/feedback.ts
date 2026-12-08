/**
 * Ses ve titreşim geri bildirimi. Ses dosyası yok: Web Audio ile yumuşak,
 * kısa "tık" sesleri üretilir (çevrimdışı ve sıfır indirme).
 * Not: iOS Safari navigator.vibrate desteklemez; orada titreşim sessizce atlanır.
 */
let ac: AudioContext | null = null;
let last = 0;

function ctx() {
  if (!ac) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ac = new C();
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

function tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.92, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const feedback = {
  sound: true,
  haptics: true,
  paint() {
    if (!this.sound) return;
    const now = performance.now();
    if (now - last < 45) return; // sürüklemede ses yağmurunu sınırla
    last = now;
    tone(880 + Math.random() * 160, 0.07, 0.03);
  },
  wrong() {
    if (this.haptics && navigator.vibrate) navigator.vibrate(18);
    if (this.sound) tone(220, 0.09, 0.025, 'triangle');
  },
  colorDone() {
    if (this.haptics && navigator.vibrate) navigator.vibrate([8, 40, 8]);
    if (this.sound) { tone(660, 0.12, 0.04); setTimeout(() => tone(990, 0.16, 0.035), 90); }
  },
  complete() {
    if (this.haptics && navigator.vibrate) navigator.vibrate([10, 60, 10, 60, 20]);
    if (this.sound) [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.28, 0.04), i * 120));
  },
};

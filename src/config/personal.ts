/**
 * KİŞİSELLEŞTİRME — Uygulamayı ona özel yapan her şey burada.
 * Bu dosyayı düzenleyip yeniden derlemek yeterli. Gerçek isimleri veya özel
 * tarihleri herkese açık bir depoya koymak istemiyorsanız docs/GIZLILIK.md'ye bakın
 * (bu değerler ayrıca uygulama içinden "Ayarlar → Kişiselleştir" ile cihazda
 * da değiştirilebilir ve oradaki değerler buradakilerin önüne geçer).
 */
export interface PersonalConfig {
  appName: string;
  /** Karşılama başlığında görünen isim (boş bırakılabilir). */
  recipientName: string;
  /** Hediyeyi hazırlayanın imzası. */
  signature: string;
  greeting: string;
  /** Özel günler: bu tarihlerde ana ekranda küçük bir not görünür ve kilitli boyamalar açılır. */
  specialDates: { date: string; label: string; message: string }[];
  /** Kişisel mektup (Sürprizler bölümünde). Paragraflar \n\n ile ayrılır. */
  letter: { title: string; body: string; unlockAfterCompleted: number };
  // v0.7.0 isteğe bağlı kişiselleştirme (boşsa hiçbir yerde görünmez)
  /** Hazırlayanın adı (mektup ve hediye kartlarında imza). */
  myName?: string;
  /** İlişki başlangıcı (YYYY-AA-GG): ana ekranda "Birlikte X. günümüz". */
  relationshipStart?: string;
  /** Doğum günü (YYYY-AA-GG veya AA-GG) ve o gün gösterilecek mesaj. */
  birthday?: string;
  birthdayMessage?: string;
  /** Yıl dönümü (YYYY-AA-GG) ve o gün gösterilecek mesaj. */
  anniversary?: string;
  anniversaryMessage?: string;
  /** Karşılama mesajı gösterilsin mi (varsayılan: evet, metin varsa). */
  showGreeting?: boolean;
}

export const PERSONAL: PersonalConfig = {
  appName: 'Renkli Anlar',
  recipientName: '',
  signature: '♡',
  greeting: 'Hayatına biraz daha renk katmak istedim. Bu küçük dünya sadece senin için. ♡',
  specialDates: [
    // { date: '02-14', label: 'Sevgililer Günü', message: 'Bugün sana özel bir boyama açıldı.' },
  ],
  letter: {
    title: 'Sana küçük bir mektup',
    body:
      'Bu uygulamayı yaparken her rengi seni düşünerek seçtim.\n\n' +
      'Acele etmene gerek yok; bir fincan kahve, biraz müzik ve birkaç küçük kare… ' +
      'Her boyama, birlikte biriktirdiğimiz anlar gibi yavaş yavaş ortaya çıksın.\n\n' +
      '(Bu mektubu src/config/personal.ts dosyasından ya da Ayarlar → Kişiselleştir bölümünden değiştirebilirsin.)',
    unlockAfterCompleted: 1,
  },
};

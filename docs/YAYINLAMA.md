# Yayınlama ve telefona kurulum

## Önerilen: Cloudflare Pages (ücretsiz)

Araştırma (Aralık 2026; resmi sayfalardan tekrar doğrulayın):

| Platform | Ücretsiz koşullar | Özel depo | Not |
|---|---|---|---|
| **Cloudflare Pages** | Sınırsız bant genişliği ve statik istek, ayda 500 derleme | ✓ | HTTPS otomatik; istenirse **Cloudflare Access** (ücretsiz plan ≤ 50 kullanıcı) ile e-posta kodlu giriş |
| Vercel (Hobby) | Kişisel/ticari olmayan kullanım için ücretsiz | ✓ | Parola koruması ücretli planlarda |
| GitHub Pages | Ücretsiz yalnızca **herkese açık** depolarda | ✗ (ücretli plan gerekir) | Depo şu an özel olduğu için uygun değil |

Seçim gerekçesi: ücretsiz, sınırsız trafik, özel depodan derleme, PWA için gereken HTTPS ve
service worker sorunsuz, isteğe bağlı gerçek erişim kontrolü (Access).

### Adımlar (sizin yapmanız gerekenler — hesap gerektirir)

1. Cloudflare hesabı → Workers & Pages → Create → Pages → GitHub deposunu bağla.
2. Derleme komutu: `npm run build` · Çıktı klasörü: `dist` · Node sürümü: 22.
3. (İsteğe bağlı) Zero Trust → Access → Application → Pages adresi → Policy: yalnızca onun e-postası
   (tek kullanımlık kod). Not: Access oturumu süresi dolduğunda çevrimdışı açılış service worker
   önbelleğinden çalışmaya devam eder; çevrimiçi yeniden doğrulama istenebilir.

Alternatif (deposuz): `npm run build` sonrası `dist/` klasörünü Cloudflare Pages'e
“Direct Upload” ile sürükleyip bırakmak.

## Telefona kurulum

### iPhone / iPad (Safari)
1. Bağlantıyı **Safari**'de aç (iOS'ta ana ekrana ekleme Safari'den yapılır).
2. Paylaş ⬆︎ → **Ana Ekrana Ekle** → Ekle.
3. İlk açılışta internet açıkken birkaç saniye bekle (“Artık internetsiz de kullanılabilir ✓”).

### Android (Chrome)
1. Bağlantıyı Chrome'da aç → menü ⋮ → **Uygulamayı yükle** (veya çıkan kurulum önerisi).

## iOS ve Android PWA farkları (bilinen ve uygulanan çözümler)

| Konu | iOS Safari | Android Chrome | Uygulamadaki çözüm |
|---|---|---|---|
| Kurulum | Yalnızca elle “Ana Ekrana Ekle” | Kurulum istemi | Bu belge + (ileride) ilk açılışta küçük rehber |
| Depolama silinmesi | Uzun süre açılmayan sitelerin verisi silinebilir; ana ekrana eklenen PWA'lar daha korunaklı | Kalıcı depolama izni verilebilir | `storage.persist()` isteği + Ayarlar → Yedek al |
| Titreşim | `navigator.vibrate` yok | Var | Ayar açıklamasında belirtildi; sessizce atlanır |
| Dosya kaydetme | `download` sınırlı | Normal indirme | iOS'ta paylaşım sayfası (Fotoğraflara Kaydet) |
| Sayfa yakınlaştırma | Hareketler sayfayı ölçekler | — | `touch-action: none`, `gesturestart` engeli, `user-scalable=no` |
| Çentik/ana çubuk | safe-area | safe-area | `viewport-fit=cover` + `env(safe-area-inset-*)` |
| Açılış ekranı | Manifest'ten üretmez | Manifest'ten üretir | HTML içi açılış ekranı (beyaz flaş yok) |
| Güncelleme | SW güncellemesi uygulama yeniden açılınca | Aynı | “Yeni sürüm hazır → Güncelle” bildirimi |

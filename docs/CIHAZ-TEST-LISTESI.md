# Gerçek cihaz test listesi — v0.2.1 (test yayını)

Her maddeyi işaretle; sorun olursa **madde numarasını**, **cihaz modelini / iOS sürümünü** ve
kısa bir açıklama (mümkünse ekran görüntüsü veya ekran kaydı) not et. Sürüm Ayarlar'ın en altında
görünür (0.2.1).

Hazırlık: siteyi Safari'de aç → **Ana Ekrana Ekle** → uygulamayı ana ekrandaki simgeden aç.
İlk açılışta internet açıkken “Artık internetsiz de kullanılabilir ✓” bildirimini bekle.

## A. Kurulum ve PWA (iPhone + iPad)
- [ ] A1. Safari → Paylaş → Ana Ekrana Ekle: simge ve “Renkli Anlar” adı doğru görünüyor.
- [ ] A2. Ana ekrandan açılınca Safari adres çubuğu yok (tam ekran uygulama gibi).
- [ ] A3. Açılışta beyaz flaş yok; kısa kalp simgeli açılış ekranı görünüyor.
- [ ] A4. Çentik / Dynamic Island ve alt çubuk içeriği kapatmıyor (üst düğmeler, alt palet).
- [ ] A5. Uçak modunu aç → uygulamayı tamamen kapat (uygulama değiştiriciden kaydır) → aç: çalışıyor.
- [ ] A6. Uçak modunda bir boyamaya girip boyayabiliyorum.
- [ ] A7. Ayarlar → Koyu tema: tüm ekranlar okunaklı.

## B. Telefon (iPhone) — dokunarak doldurma
- [ ] B1. Bir boyama açılınca alttaki seçici **Dokun** konumunda.
- [ ] B2. Renk seçince diğer numaralar griye dönüyor; seçili numaranın kareleri beyaz.
- [ ] B3. Doğru kareye dokununca kare doluyor; gri kareye dokununca dolmuyor (hafif kırmızı parlama).
- [ ] B4. Parmağı sürükleyince aynı numaralı kareler art arda doluyor.
- [ ] B5. İki parmakla yakınlaştırma/kaydırma sırasında istemeden kare boyanmıyor.
- [ ] B6. Geri al, ipucu, +/−/sığdır düğmeleri tek elle (başparmakla) rahat erişiliyor.
- [ ] B7. Bir renk bitince ✓ çıkıyor ve sıradaki renge geçiyor.
- [ ] B8. Uygulamadan çıkıp geri gelince ilerleme duruyor.
- [ ] B9. **(v0.2.1 düzeltmesi)** Uygulama açılır açılmaz ilk dokunuş boyuyor; art arda 20 dokunuşun hepsi boyuyor.
- [ ] B10. **(v0.2.1)** İki parmakla kıstırma büyütüyor ve küçültüyor; kıstırma sonrası hiçbir kare boyanmamış.
- [ ] B11. **(v0.2.1)** Yakınlaştırdıktan sonra iki parmakla resim sağa, sola, yukarı, aşağı taşınıyor.
- [ ] B12. **(v0.2.1)** İki parmakla taşırken bir parmağı kaldırınca kalan parmak taşımaya devam ediyor, boyamıyor.
- [ ] B13. **(v0.2.1)** Sağdaki ✋ düğmesi: açıkken tek parmak resmi taşıyor ve boyamıyor; kapatınca tek parmak yine boyuyor.
- [ ] B14. **(v0.2.1)** Üst çubukta veya palette kıstırma yapınca tüm sayfa büyümüyor.
- [ ] B15. **(v0.2.1)** Tuvale uzun basınca iOS menüsü / büyüteç çıkmıyor.
- [ ] B16. Aynı testler Siyah Beyaz Dünya'da da (sembol yerleşiyor, kıstırma ve kaydırma çalışıyor).

## C. iPad + Apple Pencil — akıllı manuel boyama (renkli)
- [ ] C1. Boyama açılınca seçici **Boya** konumunda.
- [ ] C2. Kalemle hücreye **sadece dokununca** hücre dolmuyor; yalnızca küçük bir nokta boyanıyor.
- [ ] C3. Kalemin geçtiği alan gerçekten boyanıyor; çizgi kesintisiz (hızlı çizimde boşluk yok).
- [ ] C4. Kalemi hücre dışına taşırınca renk gri veya farklı numaralı hücreye **bulaşmıyor**.
- [ ] C5. Hücrenin yaklaşık %85'i boyanınca hücre kendiliğinden tamamen doluyor (küçük parlama).
- [ ] C6. Aynı yeri tekrar tekrar boyamak hücreyi tamamlamıyor (gerçekten boş alanı doldurmak gerekiyor).
- [ ] C7. Yan yana aynı numaralı iki hücre: biri tamamlanınca diğeri kendiliğinden dolmuyor.
- [ ] C8. Kaleme hafif / sert bastırınca fırça kalınlığı değişiyor (basınç).
- [ ] C9. Kalem ekrana değmeden yaklaştırıldığında fırça halkası görünüyor (yalnızca hover destekleyen
      iPad + Pencil modellerinde; desteklenmiyorsa “yok” yaz).
- [ ] C10. Kalemle boyarken **avuç içini ekrana koymak** boyama yapmıyor / görüntüyü kaydırmıyor.
- [ ] C11. Kalem kullandıktan sonra **tek parmak** görüntüyü kaydırıyor, boyamıyor.
- [ ] C12. İki parmakla yakınlaştırma/kaydırma akıcı; yakınlaştırma parmakların ortasına göre.
- [ ] C13. **Kalem ekrana basılıyken** iki parmakla yakınlaştırma yapılabiliyor mu? (Safari bunu
      engelleyebilir — sonucu “çalışıyor / çalışmıyor” olarak yaz; çok önemli.)
- [ ] C14. Geri al: son kalem hareketiyle boyanan her şey (kendiliğinden dolan hücreler dahil) geri geliyor.
- [ ] C15. Fırça kalınlığı düğmesi (alt satırdaki nokta) ince/orta/kalın arasında geçiyor.
- [ ] C16. Uygulamayı kapatıp açınca **yarım boyanmış hücreler**, seçili renk ve yakınlaştırma duruyor.
- [ ] C17. **Dokun**'a geçip yarım hücreye dokununca hücre tamamlanıyor; **Boya**'ya dönünce her şey yerinde.
- [ ] C18. Ayarlar → Otomatik tamamlama: Rahat / Dengeli / Hassas / Tamamen manuel farkı hissediliyor.
- [ ] C19. Hangi ayar en doğal hissettiriyor? (not et: ____ )

## D. iPad + Apple Pencil — Siyah Beyaz Dünya (el çizimi)
Her sembolü en az 10 kez, farklı hücrelerde dene; kaçında **ilk denemede** tanındığını yaz.
- [ ] D1. • nokta (kısa dokunuş): __/10
- [ ] D2. / sağ çapraz: __/10
- [ ] D3. \ sol çapraz: __/10
- [ ] D4. × çapraz (iki çizgi): __/10
- [ ] D5. ✳ yoğun tarama (3–4 çizgi): __/10
- [ ] D6. ■ dolu (karalama): __/10
- [ ] D7. Yanlış sembol çizince (ör. / yerine \) hücre dolmuyor, “Bu hücre … bekliyor” uyarısı geliyor.
- [ ] D8. Tek uzun çapraz çizgi, yan yana birkaç “/” hücresini ayrı ayrı tamamlıyor.
- [ ] D9. Çizgi komşu hücreye taşınca orada mürekkep görünmüyor.
- [ ] D10. Ayarlar → El çizimimi koru açık/kapalı: kapalıyken düzgün sembol, açıkken kendi çizgin kalıyor.
- [ ] D11. “Kahve ve Mum Işığı” (Tarama 8 sistemi): çift çizgi / çift çapraz sembolleri çizilebiliyor.

## E. iPad ekran düzenleri
- [ ] E1. Dikey: palet altta, araç satırı rahat.
- [ ] E2. Yatay: alt satırdaki “Paleti taşı” düğmesiyle palet sağ → sol → alt arasında geziniyor.
- [ ] E3. Döndürünce görüntü bozulmuyor, ilerleme kaybolmuyor.
- [ ] E4. Split View / Slide Over'da (dar pencere) kullanılabilir (isteğe bağlı).

## F. Performans ve kararlılık
- [ ] F1. Yakınlaştırma ve kaydırma takılmadan akıcı (en büyük: “Ay Işığı”, “Kahve ve Mum Işığı”).
- [ ] F2. Hızlı ve uzun kalem çizimlerinde gecikme hissedilmiyor.
- [ ] F3. 10–15 dakika kullanımdan sonra cihaz aşırı ısınmıyor / uygulama yavaşlamıyor.
- [ ] F4. Bir resmi tamamla: kutlama, kişisel not (varsa), PNG kaydet → Fotoğraflar'a kaydediliyor.
- [ ] F5. Galeri: tamamlanan resim, tarih ve süre görünüyor.

## G. Güncelleme (v0.2.0 kurulu cihazda v0.2.1'e geçiş)
- [ ] G1. Uygulamayı açınca birkaç saniye içinde “Yeni bir sürüm hazır ♡ — Güncelle” çıkıyor.
- [ ] G2. Güncelle'ye basınca ilerleme, yarım hücreler ve ayarlar korunuyor.
- [ ] G3. Ayarlar'ın en altında sürüm **0.2.1** yazıyor. (Bildirim gelmezse uygulamayı tamamen kapatıp
      yeniden aç; yine gelmezse internet açıkken bir dakika bekleyip tekrar dene.)

## Sonuçları iletirken
Kısa bir liste yeterli, örneğin:
`C13: çalışmıyor (iPad Air 5, iPadOS 26.x)` · `D5: 6/10, genelde 3 çizgiyle tanımıyor` ·
`C19: Rahat daha doğal`.

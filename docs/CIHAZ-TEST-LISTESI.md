# Gerçek cihaz test listesi — v0.6.2 (test yayını)

Her maddeyi işaretle; sorun olursa **madde numarasını**, **cihaz modelini / iOS sürümünü** ve
kısa bir açıklama (mümkünse ekran görüntüsü veya ekran kaydı) not et. Sürüm Ayarlar'ın en altında
görünür (0.2.1).

Hazırlık: siteyi Safari'de aç → **Ana Ekrana Ekle** → uygulamayı ana ekrandaki simgeden aç.
İlk açılışta internet açıkken “Artık internetsiz de kullanılabilir ✓” bildirimini bekle.

> **v0.3.0 için:** A–G maddeleri geçerliliğini koruyor; yeni özellikler için **H–L** bölümlerine
> bakın. Ayarlar'ın en altında **0.3.0** görünmeli. Güncellemeden önce v0.2.1'de yarım kalmış bir
> boyaman varsa, güncelledikten sonra aynı yerden devam ettiğini kontrol et (H0).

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


## H. v0.3.0 — Güncelleme
- [ ] H0. Ana ekrandaki uygulama “Yeni sürüm” bildirimi gösteriyor → Güncelle → Ayarlar'da 0.3.0.
- [ ] H1. Güncellemeden önceki boyamalar, yarım kalmış hücreler, galeri ve tema aynen duruyor.

## I. Atölye (HD dönüştürme) — iPhone ve iPad
- [ ] I1. Fotoğraf seç → kırpma kutusu parmakla taşınıp boyutlandırılabiliyor.
- [ ] I2. Profil (Gerçekçi Portre / Anime / Pastel / Retro / Manzara / Genel) değişince sonuç gözle görülür farklı.
- [ ] I3. Ekstrem (400) seçip dönüştür: ilerleme çubuğu ilerliyor, bu sırada ekran donmuyor (düğmeler tepki veriyor).
- [ ] I4. “İptal” dönüştürmeyi durduruyor.
- [ ] I5. Kendi bir yüz fotoğrafında: gözler, kaşlar, dudaklar, ten tonu doğal mı? (Usta/Ekstrem'de
      ifade tanınmalı.) Not: yüz bölgesi sezgisel bulunur; sorunlu fotoğrafı **paylaşmadan** tarif et.
- [ ] I6. Monokromda “Uzak” ve “Yakın” önizleme boyamadaki görüntüyle aynı.
- [ ] I7. Çözünürlük karşılaştırması (120/200/300/400) ve hücre sayıları (toplam + bölüm başına) görünüyor.
- [ ] I8. 96 renk seçilebiliyor; kaydedip açınca palet kaydırılabiliyor.

## J. Bölümlü boyama
- [ ] J1. Zor/Uzman/Usta/Ekstrem bir görsel açınca “Nasıl boyamak istersin?” soruluyor; “Bölüm Bölüm Boya” önerili.
- [ ] J2. Genel görünüm → kamera 1. bölüme (sol üst) akıcı yakınlaşıyor; yalnızca o bölüm boyanıyor.
- [ ] J3. Palette sadece bu bölümün renkleri var, numaralar Atölye'deki numaralarla aynı.
- [ ] J4. Üstte Bölüm 1/4, bölüm %, genel %, mini harita ve kalan hücre doğru.
- [ ] J5. Bölümün kenarına taşan kalem/parmak diğer bölümü boyamıyor.
- [ ] J6. Bölüm bitince parıltı → “1. bölüm tamamlandı!” → uzaklaşma → 2. bölüme (sağ üst) yakınlaşma.
      Animasyon sırasında ekrana dokunmak/çizmek bir şey boyamıyor.
- [ ] J7. Animasyonun ortasında uygulamayı kapat (uygulama değiştiriciden) → aç: sonraki bölümden devam ediyor, ilerleme kaybı yok.
- [ ] J8. Bir bölümün ortasında kapat → aç: aynı bölüm, kısmi hücreler, seçili renk ve zoom korunuyor.
- [ ] J9. Dört bölüm bitince sınırlar kalkıyor, tam resim + kutlama; galeride **tek** eser var.
- [ ] J10. iOS Ayarlar → Erişilebilirlik → Hareket → **Hareketi Azalt** açıkken bölüm geçişleri kısa ve rahatsız etmiyor.
- [ ] J11. “Tüm Resmi Boya” seçeneği bölümsüz, eski gibi çalışıyor.

## K. Büyük görsel performansı (Ekstrem, 120.000 hücre)
- [ ] K1. Açılış 1 saniyeden kısa.
- [ ] K2. İki parmakla yakınlaştırma/kaydırma takılmadan akıcı (hem renkli hem monokrom; 1×, orta, en yakın).
- [ ] K3. Çok sayıda hücreyi yarım boyayıp hızlıca uzaklaş/yakınlaş: kısmi boya doğru yerde, kaybolmuyor.
- [ ] K4. Uzun süre (10+ dk) boyama sonrası uygulama kapanmıyor/yenilenmiyor (bellek).
- [ ] K5. Tamamlanan büyük görseli galeriden kaydet/paylaş: görsel boş değil (iOS tuval sınırı).

## L. Monokrom Ton sistemleri (iPad + Apple Pencil)
- [ ] L1. Ton 6 / 8 / 10'da sembolleri çiz: • ince nokta, /, //, ×, çift ×, ✳, kalın ✳, ⊠ (kare içinde çarpı), ■.
      Doğru çizim kabul, yanlış sembol ret ediliyor mu? Özellikle ✳ / ⊠ / ■ karışıyor mu?
- [ ] L2. (İsteğe bağlı, Mac + kablo) Safari → Geliştir → iPad → Zaman Çizelgesi: büyük görselde bellek < 300 MB.
- [ ] L3. Uzaktan bakınca ton geçişleri (yüz, gökyüzü) yumuşak; yakından semboller net.


## M. v0.3.1 — İllüstrasyon dönüşümü (kendi fotoğraflarınla, hiçbir yere yüklenmeden)
- [ ] M1. Atölye açılınca yöntem "İllüstrasyon (iki aşamalı)" seçili; beş tarz görünüyor.
- [ ] M2. 90×120 + Animasyon: yüzde gözler, kaşlar ve gülümseme okunuyor mu? Ten doğal mı (gri/turuncu değil)?
- [ ] M3. Gözlüklü bir fotoğraf: çerçeve korunuyor mu? Sakallı/bıyıklı biri: sakal ve bıyık doğru yerde mi?
      Bıyığı olmayan birinde ağız/burun "bıyık" gibi görünüyor mu? (görünmemeli)
- [ ] M4. Saç rengi ve saç şekli korunuyor mu? Kıyafet rengi doğru mu?
- [ ] M5. Kalabalık arka planlı fotoğraf: arka plan sade ve sakin bir zemine dönüşüyor mu?
- [ ] M6. 60×80 (12–16 renk) ve 150×200 (24–32 renk): üçü de estetik mi? Hangisi daha keyifli?
- [ ] M7. "Yöntemler" karşılaştırması: illüstrasyon (10.800 hücre) mi, doğrudan Ekstrem (120.000 hücre) mı
      daha güzel ve boyaması daha keyifli? (başarı ölçütü — senin yargın belirleyici)
- [ ] M8. Tarzları dene: Minimalist, Pastel, Retro, Siyah Beyaz — her biri gerçekten farklı mı?
- [ ] M9. Orijinal / İllüstrasyon / Şablon düğmeleri ayrı ayrı gösteriyor; telefonda "Üçü" görünümü okunaklı.
- [ ] M10. Dönüştürme süresi (90×120, İkisi): kaç saniye? Bu sırada ekran donuyor mu?
- [ ] M11. Kaydet → boyamaya başla: illüstrasyon şablonu normal boyanıyor; kapatıp açınca ilerleme duruyor.
- [ ] M12. Monokrom illüstrasyon şablonu: arka plan açık, yüz ve gözlük semboller ile okunuyor.
- [ ] M13. Bir hayvan, bir manzara ve bir nesne fotoğrafı: illüstrasyon mu doğrudan mı daha iyi?


## N. v0.3.2 — Doğal Piksel (kendi fotoğraflarınla; hiçbir yere yüklenmez)
- [ ] N1. Atölye açılınca motor "Doğal Piksel — önerilen" seçili; Klasik ve Sanatsal da seçilebiliyor.
- [ ] N2. ChatGPT ile pikselleştirdiğin aynı illüstrasyonu 90×120, "en fazla 32 renk" ile dönüştür:
      sonuç ChatGPT çıktısıyla aynı mı? (Aynı kırpma gerekir: görsel 3:4 değilse "Orijinal" yerine 3:4 seç.)
- [ ] N3. Göz bebekleri ve ışık yansımaları, bakış yönü, kaşlar, burun gölgesi, dudaklar ve gülümseme
      kaynaktaki gibi mi?
- [ ] N4. Saç ve sakal tonları, gözlük çerçeveleri, ten rengi doğal mı (hiçbir renk "düzeltilmemiş" olmalı)?
- [ ] N5. Hazır bir illüstrasyonu Sanatsal motorla aç: "zaten bir illüstrasyon" uyarısı çıkıyor ve yüz bozulmuyor.
- [ ] N6. 24 / 28 / 32 / 36 renk dene: hangisi en güzel? (öneri 24–36)
- [ ] N7. Tekil hücre temizliği "Hafif": görüntü değişmeden biraz daha az tekil hücre mi? Yüz ayrıntısı kayboluyor mu?
- [ ] N8. "Motorlar" karşılaştırması: Doğal Piksel, Klasik ve Sanatsal arasında fark açık mı?
- [ ] N9. Monokrom (İkisi): ton geçişleri doğal, yüz okunuyor, semboller ayırt ediliyor mu? Ton 6 / 8 / 10 dene.
- [ ] N10. Kaydet → Bölüm Bölüm boya: boyama, yakınlaştırma, kalem ve geçişler eskisi gibi çalışıyor.
- [ ] N11. v0.3.1'de kaydettiğin şablonlar ve yarım kalmış boyamalar güncellemeden sonra yerinde.

## O. v0.4.0 — Büyük Boyama Koleksiyonu (iPhone + iPad)
Ayarlar'ın en altında **0.4.0** görünmeli.
- [ ] O1 Güncelleme bildirimine dokun → yarım kalmış boyamaların ve tamamlananların aynen duruyor.
- [ ] O2 Renkli Dünya: 50 eser, Siyah Beyaz Dünya: 50 eser. Başlıklar ve kartlar resmi ele vermiyor.
- [ ] O3 Durum (Tümü / Başlanmamış / Devam eden / Biten / Favoriler), kategori ve zorluk seçimleri
      doğru eserleri gösteriyor; seçim kutuları iPhone'da rahat açılıyor.
- [ ] O4 ✦ düğmesi rastgele, başlanmamış bir eser açıyor.
- [ ] O5 Listeyi hızlıca aşağı yukarı kaydır: takılma, boş kart, çökme yok (iPhone ve iPad).
- [ ] O6 Her seviyeden birer eser aç (Çok Kolay → Ekstrem): açılış süresi, yakınlaştırma ve boyama
      akıcı. Ekstrem (400×400) ve Usta eserlerde bölüm seçimi çıkıyor; iPhone'da uygulama kapanmıyor.
- [ ] O7 Uçak modunda hiç açmadığın 3 eser aç: hepsi açılıp boyanabiliyor.
- [ ] O8 Bir Çok Kolay eseri bitir: gerçek adı ve resmi yalnız tamamlanınca görünüyor; favoriye ekle
      → Favoriler filtresinde çıkıyor.
- [ ] O9 Görsel kalite: renkli eserler gerçek piksel sanat gibi, siyah-beyaz eserler uzaktan net
      siluetli. Beğenmediğin eserin gizemli adını not et (değiştirilebilir).
- [ ] O10 Bize Özel eserlerin eskisi gibi gizli ve ayrı grupta.

## P. v0.5.0 — Sıfırlama (önce Ayarlar → Yedek al)
- [ ] P1 Bir eserde birkaç hücre boya → ⋯ → Eseri sıfırla → Vazgeç: hiçbir şey değişmedi.
- [ ] P2 Aynı eserde Sıfırla: %0'dan başlıyor. Uygulamayı ana ekrandan tamamen kapatıp aç: yine %0.
- [ ] P3 Boyadıktan hemen sonra (1 saniye içinde) sıfırla, uygulamayı kapatıp aç: eski hücreler yok.
- [ ] P4 Siyah-beyaz eserde (Apple Pencil ile çizilmiş sembollerle) sıfırla: çizimler gitti.
- [ ] P5 Bölüm Bölüm boyanan büyük eserde sıfırla: "Nasıl boyamak istersin?" yeniden soruluyor.
- [ ] P6 Tamamlanmış eseri sıfırla: galeriden çıktı, favori duruyor, kartında gizemli adı var.
- [ ] P7 Ayarlar → en alt → Uygulamayı sıfırla: listede sayılar doğru; Vazgeç güvenli.
- [ ] P8 Devam et → SIFIRLA yaz → Her şeyi sil: ana sayfa açılıyor; tüm eserler başlanmamış; tema,
      isim, favoriler varsayılan; Bize Özel eserler gitti; 100 eser duruyor.
- [ ] P9 Sıfırlamadan sonra uçak modunda uygulamayı aç: açılıyor, eserler açılıp boyanıyor.
- [ ] P10 Aldığın yedeği geri yükle: ilerlemeler geri geliyor.
- [ ] P11 (Mac/iPad Safari'de iki sekme) Bir sekmede eser boyarken diğerinde Uygulamayı sıfırla:
      boyayan sekme kendiliğinden ana sayfaya dönüyor; uygulamayı yeniden açınca hiçbir ilerleme yok.

## R. v0.6.0 — Yolculuğum
- [ ] R1 Güncelle: Yolculuğum'da eski tamamlanan eserlerin ve boyadığın hücrelerin görünüyor.
- [ ] R2 Ana ekranda "Günün boyaması" kartı gizemli adla; uygulamayı kapatıp aç: aynı eser.
- [ ] R3 Bir koleksiyon eserini aç, geri çık, aynı eseri yeniden aç: hatasız açılıyor (v0.4.0 hatası).
- [ ] R4 Bugün birkaç hücre boya → Yolculuğum: seri 1, hücre sayısı doğru.
- [ ] R5 Geri al + yeniden boya: hücre sayısı artmıyor.
- [ ] R6 Ertesi gün (ya da gece yarısından sonra) boya: seri 2; dünkü yarım boyama duruyor; günün
      boyaması değişti.
- [ ] R7 Bir eseri bitir: rozet bildirimi altta çıkıyor, boyamayı engellemiyor, kendiliğinden kapanıyor.
- [ ] R8 Haftalık hedefleri aç, bir hedef seç, ulaş: küçük kutlama; hedefleri kapat.
- [ ] R9 iPhone Ayarlar → Erişilebilirlik → Hareket → Hareketi Azalt açık: kutlamada parçacık yok,
      bildirim okunuyor.
- [ ] R10 Uçak modunda Yolculuğum ve günün boyaması açılıyor.
- [ ] R11 Uygulamayı sıfırla: Yolculuğum'da rozet ve seri sıfır.

## S. v0.6.1 — Anı Takvimi
- [ ] S1 Güncelle: ana ekrandaki günün boyaması dünkü ile aynı (bugün için seçilmiş eser değişmedi).
- [ ] S2 Anı Takvimi: Aralık · Kış Masalı; bugün kartı belirgin; geçmiş günler gri önizlemeli; gelecek
      günler sürpriz ve dokunulamıyor.
- [ ] S3 Mini eserler (16–32 piksel) telefonda net ve kolay boyanıyor; saydam alanlar boyanmıyor;
      siyah-beyaz minilerde semboller okunuyor.
- [ ] S4 Geçmiş bir günün eserini bitir: kart renkli ve ✓. 7 gün bitince bronz madalya bildirimi.
- [ ] S5 Bir günün eserini yarım bırak, ertesi gün aç: yarım iş duruyor, kartında ilerleme çubuğu.
- [ ] S6 iPad yatay: gün kartları 7 sütun, rahat okunuyor.
- [ ] S7 Uçak modunda Anı Takvimi açılıyor, eser boyanıyor.
- [ ] S8 Yolculuğum'da aylık madalyalar görünüyor.

## T. v0.6.2 — Güncelleme bildirimi
- [ ] T1 Uygulamayı tamamen kapatmadan (yalnız ana ekrana dönüp) bir süre sonra yeniden aç: yeni
      sürüm yayımlandıysa "Yeni bir sürüm hazır" bildirimi çıkıyor.
- [ ] T2 "Sonra" de, ana ekrana dön ve uygulamaya geri gel: bildirim yeniden çıkıyor.
- [ ] T3 Ayarlar → Güncellemeler → Denetle: güncelse "Uygulama güncel ✓"; yeni sürüm varsa
      "Şimdi güncelle" ile geçiliyor; uçak modunda "İnternet bağlantısı yok".

## U. v0.7.0 — Mini Dünya ve Bize Özel
- [ ] U1 Güncelle (v0.6.2 kuruluyken): bildirim çıkıyor, güncelleme sonrası eski boyamalar, rozetler ve
      takvim yerinde; Ayarlar'da 0.7.0.
- [ ] U2 Ana ekran → Mini Boyama Dünyası: 100 eser, gri önizlemeler net; filtreler ve ✦ çalışıyor.
- [ ] U3 Bir mini eseri iPhone'da parmakla, iPad'de Apple Pencil ile boya; küçük hücreler rahat
      seçiliyor; saydam kenarlar boyanmıyor. Kapatıp açınca kaldığı yerden.
- [ ] U4 Bize Özel → kalem → yeni koleksiyon (gizemli + sırayla), mektup (bir esere bağlı), bugünün
      tarihiyle özel gün. Ana ekranda özel gün kartı çıkıyor.
- [ ] U5 Bağlı eseri bitir: "Bir mektup açıldı · Oku" → zarf ve kalpler; tekrar okuyuşta sade.
- [ ] U6 Hareketi Azalt açık: mektup animasyonsuz, metin hemen görünüyor.
- [ ] U7 Hediye paketi hazırla ve indir (Dosyalar'a kaydedilir); başka cihazda içe aktar: yanlış
      parola uyarısı; doğru parola; ikinci kez içe aktarınca çoğalma yok; alıcıda mektup mühürlü.
- [ ] U8 Ayarlar → Kişiselleştir: ilişki başlangıcı → ana ekranda "Birlikte X. günümüz"; alanları
      boşaltınca hiçbir boş metin kalmıyor.
- [ ] U9 Uçak modunda Mini Dünya ve Bize Özel açılıyor.

## V. v0.8.0 — Yeni arayüz (önce dal önizlemesinde)
Önizleme adresi ayrı bir kökendir: yayındaki kayıtların orada görünmez. Ayarlar → Diğer → "Örnek
verilerle dene" kişisel olmayan örnek ilerleme ekler.
- [ ] V1 Ana sayfa: logo, karşılama, kaldığın yer kartı, günün boyaması, dört dünya kartı, ilerleme
      alanı; ekran fazla uzun değil; alt sekmeler ana ekran çubuğunun üstünde.
- [ ] V2 Keşfet: arama, Tür ve Durum çipleri, sağdaki filtre düğmesi alt paneli açıyor; gri ve çizgi
      önizlemeler net (bulanık değil); mühürlü sürpriz kartları.
- [ ] V3 Sekme değiştirip dönünce filtre ve kaydırma yeri korunuyor; iPhone'da kenardan geri
      kaydırma hareketi önceki ekrana dönüyor.
- [ ] V4 Boyama: tuval büyük; palet parmakla rahat kayıyor; numaralar okunuyor; seçili renk belirgin;
      biten renkte nane onay; ⋯ menüsünde ipucu, odak modu, biten renkleri gizle, büyük palet.
- [ ] V5 iPad yatay + Apple Pencil: palet kenara alınabiliyor (yan panel), kalemle boyama ve parmakla
      kaydırma eskisi gibi.
- [ ] V6 Atölye: fotoğraf seç → kırp/döndür → tür → zorluk (tahmini süreler) → önizleme; geri dönünce
      seçimler duruyor; klavye açılınca ad alanı görünür kalıyor; "Boyamaya başla" eseri açıyor.
- [ ] V7 Anı Takvimi, Bize Özel (zarf kartlar, mühürlü mektup), Albümüm (Tamamlananlar/Yarım kalanlar),
      Yolculuğum (Genel/Rozetler/İlerleme), Ayarlar (gruplar, en altta Verileri sıfırla).
- [ ] V8 Koyu tema ve Hareketi Azalt; uygulama ikonu ve açılış ekranı yeni kalp.
- [ ] V9 Onaydan sonra yayın: güncelleme bildirimi geliyor, tüm kayıtlar yerinde.

## W. v0.8.1 — Aşama 1 (önizleme adresinde)
- [ ] W1 Büyük bir koleksiyon eserini "Bölüm Bölüm" aç: giriş animasyonundan sonra numaralar okunur
      ölçekte; gri kutu yok. Bölüm göstergesine (sağ üst 2×2) dokun: dört bölüm ve yüzdeleri.
- [ ] W2 Bir bölümü bitir: kamera sonraki bölüme geçip yine rahat ölçekte duruyor. Uygulamayı kapatıp
      aç: aynı bölüm ve kendi yakınlaştırman.
- [ ] W3 iPhone'da boyama: Dokun/Boya yazısıyla görünüyor; seçili yöntem dolu mor; renk daireleri
      rahat seçiliyor; +/−/sığdır tuvalin köşesinde, palete değmiyor; sayfa aşağı çekilince yenilenmiyor.
- [ ] W4 Keşfet: arama + tek çip satırı; filtre düğmesi panelinde Durum ve Sırala; seçilen filtre satırda
      çip olarak görünüyor, dokununca kalkıyor.
- [ ] W5 Atölye 4. adım: son seçenek (Ekstrem) alt düğmelerin üstünde görünüyor; 5. adımda ad alanına
      dokununca klavye açılıyor, alt düğmeler klavyenin üstünde alanı kapatmıyor.
- [ ] W6 Güncelleme: v0.8.0 → v0.8.1 sonrası ilerleme, koleksiyonlar, mektuplar yerinde.


## X. v0.8.2 — Aşama 2 (önizleme adresinde; Ayarlar'ın en altında 0.8.2)
- [ ] X1 iPad yatay, yeni kurulum (ya da Ayarlar → Palet konumu → Otomatik): kare bir eser açınca
      palet sağda, eser büyük. iPad'i dikey çevir: palet alta iniyor, eser ekranda kalıyor, ilerleme
      yerinde. Yakınlaştırmışken çevir: baktığın yer ortada kalıyor.
- [ ] X2 v0.8.1'den güncelleyen cihazda (daha önce bir ayar değiştirdiysen) palet eskisi gibi altta;
      Ayarlar'dan Otomatik seçilebiliyor.
- [ ] X3 iPad yatay: ana sayfa iki sütun, Keşfet'te arama ve filtreler tek satır, kartlar 5–6 sütun;
      Atölye 5. adımda önizleme solda, ayarlar sağda. Apple Pencil ile bölümlü eserde çalışma ölçeği rahat.
- [ ] X4 Koyu tema: Anı Takvimi ay başlığı, Bize Özel mektup kartı ve açılan mektup koyu tonda,
      okunaklı; Keşfet gri önizlemeleri göz almıyor. Tamamlanma penceresi ve rozet bildirimi okunaklı.
- [ ] X5 Yolculuğum: "Bu hafta" değeri ve seri; Son 7 gün çubuğuna dokununca altta o günün dakika ve
      hücresi; Son 30 gün takviminde boyadığın günler renkli, boyamadığın günler boş; iki farklı haftada
      boyadıysan Haftalık eğilim görünüyor.
- [ ] X6 Ekran geçişleri: bir esere girerken sağdan, geri dönünce soldan kısa kayma; alt sekmeler
      arasında yalnız yumuşak geçiş. Takılma yok.
- [ ] X7 Keşfet → filtre paneli: panelin tutamacından ya da üstünden aşağı sürükleyince kapanıyor;
      panel içeriğini kaydırırken (aşağı-yukarı) kapanmıyor; az sürükleyip bırakınca yerine dönüyor.
- [ ] X8 iOS Ayarlar → Erişilebilirlik → Hareket → Hareketi Azalt açıkken geçişler ve panel açılışı
      anında; zarf animasyonu yok.
- [ ] X9 VoiceOver: alt panel ve pencere açılınca odak içeride; kapatınca açan düğmeye dönüyor;
      Yolculuğum grafikleri özet cümleyle okunuyor; ilerleme çubukları adlı.
- [ ] X10 iPad + klavye: Tab ile gezinirken odak halkası görünüyor; panelde Tab dışarı kaçmıyor, Esc kapatıyor.
- [ ] X11 Ayarlar → Ekran ve Metin Boyutu (ya da Safari'de metni büyüt): ana sayfa ve Ayarlar'da taşma yok.
- [ ] X12 Güncelleme: v0.8.1 → v0.8.2 sonrası ilerleme, koleksiyonlar, mektuplar ve yolculuk defteri yerinde.

# Kalite test koleksiyonu

Bu görseller yalnızca dönüştürme kalitesini ölçmek için kullanılır; uygulama içeriğine girmez.
scikit-image 0.26 paketinin örnek verilerinden alınmıştır.

| Dosya | Konu | Lisans |
|---|---|---|
| astronaut.png | Portre (Eileen Collins) | Kamu malı (NASA) |
| chelsea.png | Hayvan (kedi) | CC0 (Stefan van der Walt) |
| coffee.png | Nesne / karmaşık arka plan | CC0 (Rachel Michetti) |
| rocket.jpg | Karmaşık sahne | Kamu malı (SpaceX/NASA) |
| anime-portre.svg | Animasyon illüstrasyonu (özgün, bu proje için çizildi) | Proje |
| sentetik-gozluk-sakal.svg/.png | Sentetik portre: gözlük, sakal (özgün, bu proje için çizildi; fotoğraf değildir) | Proje |
| rocket.png | rocket.jpg'nin PNG kopyası (betikler için) | Kamu malı |

## v0.3.2 dış test görselleri (depoya eklenmez)
`scripts/fetch-test-images.sh` PyPI paketlerinden `content-src/test-images/ext/` klasörüne çıkarır (.gitignore).

| Dosya | Kaynak paket | Lisans |
|---|---|---|
| obama.jpg, obama3.jpg, biden.jpg | face_recognition 1.3.0 test görselleri | Kamu malı (ABD hükümeti fotoğrafları) |
| grace_hopper.jpg | matplotlib örnek verisi | Kamu malı (ABD Donanması) |
| china.jpg, flower.jpg | scikit-learn örnek verisi | CC BY 2.0 (danielbuechele; vultilion — Flickr) |
| camera.png | scikit-image örnek verisi | CC0 (Lav Varshney) |
| cift-birlesik.png | obama + grace_hopper yan yana (betik üretir) | Kamu malı |

`tests/fixtures/im-*.png`: astronaut.png ve anime-portre.png'den ImageMagick 6.9.12 ile üretilmiş referans çıktılar.

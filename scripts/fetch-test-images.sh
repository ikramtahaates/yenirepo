#!/usr/bin/env bash
# v0.3.2 kalite test koleksiyonunun dış görsellerini PyPI paketlerinden çıkarır.
# Çıktı: content-src/test-images/ext/ (git'e EKLENMEZ, .gitignore). Lisanslar: content-src/test-images/KAYNAK.md
set -euo pipefail
OUT="content-src/test-images/ext"; TMP="$(mktemp -d)"
mkdir -p "$OUT"
pip download face_recognition==1.3.0 --no-deps --no-binary :all: -q -d "$TMP"
pip download matplotlib scikit-learn scikit-image --no-deps --only-binary :all: -q -d "$TMP"
tar -xzf "$TMP"/face_recognition-1.3.0.tar.gz -C "$TMP" --wildcards '*/tests/test_images/obama.jpg' '*/tests/test_images/obama3.jpg' '*/tests/test_images/biden.jpg'
cp "$TMP"/face_recognition-1.3.0/tests/test_images/{obama,obama3,biden}.jpg "$OUT"/
python3 - "$TMP" "$OUT" <<'PY'
import glob, sys, zipfile
tmp, out = sys.argv[1], sys.argv[2]
def take(pattern, member, name):
    z = zipfile.ZipFile(glob.glob(f"{tmp}/{pattern}")[0]); open(f"{out}/{name}", "wb").write(z.read(member))
take("matplotlib-*.whl", "matplotlib/mpl-data/sample_data/grace_hopper.jpg", "grace_hopper.jpg")
take("scikit_learn-*.whl", "sklearn/datasets/images/china.jpg", "china.jpg")
take("scikit_learn-*.whl", "sklearn/datasets/images/flower.jpg", "flower.jpg")
take("scikit_image-*.whl", "skimage/data/camera.png", "camera.png")
PY
for f in "$OUT"/*.jpg; do convert "$f" -strip "${f%.jpg}.png" 2>/dev/null; done
# Çift portresi (birleştirilmiş): iki kamu malı portre yan yana
convert "$OUT/obama.png" -resize x800 -gravity center -crop 520x800+0+0 +repage "$TMP/a.png"
convert "$OUT/grace_hopper.png" -resize x800 -gravity center -crop 520x800+0+0 +repage "$TMP/b.png"
convert "$TMP/a.png" "$TMP/b.png" +append "$OUT/cift-birlesik.png"
rm -rf "$TMP"; ls "$OUT"

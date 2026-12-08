# Renkli Anlar — Claude için çalışma kuralları

## Önizleme sunucusu
- Önizleme sunucusunu (`npx vite preview --port 4173 --strictPort`) **yalnızca** bir istek kodda
  değişiklik gerektirdiğinde ve uygulamanın denenmesi gerektiğinde başlat.
- Akış: değişikliği yap → `npm run build` → sunucuyu başlat → uçtan uca testler ve kontroller
  (`node scripts/e2e.mjs http://localhost:4173 docs/screenshots`) → iş bitince sunucuyu **kapat**.
- Yalnız soru sorulduğunda, kod değişmediğinde ya da yalnız belge değiştiğinde sunucuyu başlatma.
- Sunucuyu oturumlar ya da istekler arasında açık bırakma.

## Genel
- Bütün açıklamaları Türkçe yap.
- Gereksiz token tüketiminden kaçın: görselleri toplu işle, değişmeyen görselleri yeniden inceleme,
  önce otomatik ölçümlerle ele, gözle yalnız işaretlenenlere ve değişenlere bak.

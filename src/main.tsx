import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/nunito';
import './ui/styles.css';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Açılış ekranını kaldır: solarken bile dokunuşları engellemesin (pointer-events: none),
// geçiş bitince DOM'dan tamamen çıkarılsın.
requestAnimationFrame(() => {
  const s = document.getElementById('splash');
  if (!s) return;
  s.classList.add('gone');
  setTimeout(() => s.remove(), 600);
});

// iOS Safari 'user-scalable=no'yu yok sayar: üst çubuk vb. üzerinde kıstırmak tüm
// sayfayı büyütüp düzeni bozabiliyordu. Uygulama kendi yakınlaştırmasını kullanır.
for (const t of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(t, (e) => e.preventDefault(), { passive: false });

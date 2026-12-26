import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Göreli taban: Cloudflare Pages, Vercel, GitHub Pages alt klasörü — hepsinde çalışır.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    // Sunucudaki sürüm: takılan güncellemeyi ayırt etmek için (önbelleğe alınmaz)
    { name: 'surum', generateBundle() { this.emitFile({ type: 'asset', fileName: 'surum.json', source: JSON.stringify({ surum: pkg.version }) }); } },
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Renkli Anlar',
        short_name: 'Renkli Anlar',
        description: 'Sana özel, reklamsız, çevrimdışı çalışan sayılarla boyama.',
        lang: 'tr',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fdf6f9',
        theme_color: '#fdf6f9',
        categories: ['entertainment', 'lifestyle'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tüm uygulama + yerleşik boyamalar önbelleğe alınır: ilk açılıştan sonra tamamen çevrimdışı.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}', 'koleksiyon/*.json'],
        // Yalnızca Türkçe için gereken yazı tipi alt kümeleri (latin, latin-ext)
        globIgnores: ['**/*cyrillic*', '**/*vietnamese*', '**/*greek*'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});

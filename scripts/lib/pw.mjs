// Playwright'ı yükler: önce proje bağımlılığı, sonra global kurulum (NODE_PATH).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch {
  throw new Error('Playwright bulunamadı. `npm i -D playwright && npx playwright install chromium` çalıştırın.');
}
export const { chromium, devices } = pw;

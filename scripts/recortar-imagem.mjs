// Recorta as capturas reais do tabuleiro 3D (fundo transparente) e salva em WebP.
// Uso: node recortar-3d.mjs <png> <x> <y> <w> <h> <saida.webp> <largura-final>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire('C:/smartchess-client/package.json');
const { chromium } = require('playwright-core');

const [png, x, y, w, h, out, finalW] = process.argv.slice(2);
const b64 = readFileSync(png).toString('base64');
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  const data = await page.evaluate(async ({ b64, x, y, w, h, finalW }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const fw = Number(finalW);
    const fh = Math.round((fw * Number(h)) / Number(w));
    const c = document.createElement('canvas');
    c.width = fw;
    c.height = fh;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, Number(x), Number(y), Number(w), Number(h), 0, 0, fw, fh);
    return { url: c.toDataURL('image/webp', 0.86), fw, fh };
  }, { b64, x, y, w, h, finalW });
  const buf = Buffer.from(data.url.split(',')[1], 'base64');
  writeFileSync(out, buf);
  console.log(out, `${data.fw}x${data.fh}`, `${Math.round(buf.length / 1024)} KB`);
} finally {
  await browser.close();
}

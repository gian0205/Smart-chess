// Fotografa telas reais do app (servidor local) para a página inicial. Uso: node capturar-telas.mjs <pasta-saida>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire('C:/smartchess-client/package.json');
const { chromium } = require('playwright-core');
const out = process.argv[2];
const BASE = 'http://localhost:5174/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
async function prep(style, theme3d) {
  await page.goto(BASE);
  await page.evaluate(([s, t]) => {
    localStorage.setItem('xadrez:v1:theme', JSON.stringify('dark'));
    localStorage.setItem('xadrez:v1:boardStyle', JSON.stringify(s));
    localStorage.setItem('xadrez:v1:board3dTheme', JSON.stringify(t));
    localStorage.setItem('xadrez:v1:sound', JSON.stringify(false));
  }, [style, theme3d]);
}
async function shot(name) {
  // a área do conteúdo, sem o menu: do título até o fim do layout
  const box = await page.evaluate(() => {
    const p = document.querySelector('.app-page .page');
    const r = p.getBoundingClientRect();
    return { x: Math.max(0, r.left - 24), y: Math.max(0, r.top - 24), w: Math.min(innerWidth, r.width + 48), h: Math.min(innerHeight - r.top + 24, r.height + 48) };
  });
  const buf = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
  writeFileSync(`${out}/${name}.png`, buf);
  console.log(name, Math.round(box.w), 'x', Math.round(box.h));
}
try {
  // jogar: partida contra o Stockfish no 3D de vidro, depois de 1.e4
  await prep('3d', 'vidro');
  await page.goto(BASE + '#/jogar');
  await page.getByRole('button', { name: 'Começar partida' }).click();
  await page.waitForSelector('canvas.board3d-canvas', { timeout: 20000 });
  await page.waitForTimeout(9000);
  await shot('tela-jogar');

  // problemas (2D)
  await prep('2d', 'vidro');
  await page.goto(BASE + '#/problemas');
  await page.waitForSelector('.board-wrap', { timeout: 20000 });
  await page.waitForTimeout(2500);
  await shot('tela-problemas');

  // revisão de uma partida clássica com a Lua (a partida da Ópera), alguns lances adiante
  await page.goto(BASE + '#/historia/morphy-1858-morphy-duke-karl-count-isouard');
  await page.waitForSelector('.lua-box', { timeout: 20000 });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 21; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); }
  await page.waitForTimeout(1200);
  await shot('tela-revisao');

  // aberturas: a Italiana
  await page.goto(BASE + '#/aberturas/italiana');
  await page.waitForSelector('.board-wrap', { timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot('tela-abertura');
} finally {
  console.log('erros:', errs.length ? errs.join(' | ') : 'nenhum');
  await browser.close();
}

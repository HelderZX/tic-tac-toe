/*
  Imagens da ficha da Play Store: capturas do telemóvel (1080 × 1920) e a imagem larga (1024 × 500),
  a partir da app a correr aqui (python3 -m http.server 8000). Nunca contra produção.

    node loja/shots.mjs http://localhost:8000 loja
*/
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [origin, out] = process.argv.slice(2);
if (!origin || !out || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(origin)) {
  throw new Error('uso: shots.mjs http://localhost:<porta> <pasta>  (só contra a app local)');
}
const base = origin.replace(/\/$/, '');

const WORDS = {
  pt: { slogan: 'Jogo do galo a dois ou contra o computador.', sub: 'Três níveis, placar guardado.' },
};

const PVP = { mode: 'pvp', names: { x: 'Rita', o: 'Tiago', solo: '' }, starter: 'x', difficulty: 'hard', sound: true };
const SCORES = { 'pvp|rita|tiago': { x: 3, o: 2, draws: 1 }, 'cpu|hard': { x: 0, o: 2, draws: 5 } };

const browser = await chromium.launch();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (const [lang, w] of Object.entries(WORDS)) {
    const folder = path.join(out, lang);
    await mkdir(folder, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const shot = (name) => page.screenshot({ path: path.join(folder, `${name}.png`) });
    const seed = async (settings) => {
      await page.goto(base + '/index.html');
      await page.evaluate(([s, sc]) => {
        localStorage.clear();
        localStorage.setItem('ttt.settings', JSON.stringify(s));
        localStorage.setItem('ttt.scores', JSON.stringify(sc));
      }, [settings, SCORES]);
      await page.reload();
      await wait(300);
    };
    const play = async (cells) => {
      for (const i of cells) {
        await page.tap(`.cell[data-i="${i}"]`);
        await wait(80);
      }
    };

    // 1. Jogo a meio entre dois jogadores
    await seed(PVP);
    await page.tap('#btn-play');
    await page.waitForURL(/game/);
    await play([4, 0, 2, 6]);
    await wait(300);
    await shot('1-jogo');

    // 2. Vitória com a linha realçada
    await play([3, 8, 5]);
    await wait(300);
    await shot('2-vitoria');

    // 3. Início com os nomes
    await seed(PVP);
    await shot('3-inicio');

    // 4. Escolher a dificuldade contra o computador
    await seed({ ...PVP, mode: 'cpu', names: { ...PVP.names, solo: 'Rita' } });
    await shot('4-dificuldade');

    // 5. Contra o computador no Difícil, a meio
    await page.tap('#btn-play');
    await page.waitForURL(/game/);
    await page.tap('.cell[data-i="0"]');
    await page.waitForFunction(() => document.getElementById('status').textContent === 'A tua vez');
    const free = await page.$$eval('.cell', (cs) => cs.map((c, i) => (c.dataset.value ? -1 : i)).filter((i) => i >= 0));
    await page.tap(`.cell[data-i="${free.includes(8) ? 8 : free[free.length - 1]}"]`);
    await page.waitForFunction(() => document.getElementById('status').textContent !== 'Vez do computador');
    await wait(300);
    await shot('5-computador');
    await ctx.close();

    // Imagem larga
    const icon = (await readFile(new URL('../img/logo.svg', import.meta.url))).toString('base64');
    const g = '#3c4354 0% 5%, #363d4e 6% 15%, #3c4354 16% 25%, #363d4e 26% 35%, #3c4354 36% 45%, #363d4e 46% 55%, #3c4354 56% 65%, #363d4e 66% 75%, #3c4354 76% 85%, #363d4e 86% 95%, #0000 96%';
    const p2 = await browser.newPage({ viewport: { width: 1024, height: 500 } });
    await p2.setContent(`<style>
      body{margin:0;height:500px;display:flex;align-items:center;justify-content:center;gap:48px;color:#fff;font-family:Arial,Helvetica,sans-serif;
        background:radial-gradient(50% 50% at 100% 0,${g}),radial-gradient(50% 50% at 0 100%,${g}),radial-gradient(50% 50%,${g}),radial-gradient(50% 50%,${g}) 90px 90px #3c4354;background-size:180px 180px}
      img{width:230px;height:230px;border-radius:52px;box-shadow:0 0 0 9px #f0f0f0,0 30px 60px -20px rgba(0,0,0,.6)}
      .t{background:rgba(33,39,56,.92);border:1px solid #f0f0f0;border-radius:22px;padding:30px 36px;max-width:600px}
      b{display:block;font-size:68px;line-height:1;letter-spacing:.02em}b i{font-style:normal;color:#E54B4B}
      span{display:block;margin-top:16px;font-size:26px;font-weight:700}small{display:block;margin-top:10px;font-size:22px;color:#dadada}
    </style><img src="data:image/svg+xml;base64,${icon}" alt=""><div class="t"><b>TIC-TAC-<i>TOE</i></b><span>${w.slogan}</span><small>${w.sub}</small></div>`);
    await wait(200);
    await p2.screenshot({ path: path.join(folder, 'imagem-larga.png') });
    await p2.close();
  }
} finally {
  await browser.close();
}

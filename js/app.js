/* Modos, folha de preparação, jogo e perfil. As regras e a IA estão em engine.js; nomes, placar e som em store.js. */
(function () {
'use strict';

const $ = (id) => document.getElementById(id);
const all = (q) => [...document.querySelectorAll(q)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Nome, frase do cartão, regra, jogo de exemplo e a jogada em que o cartão o mostra.
const VARIANTS = {
    classico: ['Clássico', 'Três em linha', 'Faz três em linha antes do outro. Se ninguém falhar, dá empate.', [4, 0, 2, 1, 6], 5],
    infinito: ['Infinito', 'Só tens três peças', 'Só ficam três peças tuas no tabuleiro. Ao pores a quarta, a mais antiga desaparece. Quem começa só pode usar o centro à terceira jogada, e a mesma posição três vezes dá empate.', [2, 0, 8, 7, 1, 4, 6, 5, 3, 2, 0], 6],
    matrioscas: ['Matrioscas', 'As grandes tapam as pequenas', 'Uma peça maior pode tapar uma menor, mesmo do outro. Também podes mudar as tuas de sítio, mas cuidado com o que destapas.', [22, 24, 3, 21, 9, 81, 15, 2, 20], 5],
    ultimate: ['Nove em um', 'Nove tabuleiros num só', 'A casa onde jogas manda o outro para o tabuleiro na mesma posição. Ganha três tabuleiros em linha.', [40, 42, 54, 8, 74, 18, 6, 56, 20, 21, 35, 79, 68, 46, 16, 64, 17, 78, 62, 80, 58, 39], 22],
    gravidade: ['Gravidade', 'As peças caem', 'Escolhes a coluna e a peça cai até ao fundo. São precisas quatro em linha.', [3, 3, 2, 4, 3, 4, 1, 2, 0], 9],
    cinco: ['Cinco em linha', 'Tabuleiro de 9 por 9', 'O tabuleiro é maior e são precisas cinco seguidas.', [40, 30, 31, 22, 14, 21, 32, 23, 20, 57, 24, 56, 16, 48, 8], 15],
    invertido: ['Ao contrário', 'Três em linha perde', 'Quem fizer três em linha perde. Obriga o outro a fechar a linha.', [0, 3, 7, 5, 6, 1, 2, 4], 8],
    selvagem: ['Partilhado', 'O X e o O são dos dois', 'Ninguém tem peça própria. Em cada jogada escolhes X ou O, e ganha quem puser a terceira igual em linha, seja X ou O. A primeira jogada não pode ser no centro.', [0, 17, 13, 2, 1], 5],
};
const VKEYS = Object.keys(VARIANTS);
const LEVELS = {
    easy: { depth: 1, time: 200, err: 40, temp: 6, xp: 20 },
    medium: { depth: 2, time: 250, err: 22, temp: 4, xp: 35 },
    hard: { depth: 5, time: 500, err: 8, temp: 1.5, xp: 60 },
    master: { depth: 14, time: 1300, err: 0, temp: 1, xp: 120 },
};
const SYMBOLS = {
    x: ['X', 1], o: ['O', 1],
    triangulo: ['Triângulo', 2, 'M50 12L92 86H8Z'],
    losango: ['Losango', 3, 'M50 6L92 50L50 94L8 50Z'],
    estrela: ['Estrela', 4, 'M50 5L63 36L96 39L71 61L79 94L50 76L21 94L29 61L4 39L37 36Z'],
    coracao: ['Coração', 5, 'M50 92C-8 54 6 8 32 10C43 11 50 22 50 28C50 22 57 11 68 10C94 8 108 54 50 92Z'],
    raio: ['Raio', 7, 'M60 4L16 56H46L38 96L84 40H54Z'],
    coroa: ['Coroa', 10, 'M8 26L30 48L50 14L70 48L92 26L84 84H16Z'],
};
const glyph = (k) => SYMBOLS[k][2] ? `<svg viewBox="0 0 100 100"><path d="${SYMBOLS[k][2]}"/></svg>` : SYMBOLS[k][0];

const settings = TTT.getSettings();
if (!VARIANTS[settings.variant]) settings.variant = 'infinito';
const saveSettings = () => TTT.saveSettings(settings);
document.addEventListener('ttt:sound', (e) => { settings.sound = e.detail; });

/* ---------- Perfil ---------- */

const blank = (epoch = 0) => ({ epoch, n: 0, t: 0, name: '', sym: 'x', xp: 0, streak: 0, best: 0, skill: 25, modes: {}, levels: {}, beat: {}, done: {}, hist: [], duels: 0, reviews: 0, daily: { last: '', streak: 0 } });
let prof = { ...blank(), ...TTT.read('ttt.profile', {}) };
const levelOf = (xp) => Math.floor(Math.sqrt(xp / 50)) + 1;
const xpFor = (l) => (l - 1) ** 2 * 50;
const total = (p, i) => Object.values(p.modes).reduce((a, m) => a + m[i], 0);

const GOALS = [
    ['primeira', 'Primeira vitória', 'Ganha um jogo ao computador.', (p) => [total(p, 0), 1]],
    ['tres', 'Três seguidas', 'Ganha três jogos seguidos.', (p) => [p.best, 3]],
    ['sete', 'Imparável', 'Ganha sete jogos seguidos.', (p) => [p.best, 7]],
    ['todos', 'Volta completa', 'Ganha em todos os modos.', (p) => [VKEYS.filter((m) => p.modes[m]?.[0]).length, 8]],
    ['dificil', 'Passar no Difícil', 'Ganha no Difícil sem ajuda.', (p) => [p.beat.hard | 0, 1]],
    ['mestre', 'Mestre vencido', 'Ganha ao Mestre sem ajuda.', (p) => [p.beat.master | 0, 1]],
    ['empate', 'Taco a taco', 'Empata com o Mestre.', (p) => [p.levels.master?.[1] | 0, 1]],
    ['maratona', 'Maratona', 'Ganha um Infinito com 30 ou mais jogadas.', (p) => [p.done.maratona ? 1 : 0, 1]],
    ['relampago', 'Relâmpago', 'Ganha com 3 segundos por jogada.', (p) => [p.done.relampago ? 1 : 0, 1]],
    ['nove', 'Pensar em grande', 'Ganha cinco vezes no Nove em um.', (p) => [p.modes.ultimate?.[0] | 0, 5]],
    ['dias', 'Cinco dias', 'Vence o desafio cinco dias seguidos.', (p) => [p.daily.streak, 5]],
    ['duelos', 'Cara a cara', 'Joga cinco vezes a dois.', (p) => [p.duels, 5]],
    ['rever', 'Aprender com os erros', 'Revê cinco jogos.', (p) => [p.reviews, 5]],
    ['cem', 'Cem jogos', 'Chega aos cem jogos.', (p) => [p.n, 100]],
];
function award(id) {
    if (prof.done[id]) return;
    prof.done[id] = day();
    toast('Conquista: ' + GOALS.find((g) => g[0] === id)[1]);
}
function checkGoals() { for (const [id, , , f] of GOALS) { const [a, b] = f(prof); if (a >= b) award(id); } }
function toast(text) {
    const p = document.createElement('p'); p.textContent = text;
    $('toasts').append(p); setTimeout(() => p.remove(), 4000);
}

// O perfil vive na conta (quando a página o permite) e em cópia neste browser.
let ref = null, ready = false, busy = false, dirty = false, pushTimer = null;
const newer = (a, b) => (a.epoch - b.epoch) || (a.n - b.n) || (a.t - b.t);
async function push() {
    if (!ref || !ready) return;
    if (busy) { dirty = true; return; }
    busy = true;
    try { await ref.set(clone(prof)); } catch (e) { /* fica a cópia local */ }
    busy = false;
    if (dirty) { dirty = false; push(); }
}
function saveProfile() {
    prof.t = Date.now(); prof.name = settings.names.solo;
    TTT.write('ttt.profile', prof);
    clearTimeout(pushTimer); pushTimer = setTimeout(push, 500);
}
async function connect() {
    const c = window.claude; if (!c?.use) return;
    try {
        const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
        const id = db && user && await user.id(); if (!id) return;
        ref = db.doc(`data/users/${id}/perfil`);
        ref.onSnapshot((snap) => {
            if (snap.metadata?.fromCache) return;
            ready = true;
            const d = snap.exists ? { ...blank(), ...clone(snap.data()) } : null;
            if (d && newer(d, prof) > 0) {
                prof = d; settings.names.solo = d.name; saveSettings(); TTT.write('ttt.profile', prof);
                paintHome(); render(); paintProfile();
            } else if (d ? newer(prof, d) > 0 : prof.t) push();
            paintSaved();
        }, () => {});
    } catch (e) { /* sem conta: fica a cópia local */ }
}
const paintSaved = () => { $('saved').textContent = ready ? 'O perfil fica guardado na tua conta.' : 'O perfil fica guardado neste browser.'; };

/* ---------- Desafio do dia ---------- */

// Fora os modos em que a regra muda quem ganha: sem os conhecer, o resultado parece um erro.
const DAILY = VKEYS.filter((k) => k !== 'selvagem' && k !== 'invertido');
function daily() {
    let h = 7; for (const c of day()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return { date: day(), variant: DAILY[h % DAILY.length], difficulty: ['medium', 'hard', 'hard'][(h >>> 4) % 3], clock: (h >>> 7) % 3 ? 0 : 10 };
}

/* ---------- Partida ---------- */

let G = null;          // partida em curso
let ticket = 0;        // invalida respostas antigas da IA
let clock = { max: 0, left: 0 };
let cells = [], shown = [], placed = -1, hoverCol = -1;
// Casa apontada no Nove em um, ou jogada perigosa por confirmar nas Matrioscas; aviso de tabuleiro errado, toque ou rato, e a animação em curso
let aim = -1, nag = false, touch = false, flight = null;

const cpu = () => G.mode === 'cpu';
const side = (p) => (p === 1 ? 'x' : 'o');
const nameOf = (p) => TTT.playerName(settings, G.mode, side(p));
const symOf = (p) => (G.s.m === 'selvagem' || !cpu() ? side(p) : p === 1 ? prof.sym : prof.sym === 'o' ? 'x' : 'o');
const myTurn = () => !G.s.w && !G.review && !G.thinking && (!cpu() || G.s.t === 1);
const whoPlayed = (i) => (i % 2 ? 3 - G.first : G.first);
const stateAt = (n) => G.moves.slice(0, n).reduce(step, fresh(G.s.m, G.first));
const scoreKey = () => TTT.scoreKey(settings, G.mode, G.difficulty, G.s.m);

function levelCfg(difficulty, margin) {
    let l = LEVELS[difficulty];
    if (difficulty === 'auto') { const a = prof.skill; l = { depth: 1 + Math.round(a / 12), time: 200 + a * 9, err: Math.round(42 * (1 - a / 100) ** 1.3), temp: 6 - a / 20, xp: 20 + a }; }
    return { ...l, base: l.err, err: margin ?? l.err };
}

function newMatch(o) {
    const first = o.first || (o.mode === 'cpu' ? 1 : settings.starter === 'random' ? 1 + (Math.random() * 2 | 0) : settings.starter === 'x' ? 1 : 2);
    ticket++;
    G = { mode: o.mode, difficulty: o.difficulty, margin: o.margin ?? null, clock: o.clock, best: o.best, daily: o.daily || null, series: o.series || [0, 0],
        first, s: fresh(o.variant, first), moves: [], slips: [], helped: false, sel: null, wild: 1, tip: null, thinking: false, review: null, end: '' };
    placed = -1; buildBoard(); render(); saveMatch(); next();
}
const fromSettings = () => ({ mode: settings.mode, variant: settings.variant, difficulty: settings.difficulty, margin: settings.margin, clock: settings.clock, best: settings.best });
const seriesOver = () => G.best > 1 && Math.max(...G.series) > G.best / 2;
function again(extra) {
    const retry = G.daily && G.daily === day() && prof.daily.last !== day();
    newMatch({ mode: G.mode, variant: G.s.m, difficulty: G.difficulty, margin: G.margin, clock: G.clock, best: G.best,
        series: seriesOver() ? [0, 0] : G.series, daily: retry ? G.daily : null, first: 3 - G.first, ...extra });
}
const snapshot = () => G && { v: 2, mode: G.mode, difficulty: G.difficulty, margin: G.margin, clock: G.clock, best: G.best, daily: G.daily, series: G.series, first: G.first, variant: G.s.m, moves: G.moves, slips: G.slips, helped: G.helped, end: G.end };
const saveMatch = () => TTT.write('ttt.match', snapshot());
function resume(d) {
    if (!d || d.v !== 2 || !MODES[d.variant]) return false;
    let s = fresh(d.variant, d.first);
    for (const m of d.moves) { if (!moves(s).includes(m)) return false; s = step(s, m); }
    G = { ...clone(d), s, sel: null, wild: 1, tip: null, thinking: false, review: null };
    buildBoard(); render(); if (!s.w) next();
    return true;
}

/* A IA corre num Web Worker; se não houver, corre na página. */
let worker = null, askId = 0; const waiting = new Map();
try {
    worker = new Worker('js/engine.js?v=e9accc4');
    worker.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); w?.ok(e.data.r); };
    worker.onerror = () => { worker = null; for (const w of waiting.values()) w.ok(RUN[w.k](w.a)); waiting.clear(); };
} catch (e) { worker = null; }
const ask = (k, a) => new Promise((ok) => {
    if (!worker) { setTimeout(() => ok(RUN[k](a)), 30); return; }
    waiting.set(++askId, { ok, k, a }); worker.postMessage({ id: askId, k, a });
});

function next() {
    clock.max = clock.left = G.clock * 1000;
    if (!G.s.w && cpu() && G.s.t === 2) cpuMove();
}
async function cpuMove() {
    const t = ++ticket, c = levelCfg(G.difficulty, G.margin), at = Date.now();
    if (G.clock) c.time = Math.min(c.time, G.clock * 300);
    G.thinking = true; render();
    const r = await ask('choose', { s: G.s, c });
    // No Nove em um espera-se que se veja para onde a tua jogada o mandou
    await wait(Math.max(0, (G.s.m === 'ultimate' && G.moves.length ? 1250 : 550) - (Date.now() - at)));
    if (t !== ticket) return;
    G.thinking = false;
    if (r.slip) G.slips.push(G.moves.length);
    doMove(r.m);
    if (!G.s.w) $('announce').textContent = 'O computador jogou: ' + cells[G.s.p].getAttribute('aria-label') + '.';
}
function doMove(m) {
    const who = G.s.t;
    G.s = step(G.s, m); G.moves.push(m); G.sel = null; G.tip = null; placed = G.s.p; aim = -1; nag = false;
    if (G.s.w) finish(); else TTT.play(side(who));
    render(); fly(); saveMatch(); if (!G.s.w) next();
}
function finish() {
    const w = G.s.w, i = w === 3 ? 1 : w === 1 ? 0 : 2, before = levelOf(prof.xp);
    const score = TTT.getScore(scoreKey()); if (w === 3) score.draws++; else score[side(w)]++;
    TTT.saveScore(scoreKey(), score);
    if (w < 3) G.series = G.series.map((n, k) => n + (k === w - 1 ? 1 : 0));
    TTT.play(w === 3 ? 'draw' : cpu() && w === 2 ? 'lose' : 'win');
    let xp = 5, note = '';
    prof.n++;
    if (!cpu()) prof.duels++;
    else {
        const c = levelCfg(G.difficulty, G.margin), clean = c.err <= c.base && !G.helped;
        (prof.modes[G.s.m] ||= [0, 0, 0])[i]++; (prof.levels[G.difficulty] ||= [0, 0, 0])[i]++;
        xp = c.xp * [1, .4, .1][i] * Math.min(1, Math.max(.3, 1 - (c.err - c.base) / 60)) * (G.helped ? .5 : 1) * (G.clock ? 1.2 : 1);
        if (i === 0) {
            prof.best = Math.max(prof.best, ++prof.streak);
            if (clean) prof.beat[G.difficulty] = 1;
            if (G.s.m === 'infinito' && G.moves.length >= 30) award('maratona');
            if (G.clock === 3) award('relampago');
            if (G.daily === day() && prof.daily.last !== day()) {
                const y = new Date(); y.setDate(y.getDate() - 1);
                prof.daily = { last: day(), streak: prof.daily.last === day(y) ? prof.daily.streak + 1 : 1 };
                xp *= 2; note = 'Desafio de hoje vencido. ';
            }
        } else if (i === 2) prof.streak = 0;
        if (G.difficulty === 'auto') prof.skill = Math.max(0, Math.min(100, prof.skill + [8, 2, -6][i]));
    }
    xp = Math.max(1, Math.round(xp)); prof.xp += xp;
    prof.hist = [{ d: Date.now(), m: G.s.m, l: cpu() ? G.difficulty : '', r: i }, ...prof.hist].slice(0, 10);
    G.end = `${reason()}. ${note}+${xp} XP`;
    checkGoals(); saveProfile();
    if (levelOf(prof.xp) > before) toast(`Chegaste ao nível ${levelOf(prof.xp)}`);
    paintDaily();
}
// Diz sempre o que aconteceu: quem fechou que linha, e porque é que isso ganha ou perde.
function reason() {
    const s = G.s, w = s.w, m = s.m, mover = whoPlayed(G.moves.length - 1);
    if (w === 3) return m === 'matrioscas' ? 'Oitenta jogadas sem ninguém fechar' : m === 'infinito' ? 'A mesma posição repetiu-se três vezes' : 'O tabuleiro encheu';
    const you = (p) => cpu() && p === 1, who = (p) => (cpu() ? 'O computador' : TTT.theName(nameOf(p)));
    if (m === 'selvagem') { const x = s.b[s.l[0]] === 1 ? 'X' : 'O'; return you(mover) ? `Puseste o terceiro ${x} em linha` : `${who(mover)} pôs o terceiro ${x} em linha`; }
    if (m === 'invertido') return you(mover) ? 'Fizeste três em linha, e aqui isso perde' : `${who(mover)} fez três em linha, e aqui isso perde`;
    if (m === 'matrioscas' && w !== mover) return you(mover) ? 'Ao mudares a peça destapaste a linha do computador' : `${who(mover)} destapou uma linha ao mudar a peça`;
    const what = { ultimate: 'três tabuleiros', gravidade: 'quatro', cinco: 'cinco' }[m] || 'três';
    return (you(w) ? 'Fizeste ' : who(w) + ' fez ') + what + ' em linha';
}
const canUndo = () => !G.s.w && G.moves.some((_, i) => !cpu() || whoPlayed(i) === 1);
function undo() {
    if (!canUndo()) return;
    ticket++; G.thinking = false;
    G.moves.pop(); if (cpu()) while (whoPlayed(G.moves.length) !== 1) G.moves.pop();
    G.s = stateAt(G.moves.length); G.slips = G.slips.filter((i) => i < G.moves.length);
    G.helped = true; G.sel = G.tip = null; placed = aim = -1; nag = false; flight?.remove();
    render(); saveMatch(); next(); $('announce').textContent = 'Jogada desfeita.';
}
async function tip() {
    if (!myTurn()) return;
    const t = ticket, s = G.s; G.thinking = true; render();
    const r = await ask('think', { s });
    if (t !== ticket || G.s !== s) return;
    G.thinking = false; G.helped = true; G.tip = r.m;
    aim = s.m === 'ultimate' ? r.m : -1;
    if (s.m === 'selvagem') G.wild = r.m < 9 ? 1 : 2;
    if (s.m === 'matrioscas') G.sel = r.m < 27 ? r.m / 9 | 0 : 3 + ((r.m - 27) / 9 | 0);
    render();
}
setInterval(() => {
    const on = !!G && clock.max > 0; $('clock').hidden = !on; if (!on) return;
    if (G.moves.length && myTurn() && !document.hidden && !$('v-game').hidden && !$('sheet').open) clock.left -= 100;
    const f = Math.max(0, clock.left / clock.max);
    $('clock').firstElementChild.style.transform = `scaleX(${f})`; $('clock').classList.toggle('is-low', f < .35);
    if (clock.left <= 0 && myTurn()) { const m = moves(G.s); toast('Acabou o tempo: jogada ao calhas'); doMove(m[Math.random() * m.length | 0]); }
}, 100);

/* ---------- Revisão ---------- */

const VERDICT = ['a melhor jogada', 'boa jogada', 'havia melhor', 'deixou fugir a vitória', 'erro que dá a derrota'];
function review(i) {
    if (!G.review) { G.review = { i: 1, seen: {} }; prof.reviews++; checkGoals(); saveProfile(); }
    const v = G.review; v.i = Math.max(1, Math.min(G.moves.length, i)); placed = aim = -1; render();
    if (!v.seen[v.i]) judgeMove(v, v.i);
}
async function judgeMove(v, i) {
    await wait(120); if (G.review !== v || v.i !== i) return;
    v.seen[i] = await ask('judge', { s: stateAt(i - 1), mv: G.moves[i - 1] });
    if (G.review === v && v.i === i) render();
}

/* ---------- Tabuleiro ---------- */

const pos = (c) => G.s.m === 'ultimate' ? [(c / 27 | 0) * 3 + (c % 9 / 3 | 0), (c / 9 | 0) % 3 * 3 + c % 3] : [c / MODES[G.s.m].C | 0, c % MODES[G.s.m].C];
const cellAt = (r, k) => G.s.m === 'ultimate' ? ((r / 3 | 0) * 3 + (k / 3 | 0)) * 9 + r % 3 * 3 + k % 3 : r * MODES[G.s.m].C + k;
function buildBoard() {
    const m = G.s.m, { R, C } = MODES[m], el = $('cells');
    const btn = (c, r, k, rows, cols) => `<button type="button" class="cell" data-c="${c}" data-k="${(r + k) % 2 ? ' is-dark' : ''}${k < cols - 1 ? ' br' : ''}${r < rows - 1 ? ' bb' : ''}"></button>`;
    el.className = 'cells ' + m; $('v-game').style.setProperty('--cols', m === 'ultimate' ? 3 : C);
    $('v-game').classList.toggle('is-large', C > 3); $('v-game').classList.toggle('has-guide', m === 'ultimate');
    el.innerHTML = m === 'ultimate'
        ? Array.from({ length: 9 }, (_, g) => `<div class="sub">${Array.from({ length: 9 }, (_, i) => btn(g * 9 + i, i / 3 | 0, i % 3, 3, 3)).join('')}<div class="big"></div></div>`).join('')
        : Array.from({ length: R * C }, (_, c) => btn(c, c / C | 0, c % C, R, C)).join('');
    cells = [...el.querySelectorAll('.cell')]; shown = cells.map(() => ''); hoverCol = aim = -1; nag = false; flight?.remove();
    $('board').classList.remove('is-fresh'); void $('board').offsetWidth; $('board').classList.add('is-fresh');
}
const moveFor = (c) => { const m = G.s.m;
    return m === 'matrioscas' ? (G.sel === null ? -1 : G.sel < 3 ? G.sel * 9 + c : 27 + (G.sel - 3) * 9 + c) : m === 'selvagem' ? c + 9 * (G.wild - 1) : m === 'gravidade' ? c % 7 : c; };
const targetOf = (s, m) => s.m === 'matrioscas' ? (m < 27 ? m % 9 : (m - 27) % 9) : s.m === 'selvagem' ? m % 9 : s.m === 'gravidade' ? play(s, m).p : m;

function statusText() {
    const s = G.s;
    if (s.w) {
        if (s.w === 3) return 'Empate';
        if (cpu()) return s.w === 1 ? (seriesOver() ? 'Ganhaste a série' : 'Ganhaste') : (seriesOver() ? 'O computador ganhou a série' : 'Ganhou o computador');
        return TTT.theName(nameOf(s.w)) + (seriesOver() ? ' ganhou a série' : ' ganhou');
    }
    if (cpu()) return s.t === 1 ? 'A tua vez' : 'Vez do computador';
    return 'Vez ' + TTT.ofName(nameOf(s.t));
}
// Nove em um: diz sempre que foi a casa jogada que escolheu o tabuleiro
const PLACE = ['de cima à esquerda', 'de cima', 'de cima à direita', 'da esquerda', 'do centro', 'da direita', 'de baixo à esquerda', 'de baixo', 'de baixo à direita'];
const inText = (p) => (cpu() ? 'o computador' : TTT.theName(nameOf(p)).replace(/^./, (c) => c.toLowerCase()));
function guideText(s, mine) {
    const board = 'no tabuleiro ' + PLACE[s.x], i = s.p % 9;
    if (!mine) return s.t === 1 ? '' : s.x < 0 ? 'O computador joga onde quiser.' : `Mandaste o computador para o tabuleiro ${PLACE[s.x]}.`;
    if (aim >= 0) {
        const n = play(s, aim), other = inText(n.t), again = touch ? ' Toca outra vez para jogar.' : '';
        if (n.w) return again.trim();
        return (n.x < 0 ? `Esse tabuleiro está fechado: ${other} joga onde quiser.` : `Se jogares aqui, ${other} joga no tabuleiro ${PLACE[n.x]}.`) + again;
    }
    if (nag && s.x >= 0) return `Agora só podes jogar ${board}.`;
    if (!s.n) return `Começas onde quiseres. A casa que escolheres decide o tabuleiro ${cpu() ? 'do computador' : 'do outro'}.`;
    const last = cpu() ? 'O computador' : TTT.theName(nameOf(3 - s.t)), you = cpu() ? 'Jogas' : TTT.theName(nameOf(s.t)) + ' joga';
    return s.x < 0 ? `${last} jogou na casa ${PLACE[i]}, mas esse tabuleiro está fechado. ${you} onde quiser${cpu() ? 'es' : ''}.` : `${last} jogou na casa ${PLACE[i]}. ${you} ${board}.`;
}
// A casa jogada cresce até ao tabuleiro que ela escolheu
function fly() {
    flight?.remove(); flight = null;
    const s = G.s; if (s.m !== 'ultimate' || s.w || $('v-game').hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = $('board'), o = box.getBoundingClientRect(), f = document.createElement('div');
    const at = (el) => { const r = el.getBoundingClientRect(); return { left: r.left - o.left - box.clientLeft + 'px', top: r.top - o.top - box.clientTop + 'px', width: r.width + 'px', height: r.height + 'px' }; };
    const a = at(cells[s.p]), b = at(s.x < 0 ? $('cells') : $('cells').children[s.x]);
    f.className = 'flight' + (cpu() && s.t === 2 ? '' : ' is-red'); box.append(f); flight = f;
    f.animate([{ ...a, opacity: 1 }, { ...a, opacity: 1, offset: .2 }, { ...b, opacity: 1, offset: .8 }, { ...b, opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.4, 0, .2, 1)' }).onfinish = () => f.remove();
}
// Matrioscas: o que está por baixo da peça escolhida, e se tirá-la dá a linha ao outro
const under = (b, c) => { const z = size3(b, c); for (let i = z - 1; i >= 0; i--) if (b[c * 3 + i]) return { z: i, p: b[c * 3 + i] }; return null; };
function nestText(s) {
    if (G.sel === null) return 'Escolhe o tamanho em baixo, ou toca numa peça tua.';
    if (G.sel < 3) return 'Agora escolhe a casa.';
    const other = inText(3 - s.t);
    if (aim >= 0) return `Aqui destapas a linha e ganha ${other}. Toca outra vez para jogar.`;
    const u = under(s.b, G.sel - 3), all = moves(s).filter((m) => m > 26 && ((m - 27) / 9 | 0) === G.sel - 3), bad = all.filter((m) => exposes(s, m)).length;
    if (bad) return bad === all.length ? `Se tirares esta peça, ganha ${other}.` : `Esta peça tapa uma linha: nas casas a tracejado ganha ${other}.`;
    if (!u) return 'Agora escolhe a casa.';
    const size = ['pequena', 'média'][u.z];
    return u.p === s.t ? `Por baixo tens uma peça ${size}${cpu() ? ' tua' : ''}. Agora escolhe a casa.` : `Por baixo está uma peça ${size} ${cpu() ? 'do computador' : TTT.ofName(nameOf(u.p))}. Agora escolhe a casa.`;
}
function hintText(s, mine) {
    if (G.review) {
        const q = G.review.seen[G.review.i];
        return (G.slips.includes(G.review.i - 1) ? 'Aqui contou a margem de erro. ' : '') + (q?.q > 1 ? 'A melhor casa está contornada a vermelho.' : '');
    }
    if (s.w) return G.end;
    if (s.m === 'ultimate') return guideText(s, mine);
    if (!mine) return '';
    const n = G.best > 1 && !G.moves.length ? `Série: ${G.series.join(' a ')}, à melhor de ${G.best}. ` : '';
    if (s.m === 'matrioscas') return nestText(s);
    if (barred(s)) return s.m === 'selvagem' ? 'A primeira jogada não pode ser no centro.' : 'Quem começa só pode usar o centro à terceira jogada.';
    if (s.seen === 2) return 'Esta posição já apareceu duas vezes. À terceira é empate.';
    if (s.m === 'selvagem') return 'As peças são dos dois: escolhe X ou O.';
    if (s.m === 'invertido') return 'Não faças três em linha.';
    if (s.m === 'infinito' && s.q[s.t - 1].length === 3) return 'A peça a tracejado sai quando jogares.';
    return n;
}
function setNumber(node, v) {
    if (node.textContent === String(v)) return;
    node.textContent = v; node.classList.remove('is-changing'); void node.offsetWidth; node.classList.add('is-changing');
}
function render() {
    if (!G) return;
    const v = G.review, s = v ? stateAt(v.i) : G.s, m = s.m, mine = myTurn(), legal = new Set(mine ? moves(s) : []);
    const q = v?.seen[v.i], best = v ? (q?.q > 1 ? targetOf(stateAt(v.i - 1), q.best) : -1) : G.tip !== null ? targetOf(s, G.tip) : -1;
    const line = s.l && m !== 'ultimate' ? s.l : [];
    // Faixa e cartões
    const banner = v ? `Jogada ${v.i} de ${G.moves.length}: ${q ? VERDICT[q.q] : 'a ver'}` : statusText();
    if ($('status').textContent !== banner) $('status').textContent = banner;
    $('status').classList.toggle('is-red', v ? q?.q > 1 : s.w ? s.w < 3 : !cpu() || s.t === 1);
    const active = v ? whoPlayed(v.i - 1) : s.w || s.t, sc = TTT.getScore(scoreKey()), both = m === 'selvagem';
    [1, 2].forEach((p) => {
        const k = side(p), card = $('card-' + k), g = both ? '<span>X</span><span>O</span>' : glyph(symOf(p));
        card.classList.toggle('is-active', active === p);
        if (card.dataset.g !== g) { card.dataset.g = g; $('sym-' + k).innerHTML = g; $('sym-' + k).classList.toggle('is-both', both); }
        $('g-name-' + k).textContent = nameOf(p); setNumber($('score-' + k), sc[k]);
        $('score-label-' + k).textContent = (sc[k] === 1 ? 'vitória' : 'vitórias') + (p === 2 && cpu() ? ' · ' + TTT.DIFFICULTY_LABEL[G.difficulty] : '');
    });
    // Casas
    const ahead = m === 'ultimate' && mine && aim >= 0 ? play(s, aim) : null;
    $('board').className = 'board' + (mine ? ' is-playable' : '') + (line.length ? ' has-win' : '') + (line.length && m === 'invertido' ? ' is-fault' : '') + (s.w === 3 ? ' is-dim' : '') + ($('board').classList.contains('is-fresh') ? ' is-fresh' : '');
    const lift = m === 'matrioscas' && mine && G.sel > 2 ? G.sel - 3 : -1;
    cells.forEach((el, c) => {
        let p, z = -1, hides = false;
        if (m === 'matrioscas') { z = size3(s.b, c); p = top3(s.b, c); hides = !!under(s.b, c); } else p = s.b[c];
        const aimed = !!ahead && c === aim, sy = p ? symOf(p) : aimed ? symOf(s.t) : '', u = c === lift ? under(s.b, c) : null, key = sy && sy + p + z + (u ? '+' + u.p + u.z : '');
        if (shown[c] !== key) { shown[c] = key; el.innerHTML = sy ? `<span aria-hidden="true">${glyph(sy)}</span>` + (u ? `<i class="below z${u.z} p${u.p}" aria-hidden="true">${glyph(symOf(u.p))}</i>` : '') : ''; el.style.setProperty('--d', (c / 7 | 0) + 1); }
        const can = legal.has(moveFor(c)) || (mine && m === 'matrioscas' && p === s.t);
        let k = 'cell' + el.dataset.k + (p ? ' is-filled p' + p : mine && can ? ' is-empty' : '');
        if (z >= 0) k += ' z' + z; if (hides && c !== lift) k += ' has-under';
        if (c === placed) k += ' is-placed'; if (line.includes(c)) k += ' is-win'; if (s.p === c) k += ' is-last'; if (c === best) k += ' is-best'; if (aimed) k += ' is-aim';
        if (m === 'infinito' && p && !s.w && s.q[p - 1].length === 3 && s.q[p - 1][0] === c) k += p === s.t ? ' is-leaving' : ' is-old';
        if (m === 'matrioscas' && G.sel === 3 + c) k += ' is-picked'; if (m === 'gravidade' && mine && c % 7 === hoverCol) k += ' is-col';
        if (c === 4 && mine && barred(s)) k += ' is-barred'; if (lift >= 0 && legal.has(moveFor(c)) && exposes(s, moveFor(c))) k += ' is-risk' + (aim === c ? ' is-sure' : '');
        if (el.className !== k) el.className = k;
        el.dataset.ghost = m === 'selvagem' ? side(G.wild).toUpperCase() : m === 'gravidade' || m === 'matrioscas' || SYMBOLS[symOf(s.t)][2] ? '' : SYMBOLS[symOf(s.t)][0];
        const [r, x] = pos(c); el.setAttribute('aria-label', `linha ${r + 1}, coluna ${x + 1}, ${p ? SYMBOLS[sy][0] : 'vazia'}${line.includes(c) ? ', linha vencedora' : ''}${c === 4 && mine && barred(s) ? ', fechada nesta jogada' : ''}`);
        el.setAttribute('aria-disabled', String(!can));
    });
    if (m === 'ultimate') [...$('cells').children].forEach((el, g) => {
        const o = s.g[g], b = el.lastElementChild, k = o ? 'big p' + o : 'big';
        const open = !s.w && !o && (s.x < 0 || s.x === g), dest = ahead && !ahead.w && !ahead.g[g] && (ahead.x < 0 || ahead.x === g);
        el.className = 'sub' + (s.l?.includes(g) ? ' is-win' : open ? (cpu() && s.t === 2 && !v ? ' is-his' : ' is-open') : !s.w && !o && !v ? ' is-off' : '') + (dest ? ' is-dest' : '');
        if (b.className !== k || (o && !b.innerHTML)) { b.className = k; b.innerHTML = o === 3 ? 'Empate' : o ? glyph(symOf(o)) : ''; }
    });
    renderTray(s, mine);
    $('v-game').classList.toggle('has-tray', !$('tray').hidden); $('v-game').classList.toggle('has-clock', G.clock > 0);
    const hint = hintText(s, mine); if ($('hint').textContent !== hint) { $('hint').textContent = hint; $('hint').classList.toggle('is-shown', !!hint); }
    // Botões
    $('actions-play').hidden = !!G.s.w || !!v; $('actions-end').hidden = !G.s.w || !!v; $('actions-review').hidden = !v;
    $('btn-undo').disabled = !canUndo(); $('btn-tip').disabled = !mine; $('btn-restart').disabled = !G.moves.length;
    $('btn-again').textContent = seriesOver() ? 'Nova série' : cpu() && G.s.w === 2 ? 'Tentar outra vez' : 'Jogar outra vez';
    if (v) { $('btn-prev').disabled = v.i < 2; $('btn-next').disabled = v.i >= G.moves.length; }
}
// Só as peças de quem joga; contra o computador, sempre as tuas.
function renderTray(s, mine) {
    const t = $('tray'), m = s.m; t.hidden = (m !== 'matrioscas' && m !== 'selvagem') || !!G.s.w; if (t.hidden) return;
    const p = cpu() ? 1 : s.t, off = mine ? '' : 'disabled';
    const h = m === 'selvagem'
        ? 'Vais pôr<div>' + [1, 2].map((i) => `<button type="button" class="z1" data-w="${i}" aria-pressed="${G.wild === i}" ${off}>${side(i).toUpperCase()}</button>`).join('') + '</div>'
        : '<div>' + [0, 1, 2].map((z) => { const n = s.r[p - 1][z]; return `<button type="button" class="z${z}" data-z="${z}" aria-pressed="${G.sel === z}" ${n && mine ? '' : 'disabled'} aria-label="${['Pequena', 'Média', 'Grande'][z]}, restam ${n}">${glyph(symOf(p))}<small>${n}</small></button>`; }).join('') + '</div>';
    if (t.dataset.h !== h) { t.dataset.h = h; t.innerHTML = h; }
}
function tap(c) {
    if (!myTurn()) return;
    const m = moveFor(c);
    if (moves(G.s).includes(m)) {
        // Com o dedo não há apontar: o primeiro toque mostra o destino, o segundo joga
        // Uma jogada que dá a vitória ao outro confirma-se sempre
        if (((G.s.m === 'ultimate' && touch) || exposes(G.s, m)) && aim !== c) { nag = false; aim = c; render(); } else doMove(m);
    } else if (G.s.m === 'ultimate') {
        if (G.s.x < 0 || G.s.x === (c / 9 | 0)) return;
        aim = -1; nag = true; render(); const el = $('cells').children[G.s.x]; void el.offsetWidth; el.classList.add('is-nudge');
    }
    else if (G.s.m === 'matrioscas' && top3(G.s.b, c) === G.s.t) { G.sel = G.sel === 3 + c ? null : 3 + c; G.tip = null; aim = -1; render(); }
}
const point = (c) => { if (G?.s.m !== 'ultimate') return; if (c >= 0 && !(myTurn() && moves(G.s).includes(c))) c = -1; if (c !== aim) { aim = c; render(); } };
$('cells').addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
$('cells').addEventListener('focusin', (e) => { if (!touch && e.target.matches('.cell:focus-visible')) point(+e.target.dataset.c); });
$('cells').addEventListener('click', (e) => { const b = e.target.closest('.cell'); if (b) tap(+b.dataset.c); });
$('cells').addEventListener('keydown', (e) => {
    touch = false;
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], b = e.target.closest('.cell'); if (!d || !b) return;
    e.preventDefault(); const { R, C } = MODES[G.s.m], [r, k] = pos(+b.dataset.c), y = r + d[0], x = k + d[1];
    if (y >= 0 && x >= 0 && y < R && x < C) cells[cellAt(y, x)].focus();
});
const column = (k) => { if (G?.s.m === 'gravidade' && k !== hoverCol) { hoverCol = k; render(); } };
$('cells').addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const b = e.target.closest('.cell'); column(b ? +b.dataset.c % 7 : -1); touch = false; point(b ? +b.dataset.c : -1); } });
$('cells').addEventListener('pointerleave', (e) => { column(-1); if (e.pointerType === 'mouse') point(-1); });
$('tray').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !myTurn()) return;
    const q = b.dataset.w ? `[data-w="${b.dataset.w}"]` : `[data-z="${b.dataset.z}"]`;
    if (b.dataset.w) G.wild = +b.dataset.w; else G.sel = G.sel === +b.dataset.z ? null : +b.dataset.z;
    G.tip = null; aim = -1; render(); $('tray').querySelector(q)?.focus({ preventScroll: true });
});
// Teclas 1 a 9: jogar na casa com esse número, nos tabuleiros de nove casas.
document.addEventListener('keydown', (e) => {
    if ($('v-game').hidden || $('sheet').open || !G || cells.length !== 9 || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const n = Number(e.key); if (n >= 1 && n <= 9) { e.preventDefault(); tap(n - 1); cells[n - 1].focus(); }
});
$('btn-undo').onclick = undo; $('btn-tip').onclick = tip;
$('btn-restart').onclick = () => again({ first: G.first, series: G.series, daily: G.daily });
$('btn-again').onclick = () => again();
$('btn-leave').onclick = () => { G.review = null; placed = -1; render(); };
$('btn-review').onclick = () => review(1); $('btn-prev').onclick = () => review(G.review.i - 1); $('btn-next').onclick = () => review(G.review.i + 1);
$('btn-change').onclick = () => openSheet('setup', G.s.m);
let confirmTimer = null;
function endConfirm() { clearTimeout(confirmTimer); $('reset-score').classList.remove('is-confirming'); $('reset-score').textContent = 'Repor placar'; }
$('reset-score').onclick = () => {
    if (!$('reset-score').classList.contains('is-confirming')) { $('reset-score').classList.add('is-confirming'); $('reset-score').textContent = 'Confirmar'; confirmTimer = setTimeout(endConfirm, 4000); return; }
    endConfirm(); TTT.resetScore(scoreKey()); render(); paintFacts();
};

/* ---------- Tabuleiros em miniatura ---------- */

function mini(s) {
    const { R, C } = MODES[s.m], u = 10, nine = s.m === 'ultimate', gap = nine ? 2 : 0, W = C * u + gap * 2, H = R * u, dy = (W - H - gap * 2) / 2;
    const at = (c) => { const [r, k] = nine ? [(c / 27 | 0) * 3 + (c % 9 / 3 | 0), (c / 9 | 0) % 3 * 3 + c % 3] : [c / C | 0, c % C]; return [k * u + (nine ? (k / 3 | 0) * gap : 0), r * u + (nine ? (r / 3 | 0) * gap : 0) + dy, r, k]; };
    const mark = (p, x, y, z) => p === 1 ? `<path d="M${x - z} ${y - z}L${x + z} ${y + z}M${x + z} ${y - z}L${x - z} ${y + z}"/>` : `<circle cx="${x}" cy="${y}" r="${z * 1.08}"/>`;
    let bg = '', fg = '';
    const line = nine ? [] : s.l || [], bad = s.m === 'invertido';
    for (let c = 0; c < R * C; c++) {
        const [x, y, r, k] = at(c), won = line.includes(c), z = s.m === 'matrioscas' ? size3(s.b, c) : -1, p = z >= 0 ? top3(s.b, c) : s.m === 'matrioscas' ? 0 : s.b[c];
        bg += `<rect x="${x}" y="${y}" width="${u}" height="${u}" fill="${won && !bad ? '#BB4D50' : (r + k) % 2 ? '#2F3546' : '#454d61'}"/>`;
        if (!p) continue;
        const dying = s.m === 'infinito' && !s.w && s.q[p - 1].length === 3 && s.q[p - 1][0] === c && p === s.t;
        fg += `<g stroke="${bad && won ? '#ff7a7a' : p === 2 && C > 3 ? '#ffb0b0' : '#fff'}" stroke-width="${z >= 0 ? [1, 1.5, 2][z] : 1.7}" ${dying ? 'opacity=".35"' : ''}>${mark(p, x + 5, y + 5, z >= 0 ? [1.1, 2, 3.3][z] : 2.3)}</g>`;
        if (dying) fg += `<circle cx="${x + 5}" cy="${y + 5}" r="4.3" stroke="#E54B4B" stroke-width=".7" stroke-dasharray="1.6 1.4"/>`;
    }
    if (nine) s.g.forEach((o, g) => { const x = (g % 3) * 32, y = (g / 3 | 0) * 32 + dy;
        if (o) fg += `<rect x="${x}" y="${y}" width="30" height="30" fill="#2F3546" opacity=".9"/>` + (o < 3 ? `<g stroke="${o === 2 ? '#ffb0b0' : '#fff'}" stroke-width="4">${mark(o, x + 15, y + 15, 8)}</g>` : '');
        else if (!s.w && (s.x < 0 || s.x === g)) fg += `<rect x="${x}" y="${y}" width="30" height="30" stroke="#E54B4B" stroke-width="1.6"/>`; });
    return `<svg class="mini" viewBox="-1 -1 ${W + 2} ${W + 2}" fill="none" stroke-linecap="round">${bg}${fg}</svg>`;
}
const frames = Object.fromEntries(VKEYS.map((k) => { let s = fresh(k, 1); return [k, [s, ...VARIANTS[k][3].map((m) => (s = play(s, m)))]]; }));

/* ---------- Início ---------- */

$('modes').innerHTML = VKEYS.map((k) => `<button type="button" class="mode" data-m="${k}">${mini(frames[k][VARIANTS[k][4]])}<b>${VARIANTS[k][0]}</b>${VARIANTS[k][1]}</button>`).join('');
$('modes').onclick = (e) => { const b = e.target.closest('.mode'); if (b) openSheet('setup', b.dataset.m); };
function paintHome() {
    const live = G && !G.s.w && G.moves.length > 0;
    $('resume').hidden = !live;
    if (live) $('resume').innerHTML = `<span><b>Continuar ${VARIANTS[G.s.m][0]}</b>${cpu() ? 'Contra o computador, ' + TTT.DIFFICULTY_LABEL[G.difficulty] : esc(nameOf(1)) + ' contra ' + esc(nameOf(2))}</span><i>Voltar</i>`;
    $('me-sym').innerHTML = glyph(prof.sym); $('me-level').textContent = 'Nível ' + levelOf(prof.xp);
    paintDaily();
}
function paintDaily() {
    const d = daily(), won = prof.daily.last === day();
    $('daily').innerHTML = `<span><b>${won ? 'Desafio de hoje vencido' : 'Desafio de hoje'}</b>${won ? `Dias seguidos: ${prof.daily.streak}` : `${VARIANTS[d.variant][0]}, ${TTT.DIFFICULTY_LABEL[d.difficulty]}. XP a dobrar`}</span>${won ? '' : '<i>Ver</i>'}`;
    $('daily').disabled = won;
}
$('resume').onclick = () => go('jogo', 'forward');
$('daily').onclick = () => openSheet('daily', daily().variant);

/* ---------- Folha: preparar o jogo, desafio, ou regras a meio ---------- */

let sheet = { kind: 'setup', variant: 'classico' }, demoTimer = null;
const radio = (name, v) => { const i = document.querySelector(`input[name="${name}"][value="${v}"]`); if (i) i.checked = true; };
function openSheet(kind, variant) {
    sheet = { kind, variant };
    const d = daily(), setup = kind === 'setup';
    $('s-title').textContent = kind === 'daily' ? 'Desafio: ' + VARIANTS[variant][0] : VARIANTS[variant][0];
    $('s-rule').textContent = VARIANTS[variant][2];
    $('s-form').hidden = !setup; $('s-facts').hidden = setup; $('reset-score').hidden = kind !== 'info';
    if (kind === 'daily') $('s-facts-t').innerHTML = `Computador no <b>${TTT.DIFFICULTY_LABEL[d.difficulty]}</b><br>${d.clock ? `<b>${d.clock} segundos</b> por jogada` : 'Sem limite de tempo'}<br>Podes repetir até ganhares`;
    if (kind === 'info') paintFacts();
    $('s-go').textContent = kind === 'info' ? 'Voltar ao jogo' : 'Jogar';
    $('s-more').open = false; paintForm(); demo();
    if (!$('sheet').open) $('sheet').showModal();
    $('sheet').scrollTop = 0; $('s-go').focus({ preventScroll: true });
}
function demo() {
    clearInterval(demoTimer);
    const f = frames[sheet.variant]; let i = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = () => { $('s-demo').innerHTML = mini(f[Math.min(i, f.length - 1)]); };
    if (still) { i = VARIANTS[sheet.variant][4]; draw(); return; }
    draw(); demoTimer = setInterval(() => { i = i > f.length + 1 ? 0 : i + 1; draw(); }, 750);
}
function paintFacts() {
    const s = TTT.getScore(scoreKey());
    $('s-facts-t').innerHTML = `${esc(nameOf(1))}: <b>${s.x}</b><br>${esc(nameOf(2))}: <b>${s.o}</b><br>Empates: <b>${s.draws}</b>`;
}
function paintForm() {
    const c = settings.mode === 'cpu', lv = levelCfg(settings.difficulty, settings.margin);
    all('[data-pvp-only]').forEach((e) => { e.hidden = c; }); all('[data-cpu-only]').forEach((e) => { e.hidden = !c; });
    ['mode', 'starter', 'difficulty', 'clock', 'best'].forEach((k) => radio(k, settings[k]));
    ['x', 'o'].forEach((k) => { if ($('name-' + k).value !== settings.names[k]) $('name-' + k).value = settings.names[k]; });
    $('margin').value = lv.err; $('margin-out').textContent = lv.err + '%';
    $('s-sum').textContent = [settings.clock && settings.clock + ' s por jogada', settings.best > 1 && 'melhor de ' + settings.best, c && settings.margin !== null && 'erro ' + lv.err + '%'].filter(Boolean).join(', ');
}
$('sheet').addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (!['mode', 'starter', 'difficulty', 'clock', 'best'].includes(name)) return;
    settings[name] = name === 'clock' || name === 'best' ? +value : value;
    if (name === 'difficulty') settings.margin = null;
    saveSettings(); paintForm();
});
$('margin').addEventListener('input', (e) => { settings.margin = +e.target.value; saveSettings(); paintForm(); });
['x', 'o'].forEach((k) => {
    $('name-' + k).addEventListener('input', (e) => { settings.names[k] = e.target.value; saveSettings(); });
    $('name-' + k).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('s-go').click(); });
});
$('s-go').onclick = () => {
    const { kind, variant } = sheet; $('sheet').close(); if (kind === 'info') return;
    const d = daily();
    if (kind === 'daily') newMatch({ mode: 'cpu', variant: d.variant, difficulty: d.difficulty, clock: d.clock, best: 1, daily: d.date });
    else { settings.variant = variant; saveSettings(); newMatch(fromSettings()); }
    go('jogo', 'forward');
};
$('s-close').onclick = () => $('sheet').close();
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) $('sheet').close(); });
$('sheet').addEventListener('close', () => { clearInterval(demoTimer); endConfirm(); });
$('nav-info').onclick = () => openSheet('info', G.s.m);

/* ---------- Ecrã do perfil ---------- */

function paintProfile() {
    const L = levelOf(prof.xp), a = xpFor(L), b = xpFor(L + 1), w = total(prof, 0), n = w + total(prof, 1) + total(prof, 2);
    $('p-sym').innerHTML = glyph(prof.sym);
    if ($('p-name').value !== settings.names.solo) $('p-name').value = settings.names.solo;
    $('p-level').innerHTML = `<b>Nível ${L}</b><span>${prof.xp} de ${b} XP</span>`; $('p-xp').style.width = (prof.xp - a) / (b - a) * 100 + '%';
    $('p-stats').innerHTML = [[w, w === 1 ? 'vitória' : 'vitórias'], [(n ? Math.round(w / n * 100) : 0) + '%', 'ganhos'], [prof.streak, 'seguidas'], [prof.best, 'recorde']].map(([x, t]) => `<div><b>${x}</b>${t}</div>`).join('');
    $('p-syms').innerHTML = Object.entries(SYMBOLS).map(([k, [t, l]]) => `<button type="button" class="sym" data-k="${k}" aria-pressed="${prof.sym === k}" ${L >= l ? '' : 'disabled'} aria-label="Peça: ${t}"><span>${glyph(k)}</span>${L >= l ? '' : 'Nível ' + l}</button>`).join('');
    $('p-goals-t').textContent = `Conquistas: ${Object.keys(prof.done).length} de ${GOALS.length}`;
    $('p-goals').innerHTML = GOALS.map(([id, t, d, f]) => { const [x, y] = f(prof), ok = prof.done[id]; return `<div class="${ok ? 'is-done' : ''}"><b>${t}</b>${d}${!ok && y > 1 ? ` <span>${Math.min(x, y)} de ${y}.</span>` : ''}</div>`; }).join('');
    $('p-modes').innerHTML = VKEYS.map((k) => { const r = prof.modes[k], t = r ? r[0] + r[1] + r[2] : 0; return `<div class="row"><span>${VARIANTS[k][0]}</span><div class="bar">${t ? r.map((x, i) => `<i class="${'wel'[i]}" style="width:${x / t * 100}%"></i>`).join('') : ''}</div><span>${t ? r.join(' / ') : 'por jogar'}</span></div>`; }).join('');
    $('p-hist').innerHTML = prof.hist.length ? prof.hist.map((h) => `<div class="past">${h.l ? ['Vitória', 'Empate', 'Derrota'][h.r] + ', ' + esc(TTT.DIFFICULTY_LABEL[h.l] || '') : 'A dois'}<span>${VARIANTS[h.m]?.[0] || ''}, ${new Date(h.d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}</span></div>`).join('') : '<p class="key">O primeiro jogo que acabares aparece aqui.</p>';
    paintSaved();
}
$('p-syms').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; prof.sym = b.dataset.k; saveProfile(); paintProfile(); paintHome(); render(); $('p-syms').querySelector(`[data-k=${prof.sym}]`).focus(); };
$('p-name').addEventListener('input', (e) => { settings.names.solo = e.target.value; saveSettings(); saveProfile(); paintHome(); render(); });
let sure = 0;
$('btn-wipe').onclick = (e) => {
    const b = e.currentTarget;
    if (Date.now() - sure > 5000) { sure = Date.now(); b.textContent = 'Confirmar: apagar tudo'; setTimeout(() => { b.textContent = 'Apagar progresso'; }, 5000); return; }
    sure = 0; prof = blank(prof.epoch + 1); saveProfile(); b.textContent = 'Apagar progresso'; paintProfile(); paintHome(); render();
};

/* ---------- Ecrãs ---------- */

const VIEWS = { inicio: 'v-home', jogo: 'v-game', perfil: 'v-perfil' };
let current = '';
function show(dir) {
    let v = location.hash.slice(1); if (!VIEWS[v] || (v === 'jogo' && !G)) v = 'inicio';
    if (v !== current) {
        current = v; for (const k in VIEWS) $(VIEWS[k]).hidden = k !== v;
        if ($('sheet').open) $('sheet').close();
        const p = document.querySelector('.page'); p.classList.remove('enter-forward', 'enter-back'); if (dir) { void p.offsetWidth; p.classList.add('enter-' + dir); }
        scrollTo(0, 0);
    }
    const home = v === 'inicio';
    $('brand').hidden = !home; $('nav-back').hidden = $('where').hidden = home; $('nav-info').hidden = v !== 'jogo'; $('nav-perfil').hidden = !home;
    $('where').textContent = v === 'jogo' ? VARIANTS[G.s.m][0] : 'Perfil';
    if (v === 'perfil') paintProfile(); if (home) paintHome();
}
function go(v, dir) { if (location.hash !== '#' + v) location.hash = v; show(dir); }
addEventListener('hashchange', () => show());
$('nav-perfil').onclick = () => go('perfil', 'forward');
$('nav-back').onclick = () => go('inicio', 'back');
$('brand').onclick = (e) => e.preventDefault();

function boot(d) { resume(d?.match || TTT.read('ttt.match', null)); paintHome(); show(); connect(); }
window.claude?.hot?.snapshot(() => ({ match: snapshot() }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
})();

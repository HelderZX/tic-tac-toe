/* Início, jogo e perfil. As regras e a IA estão em engine.js; nomes, placar e som em store.js. */
(function () {
'use strict';

const $ = (id) => document.getElementById(id);
const all = (q) => [...document.querySelectorAll(q)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const ic = (b) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
const VARIANTS = {
    classico: ['Clássico', 'Três em linha. Se ninguém falhar, dá empate.', ic('<path d="M18 7V41M30 7V41M7 18H41M7 30H41"/>')],
    infinito: ['Infinito', 'Só ficam três peças tuas no tabuleiro: ao pores a quarta, a mais antiga sai. Joga-se até alguém ganhar.', ic('<path d="M24 24C18 14 6 14 6 24S18 34 24 24S42 14 42 24S30 34 24 24Z"/>')],
    matrioscas: ['Matrioscas', 'Peças de três tamanhos. As maiores tapam as menores, e podes mudar as tuas de sítio.', ic('<circle cx="24" cy="24" r="19"/><circle cx="24" cy="29" r="12"/><circle cx="24" cy="34" r="4"/>')],
    ultimate: ['Nove em um', 'A casa onde jogas decide o tabuleiro onde o outro joga a seguir. Ganha três tabuleiros em linha.', ic('<path d="M17 5V43M31 5V43M5 17H43M5 31H43"/><path d="M21 21L27 27M27 21L21 27" stroke-width="2.500"/>')],
    gravidade: ['Gravidade', 'As peças caem até ao fundo da coluna. São precisas quatro em linha.', ic('<path d="M24 5V24M16 17L24 25L32 17M7 40H41"/>')],
    cinco: ['Cinco em linha', 'Tabuleiro de 9 por 9. São precisas cinco seguidas.', ic('<path d="M7 7h.1M15.500 15.500h.1M24 24h.1M32.500 32.500h.1M41 41h.1" stroke-width="8"/>')],
    invertido: ['Ao contrário', 'Quem fizer três em linha perde.', ic('<path d="M8 15H34A8 8 0 0 1 34 34H12M19 26L11 34L19 42"/>')],
    selvagem: ['Selvagem', 'Em cada jogada escolhes X ou O. Ganha quem fechar três iguais.', ic('<path d="M7 9L23 25M23 9L7 25"/><circle cx="33" cy="33" r="9"/>')],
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

function daily() {
    let h = 7; for (const c of day()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return { date: day(), variant: VKEYS[h % 8], difficulty: ['medium', 'hard', 'hard'][(h >>> 4) % 3], clock: (h >>> 7) % 3 ? 0 : 10 };
}

/* ---------- Partida ---------- */

let G = null;          // partida em curso
let ticket = 0;        // invalida respostas antigas da IA
let clock = { max: 0, left: 0 };
let cells = [], shown = [], placed = -1, hoverCol = -1;

const cpu = () => G.mode === 'cpu';
const side = (p) => (p === 1 ? 'x' : 'o');
const nameOf = (p) => TTT.playerName(settings, G.mode, side(p));
const symOf = (p) => (G.s.m === 'selvagem' || !cpu() ? side(p) : p === 1 ? prof.sym : prof.sym === 'o' ? 'x' : 'o');
const myTurn = () => !G.s.w && !G.review && !G.thinking && (!cpu() || G.s.t === 1);
const whoPlayed = (i) => (i % 2 ? 3 - G.first : G.first);
const stateAt = (n) => G.moves.slice(0, n).reduce(play, fresh(G.s.m, G.first));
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
    for (const m of d.moves) { if (!moves(s).includes(m)) return false; s = play(s, m); }
    G = { ...clone(d), s, sel: null, wild: 1, tip: null, thinking: false, review: null };
    buildBoard(); render(); if (!s.w) next();
    return true;
}

/* A IA corre num Web Worker; se não houver, corre na página. */
let worker = null, askId = 0; const waiting = new Map();
try {
    worker = new Worker('js/engine.js');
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
    await wait(Math.max(0, 550 - (Date.now() - at)));
    if (t !== ticket) return;
    G.thinking = false;
    if (r.slip) G.slips.push(G.moves.length);
    doMove(r.m);
    if (!G.s.w) $('announce').textContent = 'O computador jogou: ' + cells[G.s.p].getAttribute('aria-label') + '.';
}
function doMove(m) {
    const who = G.s.t;
    G.s = play(G.s, m); G.moves.push(m); G.sel = null; G.tip = null; placed = G.s.p;
    if (G.s.w) finish(); else TTT.play(side(who));
    render(); saveMatch(); if (!G.s.w) next();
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
    G.end = `${note}+${xp} XP`;
    checkGoals(); saveProfile();
    if (levelOf(prof.xp) > before) toast(`Chegaste ao nível ${levelOf(prof.xp)}`);
    paintDaily();
}
const canUndo = () => !G.s.w && G.moves.some((_, i) => !cpu() || whoPlayed(i) === 1);
function undo() {
    if (!canUndo()) return;
    ticket++; G.thinking = false;
    G.moves.pop(); if (cpu()) while (whoPlayed(G.moves.length) !== 1) G.moves.pop();
    G.s = stateAt(G.moves.length); G.slips = G.slips.filter((i) => i < G.moves.length);
    G.helped = true; G.sel = G.tip = null; placed = -1;
    render(); saveMatch(); next(); $('announce').textContent = 'Jogada desfeita.';
}
async function tip() {
    if (!myTurn()) return;
    const t = ticket, s = G.s; G.thinking = true; render();
    const r = await ask('think', { s });
    if (t !== ticket || G.s !== s) return;
    G.thinking = false; G.helped = true; G.tip = r.m;
    if (s.m === 'selvagem') G.wild = r.m < 9 ? 1 : 2;
    if (s.m === 'matrioscas') G.sel = r.m < 27 ? r.m / 9 | 0 : 3 + ((r.m - 27) / 9 | 0);
    render();
}
setInterval(() => {
    const on = !!G && clock.max > 0 && !G.s.w && !G.review; $('clock').hidden = !on; if (!on) return;
    if (G.moves.length && myTurn() && !document.hidden && !$('v-game').hidden) clock.left -= 100;
    const f = Math.max(0, clock.left / clock.max);
    $('clock').firstElementChild.style.transform = `scaleX(${f})`; $('clock').classList.toggle('is-low', f < .35);
    if (clock.left <= 0 && myTurn()) { const m = moves(G.s); toast('Acabou o tempo: jogada ao calhas'); doMove(m[Math.random() * m.length | 0]); }
}, 100);

/* ---------- Revisão ---------- */

const VERDICT = ['a melhor jogada', 'boa jogada', 'havia melhor', 'deixou fugir a vitória', 'erro que dá a derrota'];
function review(i) {
    if (!G.review) { G.review = { i: 1, seen: {} }; prof.reviews++; checkGoals(); saveProfile(); }
    const v = G.review; v.i = Math.max(1, Math.min(G.moves.length, i)); placed = -1; render();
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
    $('v-game').classList.toggle('is-large', C > 3);
    el.innerHTML = m === 'ultimate'
        ? Array.from({ length: 9 }, (_, g) => `<div class="sub">${Array.from({ length: 9 }, (_, i) => btn(g * 9 + i, i / 3 | 0, i % 3, 3, 3)).join('')}<div class="big"></div></div>`).join('')
        : Array.from({ length: R * C }, (_, c) => btn(c, c / C | 0, c % C, R, C)).join('');
    cells = [...el.querySelectorAll('.cell')]; shown = cells.map(() => ''); hoverCol = -1;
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
function hintText(s, mine) {
    if (G.review) {
        const q = G.review.seen[G.review.i];
        return (G.slips.includes(G.review.i - 1) ? 'Aqui contou a margem de erro. ' : '') + (q?.q > 1 ? 'A melhor casa está contornada a vermelho.' : '');
    }
    if (s.w) {
        const n = 3 - G.first;
        return G.end + (cpu() ? (n === 1 ? '. Na próxima começas tu' : '. Na próxima começa o computador') : '. Na próxima começa ' + TTT.theName(nameOf(n)).replace(/^./, (c) => c.toLowerCase()));
    }
    if (s.m === 'matrioscas' && mine) return G.sel === null ? 'Escolhe uma peça em baixo, ou uma tua do tabuleiro.' : 'Agora escolhe a casa.';
    if (s.m === 'ultimate' && mine) return s.x < 0 ? 'Podes jogar em qualquer tabuleiro.' : 'Joga no tabuleiro contornado.';
    return '';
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
    const active = v ? whoPlayed(v.i - 1) : s.w || s.t, sc = TTT.getScore(scoreKey());
    [1, 2].forEach((p) => {
        const k = side(p), card = $('card-' + k), g = glyph(symOf(p));
        card.classList.toggle('is-active', active === p);
        if (card.dataset.g !== g) { card.dataset.g = g; $('sym-' + k).innerHTML = g; }
        $('g-name-' + k).textContent = nameOf(p); setNumber($('score-' + k), sc[k]);
        $('score-label-' + k).textContent = (sc[k] === 1 ? 'vitória' : 'vitórias') + (p === 2 && cpu() ? ' · ' + TTT.DIFFICULTY_LABEL[G.difficulty] : '');
    });
    setNumber($('draws'), sc.draws);
    $('tally-mode').textContent = VARIANTS[m][0] + (G.best > 1 ? `, série ${G.series.join(' a ')} (à melhor de ${G.best})` : '');
    // Casas
    $('board').className = 'board' + (mine ? ' is-playable' : '') + (line.length ? ' has-win' : '') + (s.w === 3 ? ' is-dim' : '') + ($('board').classList.contains('is-fresh') ? ' is-fresh' : '');
    cells.forEach((el, c) => {
        let p, z = -1, under = false;
        if (m === 'matrioscas') { z = size3(s.b, c); p = top3(s.b, c); under = z > 0 && !!(s.b[c * 3] || (z > 1 && s.b[c * 3 + 1])); } else p = s.b[c];
        const sy = p ? symOf(p) : '', key = p ? sy + p + z : '';
        if (shown[c] !== key) { shown[c] = key; el.innerHTML = p ? `<span aria-hidden="true">${glyph(sy)}</span>` : ''; el.style.setProperty('--d', (c / 7 | 0) + 1); }
        const can = legal.has(moveFor(c)) || (mine && m === 'matrioscas' && p === s.t);
        let k = 'cell' + el.dataset.k + (p ? ' is-filled p' + p : mine && can ? ' is-empty' : '');
        if (z >= 0) k += ' z' + z; if (under) k += ' has-under';
        if (c === placed) k += ' is-placed'; if (line.includes(c)) k += ' is-win'; if (s.p === c) k += ' is-last'; if (c === best) k += ' is-best';
        if (m === 'infinito' && p && !s.w && s.q[p - 1].length === 3 && s.q[p - 1][0] === c) k += p === s.t ? ' is-leaving' : ' is-old';
        if (m === 'matrioscas' && G.sel === 3 + c) k += ' is-picked'; if (m === 'gravidade' && mine && c % 7 === hoverCol) k += ' is-col';
        if (el.className !== k) el.className = k;
        el.dataset.ghost = m === 'selvagem' ? side(G.wild).toUpperCase() : m === 'gravidade' || m === 'matrioscas' || SYMBOLS[symOf(s.t)][2] ? '' : SYMBOLS[symOf(s.t)][0];
        const [r, x] = pos(c); el.setAttribute('aria-label', `linha ${r + 1}, coluna ${x + 1}, ${p ? SYMBOLS[sy][0] : 'vazia'}${line.includes(c) ? ', linha vencedora' : ''}`);
        el.setAttribute('aria-disabled', String(!can));
    });
    if (m === 'ultimate') [...$('cells').children].forEach((el, g) => {
        const o = s.g[g], b = el.lastElementChild, k = o ? 'big p' + o : 'big';
        el.className = 'sub' + (s.l?.includes(g) ? ' is-win' : !s.w && !o && (s.x < 0 || s.x === g) ? ' is-open' : '');
        if (b.className !== k || (o && !b.innerHTML)) { b.className = k; b.innerHTML = o === 3 ? 'Empate' : o ? glyph(symOf(o)) : ''; }
    });
    renderTray(s, mine);
    const hint = hintText(s, mine); if ($('hint').textContent !== hint) { $('hint').textContent = hint; $('hint').classList.toggle('is-shown', !!hint); }
    // Botões
    $('actions-play').hidden = !!G.s.w; $('actions-end').hidden = !G.s.w || !!v; $('actions-review').hidden = !v;
    $('btn-undo').disabled = !canUndo(); $('btn-tip').disabled = !mine; $('btn-restart').disabled = !G.moves.length;
    $('btn-again').textContent = seriesOver() ? 'Nova série' : cpu() && G.s.w === 2 ? 'Tentar outra vez' : 'Jogar outra vez';
    if (v) { $('btn-prev').disabled = v.i < 2; $('btn-next').disabled = v.i >= G.moves.length; }
}
function renderTray(s, mine) {
    const t = $('tray'), m = s.m; t.hidden = m !== 'matrioscas' && m !== 'selvagem'; if (t.hidden) return;
    t.classList.toggle('is-single', m === 'selvagem');
    const h = m === 'selvagem'
        ? '<div>' + [1, 2].map((i) => `<button type="button" class="z1" data-w="${i}" aria-pressed="${G.wild === i}" aria-label="Pôr ${side(i).toUpperCase()}">${side(i).toUpperCase()}</button>`).join('') + '</div>'
        : [1, 2].map((p) => '<div>' + [2, 1, 0].map((z) => { const n = s.r[p - 1][z], b = `${glyph(symOf(p))}<small>${n}</small>`;
            return mine && s.t === p ? `<button type="button" class="z${z} sym-in" data-z="${z}" aria-pressed="${G.sel === z}" ${n ? '' : 'disabled'} aria-label="${['Pequena', 'Média', 'Grande'][z]}, restam ${n}">${b}</button>` : `<span class="z${z}${n ? '' : ' is-out'}">${b}</span>`; }).join('') + '</div>').join('');
    if (t.dataset.h !== h) { t.dataset.h = h; t.innerHTML = h; }
}
function tap(c) {
    if (!myTurn()) return;
    const m = moveFor(c);
    if (moves(G.s).includes(m)) doMove(m);
    else if (G.s.m === 'matrioscas' && top3(G.s.b, c) === G.s.t) { G.sel = G.sel === 3 + c ? null : 3 + c; G.tip = null; render(); }
}
$('cells').addEventListener('click', (e) => { const b = e.target.closest('.cell'); if (b) tap(+b.dataset.c); });
$('cells').addEventListener('keydown', (e) => {
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], b = e.target.closest('.cell'); if (!d || !b) return;
    e.preventDefault(); const { R, C } = MODES[G.s.m], [r, k] = pos(+b.dataset.c), y = r + d[0], x = k + d[1];
    if (y >= 0 && x >= 0 && y < R && x < C) cells[cellAt(y, x)].focus();
});
const column = (k) => { if (G?.s.m === 'gravidade' && k !== hoverCol) { hoverCol = k; render(); } };
$('cells').addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const b = e.target.closest('.cell'); column(b ? +b.dataset.c % 7 : -1); } });
$('cells').addEventListener('pointerleave', () => column(-1));
$('tray').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !myTurn()) return;
    const q = b.dataset.w ? `[data-w="${b.dataset.w}"]` : `[data-z="${b.dataset.z}"]`;
    if (b.dataset.w) G.wild = +b.dataset.w; else G.sel = G.sel === +b.dataset.z ? null : +b.dataset.z;
    G.tip = null; render(); $('tray').querySelector(q)?.focus({ preventScroll: true });
});
// Teclas 1 a 9: jogar na casa com esse número, nos tabuleiros de nove casas.
document.addEventListener('keydown', (e) => {
    if ($('v-game').hidden || !G || cells.length !== 9 || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const n = Number(e.key); if (n >= 1 && n <= 9) { e.preventDefault(); tap(n - 1); cells[n - 1].focus(); }
});
$('btn-undo').onclick = undo; $('btn-tip').onclick = tip;
$('btn-restart').onclick = () => again({ first: G.first, series: G.series, daily: G.daily });
$('btn-again').onclick = $('btn-again2').onclick = () => again();
$('btn-review').onclick = () => review(1); $('btn-prev').onclick = () => review(G.review.i - 1); $('btn-next').onclick = () => review(G.review.i + 1);
$('btn-change').onclick = () => go('inicio', 'back');
let confirmTimer = null;
function endConfirm() { clearTimeout(confirmTimer); $('reset-score').classList.remove('is-confirming'); $('reset-score').textContent = 'Repor placar'; }
$('reset-score').onclick = () => {
    if (!$('reset-score').classList.contains('is-confirming')) { $('reset-score').classList.add('is-confirming'); $('reset-score').textContent = 'Confirmar'; confirmTimer = setTimeout(endConfirm, 4000); return; }
    endConfirm(); TTT.resetScore(scoreKey()); render();
};

/* ---------- Início ---------- */

const radio = (name, v) => { const i = document.querySelector(`input[name="${name}"][value="${v}"]`); if (i) i.checked = true; };
$('modes').innerHTML = VKEYS.map((k) => `<label><input type="radio" name="variant" value="${k}"><span>${VARIANTS[k][2]}${VARIANTS[k][0]}</span></label>`).join('');
function paintHome() {
    const c = settings.mode === 'cpu', lv = levelCfg(settings.difficulty, settings.margin);
    all('[data-pvp-only]').forEach((e) => { e.hidden = c; }); all('[data-cpu-only]').forEach((e) => { e.hidden = !c; });
    ['mode', 'starter', 'difficulty', 'variant', 'clock', 'best'].forEach((k) => radio(k, settings[k]));
    const nx = $('name-x'), val = c ? settings.names.solo : settings.names.x;
    if (nx.value !== val) nx.value = val; if ($('name-o').value !== settings.names.o) $('name-o').value = settings.names.o;
    nx.placeholder = c ? 'O teu nome' : 'Jogador 1'; nx.setAttribute('aria-label', c ? 'O teu nome' : 'Nome do jogador X');
    $('home-sym-x').innerHTML = glyph(c ? prof.sym : 'x'); $('home-sym-cpu').innerHTML = prof.sym === 'o' ? 'X' : 'O';
    $('starter-x').textContent = TTT.playerName(settings, 'pvp', 'x'); $('starter-o').textContent = TTT.playerName(settings, 'pvp', 'o');
    $('margin').value = lv.err; $('margin-out').textContent = lv.err + '%';
    $('rule').textContent = VARIANTS[settings.variant][1];
    paintDaily();
}
function paintDaily() {
    const d = daily(), won = prof.daily.last === day();
    $('daily').innerHTML = `<span><b>${won ? 'Desafio de hoje vencido' : 'Desafio de hoje'}</b>${won ? `Dias seguidos: ${prof.daily.streak}` : `${VARIANTS[d.variant][0]}, ${TTT.DIFFICULTY_LABEL[d.difficulty]}${d.clock ? `, ${d.clock} s por jogada` : ''}. XP a dobrar`}</span>${won ? '' : '<i>Aceitar</i>'}`;
    $('daily').disabled = won;
}
function setMode(m, animate) {
    if (m === settings.mode) return;
    settings.mode = m; saveSettings(); paintHome(); if (!animate) return;
    const b = $('duel'), cls = m === 'cpu' ? 'slide-from-right' : 'slide-from-left';
    b.classList.remove('slide-from-right', 'slide-from-left'); void b.offsetWidth; b.classList.add(cls);
}
$('v-home').addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'mode') return setMode(value, true);
    if (!['starter', 'difficulty', 'variant', 'clock', 'best'].includes(name)) return;
    settings[name] = name === 'clock' || name === 'best' ? +value : value;
    if (name === 'difficulty') settings.margin = null;
    saveSettings(); paintHome();
});
$('margin').addEventListener('input', (e) => { settings.margin = +e.target.value; $('margin-out').textContent = e.target.value + '%'; saveSettings(); });
$('name-x').addEventListener('input', (e) => { settings.names[settings.mode === 'cpu' ? 'solo' : 'x'] = e.target.value; saveSettings(); if (settings.mode === 'cpu') saveProfile(); paintHome(); });
$('name-o').addEventListener('input', (e) => { settings.names.o = e.target.value; saveSettings(); paintHome(); });
const start = () => { newMatch(fromSettings()); go('jogo', 'forward'); };
[$('name-x'), $('name-o')].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); }));
$('btn-play').onclick = start;
$('daily').onclick = () => { const d = daily(); newMatch({ mode: 'cpu', variant: d.variant, difficulty: d.difficulty, clock: d.clock, best: 1, daily: d.date }); go('jogo', 'forward'); };
// Passar o dedo para o lado, nos cartões, troca entre dois jogadores e computador.
let touch = null;
$('duel').addEventListener('touchstart', (e) => { touch = e.touches.length === 1 && !e.target.closest('input') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('duel').addEventListener('touchend', (e) => {
    if (!touch) return; const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1]; touch = null;
    if (Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy) * 1.5) setMode(dx < 0 ? 'cpu' : 'pvp', true);
}, { passive: true });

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
    if (v === current) return;
    current = v; for (const k in VIEWS) $(VIEWS[k]).hidden = k !== v;
    $('nav-perfil').setAttribute('aria-pressed', String(v === 'perfil')); $('nav-novo').hidden = v === 'inicio'; $('nav-novo').textContent = v === 'jogo' ? 'Novo jogo' : 'Jogar';
    if (v === 'perfil') paintProfile(); if (v === 'inicio') paintHome();
    const p = document.querySelector('.page'); p.classList.remove('enter-forward', 'enter-back'); if (dir) { void p.offsetWidth; p.classList.add('enter-' + dir); }
    scrollTo(0, 0);
}
function go(v, dir) { location.hash = v; show(dir); }
addEventListener('hashchange', () => show());
$('nav-perfil').onclick = () => (current === 'perfil' ? go(G && !G.s.w && G.moves.length ? 'jogo' : 'inicio', 'back') : go('perfil', 'forward'));
$('nav-novo').onclick = () => go(current === 'perfil' && G && !G.s.w && G.moves.length ? 'jogo' : 'inicio', 'back');
document.querySelector('.brand').onclick = (e) => { e.preventDefault(); go('inicio', 'back'); };

function boot(d) { resume(d?.match || TTT.read('ttt.match', null)); paintHome(); show(); connect(); }
window.claude?.hot?.snapshot(() => ({ match: snapshot() }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
})();

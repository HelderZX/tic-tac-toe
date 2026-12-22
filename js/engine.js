// Motor do jogo: regras de cada modo e a IA. Corre na página e dentro de um Web Worker.
const MODES = {
  classico:   {R:3, C:3, K:3, th:3},
  infinito:   {R:3, C:3, K:3, th:8},
  matrioscas: {R:3, C:3, K:3, th:12},
  ultimate:   {R:9, C:9, K:3, th:14},
  gravidade:  {R:6, C:7, K:4, th:16},
  cinco:      {R:9, C:9, K:5, th:70},
  invertido:  {R:3, C:3, K:3, th:3},
  selvagem:   {R:3, C:3, K:3, th:3},
};
for (const k in MODES) {
  const {R, C, K} = MODES[k], L = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++)
    for (const [dr, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      const er = r + dr*(K-1), ec = c + dc*(K-1);
      if (er < R && ec >= 0 && ec < C) L.push(Array.from({length:K}, (_, i) => (r+dr*i)*C + c+dc*i));
    }
  MODES[k].L = L;
  MODES[k].by = Array.from({length:R*C}, (_, i) => L.filter(l => l.includes(i)));
}
const L3 = MODES.classico.L;
const POS = [1.2,1,1.2,1,1.5,1,1.2,1,1.2];

// Estado: m modo, b tabuleiro, t quem joga (1 ou 2), w resultado (0 a decorrer, 1, 2, 3 empate), l linha, n jogadas, p última casa
function fresh(m, t) {
  const {R, C} = MODES[m], s = {m, b:Array(m === 'matrioscas' ? 27 : R*C).fill(0), t, w:0, l:null, n:0, p:-1};
  if (m === 'infinito') s.q = [[], []];
  if (m === 'matrioscas') s.r = [[2,2,2],[2,2,2]];
  if (m === 'ultimate') { s.g = Array(9).fill(0); s.x = -1; }
  return s;
}
const top3 = (b, c) => b[c*3+2] || b[c*3+1] || b[c*3];
const size3 = (b, c) => b[c*3+2] ? 2 : b[c*3+1] ? 1 : b[c*3] ? 0 : -1;

// O centro está fechado a quem começa: no Partilhado na primeira jogada, no Infinito nas duas primeiras.
// Sem isto, quem começa ganha sempre se jogar bem; com isto, ninguém consegue forçar a vitória.
const barred = s => (s.m === 'selvagem' && s.n === 0) || (s.m === 'infinito' && (s.n === 0 || s.n === 2));

function moves(s) {
  if (s.w) return [];
  const o = [], b = s.b;
  if (s.m === 'gravidade') { for (const c of [3,2,4,1,5,0,6]) if (!b[c]) o.push(c); return o; }
  if (s.m === 'selvagem') { for (const c of [4,0,2,6,8,1,3,5,7]) if (!b[c] && !(c === 4 && barred(s))) o.push(c, c+9); return o; }
  if (s.m === 'ultimate') {
    for (let g = 0; g < 9; g++) if (!s.g[g] && (s.x < 0 || s.x === g))
      for (let i = 0; i < 9; i++) if (!b[g*9+i]) o.push(g*9+i);
    return o;
  }
  if (s.m === 'matrioscas') {
    const sz = []; for (let c = 0; c < 9; c++) sz.push(size3(b, c));
    for (let z = 2; z >= 0; z--) if (s.r[s.t-1][z]) for (let c = 0; c < 9; c++) if (sz[c] < z) o.push(z*9+c);
    for (let f = 0; f < 9; f++) if (sz[f] >= 0 && b[f*3+sz[f]] === s.t)
      for (let c = 0; c < 9; c++) if (c !== f && sz[c] < sz[f]) o.push(27+f*9+c);
    return o;
  }
  if (b.length === 9) { for (const c of [4,0,2,6,8,1,3,5,7]) if (!b[c] && !(c === 4 && barred(s))) o.push(c); return o; }
  for (let c = 0; c < b.length; c++) if (!b[c]) o.push(c);
  return o;
}

function lineAt(m, b, c) {
  const v = b[c];
  for (const l of MODES[m].by[c]) { let ok = true; for (const i of l) if (b[i] !== v) { ok = false; break; } if (ok) return l; }
  return null;
}

function play(s, mv) {
  const me = s.t, b = s.b.slice(), o = {m:s.m, b, t:3-me, w:0, l:null, n:s.n+1, p:mv};
  let l;
  switch (s.m) {
    case 'gravidade': {
      let c = mv; while (c+7 < 42 && !b[c+7]) c += 7;
      b[c] = me; o.p = c;
      if (l = lineAt(s.m, b, c)) { o.w = me; o.l = l; } else if (o.n === 42) o.w = 3;
      break;
    }
    case 'selvagem': {
      const c = mv % 9; b[c] = mv < 9 ? 1 : 2; o.p = c;
      if (l = lineAt(s.m, b, c)) { o.w = me; o.l = l; } else if (o.n === 9) o.w = 3;
      break;
    }
    case 'infinito': {
      const q = [...s.q[me-1], mv]; b[mv] = me;
      if (q.length > 3) b[q.shift()] = 0;
      o.q = me === 1 ? [q, s.q[1]] : [s.q[0], q];
      if (l = lineAt(s.m, b, mv)) { o.w = me; o.l = l; }
      break;
    }
    case 'matrioscas': {
      o.r = s.r;
      let z, c;
      if (mv < 27) { z = mv/9|0; c = mv%9; const r = s.r[me-1].slice(); r[z]--; o.r = me === 1 ? [r, s.r[1]] : [s.r[0], r]; }
      else { const f = (mv-27)/9|0; c = (mv-27)%9; z = size3(b, f); b[f*3+z] = 0; }
      b[c*3+z] = me; o.p = c;
      let mine = null, his = null;
      for (const l of L3) { const v = top3(b, l[0]); if (v && v === top3(b, l[1]) && v === top3(b, l[2])) v === me ? mine = l : his = l; }
      if (his) { o.w = 3-me; o.l = his; } else if (mine) { o.w = me; o.l = mine; } else if (o.n >= 80) o.w = 3;
      break;
    }
    case 'ultimate': {
      const g = mv/9|0, i = mv%9, k = g*9; b[mv] = me; o.g = s.g;
      let won = false, full = true;
      for (const l of MODES.classico.by[i]) if (b[k+l[0]] === me && b[k+l[1]] === me && b[k+l[2]] === me) { won = true; break; }
      if (!won) for (let j = 0; j < 9; j++) if (!b[k+j]) { full = false; break; }
      if (won || full) {
        o.g = s.g.slice(); o.g[g] = won ? me : 3;
        if (won && (l = lineAt('classico', o.g, g))) { o.w = me; o.l = l; }
        else if (o.g.every(x => x)) o.w = 3;
      }
      o.x = o.g[i] ? -1 : i;
      break;
    }
    default: {
      b[mv] = me;
      if (l = lineAt(s.m, b, mv)) { o.w = s.m === 'invertido' ? 3-me : me; o.l = l; }
      else if (o.n === b.length) o.w = 3;
    }
  }
  return o;
}

// Jogada a sério, com memória: no Infinito, a mesma posição pela terceira vez é empate.
// A IA procura com play, que não guarda o histórico.
function step(s, mv) {
  const o = play(s, mv);
  if (s.m === 'infinito') {
    const k = o.q.join('|') + o.t; o.h = [...(s.h || []), k]; o.seen = o.h.filter(x => x === k).length;
    if (!o.w && o.seen > 2) o.w = 3;
  }
  return o;
}
// Matrioscas: jogada que destapa a linha do outro e perde na hora
const exposes = (s, mv) => s.m === 'matrioscas' && mv > 26 && play(s, mv).w === 3-s.t;

// Avaliação para quem vai jogar
const WT = {classico:[0,1,6], infinito:[0,1,6], invertido:[0,-1,-6], gravidade:[0,1,6,32], cinco:[0,1,9,70,700]};
function evaluate(s) {
  const me = s.t, b = s.b; let v = 0;
  if (s.m === 'selvagem') return 0;
  if (s.m === 'ultimate') {
    const g = s.g;
    for (let k = 0; k < 9; k++) {
      if (g[k]) { if (g[k] < 3) v += (g[k] === me ? 9 : -9) * POS[k]; continue; }
      let x = 0; const o = k*9;
      for (const l of L3) {
        let a = 0, h = 0;
        for (const i of l) { const z = b[o+i]; if (z === me) a++; else if (z) h++; }
        if (a && !h) x += a === 2 ? 2 : .4; else if (h && !a) x -= h === 2 ? 2 : .4;
      }
      v += x * POS[k];
    }
    for (const l of L3) {
      let a = 0, h = 0;
      for (const i of l) { if (g[i] === me) a++; else if (g[i]) h++; }
      if (a && !h) v += a === 2 ? 28 : 5; else if (h && !a) v -= h === 2 ? 28 : 5;
    }
    return v + (s.x < 0 ? 4 : 0);
  }
  if (s.m === 'matrioscas') {
    const T = []; for (let c = 0; c < 9; c++) T.push(top3(b, c));
    for (const l of L3) {
      let a = 0, h = 0;
      for (const i of l) { if (T[i] === me) a++; else if (T[i]) h++; }
      if (a && !h) v += a === 2 ? 8 : 1; else if (h && !a) v -= h === 2 ? 8 : 1;
    }
    return v + (s.r[me-1][2] - s.r[2-me][2])*3 + (s.r[me-1][1] - s.r[2-me][1]) + 2;
  }
  const W = WT[s.m];
  for (const l of MODES[s.m].L) {
    let a = 0, h = 0;
    for (let i = 0; i < l.length; i++) { const z = b[l[i]]; if (z === me) a++; else if (z) h++; }
    if (a && !h) v += W[a]*1.25; else if (h && !a) v -= W[h];
  }
  if (s.m === 'gravidade') for (let c = 3; c < 42; c += 7) if (b[c]) v += b[c] === me ? 3 : -3;
  return v;
}

// Cinco em linha: só interessa jogar perto do que já lá está
function near(s, cap) {
  const b = s.b, out = [];
  if (!s.n) return [40];
  for (let c = 0; c < 81; c++) {
    if (b[c]) continue;
    const r = c/9|0, k = c%9; let v = 0, ok = false;
    for (let y = Math.max(0, r-2); y <= Math.min(8, r+2) && !ok; y++) for (let x = Math.max(0, k-2); x <= Math.min(8, k+2); x++) if (b[y*9+x]) { ok = true; break; }
    if (!ok) continue;
    for (const l of MODES.cinco.by[c]) {
      let a = 0, h = 0;
      for (let i = 0; i < 5; i++) { const z = b[l[i]]; if (z === s.t) a++; else if (z) h++; }
      if (!h) v += [1,6,40,300,9000][a]; else if (!a) v += [1,5,32,240,4000][h];
    }
    out.push([v, c]);
  }
  out.sort((a, b) => b[0]-a[0]);
  return out.slice(0, cap).map(x => x[1]);
}

let END = 0, NODES = 0, HIST = {};
const STOP = {stop:1};
function nega(s, d, a, b, ply) {
  if (s.w) return s.w === 3 ? 0 : s.w === s.t ? 10000-ply : ply-10000;
  if ((++NODES & 127) === 0 && Date.now() > END) throw STOP;
  if (d <= 0) return evaluate(s);
  let ms;
  if (s.m === 'cinco') ms = near(s, 11);
  else { ms = moves(s); if (d > 1 && ms.length > 3) ms.sort((x, y) => (HIST[y]||0) - (HIST[x]||0)); }
  if (!ms.length) return 0;
  let best = -1e9;
  for (const m of ms) {
    const v = -nega(play(s, m), d-1, -b, -a, ply+1);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= b) { HIST[m] = (HIST[m]||0) + d*d; break; }
  }
  return best;
}
const shuffle = a => { for (let i = a.length-1; i > 0; i--) { const j = Math.random()*(i+1)|0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Melhor jogada, com aprofundamento gradual até à profundidade ou ao tempo limite
function think(s, depth, time) {
  END = Date.now()+time; HIST = {};
  let ms = s.m === 'cinco' ? near(s, 18) : shuffle(moves(s)), best = ms[0], val = 0, done = 0;
  try {
    for (let d = 1; d <= depth; d++) {
      let a = -1e9, bm = null;
      try {
        for (const m of ms) { const v = -nega(play(s, m), d-1, -1e9, -a, 1); if (v > a) { a = v; bm = m; } }
      } catch (e) { if (e !== STOP) throw e; if (bm !== null) { best = bm; val = a; } throw e; }
      best = bm; val = a; done = d;
      ms = [bm, ...ms.filter(m => m !== bm)];
      if (Math.abs(a) > 9000 || ms.length === 1) break;
    }
  } catch (e) { if (e !== STOP) throw e; }
  return {m:best, v:val, d:done};
}
// Pontuação exata de todas as jogadas (para errar com critério e para a revisão)
function scoreAll(s, depth, time) {
  END = Date.now()+time; HIST = {};
  const ms = moves(s); let out = ms.map(m => ({m, v:0}));
  try {
    for (let d = 1; d <= depth; d++) out = ms.map(m => ({m, v:-nega(play(s, m), d-1, -1e9, 1e9, 1)}));
  } catch (e) { if (e !== STOP) throw e; }
  return out.sort((a, b) => b.v-a.v);
}
// A IA: com probabilidade err% escolhe de propósito uma jogada pior. temp diz quão disparatada pode ser.
function choose(s, c) {
  if (Math.random()*100 < c.err) {
    const all = scoreAll(s, Math.min(c.depth+1, 4), 260), worse = all.filter(x => x.v < all[0].v-.5);
    if (worse.length) {
      const w = worse.map((_, i) => Math.exp(-i/c.temp)); let r = Math.random()*w.reduce((a, b) => a+b);
      let i = 0; while ((r -= w[i]) > 0 && i < w.length-1) i++;
      return {m:worse[i].m, slip:true};
    }
  }
  return {m:think(s, c.depth, c.time).m, slip:false};
}
// Revisão de uma jogada: 0 a melhor, 1 boa, 2 imprecisa, 3 deixou fugir a vitória, 4 erro que perde
function judge(s, mv) {
  const all = scoreAll(s, 9, 260), best = all[0], me = all.find(x => x.m === mv) || best;
  const th = MODES[s.m].th, diff = best.v-me.v;
  let q = diff < .5 ? 0 : diff <= th ? 1 : 2;
  if (best.v > 9000) q = me.v > 9000 ? (diff < .5 ? 0 : 1) : 3;
  else if (me.v < -9000) q = best.v < -9000 ? 1 : 4;
  return {q, best:best.m};
}
const RUN = {choose:a => choose(a.s, a.c), think:a => think(a.s, 12, 700), judge:a => judge(a.s, a.mv)};
if (typeof document === 'undefined' && typeof importScripts === 'function')
  onmessage = e => { const {id, k, a} = e.data; postMessage({id, r:RUN[k](a)}); };

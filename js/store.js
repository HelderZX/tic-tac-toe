/* Estado guardado, nomes, som e transição entre páginas: partilhado pelas duas páginas. */
(function () {
    'use strict';

    const KEYS = {
        settings: 'ttt.settings',
        scores: 'ttt.scores',
        game: 'ttt.game',
        nav: 'ttt.nav',
    };

    const DEFAULT_SETTINGS = {
        mode: 'pvp',            // 'pvp' | 'cpu'
        names: { x: '', o: '', solo: '' },
        starter: 'random',      // 'x' | 'o' | 'random'
        difficulty: 'hard',     // 'easy' | 'medium' | 'hard'
        sound: true,
    };

    const DIFFICULTY_LABEL = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil' };

    function read(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function write(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) { /* armazenamento cheio ou bloqueado: o jogo continua sem guardar */ }
    }

    function getSettings() {
        const saved = read(KEYS.settings, {}) || {};
        return {
            ...DEFAULT_SETTINGS,
            ...saved,
            names: { ...DEFAULT_SETTINGS.names, ...(saved.names || {}) },
        };
    }

    function saveSettings(settings) {
        write(KEYS.settings, settings);
    }

    /* ---------- Nomes ---------- */

    function playerName(settings, mode, side) {
        if (mode === 'cpu') {
            if (side === 'o') return 'Computador';
            return settings.names.solo.trim() || 'Tu';
        }
        return settings.names[side].trim() || (side === 'x' ? 'Jogador 1' : 'Jogador 2');
    }

    // Nomes femininos comuns que não acabam em "a", e masculinos que acabam.
    const FEMININE = ['inês', 'ines', 'beatriz', 'raquel', 'isabel', 'alice', 'matilde', 'leonor', 'carmen',
        'mercês', 'merces', 'lurdes', 'dolores', 'íris', 'iris', 'irene', 'rute', 'ester', 'judite',
        'eunice', 'clarisse', 'denise', 'aline', 'yasmin', 'jasmim', 'ruth', 'esther', 'chloe', 'zoe',
        'zoé', 'ingrid', 'luz', 'noémi', 'noemi', 'rachel', 'carol', 'raquelle', 'abigail', 'miriam'];
    const MASCULINE_A = ['luca', 'joshua', 'nikita', 'andrea', 'jogador'];

    function article(name) {
        const first = name.trim().split(/\s+/)[0].toLowerCase();
        if (MASCULINE_A.includes(first)) return 'o';
        if (FEMININE.includes(first)) return 'a';
        return /a$/.test(first) ? 'a' : 'o';
    }

    // "da Rita" / "do Tiago"
    function ofName(name) {
        return (article(name) === 'a' ? 'da ' : 'do ') + name;
    }

    // "A Rita" / "O Tiago"
    function theName(name) {
        return (article(name) === 'a' ? 'A ' : 'O ') + name;
    }

    /* ---------- Placar ---------- */

    function scoreKey(settings, mode, difficulty) {
        if (mode === 'cpu') return 'cpu|' + difficulty;
        return 'pvp|' + playerName(settings, 'pvp', 'x').toLowerCase() + '|' + playerName(settings, 'pvp', 'o').toLowerCase();
    }

    function getScore(key) {
        const all = read(KEYS.scores, {}) || {};
        return { x: 0, o: 0, draws: 0, ...(all[key] || {}) };
    }

    function saveScore(key, score) {
        const all = read(KEYS.scores, {}) || {};
        all[key] = score;
        write(KEYS.scores, all);
    }

    function resetScore(key) {
        const all = read(KEYS.scores, {}) || {};
        delete all[key];
        write(KEYS.scores, all);
    }

    /* ---------- Partida ---------- */

    function newGame(settings, starter) {
        return {
            mode: settings.mode,
            difficulty: settings.difficulty,
            board: Array(9).fill(''),
            history: [],
            starter: starter,
            over: false,
            winner: null,
            line: null,
        };
    }

    function firstStarter(settings) {
        if (settings.mode === 'cpu') return 'x';
        if (settings.starter === 'random') return Math.random() < .5 ? 'x' : 'o';
        return settings.starter;
    }

    function getGame() {
        const g = read(KEYS.game, null);
        if (!g || !Array.isArray(g.board) || g.board.length !== 9 || !Array.isArray(g.history)) return null;
        return g;
    }

    function saveGame(game) {
        write(KEYS.game, game);
    }

    /* ---------- Som (sintetizado, sem ficheiros) ---------- */

    let audio = null;

    function tone(freq, start, duration, type) {
        const ctx = audio;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        const t = ctx.currentTime + start;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.08, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
    }

    const SOUNDS = {
        x: [[523, 0, .12, 'triangle']],
        o: [[392, 0, .12, 'triangle']],
        win: [[523, 0, .14], [659, .1, .14], [784, .2, .28]],
        lose: [[392, 0, .18], [311, .14, .32]],
        draw: [[440, 0, .14], [440, .16, .2]],
    };

    function play(name) {
        if (!getSettings().sound) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        try {
            audio = audio || new Ctx();
            if (audio.state === 'suspended') audio.resume();
            SOUNDS[name].forEach(([f, s, d, type]) => tone(f, s, d, type));
        } catch (e) { /* sem som: o jogo segue */ }
    }

    /* ---------- Botão do som no cabeçalho ---------- */

    function bindSoundToggle() {
        const btn = document.querySelector('[data-sound-toggle]');
        if (!btn) return;
        const label = btn.querySelector('.pill-text');
        const paint = () => {
            const on = getSettings().sound;
            btn.dataset.on = String(on);
            label.textContent = on ? 'Som: ligado' : 'Som: desligado';
        };
        btn.addEventListener('click', () => {
            const s = getSettings();
            s.sound = !s.sound;
            saveSettings(s);
            paint();
        });
        paint();
    }

    /* ---------- Transição entre páginas ---------- */

    // Quem navega marca a direção; a página que abre entra a deslizar desse lado.
    function go(url, direction) {
        try { sessionStorage.setItem(KEYS.nav, direction); } catch (e) { /* segue sem transição */ }
        window.location.href = url;
    }

    function enterPage() {
        let dir = null;
        try {
            dir = sessionStorage.getItem(KEYS.nav);
            sessionStorage.removeItem(KEYS.nav);
        } catch (e) { /* sem direção */ }
        if (dir !== 'forward' && dir !== 'back') return;
        const page = document.querySelector('.page');
        page.classList.add('enter-' + dir);
        setTimeout(() => page.classList.remove('enter-' + dir), 400);
    }

    function bindBackLinks() {
        document.querySelectorAll('[data-back]').forEach((link) => {
            link.addEventListener('click', (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                go(link.getAttribute('href'), 'back');
            });
        });
    }

    window.TTT = {
        getSettings, saveSettings, playerName, ofName, theName, article,
        scoreKey, getScore, saveScore, resetScore,
        newGame, firstStarter, getGame, saveGame,
        play, go, DIFFICULTY_LABEL,
    };

    bindSoundToggle();
    bindBackLinks();
    enterPage();
})();

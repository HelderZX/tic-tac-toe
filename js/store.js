/* Estado guardado, nomes, placar e som. */
(function () {
    'use strict';

    const KEYS = {
        settings: 'ttt.settings',
        scores: 'ttt.scores',
    };

    const DEFAULT_SETTINGS = {
        mode: 'pvp',            // 'pvp' | 'cpu'
        names: { x: '', o: '', solo: '' },
        starter: 'random',      // 'x' | 'o' | 'random'
        difficulty: 'medium',   // 'easy' | 'medium' | 'hard' | 'master' | 'auto'
        variant: 'infinito',    // chave de MODES em engine.js
        margin: null,           // margem de erro em %, ou null para a do nível
        clock: 0,               // segundos por jogada, 0 sem relógio
        best: 1,                // à melhor de 1, 3 ou 5
        sound: true,
    };

    const DIFFICULTY_LABEL = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil', master: 'Mestre', auto: 'Auto' };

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

    // O clássico mantém as chaves antigas, para não perder placares já guardados.
    function scoreKey(settings, mode, difficulty, variant) {
        const end = !variant || variant === 'classico' ? '' : '|' + variant;
        if (mode === 'cpu') return 'cpu|' + difficulty + end;
        return 'pvp|' + playerName(settings, 'pvp', 'x').toLowerCase() + '|' + playerName(settings, 'pvp', 'o').toLowerCase() + end;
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
            document.dispatchEvent(new CustomEvent('ttt:sound', { detail: s.sound }));
            paint();
        });
        paint();
    }

    window.TTT = {
        getSettings, saveSettings, playerName, ofName, theName, article,
        scoreKey, getScore, saveScore, resetScore,
        read, write, play, DIFFICULTY_LABEL,
    };

    bindSoundToggle();
})();

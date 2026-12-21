/* Início: modo, nomes, quem começa, dificuldade. */
(function () {
    'use strict';

    const settings = TTT.getSettings();
    const nameX = document.getElementById('name-x');
    const nameO = document.getElementById('name-o');
    const starterX = document.getElementById('starter-x');
    const starterO = document.getElementById('starter-o');
    const cardX = document.querySelector('.versus .card--x');

    function setRadio(name, value) {
        const input = document.querySelector(`input[name="${name}"][value="${value}"]`);
        if (input) input.checked = true;
    }

    function paintStarterLabels() {
        starterX.textContent = TTT.playerName(settings, 'pvp', 'x');
        starterO.textContent = TTT.playerName(settings, 'pvp', 'o');
    }

    function paintMode() {
        const cpu = settings.mode === 'cpu';
        document.querySelectorAll('[data-pvp-only]').forEach((el) => { el.hidden = cpu; });
        document.querySelectorAll('[data-cpu-only]').forEach((el) => { el.hidden = !cpu; });
        nameX.value = cpu ? settings.names.solo : settings.names.x;
        nameX.placeholder = cpu ? 'O teu nome' : 'Jogador 1';
        nameX.setAttribute('aria-label', cpu ? 'O teu nome' : 'Nome do jogador X');
        setRadio('mode', settings.mode);
    }

    function changeMode(mode, animate) {
        if (mode === settings.mode) return;
        settings.mode = mode;
        TTT.saveSettings(settings);
        paintMode();
        if (animate) {
            const body = document.querySelector('.home-body');
            const cls = mode === 'cpu' ? 'slide-from-right' : 'slide-from-left';
            body.classList.remove('slide-from-right', 'slide-from-left');
            void body.offsetWidth;
            body.classList.add(cls);
        }
    }

    // Estado inicial
    nameO.value = settings.names.o;
    setRadio('starter', settings.starter);
    setRadio('difficulty', settings.difficulty);
    paintMode();
    paintStarterLabels();

    document.querySelectorAll('input[name="mode"]').forEach((input) => {
        input.addEventListener('change', () => changeMode(input.value, true));
    });

    nameX.addEventListener('input', () => {
        if (settings.mode === 'cpu') settings.names.solo = nameX.value;
        else settings.names.x = nameX.value;
        TTT.saveSettings(settings);
        paintStarterLabels();
    });

    nameO.addEventListener('input', () => {
        settings.names.o = nameO.value;
        TTT.saveSettings(settings);
        paintStarterLabels();
    });

    document.querySelectorAll('input[name="starter"]').forEach((input) => {
        input.addEventListener('change', () => {
            settings.starter = input.value;
            TTT.saveSettings(settings);
        });
    });

    document.querySelectorAll('input[name="difficulty"]').forEach((input) => {
        input.addEventListener('change', () => {
            settings.difficulty = input.value;
            TTT.saveSettings(settings);
        });
    });

    // Enter num nome começa o jogo.
    [nameX, nameO].forEach((input) => {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') start();
        });
    });

    // Passar o dedo para o lado troca entre os dois modos.
    let touch = null;
    const swipeArea = document.querySelector('.home');
    swipeArea.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || e.target.closest('input')) { touch = null; return; }
        touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    swipeArea.addEventListener('touchend', (e) => {
        if (!touch) return;
        const dx = e.changedTouches[0].clientX - touch.x;
        const dy = e.changedTouches[0].clientY - touch.y;
        touch = null;
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        changeMode(dx < 0 ? 'cpu' : 'pvp', true);
    }, { passive: true });

    function start() {
        TTT.saveSettings(settings);
        TTT.saveGame(TTT.newGame(settings, TTT.firstStarter(settings)));
        TTT.go('game.html', 'forward');
    }

    document.getElementById('btn-play').addEventListener('click', start);
})();

/* Página do jogo: tabuleiro, vez, resultado, placar, computador. */
(function () {
    'use strict';

    const { findWin, emptyCells, chooseMove, other } = window.TTTRules;
    const CPU_DELAY = 550;

    const settings = TTT.getSettings();
    let game = TTT.getGame() || TTT.newGame(settings, TTT.firstStarter(settings));
    let cpuTimer = null;
    let lastPlaced = -1;
    let confirmTimer = null;

    const el = {
        status: document.getElementById('status'),
        announce: document.getElementById('announce'),
        board: document.getElementById('board'),
        cells: Array.from(document.querySelectorAll('.cell')),
        cardX: document.querySelector('.match .card--x'),
        cardO: document.querySelector('.match .card--o'),
        nameX: document.getElementById('name-x'),
        nameO: document.getElementById('name-o'),
        scoreX: document.getElementById('score-x'),
        scoreO: document.getElementById('score-o'),
        labelX: document.getElementById('score-label-x'),
        labelO: document.getElementById('score-label-o'),
        draws: document.getElementById('draws'),
        hint: document.getElementById('hint'),
        playActions: document.getElementById('actions-play'),
        endActions: document.getElementById('actions-end'),
        undo: document.getElementById('btn-undo'),
        restart: document.getElementById('btn-restart'),
        again: document.getElementById('btn-again'),
        second: document.getElementById('btn-second'),
        resetScore: document.getElementById('reset-score'),
    };

    const isCpu = () => game.mode === 'cpu';
    const name = (side) => TTT.playerName(settings, game.mode, side);
    const turn = () => (game.history.length % 2 === 0 ? game.starter : other(game.starter));
    const cpuTurn = () => isCpu() && !game.over && turn() === 'o';
    const key = () => TTT.scoreKey(settings, game.mode, game.difficulty);

    /* ---------- Textos ---------- */

    function statusText() {
        if (game.over) {
            if (!game.winner) return 'Empate';
            if (isCpu()) return game.winner === 'x' ? 'Ganhaste' : 'Ganhou o computador';
            return TTT.theName(name(game.winner)) + ' ganhou';
        }
        if (isCpu()) return turn() === 'x' ? 'A tua vez' : 'Vez do computador';
        return 'Vez ' + TTT.ofName(name(turn()));
    }

    function nextStarterText() {
        const next = other(game.starter);
        if (isCpu()) return next === 'x' ? 'Na próxima começas tu' : 'Na próxima começa o computador';
        return 'Na próxima começa ' + TTT.theName(name(next)).replace(/^./, (c) => c.toLowerCase());
    }

    function cellLabel(i) {
        const v = game.board[i];
        let text = 'Casa ' + (i + 1) + ', ' + (v ? v.toUpperCase() : 'vazia');
        if (game.line && game.line.includes(i)) text += ', linha vencedora';
        return text;
    }

    /* ---------- Desenho ---------- */

    function setNumber(node, value) {
        const text = String(value);
        if (node.textContent === text) return;
        node.textContent = text;
        node.classList.remove('is-changing');
        void node.offsetWidth;
        node.classList.add('is-changing');
    }

    function render() {
        const playable = !game.over && !cpuTurn();
        const current = turn();

        // Faixa de estado
        const text = statusText();
        if (el.status.textContent !== text) el.status.textContent = text;
        const red = game.over ? !!game.winner : !cpuTurn();
        el.status.classList.toggle('is-red', red);

        // Cartões
        el.nameX.textContent = name('x');
        el.nameO.textContent = name('o');
        const active = game.over ? game.winner : current;
        el.cardX.classList.toggle('is-active', active === 'x');
        el.cardO.classList.toggle('is-active', active === 'o');

        const score = TTT.getScore(key());
        setNumber(el.scoreX, score.x);
        setNumber(el.scoreO, score.o);
        setNumber(el.draws, score.draws);
        el.labelX.textContent = score.x === 1 ? 'vitória' : 'vitórias';
        el.labelO.textContent = (score.o === 1 ? 'vitória' : 'vitórias') +
            (isCpu() ? ' · ' + TTT.DIFFICULTY_LABEL[game.difficulty] : '');

        // Tabuleiro
        el.board.classList.toggle('is-playable', playable);
        el.board.classList.toggle('has-win', !!game.line);
        el.board.classList.toggle('is-dim', game.over && !game.winner);
        el.cells.forEach((cell, i) => {
            const v = game.board[i];
            const shown = cell.dataset.value || '';
            if (shown !== v) {
                cell.innerHTML = v ? '<span aria-hidden="true">' + v.toUpperCase() + '</span>' : '';
                cell.dataset.value = v;
            }
            cell.classList.toggle('is-empty', !v);
            cell.classList.toggle('is-filled', !!v);
            cell.classList.toggle('is-placed', i === lastPlaced);
            cell.classList.toggle('is-win', !!(game.line && game.line.includes(i)));
            cell.dataset.ghost = current.toUpperCase();
            cell.setAttribute('aria-label', cellLabel(i));
            cell.setAttribute('aria-disabled', String(!playable || !!v));
        });

        // Linha por baixo do tabuleiro
        const hint = game.over ? nextStarterText() : '';
        if (el.hint.textContent !== hint) {
            el.hint.textContent = hint;
            el.hint.classList.toggle('is-shown', !!hint);
        }

        // Botões
        el.playActions.hidden = game.over;
        el.endActions.hidden = !game.over;
        if (!game.over) {
            el.undo.disabled = !canUndo();
            el.restart.disabled = game.history.length === 0;
        } else {
            const lost = isCpu() && game.winner === 'o';
            el.again.textContent = lost ? 'Tentar outra vez' : 'Jogar outra vez';
            if (!isCpu()) {
                el.second.textContent = 'Mudar jogadores';
                el.second.dataset.action = 'home';
            } else if (lost && game.difficulty !== 'easy') {
                el.second.textContent = 'Baixar para ' + (game.difficulty === 'hard' ? 'Médio' : 'Fácil');
                el.second.dataset.action = 'lower';
            } else {
                el.second.textContent = 'Mudar dificuldade';
                el.second.dataset.action = 'home';
            }
        }
    }

    /* ---------- Jogadas ---------- */

    function place(i, side) {
        game.board[i] = side;
        game.history.push(i);
        lastPlaced = i;
        const won = findWin(game.board);
        if (won) {
            finish(won.winner, won.line);
        } else if (!emptyCells(game.board).length) {
            finish(null, null);
        } else {
            TTT.play(side);
        }
        TTT.saveGame(game);
        render();
        if (cpuTurn()) scheduleCpu();
    }

    function finish(winner, line) {
        game.over = true;
        game.winner = winner;
        game.line = line;
        const k = key();
        const score = TTT.getScore(k);
        if (winner) score[winner] += 1;
        else score.draws += 1;
        TTT.saveScore(k, score);
        if (!winner) TTT.play('draw');
        else TTT.play(isCpu() && winner === 'o' ? 'lose' : 'win');
    }

    function humanMove(i) {
        if (game.over || cpuTurn() || game.board[i]) return;
        place(i, turn());
    }

    function scheduleCpu() {
        clearTimeout(cpuTimer);
        cpuTimer = setTimeout(() => {
            cpuTimer = null;
            if (!cpuTurn()) return;
            const i = chooseMove(game.board, 'o', game.difficulty);
            el.announce.textContent = 'O computador jogou na casa ' + (i + 1) + '.';
            place(i, 'o');
        }, CPU_DELAY);
    }

    function canUndo() {
        if (game.over || !game.history.length) return false;
        if (!isCpu()) return true;
        // Há pelo menos uma jogada tua para desfazer?
        return game.history.some((_, n) => (n % 2 === 0 ? game.starter : other(game.starter)) === 'x');
    }

    function undo() {
        if (!canUndo()) return;
        clearTimeout(cpuTimer);
        cpuTimer = null;
        const pop = () => { game.board[game.history.pop()] = ''; };
        pop();
        // Contra o computador, volta até ser a tua vez.
        if (isCpu()) while (turn() !== 'x' && game.history.length) pop();
        lastPlaced = -1;
        TTT.saveGame(game);
        render();
        el.announce.textContent = 'Jogada desfeita.';
        if (cpuTurn()) scheduleCpu();
    }

    function startGame(starter) {
        clearTimeout(cpuTimer);
        cpuTimer = null;
        game = TTT.newGame({ mode: game.mode, difficulty: game.difficulty }, starter);
        lastPlaced = -1;
        TTT.saveGame(game);
        el.board.classList.remove('is-fresh');
        void el.board.offsetWidth;
        el.board.classList.add('is-fresh');
        render();
        if (cpuTurn()) scheduleCpu();
    }

    /* ---------- Eventos ---------- */

    el.cells.forEach((cell, i) => {
        cell.addEventListener('click', () => humanMove(i));
        cell.addEventListener('keydown', (e) => {
            const row = Math.floor(i / 3);
            const col = i % 3;
            let to = -1;
            if (e.key === 'ArrowLeft' && col > 0) to = i - 1;
            if (e.key === 'ArrowRight' && col < 2) to = i + 1;
            if (e.key === 'ArrowUp' && row > 0) to = i - 3;
            if (e.key === 'ArrowDown' && row < 2) to = i + 3;
            if (e.key.startsWith('Arrow')) e.preventDefault();
            if (to >= 0) el.cells[to].focus();
        });
    });

    // Teclas 1 a 9: jogar na casa com esse número.
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target.closest && e.target.closest('input, textarea')) return;
        const n = Number(e.key);
        if (Number.isInteger(n) && n >= 1 && n <= 9) {
            e.preventDefault();
            humanMove(n - 1);
            el.cells[n - 1].focus();
        }
    });

    el.undo.addEventListener('click', undo);
    el.restart.addEventListener('click', () => startGame(game.starter));
    el.again.addEventListener('click', () => startGame(other(game.starter)));
    el.second.addEventListener('click', () => {
        if (el.second.dataset.action === 'lower') {
            game.difficulty = game.difficulty === 'hard' ? 'medium' : 'easy';
            settings.difficulty = game.difficulty;
            TTT.saveSettings(settings);
            startGame(other(game.starter));
        } else {
            TTT.go('index.html', 'back');
        }
    });

    // Repor o placar pede um segundo toque para confirmar.
    function endConfirm() {
        clearTimeout(confirmTimer);
        el.resetScore.classList.remove('is-confirming');
        el.resetScore.textContent = 'Repor placar';
    }

    el.resetScore.addEventListener('click', () => {
        if (!el.resetScore.classList.contains('is-confirming')) {
            el.resetScore.classList.add('is-confirming');
            el.resetScore.textContent = 'Confirmar';
            confirmTimer = setTimeout(endConfirm, 4000);
            return;
        }
        endConfirm();
        TTT.resetScore(key());
        render();
        el.announce.textContent = 'Placar reposto.';
    });
    el.resetScore.addEventListener('blur', () => {
        if (el.resetScore.classList.contains('is-confirming')) setTimeout(endConfirm, 150);
    });

    TTT.saveGame(game);
    render();
    if (cpuTurn()) scheduleCpu();
})();

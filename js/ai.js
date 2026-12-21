/* Regras do tabuleiro e jogadas do computador. */
(function () {
    'use strict';

    const LINES = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
    ];

    function other(side) {
        return side === 'x' ? 'o' : 'x';
    }

    // { winner, line } quando há três em linha; null caso contrário.
    function findWin(board) {
        for (const line of LINES) {
            const [a, b, c] = line;
            if (board[a] && board[a] === board[b] && board[a] === board[c]) {
                return { winner: board[a], line: line };
            }
        }
        return null;
    }

    function emptyCells(board) {
        const out = [];
        board.forEach((v, i) => { if (!v) out.push(i); });
        return out;
    }

    function pickRandom(list) {
        return list[Math.floor(Math.random() * list.length)];
    }

    // Casa que fecha uma linha para "side", se existir.
    function finishingMove(board, side) {
        for (const i of emptyCells(board)) {
            board[i] = side;
            const won = findWin(board);
            board[i] = '';
            if (won) return i;
        }
        return -1;
    }

    // Minimax com poda alfa-beta. Ganhar mais cedo vale mais; perder mais tarde custa menos.
    function minimax(board, toMove, me, depth, alpha, beta) {
        const won = findWin(board);
        if (won) return won.winner === me ? 10 - depth : depth - 10;
        const free = emptyCells(board);
        if (!free.length) return 0;

        if (toMove === me) {
            let best = -Infinity;
            for (const i of free) {
                board[i] = toMove;
                best = Math.max(best, minimax(board, other(toMove), me, depth + 1, alpha, beta));
                board[i] = '';
                alpha = Math.max(alpha, best);
                if (beta <= alpha) break;
            }
            return best;
        }
        let best = Infinity;
        for (const i of free) {
            board[i] = toMove;
            best = Math.min(best, minimax(board, other(toMove), me, depth + 1, alpha, beta));
            board[i] = '';
            beta = Math.min(beta, best);
            if (beta <= alpha) break;
        }
        return best;
    }

    function bestMove(board, me) {
        const work = board.slice();
        let bestScore = -Infinity;
        let best = [];
        for (const i of emptyCells(work)) {
            work[i] = me;
            const score = minimax(work, other(me), me, 1, -Infinity, Infinity);
            work[i] = '';
            if (score > bestScore) {
                bestScore = score;
                best = [i];
            } else if (score === bestScore) {
                best.push(i);
            }
        }
        // Entre jogadas igualmente boas, escolhe uma ao acaso para as partidas não se repetirem.
        return pickRandom(best);
    }

    function chooseMove(board, me, difficulty) {
        const free = emptyCells(board);
        if (!free.length) return -1;
        if (difficulty === 'easy') return pickRandom(free);
        if (difficulty === 'medium') {
            const work = board.slice();
            const win = finishingMove(work, me);
            if (win >= 0) return win;
            const block = finishingMove(work, other(me));
            if (block >= 0) return block;
            return pickRandom(free);
        }
        return bestMove(board, me);
    }

    window.TTTRules = { LINES, other, findWin, emptyCells, chooseMove };
})();

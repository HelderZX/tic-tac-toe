# TIC-TAC-TOE

A tic-tac-toe game built with plain HTML, CSS and JavaScript. The interface is in Portuguese (pt-PT).

## Features

- Eight modes: classic, infinite (only your last three pieces stay on the board), nesting pieces, ultimate (nine boards in one), gravity (four in a row), five in a row, misère (three in a row loses) and shared pieces (both players can place X or O)
- Each mode shows its rule on a small animated board before you play
- Two players on the same device, or one player against the computer
- Five computer levels: Easy, Medium, Hard, Master and Auto, which adapts to your results. Each has a margin of error that can be changed
- Player profile with levels, unlockable pieces, achievements, statistics per mode and recent games
- Daily challenge, optional time per move, and best of 3 or 5
- In ultimate, pointing at a square shows which board it sends the other player to. On a touch screen, the first tap shows it and the second plays
- In infinite and shared pieces, whoever starts cannot use the centre at first, since they could then force a win. In infinite, the same position three times is a draw
- In nesting pieces, picking up a piece shows what is under it, and a move that uncovers the other player's line asks for confirmation
- Undo, hints, and a review of the finished game that marks the better moves
- The game says who closed the line and why that wins or loses
- Profile, scores, settings and the game in progress are saved in Local Storage
- Optional sound effects, generated with the Web Audio API
- Keyboard play, screen reader labels and announcements, and support for the reduced motion setting
- Layouts for desktop and phone widths

## How to run

Open `index.html` in a browser, or serve the folder with any static server:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Project structure

- `index.html`: the three screens (modes, game, profile) and the setup sheet
- `js/engine.js`: rules of every mode and the computer's moves (negamax with alpha-beta pruning and a time limit), run in a Web Worker
- `js/app.js`: screens, match flow, profile and daily challenge
- `js/store.js`: Local Storage, names, scores and sound
- `css/main.css`: all styles
- `img/`: logo and icons
- `loja/`: script and images for the Play Store listing, still from the previous version

## Tech stack

- HTML, CSS, JavaScript, no dependencies
- Local Storage for names, scores, settings and the game in progress

## How it was made

Built with [Claude Code](https://claude.com/claude-code). I defined the modes and the experience, tested the game and directed the fixes.

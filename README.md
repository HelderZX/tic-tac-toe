# TIC-TAC-TOE

A tic-tac-toe game built with plain HTML, CSS and JavaScript. The interface is in Portuguese (pt-PT).

## Features

- Two players on the same device, or one player against the computer
- Three computer levels: Easy plays at random, Medium blocks your lines, Hard uses minimax and never loses
- Editable player names, saved in Local Storage
- Choose who starts (either player or at random); after each game the other player starts
- Win and draw counts on each player card, saved in Local Storage per pair of names and per computer level, with a button to reset them
- Winning line highlighted on the board
- Undo the last move (against the computer it undoes your move and its reply) and restart the current game
- The game in progress survives a page reload
- Optional sound effects, generated with the Web Audio API
- Keyboard play: Tab or the arrow keys to move between squares, Enter or Space to play, keys 1 to 9 to play directly on a square
- Screen reader support: whose turn it is and the result are announced, and each square has a label
- Layouts for desktop and phone widths, touch feedback, and a swipe on the start screen to switch between two players and the computer
- Respects the reduced motion setting

## How to run

Open `index.html` in a browser, or serve the folder with any static server:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Project structure

- `index.html`, `js/home.js`: start screen (mode, names, who starts, level)
- `game.html`, `js/game.js`: the board, turns, results and score
- `js/ai.js`: board rules and the computer's moves
- `js/store.js`: Local Storage, names, sound and page transitions
- `css/main.css`: all styles
- `img/`: logo and icons
- `loja/`: script and images for the Play Store listing

## Tech stack

- HTML, CSS, JavaScript, no dependencies
- Local Storage for names, scores, settings and the game in progress

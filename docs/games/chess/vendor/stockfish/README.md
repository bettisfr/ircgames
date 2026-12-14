# Stockfish

This directory contains `stockfish-19-lite-single.js` and `stockfish-19-lite-single.wasm` from [Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2), retrieved unchanged from the [npm release](https://www.npmjs.com/package/stockfish/v/19.0.2). It is the single-threaded build with the small network: it needs no cross-origin isolation, so it runs on any static host, and it is far stronger than any human player.

Stockfish and Stockfish.js are free software under the GNU General Public License version 3; see `COPYING.txt`. Their source code is at [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish) and [nmrugg/stockfish.js (tag v19.0.2)](https://github.com/nmrugg/stockfish.js/tree/v19.0.2).

The chess bots (`../../bot.js`) load it in a Web Worker only when a table seats one.

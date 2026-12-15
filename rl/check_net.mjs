// The search's quick network agrees with the plain one, and how long the expert thinks:
// node rl/check_net.mjs weights.json
import { readFile } from "node:fs/promises";
import { games } from "../docs/games/index.js";
import { expertCard, features, prepare, quickScores, scores, unpack } from "../docs/games/cards/briscola-net.js";

const net = unpack(JSON.parse(await readFile(process.argv[2], "utf8")));
const ready = prepare(net);
const game = games.briscola;
let checked = 0, slowest = 0;
for (let index = 0; index < 6; index++) {
  let board = game.initial({ seats: 2, starter: index % 2 });
  while (!board.breakdown) {
    const seat = board.turn;
    const view = game.view(board, seat);
    const memory = game.botMemory(board, seat);
    const plain = scores(net, features(view, memory, seat));
    const owner = new Uint8Array(40);
    memory.won.forEach((cards, side) => cards.forEach(card => { owner[card] = side + 1; }));
    const state = { hands: [...board.hands], stock: board.stock, trump: board.trump, lead: board.table.length ? board.table[0] : -1,
      turn: seat, owner, points: memory.won.map(cards => cards.reduce((s, c) => s + [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4][c % 10 + 1], 0)) };
    const quick = quickScores(ready, state);
    board.hands[seat].forEach((card, i) => {
      if (Math.abs(quick[i] - plain[card]) > 1e-3) throw new Error(`card ${card}: ${quick[i]} vs ${plain[card]}`);
    });
    checked++;
    const moves = game.botMoves(view);
    const start = performance.now();
    const move = expertCard(net, view, memory, seat, moves);
    slowest = Math.max(slowest, performance.now() - start);
    board = game.action(board, move, { seat, hostSeat: 0 });
  }
}
console.log(`ok: ${checked} positions agree; slowest expert move ${slowest.toFixed(0)} ms`);

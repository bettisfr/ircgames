// Random deals of a game played by the site's rules, for the Python simulator
// (rl/cards.py) to replay and agree with: node rl/trace_cards.mjs scopone 200 > traces.json
// Cards are picked at random; in scopa the capture is the one bestCapture picks.
import { startDeal } from "../docs/games/cards/rules.js";
import { games } from "../docs/games/index.js";
import { bestCapture, features } from "../docs/games/cards/card-net.js";
import { readView } from "../docs/games/cards/views.js";
import { botCall } from "../docs/games/cards/parlate.js";

const shapes = { briscola4: ["briscola", 4], briscola4m: ["briscola", 4], tressette2: ["tressette", 2], tressette4: ["tressette", 4], tressette2d: ["tressette", 2], tressette4d: ["tressette", 4], tressette4dc: ["tressette", 4], scopa: ["scopa", 2], scopone: ["scopone", 4] };
const [kind, seats] = shapes[process.argv[2]];
const memory = process.argv[2].endsWith("m");
const declared = /^tressette.dc?$/.test(process.argv[2]);
// tressette4dc: whoever leads says what the strong bot says, and the network hears it.
const calls = /^tressette4.*c$/.test(process.argv[2]);
const game = games[kind];
const count = Number(process.argv[3] ?? 200);
const traces = [];
for (let index = 0; index < count; index++) {
  const opening = index % seats;
  let board = { ...game.initial({ seats, starter: opening }), ...startDeal(kind, seats, opening) };
  const start = { hands: board.hands.map(hand => [...hand]), stock: [...board.stock], table: [...board.table], opening };
  const moves = [];
  const seen = [];
  while (!board.breakdown) {
    const seat = board.turn;
    const view = game.view(board, seat);
    seen.push([...features(kind, view, game.botMemory(board, seat), seat, memory, declared, calls)].flatMap((value, index) => value ? [[index, +value.toFixed(5)]] : []));
    const options = game.botMoves(view);
    const cards = [...new Set(options.map(move => Array.isArray(move) ? move[0] : move))];
    const card = cards[Math.floor(Math.random() * cards.length)];
    const move = Array.isArray(options[0])
      ? [card, bestCapture(readView(view).table, options.filter(([played]) => played === card).map(([, taken]) => taken).filter(taken => taken.length))]
      : card;
    moves.push(card);
    const call = calls && !readView(view).table.length ? botCall(readView(view).hand, card, "strong") : null;
    board = game.action(board, call ? [move, call] : move, { seat, hostSeat: 0 });
  }
  const points = board.breakdown.map(line => kind === "tressette" ? line[0] : line.reduce((sum, value) => sum + value, 0));
  traces.push({ ...start, moves, seen, points });
}
console.log(JSON.stringify(traces));

// Random two-player briscola deals played by the site's rules, for the Python
// simulator to replay and agree with: node rl/trace.mjs count > traces.json
import { startDeal, applyCardMove } from "../docs/games/cards/rules.js";
import { games } from "../docs/games/index.js";
import { features, MEMORY_FEATURES } from "../docs/games/cards/briscola-net.js";

const game = games.briscola;

const count = Number(process.argv[2] ?? 200);
const traces = [];
for (let index = 0; index < count; index++) {
  const opening = index % 2;
  let board = startDeal("briscola", 2, opening);
  const start = { hands: board.hands.map(hand => [...hand]), stock: [...board.stock], opening, trump: board.trump };
  const moves = [];
  const leaders = [];
  // What the site's expert bot sees before each play.
  const seen = [];
  while (!board.breakdown) {
    const hand = board.hands[board.turn];
    seen.push([...features(game.view(board, board.turn), game.botMemory(board, board.turn), board.turn, MEMORY_FEATURES)].flatMap((value, index) => value ? [[index, +value.toFixed(5)]] : []));
    const card = hand[Math.floor(Math.random() * hand.length)];
    moves.push(card);
    board = applyCardMove("briscola", board, board.turn, card);
    if (moves.length % 2 === 0) leaders.push(board.last[0]);
  }
  traces.push({ ...start, moves, leaders, seen, points: board.breakdown.map(line => line[0]) });
}
console.log(JSON.stringify(traces));

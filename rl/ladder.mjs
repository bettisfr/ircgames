// One level against another, in any card game: node rl/ladder.mjs scopone strong medium [deals]
// Levels: random, the site's bots (easy, medium, strong), and expert: two-player
// briscola's own, else the network in docs/games/cards/nets (card-net.js).
// hybrid: the network while there is a stock, then the strong bot's exact endgame.
// Each deal is played twice, the sides swapped, so the cards even out.
import { games } from "../docs/games/index.js";
import { cardNetPolicy } from "../docs/games/cards/card-net.js";
import { startDeal } from "../docs/games/cards/rules.js";
import { readView } from "../docs/games/cards/views.js";

const shapes = { briscola2: ["briscola", 2], briscola4: ["briscola", 4], tressette2: ["tressette", 2], tressette4: ["tressette", 4], scopa: ["scopa", 2], scopone: ["scopone", 4] };
const [, , name, first, second, count = "100"] = process.argv;
const [kind, seats] = shapes[name];
const game = games[kind];
const pick = n => Math.floor(Math.random() * n);
const policy = level => level === "random" ? ({ moves }) => moves[pick(moves.length)]
  : level === "expert" && name !== "briscola2" ? cardNetPolicy(kind)
  : level === "hybrid" ? context => readView(context.view).stock ? cardNetPolicy(kind)(context) : game.botLevels.strong(context)
  : game.botLevels[level];
const players = [policy(first), policy(second)];
const total = line => kind === "tressette" ? line[0] : line.reduce((sum, value) => sum + value, 0);
let wins = 0, ties = 0, losses = 0, margin = 0;
for (let index = 0; index < Number(count); index++) {
  const opening = index % seats;
  const dealt = startDeal(kind, seats, opening);
  for (const team of [0, 1]) {
    let board = { ...game.initial({ seats, starter: opening }), ...structuredClone(dealt) };
    while (!board.breakdown) {
      const seat = board.turn;
      const view = game.view(board, seat);
      const move = await players[seat % 2 === team ? 0 : 1]({ game, view, seat, starter: opening, moves: game.botMoves(view), pick,
        memory: game.botMemory(board, seat) });
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    const difference = total(board.breakdown[team]) - total(board.breakdown[1 - team]);
    margin += difference;
    if (difference > 0) wins++; else if (difference < 0) losses++; else ties++;
  }
}
console.log(`${name} ${first} ${second} ${wins} ${ties} ${losses} ${margin}`);

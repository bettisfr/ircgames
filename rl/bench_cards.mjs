// A trained network against one of the site's bots: node rl/bench_cards.mjs scopone weights.json [strong] [deals]
// The network plays for one team, the bot for the other; each deal is played twice,
// the teams swapped, so the cards even out. The margin is in the game's points.
import { readFile } from "node:fs/promises";
import { games } from "../docs/games/index.js";
import { netMove } from "../docs/games/cards/card-net.js";
import { unpack } from "../docs/games/cards/briscola-net.js";
import { startDeal } from "../docs/games/cards/rules.js";

const shapes = { briscola4: ["briscola", 4], tressette2: ["tressette", 2], tressette4: ["tressette", 4], scopa: ["scopa", 2], scopone: ["scopone", 4] };
const [, , name, path, level = "strong", count = "100"] = process.argv;
const [kind, seats] = shapes[name];
const net = unpack(JSON.parse(await readFile(path, "utf8")));
const game = games[kind];
const pick = n => Math.floor(Math.random() * n);
const other = level === "random" ? ({ moves }) => moves[pick(moves.length)] : game.botLevels[level];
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
      const moves = game.botMoves(view);
      const memory = game.botMemory(board, seat);
      const move = seat % 2 === team ? netMove(kind, net, view, memory, seat, moves)
        : await other({ game, view, seat, starter: opening, moves, pick, memory });
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    const difference = total(board.breakdown[team]) - total(board.breakdown[1 - team]);
    margin += difference;
    if (difference > 0) wins++; else if (difference < 0) losses++; else ties++;
  }
}
const deals = wins + ties + losses;
console.log(`${name} vs ${level}: ${wins}-${ties}-${losses} of ${deals} (${(100 * (wins + ties / 2) / deals).toFixed(1)}%), mean margin ${(margin / deals).toFixed(2)}`);

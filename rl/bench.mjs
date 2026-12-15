// The trained briscola net against one of the site's bots, two players:
// node rl/bench.mjs weights.json [strong] [deals]
// Each deal is played twice, the net in either seat, so the cards even out.
import { readFile } from "node:fs/promises";
import { games } from "../docs/games/index.js";
import { expertCard, expertMove, netCard, unpack } from "../docs/games/cards/briscola-net.js";
import { startDeal } from "../docs/games/cards/rules.js";
import { briscolaBotPolicy } from "./briscolabot.mjs";

const [, , path, level = "strong", count = "200", mode = "net"] = process.argv;
// mode: net, the network alone; end, the network and the exact endgame; value, that and
// a search on the network's guess of the outcome; search, the network inside full rollouts.
const net = unpack(JSON.parse(await readFile(path, "utf8")));
const game = games.briscola;
const pick = n => Math.floor(Math.random() * n);
// level: one of the site's bots, or briscolabot / briscolabot-greedy (weights in BRISCOLABOT).
const other = level === "random" ? ({ moves }) => moves[pick(moves.length)]
  : level.startsWith("briscolabot") ? briscolaBotPolicy(JSON.parse(await readFile(process.env.BRISCOLABOT, "utf8")), { greedy: level.endsWith("greedy") })
  : game.botLevels[level];
let wins = 0, ties = 0, losses = 0, margin = 0;
for (let index = 0; index < Number(count); index++) {
  const dealt = startDeal("briscola", 2, index % 2);
  for (const netSeat of [0, 1]) {
    let board = { ...game.initial({ seats: 2, starter: index % 2 }), ...structuredClone(dealt) };
    while (!board.breakdown) {
      const seat = board.turn;
      const view = game.view(board, seat);
      const moves = game.botMoves(view);
      const memory = game.botMemory(board, seat);
      const move = seat === netSeat ? (mode === "search" ? expertCard(net, view, memory, seat, moves) : mode === "end" ? expertMove(net, view, memory, seat, moves)
        : mode === "value" ? expertMove(net, view, memory, seat, moves, { search: true })
        : mode === "strong" ? game.botLevels.strong({ game, view, seat, moves, memory }) : netCard(net, view, memory, seat, moves))
        : await other({ game, view, seat, starter: index % 2, moves, pick, memory });
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    const mine = board.breakdown[netSeat][0];
    margin += mine - 60;
    if (mine > 60) wins++; else if (mine < 60) losses++; else ties++;
  }
}
const deals = wins + ties + losses;
console.log(`${mode} vs ${level}: ${wins}-${ties}-${losses} of ${deals} (${(100 * (wins + ties / 2) / deals).toFixed(1)}%), mean margin ${(2 * margin / deals).toFixed(1)}`);

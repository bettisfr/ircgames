// Two of a card game's bots against each other: node rl/bench_levels.mjs scopa expert strong [deals]
// Levels: the site's (game.botLevels); "search": the expert that searches with the network
// (scopa-expert.js, or briscola-expert.js for four); and "strong-full": strong given as
// many deals as it may, however long they take.
// search:4000 gives the expert 4 seconds a move; a third number is, in scopa and scopone,
// the most deals it imagines, and in briscola how many cards of each the network plays.
// Measure with fixed deals (search:600000:200 against strong-full): a time budget
// measures the machine as much as the bot.
// strong:1000: strong with a second a move.
// Each deal is played twice, the teams swapped, so the cards even out.
import { games } from "../docs/games/index.js";
import { startDeal } from "../docs/games/cards/rules.js";
import { expertPolicy } from "../docs/games/cards/scopa-expert.js";
import { searchMove } from "../docs/games/cards/scopa-bot.js";
import { expertPolicy as briscolaSearch } from "../docs/games/cards/briscola-expert.js";
import { searchCard } from "../docs/games/cards/briscola-bot.js";
import { searchCard as tressetteCard } from "../docs/games/cards/tressette-bot.js";

const [, , kind, first, second, count = "100", seatsArg] = process.argv;
const game = games[kind];
const seats = Number(seatsArg ?? (kind === "scopone" ? 4 : 2));
const pick = n => Math.floor(Math.random() * n);
const briscola = kind === "briscola";
const strongSearch = briscola ? searchCard : kind === "tressette" ? tressetteCard : searchMove;
const searcher = (budget, third) => briscola ? briscolaSearch(budget, third ?? Infinity)
  : expertPolicy(kind, budget, third ?? 200);
const policy = level => level.startsWith("search") ? (([, budget = 60000, third]) =>
    searcher(Number(budget), third === undefined ? undefined : Number(third)))(level.split(":"))
  : level.startsWith("strong:") ? ({ view, seat, moves, memory }) => strongSearch(view, memory, seat, moves, { budget: Number(level.split(":")[1]) })
  : level === "strong-full" ? ({ view, seat, moves, memory }) => strongSearch(view, memory, seat, moves, { budget: 60000 })
  : game.botLevels[level];
const players = [policy(first), policy(second)];
const total = line => kind === "tressette" ? line[0] : line.reduce((sum, value) => sum + value, 0);
let wins = 0, ties = 0, losses = 0;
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
      const move = await players[seat % 2 === team ? 0 : 1]({ game, view, seat, starter: opening, moves, pick, memory });
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    const difference = total(board.breakdown[team]) - total(board.breakdown[1 - team]);
    if (difference > 0) wins++; else if (difference < 0) losses++; else ties++;
  }
}
const deals = wins + ties + losses;
console.log(`${kind} ${first} vs ${second}: ${wins}-${ties}-${losses} of ${deals} (${(100 * (wins + ties / 2) / deals).toFixed(1)}%)`);

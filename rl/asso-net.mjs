// The asso pigliatutto network in JS: what it sees (as rl/asso.py, observe), its move, and a bench.
// node rl/asso-net.mjs trace seats 400                                  random deals of the site's rules, for the test
// node rl/asso-net.mjs bench seats weights.json [pairs] [workers] [deals] [level]
// deals 0: the network alone; more: Strong's search with the network playing that many imagined deals out.
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { games } from "../docs/games/index.js";
import { assoCaptures } from "../docs/games/cards/asso.js";
import { bestCapture, quickBest } from "../docs/games/cards/card-net.js";
import { searchMove } from "../docs/games/cards/scopa-bot.js";
import { readView } from "../docs/games/cards/views.js";

export const FEATURES = 171;
// The inputs set, as [input, value]: from the search's state, or the same made from a view.
export function inputs({ hands, turn, seats, table, won, sweeps, lastCapture, stock, opening }) {
  const side = turn % 2, set = [], hand = hands[turn];
  for (const card of hand) set.push([card, 1]);
  for (const card of table) set.push([40 + card, 1]);
  for (const card of won[side]) set.push([80 + card, 1]);
  for (const card of won[1 - side]) set.push([120 + card, 1]);
  set.push([160, stock.length / 36], [161, sweeps[side] / 5], [162, sweeps[1 - side] / 5], [165, hand.length / 3], [166, table.length / 10],
    [167 + (opening - turn + seats) % seats, 1]);
  if (lastCapture !== null) set.push([lastCapture % 2 === side ? 163 : 164, 1]);
  return set;
}
export function stateOf(view, memory, seat) {
  const { hand, table, stock, sizes } = readView(view);
  return { hands: sizes.map((_, other) => other === seat ? hand : []), turn: seat, seats: sizes.length, table, won: memory.won,
    sweeps: memory.sweeps, lastCapture: memory.lastCapture, stock: { length: stock }, opening: memory.opening };
}
export function quick(net) {
  const [first, ...rest] = net.layers;
  return { columns: Array.from({ length: FEATURES }, (_, i) => Float32Array.from(first.w, row => row[i])), bias: Float32Array.from(first.b), hidden: rest.slice(0, -1), policy: rest.at(-1) };
}
export const netMove = model => state => {
  const hand = state.hands[state.turn], card = hand.length === 1 ? hand[0] : quickBest(model, inputs(state), hand);
  return [card, bestCapture(state.table, assoCaptures(state.table, card, false).filter(taken => taken.length))];
};

const kind = "asso-pigliatutto", game = games[kind], pick = n => Math.floor(Math.random() * n);
const [, main, mode, seatsText, ...args] = process.argv, seats = Number(seatsText);
const run = main === fileURLToPath(import.meta.url), key = ([card, taken]) => `${card}:${[...taken].sort((a, b) => a - b)}`;

if (run && mode === "trace") {
  console.log(JSON.stringify(Array.from({ length: Number(args[0] ?? 200) }, (_, index) => {
    let board = game.initial({ seats, starter: index % seats });
    const opening = board.turn, dealt = [];
    for (let i = 0; i < 3 * seats; i++) dealt.push(board.hands[(opening + i) % seats][Math.floor(i / seats)]);
    const trace = { deck: [...dealt, ...board.table, ...board.stock], opening, turns: [], seen: [], moves: [] };
    while (!board.breakdown) {
      const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), card = moves[pick(moves.length)][0];
      const taken = bestCapture(board.table, moves.filter(([c, t]) => c === card && t.length).map(([, t]) => t));
      trace.turns.push(seat);
      trace.seen.push(inputs(stateOf(view, game.botMemory(board, seat), seat)));
      trace.moves.push(card);
      board = game.action(board, [card, taken], { seat, hostSeat: 0 });
    }
    return { ...trace, points: board.breakdown.map(line => line.reduce((a, b) => a + b)) };
  })));
}
if (process.send && process.env.ASSO_WORKER) {
  const setup = JSON.parse(process.env.ASSO_WORKER), best = netMove(quick(JSON.parse(readFileSync(setup.path, "utf8"))));
  process.on("message", async index => {
    const start = game.initial({ seats: setup.seats, starter: index % setup.seats }), out = [], stat = { ms: 0, moves: 0, max: 0 };
    for (const side of [0, 1]) {
      let board = structuredClone(start);
      while (!board.breakdown) {
        const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), memory = game.botMemory(board, seat);
        let move;
        if (seat % 2 === side) {
          const from = performance.now();
          const chosen = setup.deals ? searchMove(view, memory, seat, moves, { ace: true, deals: setup.deals, budget: 1e9, rolloutMove: best }) : best(stateOf(view, memory, seat));
          move = moves.find(other => key(other) === key(chosen));
          const ms = performance.now() - from;
          if (moves.length > 1) { stat.ms += ms; stat.moves++; stat.max = Math.max(stat.max, ms); }
        } else move = await game.botLevels[setup.level]({ game, view, seat, starter: 0, moves, pick, memory });
        board = game.action(board, move, { seat, hostSeat: 0 });
        if (!board) throw new Error("move refused");
      }
      const points = board.breakdown.map(line => line.reduce((a, b) => a + b));
      out.push(points[side] - points[1 - side]);
    }
    process.send({ out, stat });
  });
} else if (run && mode === "bench") {
  const [path, pairs = "200", workers = "8", deals = "0", level = "strong"] = args;
  let next = 0;
  const all = [], stats = [];
  await Promise.all(Array.from({ length: Number(workers) }, () => new Promise((done, fail) => {
    const child = fork(main, [], { execArgv: ["--no-warnings"], env: { ...process.env, ASSO_WORKER: JSON.stringify({ path, seats, deals: Number(deals), level }) } });
    const more = () => { if (next < Number(pairs)) child.send(next++); else { child.disconnect(); done(); } };
    child.on("message", ({ out, stat }) => { all.push(out); stats.push(stat); more(); });
    child.on("exit", code => code && fail(new Error(`worker exit ${code}`)));
    more();
  })));
  const avg = list => list.reduce((a, b) => a + b, 0) / list.length, total = name => stats.reduce((t, s) => t + s[name], 0);
  const won = all.map(out => avg(out.map(gap => gap > 0 ? 1 : gap ? 0 : .5))), mean = avg(won);
  const error = 1.96 * Math.sqrt(won.reduce((t, x) => t + (x - mean) ** 2, 0) / (won.length - 1) / won.length);
  console.log(`asso ${seats}p net${Number(deals) ? `+search ${deals}` : ""} > ${level}: ${(100 * mean).toFixed(1)}% ±${(100 * error).toFixed(1)} (${2 * all.length} deals), points ahead ${avg(all.flat()).toFixed(2)}, ${(total("ms") / total("moves")).toFixed(0)} ms a move, slowest ${Math.max(...stats.map(s => s.max)).toFixed(0)}`);
}

// Asso pigliatutto's and rubamazzo's networks in JS: what they see (as rl/fishing.py, observe), their move, and a bench.
// node rl/fishing-net.mjs trace asso|rubamazzo seats 400                random deals of the site's rules, for the test
// node rl/fishing-net.mjs bench asso|rubamazzo seats weights.json [pairs] [workers] [level]
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { games } from "../docs/games/index.js";
import { unpack } from "../docs/games/cards/briscola-net.js";
import { bestCapture, quickBest } from "../docs/games/cards/card-net.js";
import { readView } from "../docs/games/cards/views.js";

const sum = list => list.reduce((a, b) => a + b, 0);
const ranks = cards => cards.reduce((count, card) => { count[card % 10]++; return count; }, Array(10).fill(0));

// The inputs set, as [input, value]. plays: the cards each seat has played, in order.
function facts(view, memory, seat, plays) {
  const { hand, table, stock, sizes } = readView(view), seats = sizes.length, round = Math.floor(sum(plays.map(cards => cards.length)) / (3 * seats));
  const seen = ranks([...hand, ...table, ...memory.won[0], ...memory.won[1]]);
  const around = Array.from({ length: seats }, (_, step) => plays[(seat + step) % seats]);
  const moment = at => [[at + 2, table.length / 10], [at + 3, stock / 36], [at + 4 + hand.length - 1, 1], [at + 7 + (memory.opening - seat + seats) % seats, 1],
    ...(memory.lastCapture === null ? [] : [[at + (memory.lastCapture % 2 === seat % 2 ? 0 : 1), 1]])];
  return { hand, table, mine: memory.won[seat % 2], theirs: memory.won[1 - seat % 2], unseen: seen.map(count => 4 - count), around,
    lately: around.map(cards => ranks(cards.slice(3 * round))), moment };
}
export function assoInputs(view, memory, seat, plays) {
  const { hand, table, mine, theirs, unseen, around, lately, moment } = facts(view, memory, seat, plays), set = [];
  [hand, mine, theirs, table, ...around].forEach((cards, block) => cards.forEach(card => set.push([40 * block + card, 1])));
  lately.forEach((count, step) => count.forEach((value, rank) => set.push([320 + 10 * step + rank, value])));
  unseen.forEach((count, rank) => set.push([360 + rank, count / 4]));
  if (table.length === 1) set.push([370 + table[0] % 10, 1]);
  set.push([380, memory.sweeps[seat % 2] / 5], [381, memory.sweeps[1 - seat % 2] / 5], [382, Number(table.some(card => card % 10 === 0))], [383, Number(!table.length)], ...moment(384));
  return set;
}
export function rubamazzoInputs(view, memory, seat, plays) {
  const { hand, table, mine, theirs, unseen, around, lately, moment } = facts(view, memory, seat, plays), set = [], held = ranks(hand);
  const above = (at, count, most) => count.forEach((value, rank) => { for (let k = 0; k < Math.min(value, most); k++) set.push([at + 10 * k + rank, 1]); });
  above(0, held, 2); above(20, ranks(table), 2); above(40, unseen, 4);
  [mine, theirs].forEach((pile, index) => {
    if (!pile.length) return;
    const top = pile.at(-1) % 10;
    set.push([80 + 10 * index + top, 1], [110 + index, unseen[top] / 4], [112 + index, pile.length / 40]);
    if (index && held[top]) set.push([100 + top, 1]);
  });
  set.push([114, (mine.length - theirs.length) / 40]);
  around.forEach((cards, step) => ranks(cards).forEach((value, rank) => set.push([115 + 10 * step + rank, value / 4])));
  lately.forEach((count, step) => count.forEach((value, rank) => set.push([155 + 10 * step + rank, value / 3])));
  set.push(...moment(195));
  return set;
}
const inputs = { asso: assoInputs, rubamazzo: rubamazzoInputs };
// What the network picks among: cards, or in rubamazzo ranks (0-9); and the move that plays it.
const actionsOf = (kind, moves) => [...new Set(moves.map(([card]) => kind === "asso" ? card : card % 10))].sort((a, b) => a - b);
function moveOf(kind, table, moves, action) {
  if (kind === "asso") {
    const options = moves.filter(([card]) => card === action), order = taken => [...taken].sort((a, b) => a - b).join();
    const best = order(bestCapture(table, options.map(([, taken]) => taken).filter(taken => taken.length)));
    return options.find(([, taken]) => order(taken) === best);
  }
  const card = Math.min(...moves.map(([played]) => played).filter(played => played % 10 === action)), options = moves.filter(([played]) => played === card);
  return options.find(([, taken]) => taken === "steal") ?? options.reduce((best, move) => move[1][0] < best[1][0] ? move : best);
}
const quick = net => {
  const [first, ...rest] = net.layers;
  return { columns: Array.from({ length: net.features }, (_, i) => Float32Array.from(first.w, row => row[i])), bias: Float32Array.from(first.b), hidden: rest.slice(0, -1), policy: rest.at(-1) };
};

const pick = n => Math.floor(Math.random() * n), [, main, mode, kind, seatsText, ...args] = process.argv, seats = Number(seatsText);
const run = main === fileURLToPath(import.meta.url), gameOf = name => games[name === "asso" ? "asso-pigliatutto" : name];

if (run && mode === "trace") {
  const game = gameOf(kind);
  console.log(JSON.stringify(Array.from({ length: Number(args[0] ?? 200) }, (_, index) => {
    let board = game.initial({ seats, starter: index % seats });
    const opening = board.turn, dealt = [], plays = board.hands.map(() => []);
    for (let i = 0; i < 3 * seats; i++) dealt.push(board.hands[(opening + i) % seats][Math.floor(i / seats)]);
    const trace = { deck: [...dealt, ...board.table, ...board.stock], opening, turns: [], seen: [], legal: [], moves: [] };
    while (!board.breakdown) {
      const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), actions = actionsOf(kind, moves), action = actions[pick(actions.length)];
      const move = moveOf(kind, board.table, moves, action);
      trace.turns.push(seat);
      trace.seen.push(inputs[kind](view, game.botMemory(board, seat), seat, plays));
      trace.legal.push(actions);
      trace.moves.push(action);
      plays[seat].push(move[0]);
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    return { ...trace, points: board.breakdown.map(sum) };
  })));
}
if (process.send && process.env.FISHING_WORKER) {
  const setup = JSON.parse(process.env.FISHING_WORKER), game = gameOf(setup.kind), model = quick(unpack(JSON.parse(readFileSync(setup.path, "utf8"))));
  process.on("message", async index => {
    const start = game.initial({ seats: setup.seats, starter: index % setup.seats, options: setup.options }), out = [];
    for (const side of [0, 1]) {
      let board = structuredClone(start);
      const plays = board.hands.map(() => []);
      while (!board.breakdown) {
        const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), memory = game.botMemory(board, seat);
        let move;
        if (seat % 2 === side) {
          const actions = actionsOf(setup.kind, moves);
          move = moveOf(setup.kind, board.table, moves, actions.length === 1 ? actions[0] : quickBest(model, inputs[setup.kind](view, memory, seat, plays), actions));
        } else move = await game.botLevels[setup.level]({ game, view, seat, starter: 0, moves, pick, memory });
        plays[seat].push(move[0]);
        board = game.action(board, move, { seat, hostSeat: 0 });
        if (!board) throw new Error("move refused");
      }
      const points = board.breakdown.map(sum);
      out.push(points[side] - points[1 - side]);
    }
    process.send(out);
  });
} else if (run && mode === "bench") {
  const [path, pairs = "200", workers = "8", level = "strong"] = args;
  let next = 0;
  const all = [];
  await Promise.all(Array.from({ length: Number(workers) }, () => new Promise((done, fail) => {
    const child = fork(main, [], { execArgv: ["--no-warnings"], env: { ...process.env,
      FISHING_WORKER: JSON.stringify({ kind, seats, path, level, options: JSON.parse(process.env.FISHING_OPTIONS ?? "{}") }) } });
    const more = () => { if (next < Number(pairs)) child.send(next++); else { child.disconnect(); done(); } };
    child.on("message", out => { all.push(out); more(); });
    child.on("exit", code => code && fail(new Error(`worker exit ${code}`)));
    more();
  })));
  const avg = list => sum(list) / list.length, won = all.map(out => avg(out.map(gap => gap > 0 ? 1 : gap ? 0 : .5))), mean = avg(won);
  const error = 1.96 * Math.sqrt(sum(won.map(x => (x - mean) ** 2)) / (won.length - 1) / won.length);
  console.log(`${kind} ${seats}p net > ${level}: ${(100 * mean).toFixed(1)}% ±${(100 * error).toFixed(1)} (${2 * all.length} deals), points ahead ${avg(all.flat()).toFixed(2)}`);
}

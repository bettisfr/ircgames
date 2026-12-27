// Scopone's and tressette in pairs' networks in JS: traces for the test of rl/pairs.py, and a bench.
// node rl/pairs-net.mjs trace scopone|tressette 400                     random deals of the site's rules, for the test
// node rl/pairs-net.mjs bench scopone|tressette weights.json [pairs] [workers] [ms] [level]
// PAIRS_OPTIONS='{"accusi":"none","parlate":false}' sets the table's rules.
// ms 0: the network alone; more (scopone): Strong's search, the network playing the deals out, that long a move.
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { games } from "../docs/games/index.js";
import { unpack } from "../docs/games/cards/briscola-net.js";
import { bestCapture, quickBest, quickNet } from "../docs/games/cards/card-net.js";
import { pairsInputs, scoponeInputs } from "../docs/games/cards/pairs-net.js";
import { captureOptions } from "../docs/games/cards/rules.js";
import { searchMove } from "../docs/games/cards/scopa-bot.js";
import { readView } from "../docs/games/cards/views.js";

const sum = list => list.reduce((a, b) => a + b, 0);
const seenBy = (kind, view, memory, seat, plays) => pairsInputs(kind, view, { ...memory, plays }, seat);
const capture = (table, card) => bestCapture(table, captureOptions(table, card).filter(taken => taken.length));
// The deals a search imagines, played out by the network: the state tells the hands left, so
// the root's own card is the one missing, and the others are those the network chose.
function playOut(model, seat, hand, plays) {
  const followed = new WeakMap();
  return state => {
    if (!followed.has(state)) {
      const now = plays.map(cards => [...cards]);
      now[seat].push(hand.find(card => !state.hands[seat].includes(card)));
      followed.set(state, now);
    }
    const now = followed.get(state), own = state.hands[state.turn];
    const card = own.length === 1 ? own[0] : quickBest(model, scoponeInputs({ ...state, hand: own, plays: now }), own);
    now[state.turn].push(card);
    return [card, capture(state.table, card)];
  };
}

const pick = n => Math.floor(Math.random() * n), [, main, mode, kind, ...args] = process.argv;
const run = main === fileURLToPath(import.meta.url), key = move => Array.isArray(move) ? `${move[0]}:${[...move[1]].sort((a, b) => a - b)}` : String(move);
const cardOf = move => Array.isArray(move) ? move[0] : move;
const speak = (game, view, move) => game.botSpeech ? game.botSpeech(view, move, { level: "strong", pick }) : move;
const pointsOf = (game, line) => game === "tressette" ? line[0] : sum(line);

if (run && mode === "trace") {
  const game = games[kind];
  console.log(JSON.stringify(Array.from({ length: Number(args[0] ?? 200) }, (_, index) => {
    let board = game.initial({ seats: 4, starter: index % 4 });
    const trace = { hands: board.hands.map(hand => [...hand]), opening: board.turn, turns: [], seen: [], legal: [], moves: [] }, plays = [[], [], [], []];
    while (!board.breakdown) {
      const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), cards = [...new Set(moves.map(cardOf))], card = cards[pick(cards.length)];
      trace.turns.push(seat);
      trace.seen.push(seenBy(kind, view, game.botMemory(board, seat), seat, plays));
      trace.legal.push([...cards].sort((a, b) => a - b));
      trace.moves.push(card);
      plays[seat].push(card);
      board = game.action(board, kind === "tressette" ? speak(game, view, card) : [card, capture(board.table, card)], { seat, hostSeat: 0 });
    }
    return { ...trace, points: board.breakdown.map(line => pointsOf(kind, line)) };
  })));
}
if (process.send && process.env.PAIRS_WORKER) {
  const setup = JSON.parse(process.env.PAIRS_WORKER), game = games[setup.kind], model = quickNet(unpack(JSON.parse(readFileSync(setup.path, "utf8"))));
  process.on("message", async index => {
    const start = game.initial({ seats: 4, starter: index % 4, options: setup.options }), out = [], stat = { ms: 0, moves: 0, max: 0 };
    for (const side of [0, 1]) {
      let board = structuredClone(start);
      const plays = [[], [], [], []];
      while (!board.breakdown) {
        const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), memory = game.botMemory(board, seat);
        let move;
        if (seat % 2 === side) {
          const from = performance.now(), { hand } = readView(view), cards = [...new Set(moves.map(cardOf))];
          if (setup.ms) move = searchMove(view, memory, seat, moves, { deals: 400, budget: setup.ms, rolloutMove: playOut(model, seat, hand, plays) });
          else {
            const card = cards.length === 1 ? cards[0] : quickBest(model, seenBy(setup.kind, view, memory, seat, plays), cards);
            move = setup.kind === "tressette" ? card : [card, capture(board.table, card)];
          }
          move = moves.find(other => key(other) === key(move));
          const ms = performance.now() - from;
          if (moves.length > 1) { stat.ms += ms; stat.moves++; stat.max = Math.max(stat.max, ms); }
        } else move = await game.botLevels[setup.level]({ game, view, seat, starter: 0, moves, pick, memory });
        plays[seat].push(cardOf(move));
        board = game.action(board, setup.kind === "tressette" ? speak(game, view, move) : move, { seat, hostSeat: 0 });
        if (!board) throw new Error("move refused");
      }
      const points = board.breakdown.map(line => pointsOf(setup.kind, line));
      out.push(points[side] - points[1 - side]);
    }
    process.send({ out, stat });
  });
} else if (run && mode === "bench") {
  const [path, pairs = "200", workers = "8", ms = "0", level = "strong"] = args;
  let next = 0;
  const all = [], stats = [];
  await Promise.all(Array.from({ length: Number(workers) }, () => new Promise((done, fail) => {
    const child = fork(main, [], { execArgv: ["--no-warnings"], env: { ...process.env, PAIRS_WORKER: JSON.stringify({ kind, path, ms: Number(ms), level, options: JSON.parse(process.env.PAIRS_OPTIONS ?? "{}") }) } });
    const more = () => { if (next < Number(pairs)) child.send(next++); else { child.disconnect(); done(); } };
    child.on("message", ({ out, stat }) => { all.push(out); stats.push(stat); more(); });
    child.on("exit", code => code && fail(new Error(`worker exit ${code}`)));
    more();
  })));
  const avg = list => sum(list) / list.length, total = name => sum(stats.map(s => s[name]));
  const won = all.map(out => avg(out.map(gap => gap > 0 ? 1 : gap ? 0 : .5))), mean = avg(won);
  const error = 1.96 * Math.sqrt(sum(won.map(x => (x - mean) ** 2)) / (won.length - 1) / won.length);
  console.log(`${kind} net${Number(ms) ? `+search ${ms} ms` : ""} > ${level}: ${(100 * mean).toFixed(1)}% ±${(100 * error).toFixed(1)} (${2 * all.length} deals), points ahead ${avg(all.flat()).toFixed(2)}, ${(total("ms") / total("moves")).toFixed(0)} ms a move, slowest ${Math.max(...stats.map(s => s.max)).toFixed(0)}`);
}

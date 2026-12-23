// The traversone network in JS: what it sees (as rl/traversone.py, observe) and its card.
// node rl/traversone-net.mjs trace 400                        random deals of the site's rules, for the test
// node rl/traversone-net.mjs bench weights.json [pairs] [workers] [level]
// Bench: two seats of the network against two of a site bot; each deal twice, the sides swapped, as rl/bench_all.mjs.
import { fork } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { games } = await import(new URL("../docs/games/index.js", import.meta.url));
export { features, netCard, scores } from "../docs/games/cards/traversone-net.js";
import { features, netCard } from "../docs/games/cards/traversone-net.js";

const game = games.traversone, pick = n => Math.floor(Math.random() * n);
const [, main, mode, ...args] = process.argv;
const run = main && existsSync(main) && fileURLToPath(import.meta.url) === main;

if (run && mode === "trace") {
  console.log(JSON.stringify(Array.from({ length: Number(args[0] ?? 200) }, (_, index) => {
    let board = game.initial({ seats: 4, starter: index % 4 });
    const trace = { hands: board.hands.map(hand => [...hand]), opening: board.turn, turns: [], legal: [], seen: [], moves: [] };
    while (!board.breakdown) {
      const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), card = moves[pick(moves.length)];
      trace.turns.push(seat);
      trace.legal.push([...moves].sort((a, b) => a - b));
      trace.seen.push([...features(view, game.botMemory(board, seat), seat)].flatMap((value, at) => value ? [[at, value]] : []));
      trace.moves.push(card);
      board = game.action(board, card, { seat, hostSeat: 0 });
    }
    return { ...trace, points: board.breakdown.map(([points]) => points) };
  })));
}

if (process.send && process.env.TRAV_WORKER) {
  const { path, level } = JSON.parse(process.env.TRAV_WORKER), net = JSON.parse(readFileSync(path, "utf8"));
  process.on("message", async index => {
    const start = game.initial({ seats: 4, starter: index % 4 }), out = [];
    for (const side of [0, 1]) {
      let board = structuredClone(start);
      while (!board.breakdown) {
        const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), memory = game.botMemory(board, seat);
        const card = seat % 2 === side ? netCard(net, view, memory, seat, moves)
          : await game.botLevels[level]({ game, view, seat, starter: 0, moves, pick, memory });
        board = game.action(board, card, { seat, hostSeat: 0 });
        if (!board) throw new Error("card refused");
      }
      out.push(board.breakdown.reduce((sum, [points], seat) => sum + (seat % 2 === side ? points : -points), 0));
    }
    process.send(out);
  });
} else if (run && mode === "bench") {
  const [path, pairs = "200", workers = "8", level = "strong"] = args;
  let next = 0;
  const all = [];
  await Promise.all(Array.from({ length: Number(workers) }, () => new Promise((done, fail) => {
    const child = fork(main, [], { execArgv: ["--no-warnings"], env: { ...process.env, TRAV_WORKER: JSON.stringify({ path, level }) } });
    const more = () => { if (next < Number(pairs)) child.send(next++); else { child.disconnect(); done(); } };
    child.on("message", out => { all.push(out); more(); });
    child.on("exit", code => code && fail(new Error(`worker exit ${code}`)));
    more();
  })));
  const avg = list => list.reduce((a, b) => a + b, 0) / list.length;
  const won = all.map(out => avg(out.map(gap => gap < 0 ? 1 : gap ? 0 : .5))), mean = avg(won);
  const error = 1.96 * Math.sqrt(won.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (won.length - 1) / won.length);
  console.log(`net > ${level}: ${(100 * mean).toFixed(1)}% ±${(100 * error).toFixed(1)} (${2 * all.length} deals), points a seat ${(avg(all.flat()) / 2).toFixed(2)}`);
}

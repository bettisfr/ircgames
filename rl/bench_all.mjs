// Every game's bots, each level against the one below: node rl/bench_all.mjs out.jsonl [games… or game:level,level…]
// BENCH_WORKERS processes (16), at most BENCH_PAIRS pairs a match (300) and BENCH_SECONDS
// of play (900) a match; BENCH_SEATS: only the matches of so many seats. The bots are asked as the site asks them (js/table/bots.js), with
// their own time limits, so do not run more workers than cores.
// A pair is one deal, or one random opening, played twice with the sides swapped, so luck
// evens out; the first line's level scores 1 for a win and half for a tie. Card games are
// measured on one deal. With four seats a level has seats 0 and 2, or 1 and 3: partners, or
// in the games for one each, two players whose points are added.
// Each line of out: { game, seats, a, b, pairs: [score of a, 0 to 1, …], moves, … }; a
// summary is printed at the end (node rl/bench_all.mjs --report out.jsonl prints it again).
import { fork, spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { games } from "../docs/games/index.js";
import { botDecision, botLevels, randomPolicy } from "../docs/js/table/bots.js";
import { winningLines } from "../docs/games/connect-four/rules.js";
import { result as tris } from "../docs/games/tris/rules.js";
import { result as checkers } from "../docs/games/checkers/rules.js";
import { result as mill } from "../docs/games/mill/rules.js";
import { winner as domino } from "../docs/games/domino/rules.js";
import { areaScore } from "../docs/games/go/rules.js";
import { Chess } from "../docs/games/chess/vendor/chess.js/engine.mjs";
import { chessLevels } from "../docs/games/chess/bot.js";
import { useSearch } from "../docs/games/go/bot.js";
import { searchMove } from "../docs/games/go/mcts.js";

const pick = n => Math.floor(Math.random() * n);
const sum = list => list.reduce((total, value) => total + value, 0);
const strength = ["random", "easy", "medium", "strong", "expert", "perfect"];
// Random moves at the start, the same for both games of a pair: some bots always answer alike.
const openings = { "connect-four": 2, othello: 4, checkers: 4, chess: 4, go: 2, mill: 4 };
const seatCounts = { briscola: [2, 4], tressette: [2, 4], scopone: [4], traversone: [4], rubamazzo: [2, 4],
  "asso-pigliatutto": [2, 4], "scopa-dassi": [2, 4], "scala-40": [2, 4], ramino: [2, 4], burraco: [2, 4] };
const plyLimit = { chess: 300, go: 200, mill: 400, checkers: 300 };

function matches(only) {
  // A name may carry its matches: chess:medium,expert plays only those levels, each against the one below.
  const chosen = new Map(only.map(name => name.split(":")).map(([id, list]) => [id, list?.split(",")]));
  return Object.entries(games).filter(([id]) => !chosen.size || chosen.has(id)).flatMap(([id, game]) => {
    const levels = botLevels(game).sort((x, y) => strength.indexOf(x) - strength.indexOf(y));
    return (seatCounts[id] ?? [2]).filter(seats => !process.env.BENCH_SEATS || seats === Number(process.env.BENCH_SEATS)).flatMap(seats => levels.slice(1).map((a, index) => ({ game: id, seats, a, b: levels[index] }))
      .filter(({ a }) => chosen.get(id)?.includes(a) ?? true));
  });
}

// How seat 0's side did against seat 1's: above zero better, below worse.
function outcome(id, board, lastSeat) {
  const seat = color => color === "draw" || color === null ? 0 : color === 0 ? 1 : -1; // starter 0: color is seat
  const pairs = values => sum(values.filter((_, index) => index % 2 === 0)) - sum(values.filter((_, index) => index % 2 === 1));
  if (id === "tris") return seat(tris(board));
  if (id === "connect-four") return winningLines(board).length ? seat(lastSeat) : 0;
  if (id === "othello") return [...board.slice(1)].filter(disc => disc === "B").length - [...board.slice(1)].filter(disc => disc === "W").length;
  if (id === "checkers") return seat(checkers(board));
  if (id === "mill") return seat(mill(board));
  if (id === "chess") return new Chess(board.fen).isCheckmate() ? seat(lastSeat) : 0;
  if (id === "go") { const { B, W } = areaScore(board.grid); return B - W; }
  if (id === "domino") return seat(domino({ points: board.points, sizes: board.hands.map(hand => hand.length) }));
  if (id === "battleship") return seat(board.winner);
  if (board.breakdown) {
    const points = board.breakdown.map(line => id === "tressette" ? line[0] : sum(line));
    return id === "traversone" ? -pairs(points) : pairs(points);
  }
  return id === "burraco" ? pairs(board.scores) : -pairs(board.scores); // Scala 40, Ramino: points to pay
}
const ended = (game, board) => game.finished(board) || Boolean(board.breakdown) || board.over === true;

async function work({ game: id, seats, a, b, seconds, count }) {
  const game = games[id];
  const children = [];
  let levels = game.botLevels;
  if (id === "chess") {
    // The vendored engine run by Node instead of a worker.
    const path = fileURLToPath(new URL("../docs/games/chess/vendor/stockfish/stockfish-19-lite-single.js", import.meta.url));
    levels = chessLevels(() => {
      const child = spawn(process.execPath, [path], { stdio: ["pipe", "pipe", "ignore"] });
      children.push(child);
      let buffer = "";
      return { post: line => child.stdin.write(`${line}\n`), listen: callback => child.stdout.on("data", data => {
        const lines = (buffer += data).split("\n");
        buffer = lines.pop();
        for (const line of lines) callback(line.trim());
      }) };
    });
  }
  if (id === "go") useSearch(searchMove);
  const stats = Object.fromEntries([a, b].map(level => [level, { moves: 0, ms: 0, max: 0, invalid: 0 }]));
  const decide = async (board, seat, level) => {
    const at = { seat, starter: 0, hostSeat: 0 };
    const policy = levels[level] ?? randomPolicy(pick);
    const stat = stats[level];
    const free = move => move !== undefined && game.action(board, move, at) !== null;
    const check = (move, moves) => { if (stat && !moves.some(other => JSON.stringify(other) === JSON.stringify(move)) && !(game.botFreeMoves && free(move))) stat.invalid++; return move; };
    const watched = context => {
      try {
        const move = policy(context);
        return typeof move?.then === "function" ? move.then(value => check(value, context.moves), error => { if (stat) stat.invalid++; throw error; }) : check(move, context.moves);
      } catch (error) { if (stat) stat.invalid++; throw error; }
    };
    const from = performance.now();
    const move = await botDecision({ game, board, seat, starter: 0, pick, policy: watched, level, accepts: other => game.action(board, other, at) !== null });
    if (stat) {
      const ms = performance.now() - from;
      stat.moves++;
      stat.ms += ms;
      stat.max = Math.max(stat.max, ms);
    }
    const next = game.action(board, move, at);
    if (next === null) throw new Error(`${id} ${level}: move refused: ${JSON.stringify(move)}`);
    return next;
  };
  const pairs = [];
  let plies = 0, cut = 0;
  const deadline = Date.now() + 1000 * seconds;
  while (pairs.length < count && (!pairs.length || Date.now() < deadline)) {
    let start = game.initial({ seats, starter: 0, ...(id === "go" ? { options: { size: 9 }, size: 9 } : {}) });
    for (let ply = 0; ply < (openings[id] ?? 0) && !ended(game, start); ply++) start = await decide(start, game.turn(start, 0), "opening");
    if (ended(game, start)) continue;
    let score = 0;
    for (const side of [0, 1]) {
      let board = structuredClone(start), last = null, ply = 0;
      while (!ended(game, board) && ply++ < (plyLimit[id] ?? 5000)) {
        last = game.turn(board, 0);
        board = await decide(board, last, last % 2 === side ? a : b);
      }
      if (!ended(game, board)) cut++;
      plies += ply;
      const result = outcome(id, board, last) * (side === 0 ? 1 : -1);
      score += result > 0 ? 1 : result === 0 ? .5 : 0;
    }
    pairs.push(score / 2);
  }
  for (const child of children) child.kill();
  return { game: id, seats, a, b, pairs, plies, cut, stats };
}

function report(path) {
  const all = new Map();
  for (const line of readFileSync(path, "utf8").trim().split("\n").map(text => JSON.parse(text))) {
    const key = [line.game, line.seats, line.a, line.b].join(" ");
    const entry = all.get(key) ?? { ...line, pairs: [], cut: 0, stats: {} };
    entry.pairs.push(...line.pairs);
    entry.cut += line.cut;
    for (const [level, stat] of Object.entries(line.stats)) {
      const total = entry.stats[level] ??= { moves: 0, ms: 0, max: 0, invalid: 0 };
      for (const field of ["moves", "ms", "invalid"]) total[field] += stat[field];
      total.max = Math.max(total.max, stat.max);
    }
    all.set(key, entry);
  }
  for (const { game, seats, a, b, pairs, cut, stats } of all.values()) {
    const mean = sum(pairs) / pairs.length;
    const error = 1.96 * Math.sqrt(sum(pairs.map(value => (value - mean) ** 2)) / Math.max(1, pairs.length - 1) / pairs.length);
    const time = level => `${level} ${(stats[level].ms / stats[level].moves).toFixed(0)}/${stats[level].max.toFixed(0)} ms${stats[level].invalid ? ` INVALID ${stats[level].invalid}` : ""}`;
    console.log(`${game} ${seats}p ${a} > ${b}: ${(100 * mean).toFixed(1)}% ±${(100 * error).toFixed(1)} (${2 * pairs.length} games${cut ? `, ${cut} cut` : ""}) · ${time(a)} · ${time(b)}`);
  }
}

if (process.argv[2] === "--report") report(process.argv[3]);
else if (process.send) {
  process.on("message", async task => {
    try { process.send(await work(task)); } catch (error) { process.send({ ...task, error: String(error?.stack ?? error) }); }
  });
} else {
  const [, , path, ...only] = process.argv;
  const workers = Number(process.env.BENCH_WORKERS ?? 16), pairs = Number(process.env.BENCH_PAIRS ?? 300), seconds = Number(process.env.BENCH_SECONDS ?? 900), shares = Number(process.env.BENCH_SHARES ?? 4);
  // BENCH_SHARES (4) parts a match, played side by side, the slowest bots first so that no long one is left for the end.
  const slow = ({ a }) => ["expert", "strong"].indexOf(a) < 0 ? 2 : ["expert", "strong"].indexOf(a);
  const queue = matches(only).sort((x, y) => slow(x) - slow(y))
    .flatMap(match => Array.from({ length: shares }, () => ({ ...match, seconds: seconds / shares, count: Math.ceil(pairs / shares) })));
  await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, () => new Promise(resolve => {
    const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ["--no-warnings"] });
    const next = () => { const task = queue.shift(); if (task) child.send(task); else { child.kill(); resolve(); } };
    child.on("message", answer => {
      if (answer.error) console.error(answer.game, answer.a, answer.b, answer.error);
      else appendFileSync(path, `${JSON.stringify(answer)}\n`);
      next();
    });
    next();
  })));
  report(path);
}

// Traversone: Strong's search with the network playing the imagined deals out, against a site bot. An honest bot: it deals the
// cards it has not seen at random, as Strong does (known, sample), and never looks at the other hands.
// node rl/traversone-search.mjs weights.json [pairs] [workers] [worlds] [level]   (check: compares the quick network with the plain one)
import { fork } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { features, scores } from "./traversone-net.mjs";
const cards = new URL("../docs/games/cards/", import.meta.url);
const { games } = await import(new URL("../index.js", cards));
const source = readFileSync(new URL("traversone-bot.js", cards), "utf8").replace(/from "(\.[^"]+)"/g, (_, path) => `from "${new URL(path, cards)}"`);
const file = `${mkdtempSync(`${tmpdir()}/trav-`)}/bot.mjs`;
writeFileSync(file, `${source}\nexport { known, sample, maxn, play as playSlow, copy as copySlow };\n`);
const bot = await import(`file://${file}`);
const game = games.traversone, pick = n => Math.floor(Math.random() * n);
const suit = Array.from({ length: 40 }, (_, c) => Math.floor(c / 10));
const power = Array.from({ length: 40 }, (_, c) => [4, 5, 6, 7, 8, 9, 10, 1, 2, 3].indexOf(c % 10 + 1));
const worth = Array.from({ length: 40 }, (_, c) => [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][c % 10 + 1]);

export function quick(net) {
  const H = net.layers[0].b.length;
  const cols = new Float32Array(342 * H);
  net.layers[0].w.forEach((row, u) => row.forEach((v, i) => { cols[i * H + u] = v; }));
  const flat = net.layers.slice(1).map(({ w, b }) => { const m = new Float32Array(w.length * H); w.forEach((row, u) => m.set(row, u * H)); return { m, b: Float32Array.from(b) }; });
  const hidden = flat.slice(0, -1), last = flat.at(-1), first = Float32Array.from(net.layers[0].b);
  const bufs = [new Float32Array(H), new Float32Array(H)];
  // s.place[c]: 0–3 in that seat's hand, 4–7 taken by that seat, 8 on the table.
  return (s, allowed) => {
    if (allowed.length === 1) return allowed[0];
    let h = bufs[0], other = bufs[1];
    h.set(first);
    const add = (i, v = 1) => { const at = i * H; for (let u = 0; u < H; u++) h[u] += v * cols[at + u]; };
    const me = s.turn;
    for (let c = 0; c < 40; c++) { const p = s.place[c]; if (p === me) add(c); else if (p > 3 && p < 8) add(160 + ((p - 4 - me + 4) & 3) * 40 + c); }
    s.table.forEach((c, i) => add(40 + (3 - s.table.length + i) * 40 + c));
    for (let r = 0; r < 4; r++) {
      const seat = (me + r) & 3;
      if (r) for (let k = 0; k < 4; k++) if (s.voids[seat] & 1 << k) add(320 + (r - 1) * 4 + k);
      if (s.thirds[seat]) add(336 + r, s.thirds[seat] / 32);
    }
    if (s.table.length) { add(332 + suit[s.table[0]]); add(340, s.table.length / 3); }
    add(341, s.sizes[me] / 10);
    for (let u = 0; u < H; u++) if (h[u] < 0) h[u] = 0;
    for (const { m, b } of hidden) {
      for (let r = 0; r < H; r++) { let sum = b[r]; const at = r * H; for (let u = 0; u < H; u++) sum += m[at + u] * h[u]; other[r] = sum < 0 ? 0 : sum; }
      [h, other] = [other, h];
    }
    let best = -1, top = -Infinity;
    for (const c of allowed) { let sum = last.b[c]; const at = c * H; for (let u = 0; u < H; u++) sum += last.m[at + u] * h[u]; if (sum > top) { top = sum; best = c; } }
    return best;
  };
}
const legal = s => {
  const all = [], same = [];
  for (let c = 0; c < 40; c++) if (s.place[c] === s.turn) { all.push(c); if (s.table.length && suit[c] === suit[s.table[0]]) same.push(c); }
  return same.length ? same : all;
};
const copy = s => ({ ...s, place: s.place.slice(), table: [...s.table], thirds: [...s.thirds], voids: [...s.voids], sizes: [...s.sizes] });
function play(s, c) {
  s.place[c] = 8; s.sizes[s.turn]--; s.left--; s.table.push(c); s.turn = (s.turn + 1) & 3;
  if (s.table.length < 4) return;
  const lead = suit[s.table[0]];   // the turn is back to the leader
  let best = 0;
  s.table.forEach((card, i) => { if (suit[card] !== lead) s.voids[(s.turn + i) & 3] |= 1 << lead; else if (power[card] > power[s.table[best]]) best = i; });
  const winner = (s.turn + best) & 3;
  for (const card of s.table) { s.place[card] = 4 + winner; s.thirds[winner] += worth[card]; }
  s.table = []; s.turn = s.last = winner;
}
// How much less than the others' average a seat took, as in training, with its thirds to break ties.
function value(s, seat) {
  const full = s.thirds[s.last] === 32;
  const points = s.thirds.map((t, i) => full ? (i === s.last ? 0 : 11) : Math.floor(t / 3) + (i === s.last ? 1 : 0));
  return (points.reduce((a, b) => a + b) - points[seat]) / 3 - points[seat] - s.thirds[seat] / 30;
}
function fast(view, memory, facts, deal, seat) {
  const s = { place: new Uint8Array(40), table: facts.table.map(([, c]) => c), turn: seat, last: 0, thirds: [...facts.thirds],
    // the site notes a void once the trick is over; what the trick on the table shows is in the table
    voids: [...memory.voids], sizes: [...facts.sizes], left: facts.sizes.reduce((a, b) => a + b) };
  deal.hands.forEach((hand, i) => hand.forEach(c => { s.place[c] = i; }));
  memory.won.forEach((took, i) => took.forEach(c => { s.place[c] = 4 + i; }));
  for (const c of s.table) s.place[c] = 8;
  return s;
}
export function searchNet(best, view, memory, seat, moves, worlds) {
  if (moves.length === 1) return moves[0];
  const facts = bot.known(view, memory, seat);
  if (facts.sizes.reduce((a, b) => a + b) <= 12) return bot.searchCard(view, memory, seat, moves, { budget: 1000 });   // exact, as Strong
  const total = new Map(moves.map(c => [c, 0]));
  let left = [...moves];
  for (let round = 0; round < worlds; round++) {
    const deal = bot.sample(facts, seat, Math.random);
    if (!deal) continue;
    const start = fast(view, memory, facts, deal, seat);
    for (const c of left) {
      const s = copy(start);
      play(s, c);
      while (s.left) play(s, best(s, legal(s)));
      total.set(c, total.get(c) + value(s, seat));
    }
    if (round === Math.floor(worlds / 3) && left.length > 3) left = left.sort((a, b) => total.get(b) - total.get(a)).slice(0, 3);
  }
  return left.reduce((a, b) => total.get(b) > total.get(a) ? b : a);
}

const [, main, path, pairs = "100", workers = "8", worlds = "100", level = "strong"] = process.argv;
const run = main === fileURLToPath(import.meta.url);
if (process.send && process.env.TRAV_SEARCH) {
  const setup = JSON.parse(process.env.TRAV_SEARCH), best = quick(JSON.parse(readFileSync(setup.path, "utf8")));
  process.on("message", async index => {
    const start = game.initial({ seats: 4, starter: index % 4 }), out = [], stat = { ms: 0, moves: 0, max: 0 };
    for (const side of [0, 1]) {
      let board = structuredClone(start);
      while (!board.breakdown) {
        const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), memory = game.botMemory(board, seat);
        let card;
        if (seat % 2 === side) {
          const from = performance.now();
          card = searchNet(best, view, memory, seat, moves, setup.worlds);
          const ms = performance.now() - from;
          if (moves.length > 1) { stat.ms += ms; stat.moves++; stat.max = Math.max(stat.max, ms); }
        } else card = await game.botLevels[setup.level]({ game, view, seat, starter: 0, moves, pick, memory });
        board = game.action(board, card, { seat, hostSeat: 0 });
        if (!board) throw new Error("card refused");
      }
      out.push(board.breakdown.reduce((sum, [points], seat) => sum + (seat % 2 === side ? points : -points), 0));
    }
    process.send({ out, stat });
  });
} else if (run && pairs === "check") {
  const net = JSON.parse(readFileSync(path, "utf8")), best = quick(net);
  let same = 0, all = 0;
  for (let d = 0; d < 40; d++) {
    let board = game.initial({ seats: 4, starter: d % 4 });
    while (!board.breakdown) {
      const seat = board.turn, view = game.view(board, seat), moves = game.botMoves(view, seat), memory = game.botMemory(board, seat);
      const s = fast(view, memory, bot.known(view, memory, seat), { hands: board.hands }, seat), out = scores(net, features(view, memory, seat));
      const plain = moves.reduce((a, b) => out[b] > out[a] ? b : a), mine = best(s, legal(s));
      all++; same += plain === mine;
      if (JSON.stringify(legal(s)) !== JSON.stringify([...moves].sort((a, b) => a - b))) throw new Error("legal cards differ");
      board = game.action(board, moves[pick(moves.length)], { seat, hostSeat: 0 });
      play(s, board.last && !board.table.length ? board.last[1 + seat] : board.table.at(-1));
      if (board.turn !== null && s.turn !== board.turn) throw new Error("turn differs");
    }
  }
  console.log(`${same} of ${all} cards as the plain network`);
} else if (run) {
  let next = 0;
  const all = [], stats = [];
  await Promise.all(Array.from({ length: Number(workers) }, () => new Promise((done, fail) => {
    const child = fork(main, [], { execArgv: ["--no-warnings"], env: { ...process.env, TRAV_SEARCH: JSON.stringify({ path, worlds: Number(worlds), level }) } });
    const more = () => { if (next < Number(pairs)) child.send(next++); else { child.disconnect(); done(); } };
    child.on("message", ({ out, stat }) => { all.push(out); stats.push(stat); more(); });
    child.on("exit", code => code && fail(new Error(`worker exit ${code}`)));
    more();
  })));
  const avg = list => list.reduce((a, b) => a + b, 0) / list.length, sum = key => stats.reduce((t, s) => t + s[key], 0);
  const won = all.map(out => avg(out.map(gap => gap < 0 ? 1 : gap ? 0 : .5))), mean = avg(won);
  const error = 1.96 * Math.sqrt(won.reduce((t, x) => t + (x - mean) ** 2, 0) / (won.length - 1) / won.length);
  console.log(`net+search ${worlds} > ${level}: ${(100 * mean).toFixed(1)}% ±${(100 * error).toFixed(1)} (${2 * all.length} deals), points a seat ${(avg(all.flat()) / 2).toFixed(2)}, ${(sum("ms") / sum("moves")).toFixed(0)} ms a move, slowest ${Math.max(...stats.map(s => s.max)).toFixed(0)}`);
}

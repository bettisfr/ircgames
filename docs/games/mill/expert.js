// The expert at Nine Men's Morris: the search of the strong bot on masks of 24 bits, so
// that it looks much further ahead, with the exact endgame tables (tables.js) once few
// men are left. No learning: everything is worked out or searched.
import { LOSS, countMen, linesAt, millMasks, neighborMasks, tableIndex, tableSize } from "./tables.js";
import { colors, drawLimit, points } from "./rules.js";

const FULL = 0xffffff;
const WIN = 100000; // a won game, less the plies to it
const KNOWN = 50000; // a won ending from the tables, less the plies to its next capture
const bit = mask => 31 - Math.clz32(mask & -mask);
const inMill = (men, point) => (men & linesAt[point][0]) === linesAt[point][0] || (men & linesAt[point][1]) === linesAt[point][1];

// What the search counts where it stops, while men are placed and after: a man more, a
// mill, two in a row that can close next, two in a row, a free point beside a man, a man
// that cannot move, and a closable row for the side to move. Tuned by self-play.
export const weights = {
  placing: { man: 100, mill: 0, ready: 4, two: 8, free: 9, stuck: 6, turn: 20 },
  moving: { man: 100, mill: 12, ready: 25, two: 2, free: 4, stuck: 20, turn: 40 },
};

const tableBits = 20, slots = 1 << tableBits;
const keyA = new Int32Array(slots), keyB = new Int32Array(slots), info = new Int32Array(slots), held = new Int32Array(slots);
const EXACT = 1, LOWER = 2, UPPER = 3;
const lists = Array.from({ length: 64 }, () => new Int32Array(1024));
const ranks = Array.from({ length: 64 }, () => new Int32Array(1024));
const timeout = Symbol();

// A move is from | to << 5 | capture << 10, with 31 for no point.
const pack = ([from, to, capture = 31]) => (from < 0 ? 31 : from) | to << 5 | capture << 10;

export function createEngine(tables = {}, tuned = weights) {
  const killers = new Int32Array(64), history = new Int32Array(1 << 10);
  let deadline = 0, nodes = 0;

  function generate(me, other, reserve, list) {
    const free = FULL & ~(me | other);
    let targets = 0, size = 0;
    const add = (from, to, rest) => {
      if (!inMill(rest, to)) { list[size++] = from | to << 5 | 31 << 10; return; }
      if (!targets) {
        for (let left = other; left; left &= left - 1) if (!inMill(other, bit(left))) targets |= left & -left;
        targets ||= other;
        if (!targets) targets = -1;
      }
      if (targets === -1) list[size++] = from | to << 5 | 31 << 10;
      else for (let left = targets; left; left &= left - 1) list[size++] = from | to << 5 | bit(left) << 10;
    };
    if (reserve) for (let left = free; left; left &= left - 1) add(31, bit(left), me);
    else {
      const flying = countMen(me) === 3;
      for (let men = me; men; men &= men - 1) {
        const from = bit(men), rest = me & ~(1 << from);
        for (let left = flying ? free : free & neighborMasks[from]; left; left &= left - 1) add(from, bit(left), rest);
      }
    }
    return size;
  }

  function side(me, other, flying, w) {
    const free = FULL & ~(me | other);
    let value = 0, ready = 0;
    for (const line of millMasks) {
      if (other & line) continue;
      const mine = me & line;
      if (mine === line) value += w.mill;
      else if (countMen(mine) === 2) {
        if (flying || neighborMasks[bit(line & ~mine)] & me & ~line) ready++; else value += w.two;
      }
    }
    value += w.ready * ready;
    for (let men = me; men; men &= men - 1) {
      const open = countMen(neighborMasks[bit(men)] & free);
      value += w.free * open;
      if (!open && !flying) value -= w.stuck;
    }
    return ready ? value + 0.5 : value; // the half says that a row can close
  }

  function evaluate(me, other, mine, others) {
    const w = mine + others ? tuned.placing : tuned.moving;
    const men = countMen(me), rivals = countMen(other);
    const own = side(me, other, mine > 0 || men === 3, w), rival = side(other, me, others > 0 || rivals === 3, w);
    const turn = own % 1 ? w.turn : 0;
    return Math.trunc(w.man * (men + mine - rivals - others) + turn + Math.trunc(own) - Math.trunc(rival));
  }

  // The exact end of a position with no reserves, for the side to move, or null.
  function lookUp(me, other, quiet) {
    const men = countMen(me), rivals = countMen(other);
    const table = tables[`${men}${rivals}`];
    if (!table) return null;
    const value = table[tableIndex(me, other, men, rivals)], plies = value % LOSS;
    if (!value || plies + quiet > drawLimit) return 0;
    return value < LOSS ? KNOWN - plies : plies - KNOWN;
  }
  const largest = Math.max(0, ...Object.keys(tables).map(name => Number(name[0]) + Number(name[1])));

  function search(me, other, mine, others, quiet, depth, alpha, beta, ply) {
    if (!(++nodes & 1023) && performance.now() > deadline) throw timeout;
    if (countMen(me) + mine < 3) return ply - WIN;
    if (!(mine + others) && countMen(me | other) <= largest) {
      const known = lookUp(me, other, quiet);
      if (known !== null) return known > 0 ? known - ply : known < 0 ? known + ply : 0;
    }
    const list = lists[ply];
    if (depth <= 0 || ply > 60) {
      if (!mine && countMen(me) > 3) {
        let men = me;
        const free = FULL & ~(me | other);
        while (men && !(neighborMasks[bit(men)] & free)) men &= men - 1;
        if (!men) return ply - WIN;
      }
      return quiet >= drawLimit ? 0 : evaluate(me, other, mine, others);
    }
    const a = me | mine << 24, b = other | others << 24;
    const slot = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b ^ b >>> 15, 0x85ebca6b)) >>> 32 - tableBits;
    let first = -1;
    if (keyA[slot] === a && keyB[slot] === b && info[slot]) {
      first = info[slot] >> 10;
      const kind = info[slot] & 3, value = held[slot];
      // Close to the draw by quiet moves the past counts, and stored scores do not.
      if ((info[slot] >> 2 & 255) >= depth && quiet < drawLimit - 20 && Math.abs(value) < KNOWN - 100
        && (kind === EXACT || (kind === LOWER ? value >= beta : value <= alpha))) return value;
    }
    const size = generate(me, other, mine, list);
    if (!size) return ply - WIN;
    if (quiet >= drawLimit) return 0;
    const order = ranks[ply];
    for (let i = 0; i < size; i++) {
      const move = list[i];
      order[i] = move === first ? 1 << 30 : (move >> 10 < 31 ? 1 << 28 : 0) + (move === killers[ply] ? 1 << 27 : 0) + history[move & 1023];
    }
    const start = alpha;
    let best = -Infinity, chosen = 0;
    for (let i = 0; i < size; i++) {
      let top = i;
      for (let j = i + 1; j < size; j++) if (order[j] > order[top]) top = j;
      const move = list[top];
      list[top] = list[i]; order[top] = order[i];
      const from = move & 31, capture = move >> 10;
      const after = (from === 31 ? me : me & ~(1 << from)) | 1 << (move >> 5 & 31);
      const left = capture === 31 ? other : other & ~(1 << capture);
      const reserve = from === 31 ? mine - 1 : mine, still = from === 31 || capture !== 31 ? 0 : quiet + 1;
      let score;
      if (i === 0) score = -search(left, after, others, reserve, still, depth - 1, -beta, -alpha, ply + 1);
      else {
        const less = i > 5 && depth > 2 && capture === 31 ? 1 : 0;
        score = -search(left, after, others, reserve, still, depth - 1 - less, -alpha - 1, -alpha, ply + 1);
        if (score > alpha && (less || score < beta)) score = -search(left, after, others, reserve, still, depth - 1, -beta, -alpha, ply + 1);
      }
      if (score > best) { best = score; chosen = move; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (capture === 31) { killers[ply] = move; history[move & 1023] += depth * depth; }
        break;
      }
    }
    keyA[slot] = a; keyB[slot] = b; held[slot] = best;
    info[slot] = chosen << 10 | Math.min(255, depth) << 2 | (best <= start ? UPPER : best >= beta ? LOWER : EXACT);
    return best;
  }

  // The best of these moves: { move, score, depth, nodes }.
  function choose(state, moves, { timeMs = 1000, depth: most = 40, pick = () => 0 } = {}) {
    const mask = color => points.reduce((men, point) => state.squares[point] === colors[color] ? men | 1 << point : men, 0);
    const me = mask(state.color), other = mask(1 - state.color);
    const mine = state.reserve[state.color], others = state.reserve[1 - state.color];
    const step = move => {
      const [from, to, capture] = move;
      const after = (from < 0 ? me : me & ~(1 << from)) | 1 << to;
      return [capture === undefined ? other : other & ~(1 << capture), after, others, from < 0 ? mine - 1 : mine,
        from < 0 || capture !== undefined ? 0 : state.quiet + 1];
    };
    deadline = performance.now() + timeMs;
    nodes = 0;
    info.fill(0); history.fill(0); killers.fill(0);
    let candidates = moves.map(move => ({ move, code: pack(move), after: step(move), score: 0 }));
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    // In a table the end is known: win soonest, lose latest; among the draws, the one
    // where most of the replies lose.
    if (!mine && !others && lookUp(me, other, state.quiet) !== null) {
      const exact = ([men, rivals, , , quiet]) => countMen(men) < 3 ? WIN : -lookUp(men, rivals, quiet);
      for (const candidate of candidates) candidate.score = exact(candidate.after);
      const best = Math.max(...candidates.map(({ score }) => score));
      candidates = candidates.filter(({ score }) => score === best);
      if (best === 0) for (const candidate of candidates) {
        const [men, rivals, , , quiet] = candidate.after, size = generate(men, rivals, 0, lists[0]);
        let lost = 0;
        for (let i = 0; i < size; i++) {
          const move = lists[0][i], capture = move >> 10;
          const left = capture === 31 ? rivals : rivals & ~(1 << capture);
          if (countMen(left) >= 3 && lookUp(left, men & ~(1 << (move & 31)) | 1 << (move >> 5 & 31), capture === 31 ? quiet + 1 : 0) > 0) lost++;
        }
        candidate.score = lost / (size || 1);
      }
      candidates.sort((x, y) => y.score - x.score);
      return { move: candidates[0].move, score: best, depth: 0, nodes };
    }
    let result = { move: candidates[0].move, score: 0, depth: 0 };
    for (let depth = 1; depth <= most && candidates.length > 1; depth++) {
      let alpha = -Infinity, found = null;
      try {
        for (const candidate of candidates) {
          const run = low => -search(...candidate.after, depth - 1, -Infinity, -low, 1);
          let score;
          if (found === null) score = run(-Infinity);
          else {
            score = -search(...candidate.after, depth - 1, -alpha - 1, -alpha, 1);
            if (score > alpha) score = run(alpha);
          }
          if (score > alpha) { alpha = score; found = candidate; }
        }
      } catch (error) {
        if (error !== timeout) throw error;
        // A better move found before the time ran out is good: the best so far went first.
        if (found) result = { move: found.move, score: alpha, depth };
        break;
      }
      result = { move: found.move, score: alpha, depth };
      candidates = [found, ...candidates.filter(other => other !== found)];
      if (Math.abs(alpha) > WIN - 100) break;
    }
    return { ...result, nodes };
  }
  return { choose, evaluate, lookUp };
}

// The tables load the first time the bot plays: one gzipped file, one after the other.
// Without them it still plays, by search alone.
export const tableNames = ["33", "34", "43", "44", "35", "53"];
let loading = null;
export function loadTables() {
  loading ??= (async () => {
    const url = new URL("./endings.bin", import.meta.url);
    const packed = url.protocol === "file:" ? await (await import("node:fs/promises")).readFile(url) : await fetch(url).then(response => {
      if (!response.ok) throw new Error(`endings.bin: ${response.status}`);
      return response.arrayBuffer();
    });
    const bytes = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    const tables = {};
    let at = 0;
    for (const name of tableNames) {
      const size = tableSize(Number(name[0]), Number(name[1]));
      tables[name] = bytes.subarray(at, at += size);
    }
    if (at !== bytes.length) throw new Error("endings.bin does not match tables.js");
    return tables;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

let engine = null, bare = null;
export async function expertPolicy({ view, moves, pick }) {
  try {
    engine ??= createEngine(await loadTables());
  } catch {
    bare ??= createEngine();
  }
  return (engine ?? bare).choose(view, moves, { timeMs: 800, pick }).move;
}

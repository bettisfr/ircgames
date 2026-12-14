// Othello bots stronger than the random one: a negamax search with alpha-beta pruning,
// a table of positions already searched (Zobrist hashing) and iterative deepening for
// as long as the time allows. In the middle game a position is judged as players do:
// corners, the squares next to an empty corner (bad), mobility (the moves each side
// has), and the discs on the edges; never the plain count of discs, which misleads
// until the end. Near the end the search reaches the last move and plays perfectly.
import { black, legalMoves, size } from "./rules.js";
import { withSlips } from "../bot-kit.js";

const cells = size * size;
const win = 1_000_000;
const directions = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

// For each cell, the rays of cells in each direction, nearest first.
const rays = Array.from({ length: cells }, (_, cell) => directions.map(([dx, dy]) => {
  const ray = [];
  for (let x = cell % size + dx, y = Math.floor(cell / size) + dy; x >= 0 && x < size && y >= 0 && y < size; x += dx, y += dy) {
    ray.push(y * size + x);
  }
  return ray;
}).filter(ray => ray.length > 1));

// What each square is worth while the game is open: corners most; the squares next to
// a corner least, since they give it away (see cornerNeighbours); edges a little.
const weights = [
  100, -20, 10, 5, 5, 10, -20, 100,
  -20, -40, -2, -2, -2, -2, -40, -20,
  10, -2, 1, 1, 1, 1, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 1, 1, 1, 1, -2, 10,
  -20, -40, -2, -2, -2, -2, -40, -20,
  100, -20, 10, 5, 5, 10, -20, 100,
];
// Once a corner is taken, the squares next to it are no longer a danger.
const cornerNeighbours = { 0: [1, 8, 9], 7: [6, 15, 14], 56: [48, 57, 49], 63: [55, 62, 54] };
// Moves are tried best square first, which makes alpha-beta cut much more.
const byWeight = [...Array(cells).keys()].sort((a, b) => weights[b] - weights[a]);

const keys = Array.from({ length: cells * 2 + 1 }, () => [(Math.random() * 2 ** 32) >>> 0, (Math.random() * 2 ** 32) >>> 0]);

class Position {
  // grid: 1 black, -1 white, 0 empty.
  constructor(state) {
    this.grid = Int8Array.from(state.slice(1), mark => mark === "." ? 0 : mark === black ? 1 : -1);
    this.empties = this.grid.reduce((sum, value) => sum + (value ? 0 : 1), 0);
    this.hash = 0;
    this.check = 0;
    this.grid.forEach((value, cell) => { if (value) this.toggle(cell, value); });
  }
  toggle(cell, value) {
    const [hash, check] = keys[cell * 2 + (value > 0 ? 0 : 1)];
    this.hash ^= hash;
    this.check ^= check;
  }
  // The discs a move at cell would turn, or an empty list.
  flips(cell, value) {
    if (this.grid[cell]) return [];
    const turned = [];
    for (const ray of rays[cell]) {
      let step = 0;
      while (step < ray.length && this.grid[ray[step]] === -value) step++;
      if (step && step < ray.length && this.grid[ray[step]] === value) {
        for (let back = 0; back < step; back++) turned.push(ray[back]);
      }
    }
    return turned;
  }
  canMove(cell, value) {
    if (this.grid[cell]) return false;
    for (const ray of rays[cell]) {
      let step = 0;
      while (step < ray.length && this.grid[ray[step]] === -value) step++;
      if (step && step < ray.length && this.grid[ray[step]] === value) return true;
    }
    return false;
  }
  moves(value) {
    return byWeight.filter(cell => this.canMove(cell, value));
  }
  mobility(value) {
    let count = 0;
    for (let cell = 0; cell < cells; cell++) if (this.canMove(cell, value)) count++;
    return count;
  }
  play(cell, value, turned) {
    this.grid[cell] = value;
    this.toggle(cell, value);
    for (const other of turned) {
      this.toggle(other, -value);
      this.grid[other] = value;
      this.toggle(other, value);
    }
    this.empties--;
  }
  undo(cell, value, turned) {
    this.grid[cell] = 0;
    this.toggle(cell, value);
    for (const other of turned) {
      this.toggle(other, value);
      this.grid[other] = -value;
      this.toggle(other, -value);
    }
    this.empties++;
  }
  discDifference(value) {
    let sum = 0;
    for (let cell = 0; cell < cells; cell++) sum += this.grid[cell];
    return sum * value;
  }
  // The position for value: squares, mobility, and at the very end the discs.
  evaluate(value) {
    let squares = 0;
    for (let cell = 0; cell < cells; cell++) if (this.grid[cell]) squares += weights[cell] * this.grid[cell];
    for (const [corner, neighbours] of Object.entries(cornerNeighbours)) {
      if (!this.grid[corner]) continue;
      // A taken corner: its neighbours count as plain edge squares.
      for (const cell of neighbours) if (this.grid[cell]) squares += (5 - weights[cell]) * this.grid[cell];
    }
    const own = this.mobility(value);
    const theirs = this.mobility(-value);
    const mobility = own + theirs ? Math.round(100 * (own - theirs) / (own + theirs + 2)) : 0;
    return squares * value + mobility;
  }
}

class Timeout extends Error {}

function searcher(position, deadline) {
  const table = new Map();
  let nodes = 0;
  // The final result for value: the disc difference, any win above any judgement.
  const final = value => {
    const difference = position.discDifference(value);
    return difference > 0 ? win + difference : difference < 0 ? -win + difference : 0;
  };
  function negamax(depth, alpha, beta, value, passed) {
    if ((++nodes & 1023) === 0 && performance.now() > deadline) throw new Timeout();
    if (!position.empties) return final(value);
    // The side to move is part of the position.
    const [sideHash, sideCheck] = value > 0 ? [0, 0] : keys[cells * 2];
    const hash = position.hash ^ sideHash;
    const check = position.check ^ sideCheck;
    const entry = table.get(hash);
    let best = null;
    if (entry && entry.check === check) {
      if (entry.depth >= depth) {
        if (entry.flag === 0) return entry.value;
        if (entry.flag < 0 && entry.value <= alpha) return entry.value;
        if (entry.flag > 0 && entry.value >= beta) return entry.value;
      }
      best = entry.best;
    }
    const moves = position.moves(value);
    if (!moves.length) {
      // No move: a pass, or the end if neither side can move.
      if (passed) return final(value);
      return -negamax(depth, -beta, -alpha, -value, true);
    }
    if (depth === 0) return position.evaluate(value);
    if (best !== null && moves.includes(best)) moves.splice(moves.indexOf(best), 1), moves.unshift(best);
    const start = alpha;
    let bestValue = -Infinity;
    let bestMove = null;
    for (const cell of moves) {
      const turned = position.flips(cell, value);
      position.play(cell, value, turned);
      const score = -negamax(depth - 1, -beta, -alpha, -value, false);
      position.undo(cell, value, turned);
      if (score > bestValue) {
        bestValue = score;
        bestMove = cell;
      }
      alpha = Math.max(alpha, score);
      if (alpha >= beta) break;
    }
    table.set(hash, {
      check, depth, value: bestValue, best: bestMove,
      flag: bestValue <= start ? -1 : bestValue >= beta ? 1 : 0,
    });
    return bestValue;
  }
  // The value of each root move. Moves worse than the best by more than slack need
  // only be known to be so, which a narrow window finds much faster.
  return function rootScores(moves, value, depth, slack) {
    const scored = [];
    let best = -Infinity;
    for (const cell of moves) {
      const turned = position.flips(cell, value);
      position.play(cell, value, turned);
      // A timeout leaves the discs of the search on the board: the position is then
      // dropped, never searched again.
      const score = -negamax(depth - 1, -Infinity, -(best - slack - 1), -value, false);
      position.undo(cell, value, turned);
      scored.push([cell, score]);
      best = Math.max(best, score);
    }
    return scored;
  };
}

function choose(scored, slack, pick) {
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - slack).map(([cell]) => cell);
  return choices[pick(choices.length)];
}

function decide({ view, moves, pick }, { depth, timeMs, slack }) {
  if (moves.length < 2) return moves[0];
  const value = view[0] === black ? 1 : -1;
  const position = new Position(view);
  const legal = new Set(legalMoves(view));
  let ordered = position.moves(value).filter(cell => moves.includes(cell) && legal.has(cell));
  const rootScores = searcher(position, performance.now() + timeMs);
  let scored = rootScores(ordered, value, 1, slack);
  // Deeper while time lasts, the best moves of the last pass tried first; a pass cut
  // short is thrown away. Once the search reaches the end, deeper says nothing new.
  for (let level = 2; level <= depth && level <= position.empties + 1; level++) {
    ordered = [...scored].sort((a, b) => b[1] - a[1]).map(([cell]) => cell);
    try {
      scored = rootScores(ordered, value, level, slack);
    } catch (error) {
      if (error instanceof Timeout) break;
      throw error;
    }
  }
  return choose(scored, slack, pick);
}

// Easy judges only the move itself, plays a little loosely, and one move in five anywhere.
export const easyPolicy = withSlips(args => decide(args, { depth: 1, timeMs: 200, slack: 15 }), 5);
// Medium looks two moves ahead and plays loosely among the good moves.
export const mediumPolicy = args => decide(args, { depth: 2, timeMs: 400, slack: 25 });
// Strong searches as deep as 900 ms allow, which near the end means to the last move.
export const strongPolicy = args => decide(args, { depth: cells, timeMs: 900, slack: 0 });

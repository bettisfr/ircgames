// Connect Four bots stronger than the random one: a negamax search with alpha-beta
// pruning, the centre columns first, a table of positions already searched (keyed by
// Zobrist hashing) and, at the depth limit, a count of the lines each side may still
// make. "medium" looks three moves ahead; "strong" deepens for as long as its time
// allows, which on a phone or a PC reaches far enough to see every trap of the middle
// game and, near the end, to play it out perfectly.
import { columns, rows, turn } from "./rules.js";
import { withSlips } from "../bot-kit.js";

const cells = rows * columns;
const order = [3, 2, 4, 1, 5, 0, 6];
const win = 1_000_000;
const centreWeight = [0, 1, 2, 3, 2, 1, 0];

// Every line of four, and for each cell the lines through it.
const lines = [];
for (let row = 0; row < rows; row++) {
  for (let column = 0; column < columns; column++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const endRow = row + 3 * dr;
      const endColumn = column + 3 * dc;
      if (endRow >= rows || endColumn < 0 || endColumn >= columns) continue;
      lines.push(Array.from({ length: 4 }, (_, step) => (row + step * dr) * columns + column + step * dc));
    }
  }
}
const linesThrough = Array.from({ length: cells }, (_, cell) => lines.filter(line => line.includes(cell)));

// Zobrist keys: two 32-bit numbers per cell and colour, one to find, one to check.
const keys = Array.from({ length: cells * 2 }, () => [(Math.random() * 2 ** 32) >>> 0, (Math.random() * 2 ** 32) >>> 0]);

class Position {
  constructor(board, mover) {
    // 1 for the player to move at the root, -1 for the other one.
    const own = "RY"[mover];
    this.grid = Int8Array.from(board, mark => mark === "." ? 0 : mark === own ? 1 : -1);
    this.heights = Array.from({ length: columns }, (_, column) => {
      let count = 0;
      for (let row = rows - 1; row >= 0 && this.grid[row * columns + column]; row--) count++;
      return count;
    });
    this.hash = 0;
    this.check = 0;
    this.grid.forEach((value, cell) => { if (value) this.toggle(cell, value); });
    this.moves = this.grid.reduce((sum, value) => sum + (value ? 1 : 0), 0);
  }
  toggle(cell, value) {
    const [hash, check] = keys[cell * 2 + (value > 0 ? 0 : 1)];
    this.hash ^= hash;
    this.check ^= check;
  }
  canPlay(column) {
    return this.heights[column] < rows;
  }
  cellOf(column) {
    return (rows - 1 - this.heights[column]) * columns + column;
  }
  play(column, value) {
    const cell = this.cellOf(column);
    this.grid[cell] = value;
    this.heights[column]++;
    this.moves++;
    this.toggle(cell, value);
    return cell;
  }
  undo(column, value) {
    this.heights[column]--;
    this.moves--;
    const cell = this.cellOf(column);
    this.grid[cell] = 0;
    this.toggle(cell, value);
  }
  wins(cell, value) {
    return linesThrough[cell].some(line => line.every(other => this.grid[other] === value));
  }
  // Whether a disc of this colour in the column would make four.
  winningMove(column, value) {
    if (!this.canPlay(column)) return false;
    const cell = this.cellOf(column);
    this.grid[cell] = value;
    const wins = this.wins(cell, value);
    this.grid[cell] = 0;
    return wins;
  }
  // The board as seen by value: lines still open to one side only, the fuller the
  // better, and discs in the centre, which takes part in the most lines.
  evaluate(value) {
    let score = 0;
    for (const line of lines) {
      let mine = 0;
      let theirs = 0;
      for (const cell of line) {
        if (this.grid[cell] === value) mine++;
        else if (this.grid[cell] === -value) theirs++;
      }
      if (mine && !theirs) score += mine === 3 ? 40 : mine === 2 ? 6 : 1;
      else if (theirs && !mine) score -= theirs === 3 ? 40 : theirs === 2 ? 6 : 1;
    }
    for (let cell = 0; cell < cells; cell++) score += this.grid[cell] * value * centreWeight[cell % columns];
    return score;
  }
}

class Timeout extends Error {}

function search(position, deadline) {
  const table = new Map();
  let nodes = 0;
  // The value of the position for value, the side to move, looking depth moves ahead.
  function negamax(depth, alpha, beta, value, ply) {
    if ((++nodes & 1023) === 0 && performance.now() > deadline) throw new Timeout();
    if (position.moves === cells) return 0;
    // A move that wins at once is always played: the sooner the better.
    for (const column of order) if (position.winningMove(column, value)) return win - ply;
    if (depth === 0) return position.evaluate(value);
    // Facing two threats there is no saving the game.
    const threats = order.filter(column => position.winningMove(column, -value));
    if (threats.length > 1) return -(win - ply - 1);
    const entry = table.get(position.hash);
    let best = null;
    if (entry && entry.check === position.check) {
      if (entry.depth >= depth) {
        if (entry.flag === 0) return entry.value;
        if (entry.flag < 0 && entry.value <= alpha) return entry.value;
        if (entry.flag > 0 && entry.value >= beta) return entry.value;
      }
      best = entry.best;
    }
    // A single threat must be blocked; otherwise the best move found before goes first.
    const candidates = threats.length ? threats : best !== null ? [best, ...order.filter(column => column !== best)] : order;
    const start = alpha;
    let bestValue = -Infinity;
    let bestColumn = null;
    for (const column of candidates) {
      if (!position.canPlay(column)) continue;
      position.play(column, value);
      // A move that lets the other side win at once on top of it is bad, but searched.
      const score = -negamax(depth - 1, -beta, -alpha, -value, ply + 1);
      position.undo(column, value);
      if (score > bestValue) {
        bestValue = score;
        bestColumn = column;
      }
      alpha = Math.max(alpha, score);
      if (alpha >= beta) break;
    }
    table.set(position.hash, {
      check: position.check, depth, value: bestValue, best: bestColumn,
      flag: bestValue <= start ? -1 : bestValue >= beta ? 1 : 0,
    });
    return bestValue;
  }
  // The value of each root move, each with a full window so that equal moves tie.
  return function rootScores(moves, depth) {
    return moves.map(column => {
      position.play(column, 1);
      const score = position.wins(position.cellOf(column) + columns, 1) ? win
        : -negamax(depth - 1, -Infinity, Infinity, -1, 1);
      position.undo(column, 1);
      return [column, score];
    });
  };
}

// Picks among the moves whose value is within slack of the best, at random.
function choose(scored, slack, pick) {
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - slack).map(([column]) => column);
  return choices[pick(choices.length)];
}

function decide({ view, seat, starter, moves, pick }, { depth, timeMs, slack }) {
  const mover = turn(view, starter);
  if (mover !== seat) return moves[0];
  const position = new Position(view, mover === starter ? 0 : 1);
  const deadline = performance.now() + timeMs;
  const rootScores = search(position, deadline);
  let scored = rootScores(moves, 1);
  // A forced win found, or every move decided: deeper would say the same.
  const settled = () => scored.some(([, score]) => score > win / 2)
    || scored.every(([, score]) => Math.abs(score) > win / 2);
  // Deeper and deeper while time lasts. A search cut short is thrown away (with the
  // discs it had played: the position is not used again).
  for (let level = 2; level <= depth && level <= cells - position.moves && !settled(); level++) {
    try {
      scored = rootScores(moves, level);
    } catch (error) {
      if (error instanceof Timeout) break;
      throw error;
    }
  }
  return choose(scored, slack, pick);
}

// Easy sees its own wins and the other side's next move, plays loosely, and one move
// in four anywhere at all.
export const easyPolicy = withSlips(args => decide(args, { depth: 2, timeMs: 200, slack: 40 }), 4);
// Medium sees three moves ahead and its threats, and plays loosely among good moves.
export const mediumPolicy = args => decide(args, { depth: 3, timeMs: 400, slack: 12 });
// Strong searches as deep as 700 ms allow, and keeps to the best moves.
export const strongPolicy = args => decide(args, { depth: cells, timeMs: 700, slack: 0 });

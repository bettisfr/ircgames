// Italian checkers bots stronger than the random one: a negamax search with
// alpha-beta pruning over the moves the rules allow (compulsory capture and its
// priorities included), a table of positions already searched, and iterative
// deepening for as long as the time allows. A search never stops in the middle of a
// capture sequence: while captures are compulsory it goes on, so it never misjudges
// a position where pieces are about to fall. A position is judged by material (a king
// worth well over a man, since men cannot take kings), men advancing to be crowned,
// the back row kept against the other side's crowning, and the centre.
import { checkersMoves, position } from "./rules.js";
import { withSlips } from "../bot-kit.js";

const win = 1_000_000;
const manValue = 100;
const kingValue = 170;
const extraCaptures = 10;

// Squares 1-32 numbered from black's side: white men go up to row 0, black to row 7.
const rowOf = Array.from({ length: 33 }, (_, square) => square ? position(square)[0] : 0);
const columnOf = Array.from({ length: 33 }, (_, square) => square ? position(square)[1] : 0);
const centre = Array.from({ length: 33 }, (_, square) =>
  square && rowOf[square] >= 2 && rowOf[square] <= 5 && columnOf[square] >= 2 && columnOf[square] <= 5 ? 4 : 0);

// The board after a move, as the rules play it (without draw offers and counts).
function apply(squares, move) {
  const board = [...squares];
  const [from] = move.path;
  const to = move.path.at(-1);
  const piece = board[from - 1];
  board[from - 1] = ".";
  for (const square of move.taken) board[square - 1] = ".";
  const crowned = (piece === "w" && rowOf[to] === 0) || (piece === "b" && rowOf[to] === 7);
  board[to - 1] = crowned ? piece.toUpperCase() : piece;
  return board.join("");
}

// The position for colour (0 white, 1 black).
function evaluate(squares, colour) {
  let score = 0;
  let whiteMen = 0;
  let blackMen = 0;
  for (let square = 1; square <= 32; square++) {
    const piece = squares[square - 1];
    if (piece === ".") continue;
    const sign = piece === "w" || piece === "W" ? 1 : -1;
    let value;
    if (piece === "W" || piece === "B") value = kingValue + centre[square];
    else {
      const advanced = piece === "w" ? 7 - rowOf[square] : rowOf[square];
      value = manValue + advanced * advanced + centre[square];
      if (piece === "w") whiteMen++;
      else blackMen++;
    }
    score += sign * value;
  }
  // Men on the back row stop the other side's men from being crowned.
  for (let square = 29; square <= 32; square++) if (squares[square - 1] === "w" && blackMen) score += 10;
  for (let square = 1; square <= 4; square++) if (squares[square - 1] === "b" && whiteMen) score -= 10;
  return colour === 0 ? score : -score;
}

class Timeout extends Error {}

function searcher(deadline) {
  const table = new Map();
  let nodes = 0;
  function negamax(squares, colour, depth, alpha, beta, ply, extra) {
    if ((++nodes & 511) === 0 && performance.now() > deadline) throw new Timeout();
    const moves = checkersMoves(squares, colour);
    // No move: the side to move has lost.
    if (!moves.length) return -(win - ply);
    const capturing = moves[0].taken.length > 0;
    // At the depth limit, go on only while a capture is compulsory.
    if (depth <= 0 && (!capturing || extra >= extraCaptures)) return evaluate(squares, colour);
    const key = `${colour}${squares}`;
    const entry = table.get(key);
    let best = null;
    if (entry) {
      if (entry.depth >= depth) {
        if (entry.flag === 0) return entry.value;
        if (entry.flag < 0 && entry.value <= alpha) return entry.value;
        if (entry.flag > 0 && entry.value >= beta) return entry.value;
      }
      best = entry.best;
    }
    if (best !== null) {
      const index = moves.findIndex(move => move.path.join() === best);
      if (index > 0) moves.unshift(...moves.splice(index, 1));
    }
    const start = alpha;
    let bestValue = -Infinity;
    let bestMove = null;
    for (const move of moves) {
      const score = -negamax(apply(squares, move), 1 - colour, depth - 1, -beta, -alpha, ply + 1,
        depth <= 0 ? extra + 1 : extra);
      if (score > bestValue) {
        bestValue = score;
        bestMove = move.path.join();
      }
      alpha = Math.max(alpha, score);
      if (alpha >= beta) break;
    }
    if (depth > 0) {
      table.set(key, { depth, value: bestValue, best: bestMove, flag: bestValue <= start ? -1 : bestValue >= beta ? 1 : 0 });
    }
    return bestValue;
  }
  // The value of each root move; those worse than the best by more than slack need
  // only be known to be so.
  return function rootScores(squares, colour, moves, depth, slack) {
    let best = -Infinity;
    return moves.map(move => {
      const score = -negamax(apply(squares, move), 1 - colour, depth - 1, -Infinity, -(best - slack - 1), 1, 0);
      best = Math.max(best, score);
      return [move, score];
    });
  };
}

function decide({ view, moves, pick }, { depth, timeMs, slack }) {
  if (moves.length < 2) return moves[0];
  const { squares, color } = view;
  const candidates = checkersMoves(squares, color)
    .filter(move => moves.some(path => path.length === move.path.length && path.every((square, index) => square === move.path[index])));
  const rootScores = searcher(performance.now() + timeMs);
  let scored = rootScores(squares, color, candidates, 1, slack);
  for (let level = 2; level <= depth; level++) {
    const ordered = [...scored].sort((a, b) => b[1] - a[1]).map(([move]) => move);
    try {
      scored = rootScores(squares, color, ordered, level, slack);
    } catch (error) {
      if (error instanceof Timeout) break;
      throw error;
    }
    // A forced win is found: deeper says nothing new.
    if (scored.some(([, score]) => score > win / 2)) break;
  }
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - slack).map(([move]) => move.path);
  return choices[pick(choices.length)];
}

// Easy looks one move and the reply ahead, loosely, and one move in four anywhere.
export const easyPolicy = withSlips(args => decide(args, { depth: 2, timeMs: 200, slack: 30 }), 4);
// Medium looks four moves ahead and plays loosely among the good moves.
export const mediumPolicy = args => decide(args, { depth: 4, timeMs: 400, slack: 12 });
// Strong searches as deep as 900 ms allow.
export const strongPolicy = args => decide(args, { depth: 40, timeMs: 900, slack: 0 });

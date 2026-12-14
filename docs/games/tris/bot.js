// The unbeatable tic-tac-toe bot: a full minimax search (the whole game fits in a few
// thousand positions, remembered as they are met). Among equally good moves it picks
// at random, so it never plays the same game twice, and it prefers a quicker win and
// a later loss.
import { lines, result, turn } from "./rules.js";

const values = new Map();

// The value of the board for the player to move: +1 a win, -1 a loss, 0 a draw, the
// nearer a win the closer to 1.
function value(board, starter) {
  const key = `${starter}${board}`;
  if (values.has(key)) return values.get(key);
  const outcome = result(board);
  const mover = turn(board, starter);
  let best;
  if (outcome === "draw") best = 0;
  else if (outcome !== null) best = -1; // The last move won: the player to move lost.
  else {
    best = -Infinity;
    for (const cell of free(board)) best = Math.max(best, -value(play(board, cell, mover, starter), starter) * .9);
  }
  values.set(key, best);
  return best;
}

const free = board => [...board].flatMap((mark, cell) => mark === "." ? [cell] : []);
const play = (board, cell, seat, starter) =>
  board.slice(0, cell) + (seat === starter ? "X" : "O") + board.slice(cell + 1);

// Easy: it wins when it can and blocks two in a row two times in three; otherwise it
// plays anywhere.
export function easyPolicy({ view, seat, starter, moves, pick }) {
  const own = seat === starter ? "X" : "O";
  const theirs = own === "X" ? "O" : "X";
  const completing = mark => moves.find(cell => lines.some(line => line.includes(cell)
    && line.every(other => other === cell || view[other] === mark)));
  const winning = completing(own);
  if (winning !== undefined) return winning;
  const blocking = completing(theirs);
  if (blocking !== undefined && pick(3) > 0) return blocking;
  return moves[pick(moves.length)];
}

export function perfectPolicy({ view, seat, starter, moves, pick }) {
  const scored = moves.map(cell => [cell, -value(play(view, cell, seat, starter), starter)]);
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score > best - 1e-9).map(([cell]) => cell);
  return choices[pick(choices.length)];
}

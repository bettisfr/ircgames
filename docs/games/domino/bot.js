// Domino bots:
// - easy: sheds its heaviest tiles, with one random slip in three.
// - medium: races to empty its hand: it leaves ends the other player probably cannot
//   match (so it has to draw) and that its own next tiles can.
// - strong: Monte Carlo over sampled opponent hands and stock, playing each deal out as
//   medium does, within a 250 ms budget. It remembers the values the other player had
//   to draw or pass on, and deals it none of them.
import { withSlips } from "../bot-kit.js";
import { action, ends, movesFor } from "./rules.js";

const canonical = tile => {
  const [a, b] = ends(tile);
  return a <= b ? tile : 7 * b + a;
};
const allTiles = Array.from({ length: 49 }, (_, tile) => tile).filter(tile => canonical(tile) === tile);
const unseenTiles = (hand, chain) => {
  const seen = new Set([...hand, ...chain.map(canonical)]);
  return allTiles.filter(tile => !seen.has(tile));
};

function resultingEnds(chain, [tile, side]) {
  const [a, b] = ends(tile);
  if (!chain.length) return [a, b];
  const left = ends(chain[0])[0];
  const right = chain.at(-1) % 7;
  if (side === "left") return [b === left ? a : b, right];
  return [left, a === right ? b : a];
}

function heavyMove(hand, chain, unseen, moves, pick) {
  if (moves.length === 1) return moves[0];
  let best = -Infinity;
  let choices = [];
  for (const move of moves) {
    const [tile, side] = move;
    const [a, b] = ends(tile);
    const rest = hand.filter(other => other !== tile);
    let score;
    if (!rest.length) {
      score = 1000;
    } else {
      const [newLeft, newRight] = resultingEnds(chain, move);
      const leftSupport = rest.filter(other => ends(other).includes(newLeft)).length;
      const rightSupport = newRight === newLeft ? leftSupport : rest.filter(other => ends(other).includes(newRight)).length;
      const exposed = !chain.length ? null : side === "left" ? newLeft : newRight;
      const deadEnd = exposed !== null && !unseen.some(other => ends(other).includes(exposed)) ? 3 : 0;
      const doubleBonus = a === b ? 1.5 : 0;
      score = a + b + (leftSupport > 0 ? 2 : 0) + (rightSupport > 0 ? 1.5 : 0)
        + 0.5 * (leftSupport + rightSupport) + doubleBonus + deadEnd;
    }
    if (score > best + 1e-9) {
      best = score;
      choices = [move];
    } else if (score >= best - 1e-9) {
      choices.push(move);
    }
  }
  return choices[pick(choices.length)];
}

// Medium's move. What each thing is worth was tuned over thousands of deals against
// itself: a round goes to the hand emptied first, so the pips hardly count.
function raceMove(hand, chain, unseen, theirs, moves, pick) {
  if (moves.length === 1 || hand.length === 1) return moves[0];
  let best = -Infinity;
  let choices = [];
  for (const move of moves) {
    const [a, b] = ends(move[0]);
    const [left, right] = resultingEnds(chain, move);
    const fits = tile => {
      const [x, y] = ends(tile);
      return x === left || y === left || x === right || y === right;
    };
    // The chance that none of their tiles fits.
    const others = unseen.filter(tile => !fits(tile)).length;
    let stuck = 1;
    for (let drawn = 0; drawn < theirs; drawn++) stuck *= Math.max(0, others - drawn) / (unseen.length - drawn);
    const next = hand.filter(tile => tile !== move[0] && fits(tile)).length;
    const score = 1.6 * stuck + (next ? 1.2 : 0) + 0.08 * Math.min(next, 4) + (a === b ? 0.3 : 0) + 0.003 * (a + b);
    if (score > best + 1e-9) {
      best = score;
      choices = [move];
    } else if (score >= best - 1e-9) {
      choices.push(move);
    }
  }
  return choices[pick(choices.length)];
}

export const mediumPolicy = ({ view, seat, moves, pick }) =>
  raceMove(view.hand, view.chain, unseenTiles(view.hand, view.chain), view.sizes[1 - seat], moves, pick);

export const easyPolicy = withSlips(({ view, moves, pick }) =>
  heavyMove(view.hand, view.chain, unseenTiles(view.hand, view.chain), moves, pick), 3);

function rollout(board, seat, random) {
  const pick = n => Math.floor(random() * n);
  while (board.points === null) {
    const mover = board.turn;
    const hand = board.hands[mover];
    const view = { hand, chain: board.chain, stock: board.stock.length, points: board.points };
    const moves = movesFor(view);
    const move = moves.length === 1 ? moves[0]
      : raceMove(hand, board.chain, unseenTiles(hand, board.chain), board.hands[1 - mover].length, moves, pick);
    board = action(board, mover, move);
  }
  if (!board.hands[seat].length) return 1 + board.points[1 - seat] * 0.01;
  if (!board.hands[1 - seat].length) return -1 - board.points[seat] * 0.01;
  const diff = board.points[1 - seat] - board.points[seat];
  return Math.sign(diff) + diff * 0.01;
}

export function searchMove(view, memory, seat, moves, { deals = 200, budget = 250, random = Math.random } = {}) {
  if (moves.length === 1) return moves[0];
  const unseen = unseenTiles(view.hand, view.chain);
  const oppCount = view.sizes[1 - seat];
  const lacks = memory?.lacks[1 - seat] ?? 0;
  const possible = tile => !ends(tile).some(value => lacks >> value & 1);
  const totals = new Array(moves.length).fill(0);
  const deadline = performance.now() + budget;
  for (let round = 0; round < deals && (round < 8 || performance.now() < deadline); round++) {
    const pool = [...unseen];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const oppHand = [...pool.filter(possible), ...pool.filter(tile => !possible(tile))].slice(0, oppCount);
    const stock = pool.filter(tile => !oppHand.includes(tile));
    for (let idx = 0; idx < moves.length; idx++) {
      const hands = seat === 0 ? [[...view.hand], [...oppHand]] : [[...oppHand], [...view.hand]];
      const start = { hands, stock: [...stock], chain: [...view.chain], turn: seat, passes: view.passes, points: null };
      const next = action(start, seat, moves[idx]);
      totals[idx] += rollout(next, seat, random);
    }
  }
  const best = Math.max(...totals);
  const choices = moves.filter((_, idx) => totals[idx] >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const strongPolicy = ({ view, seat, moves, memory }) => searchMove(view, memory, seat, moves);

// Domino bots:
// - medium: heuristic scoring that sheds high-pip tiles and doubles, keeps coverage on
//   both chain ends, and spots dead ends when no unseen tiles match an exposed value.
// - easy: medium with one random slip in three.
// - strong: information-set Monte Carlo search over sampled opponent hands and stock,
//   playing deals out with the heuristic within a 250 ms budget.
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

function thumbMove(hand, chain, unseen, moves, pick) {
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

export const mediumPolicy = ({ view, moves, pick }) => {
  if (moves.length === 1) return moves[0];
  return thumbMove(view.hand, view.chain, unseenTiles(view.hand, view.chain), moves, pick);
};

export const easyPolicy = withSlips(mediumPolicy, 3);

function rollout(board, seat, random) {
  const pick = n => Math.floor(random() * n);
  while (board.points === null) {
    const mover = board.turn;
    const hand = board.hands[mover];
    const view = { hand, chain: board.chain, stock: board.stock.length, points: board.points };
    const moves = movesFor(view);
    const move = thumbMove(hand, board.chain, unseenTiles(hand, board.chain), moves, pick);
    board = action(board, mover, move);
  }
  if (!board.hands[seat].length) return 1 + board.points[1 - seat] * 0.01;
  if (!board.hands[1 - seat].length) return -1 - board.points[seat] * 0.01;
  const diff = board.points[1 - seat] - board.points[seat];
  return Math.sign(diff) + diff * 0.01;
}

export function searchMove(view, seat, moves, { deals = 200, budget = 250, random = Math.random } = {}) {
  if (moves.length === 1) return moves[0];
  const unseen = unseenTiles(view.hand, view.chain);
  const oppCount = view.sizes[1 - seat];
  const totals = new Array(moves.length).fill(0);
  const deadline = performance.now() + budget;
  for (let round = 0; round < deals && (round < 8 || performance.now() < deadline); round++) {
    const pool = [...unseen];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const oppHand = pool.slice(0, oppCount);
    const stock = pool.slice(oppCount);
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

export const strongPolicy = ({ view, seat, moves }) => searchMove(view, seat, moves);

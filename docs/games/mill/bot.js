import { apply, colors, count, destinationMoves, legalMoves, mills, onBoard, result } from "./rules.js";
import { withSlips } from "../bot-kit.js";

function evaluate(state) {
  const value = color => {
    const piece = colors[color];
    const threats = mills.filter(line => line.filter(i => state.squares[i] === piece).length === 2
      && line.some(i => state.squares[i] === ".")).length;
    return 100 * count(state, color) + 10 * threats + 2 * destinationMoves(state, color).length + onBoard(state, color).length;
  };
  return value(state.color) - value(1 - state.color);
}

function decide({ view, moves, pick }, depth, timeMs) {
  const deadline = performance.now() + timeMs;
  const timeout = Symbol();
  function search(state, remaining, alpha, beta) {
    if (performance.now() > deadline) throw timeout;
    const winner = result(state);
    if (winner !== null) return winner === "draw" ? 0 : -100000 - remaining;
    if (!remaining) return evaluate(state);
    let best = -Infinity;
    const candidates = legalMoves(state).sort((a, b) => b.length - a.length);
    for (const move of candidates) {
      best = Math.max(best, -search(apply(state, move), remaining - 1, -beta, -alpha));
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  let choices = moves;
  let ordered = [...moves].sort((a, b) => b.length - a.length);
  for (let level = 1; level <= depth; level++) {
    try {
      const scores = [];
      let best = -Infinity;
      for (const move of ordered) {
        const score = -search(apply(view, move), level - 1, -Infinity, -best + 1);
        scores.push([move, score]);
        best = Math.max(best, score);
      }
      scores.sort((a, b) => b[1] - a[1]);
      ordered = scores.map(([move]) => move);
      choices = scores.filter(([, score]) => score === best).map(([move]) => move);
    } catch (error) {
      if (error === timeout) break;
      throw error;
    }
  }
  return choices[pick(choices.length)];
}
export const easyPolicy = withSlips(args => decide(args, 1, 100), 4);
export const mediumPolicy = args => decide(args, 3, 250);
export const strongPolicy = args => decide(args, 6, 750);

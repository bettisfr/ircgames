// Go bots. Easy plays by a few rules of thumb; medium and strong search with Monte
// Carlo (mcts.js), in a worker so the page never waits, for more or less time. With
// area scoring and no agreement on dead stones, the board counts as it stands: so a
// bot captures dead stones before it passes, and passes only when the game is settled
// in its favour, or when the other player has passed and it is ahead.
import { areaDetails, areaScore, komi } from "./rules.js";
import { withSlips } from "../bot-kit.js";

const pointsOf = moves => moves.filter(move => move !== "pass");
const colourOf = view => "BW"[view.next];

// Whether the colour to move wins if the game ended now.
function aheadNow(view) {
  const score = areaScore(view.grid);
  return view.next === 0 ? score.B > score.W : score.W > score.B;
}

// Settled: every empty point belongs to one side, so playing on changes nothing.
const settled = view => areaDetails(view.grid).owner.every((owner, point) => owner !== null || view.grid[point] !== ".");

// The random bot of Go: any point but its own eyes; it passes once the other player
// has passed, so a game against it comes to an end.
export function randomPolicy({ view, moves, pick }) {
  if (view.passes && moves.includes("pass")) return "pass";
  const points = pointsOf(moves);
  return points.length ? points[pick(points.length)] : "pass";
}

// Rules of thumb on the board itself: take stones, save its own stones from atari,
// keep out of atari itself, and play near stones, not on the first line.
const thumbs = withSlips(({ view, moves, pick }) => {
  const points = pointsOf(moves);
  if (!points.length || (view.passes && aheadNow(view))) return "pass";
  const size = Math.sqrt(view.grid.length);
  const own = colourOf(view);
  const other = own === "B" ? "W" : "B";
  const neighbours = point => [point - size, point + size, point % size ? point - 1 : -1, (point + 1) % size ? point + 1 : -1]
    .filter(next => next >= 0 && next < view.grid.length);
  // The liberties of the group at point, on grid.
  const liberties = (grid, point) => {
    const colour = grid[point];
    const seen = new Set([point]);
    const free = new Set();
    for (const stone of seen) {
      for (const next of neighbours(stone)) {
        if (grid[next] === ".") free.add(next);
        else if (grid[next] === colour) seen.add(next);
      }
    }
    return free.size;
  };
  const scored = points.map(point => {
    let score = pick(10);
    const grid = [...view.grid];
    grid[point] = own;
    for (const next of neighbours(point)) {
      if (view.grid[next] === other && liberties(view.grid, next) === 1) score += 100; // a capture
      if (view.grid[next] === own && liberties(view.grid, next) === 1) score += 60; // a rescue
      if (view.grid[next] !== ".") score += 8; // close contact
    }
    if (liberties(grid, point) === 1) score -= 80; // self-atari
    const row = Math.floor(point / size);
    const column = point % size;
    if (Math.min(row, column, size - 1 - row, size - 1 - column) === 0) score -= 15; // the first line
    return [point, score];
  });
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score === best).map(([point]) => point);
  return choices[pick(choices.length)];
}, 5);
// A slip is a stone in the wrong place, never a pass out of the blue.
export const easyPolicy = args => {
  const points = pointsOf(args.moves);
  return thumbs(args.view.passes || !points.length ? args : { ...args, moves: points });
};

// The search in a worker, one request at a time; without workers (in Node), here.
let worker = null;
let requests = 0;
const pending = new Map();
function search(position, candidates, settings) {
  if (typeof Worker === "undefined") return Promise.resolve(searchHere(position, candidates, settings));
  if (!worker) {
    worker = new Worker(new URL("./bot-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: { id, result } }) => {
      pending.get(id)?.resolve(result);
      pending.delete(id);
    };
    worker.onerror = () => {
      for (const request of pending.values()) request.reject(new Error("The Go worker failed"));
      pending.clear();
      worker = null;
    };
  }
  const id = ++requests;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, position, candidates, settings });
  });
}
let searchHere = () => { throw new Error("No search loaded"); };
// Node has no Worker: the tests load the search into this module.
export function useSearch(searchMove) {
  searchHere = searchMove;
}

function searchPolicy(timeMs) {
  return async ({ view, moves }) => {
    const points = pointsOf(moves);
    if (!points.length) return "pass";
    // The other player passed and it is ahead: the game ends here.
    if (view.passes && aheadNow(view)) return "pass";
    // Nothing left to decide and it is ahead: pass.
    if (settled(view) && aheadNow(view)) return "pass";
    const result = await search({ grid: view.grid, next: view.next }, points, {
      // The large board needs more time for as many playouts per move.
      timeMs: view.grid.length > 81 ? timeMs * 2 : timeMs, komi,
    });
    return result?.move ?? "pass";
  };
}

export const mediumPolicy = searchPolicy(500);
export const strongPolicy = searchPolicy(1800);

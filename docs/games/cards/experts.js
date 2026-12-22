// The experts that search (scopa-expert.js, briscola-expert.js) think for seconds: on
// the page they would freeze it, so they think in a worker (search-worker.js), one
// request at a time. Without workers (in Node), or if the worker fails, here.
import { expertPolicy as scopaExpert } from "./scopa-expert.js";
import { expertPolicy as briscolaExpert } from "./briscola-expert.js";
import { expertPolicy as traversoneExpert } from "./traversone-bot.js";
import { assoExpert } from "./scopa-bot.js";
import { expertPolicy as rubamazzoExpert } from "./rubamazzo-bot.js";

// The expert itself, on this thread: kind's, with budget milliseconds a move.
// Rubamazzo's and asso pigliatutto's search with the rules of thumb, no network.
export const expertHere = (kind, budget) => kind === "briscola" ? briscolaExpert(budget)
  : kind === "traversone" ? traversoneExpert(budget)
  : kind === "rubamazzo" ? rubamazzoExpert(budget)
  : kind === "asso-pigliatutto" ? assoExpert(budget)
  : scopaExpert(kind, budget);

let worker = null;
let requests = 0;
const pending = new Map();
function ask(request) {
  if (!worker) {
    worker = new Worker(new URL("./search-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: { id, move } }) => {
      pending.get(id)?.(move);
      pending.delete(id);
    };
    worker.onerror = () => {
      for (const answer of pending.values()) answer(null);
      pending.clear();
      worker = null;
    };
  }
  const id = ++requests;
  return new Promise(resolve => {
    pending.set(id, resolve);
    worker.postMessage({ id, ...request });
  });
}

export function searchExpert(kind, budget) {
  const here = expertHere(kind, budget);
  return async ({ view, memory, seat, moves, ...rest }) => {
    if (typeof Worker === "undefined") return here({ view, memory, seat, moves, ...rest });
    const move = await ask({ kind, budget, context: { view, memory, seat, moves } });
    return move ?? here({ view, memory, seat, moves, ...rest });
  };
}

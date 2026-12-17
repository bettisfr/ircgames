// Scopa and scopone's expert: strong's search (scopa-bot.js), the deals it imagines
// played out by the network (card-net.js) in place of the rules of thumb. The network
// picks the card; the capture is the one bestCapture picks, as in its training.
import { searchMove } from "./scopa-bot.js";
import { bestCapture, firstStock, layout, loadCardNet, netName } from "./card-net.js";
import { captureOptions } from "./rules.js";
import { readView } from "./views.js";

// The network made quick for the search: the first layer by input, since few inputs
// are set; only the card scores of the hand are worked out.
const fast = new WeakMap();
function quick(net) {
  if (!fast.has(net)) {
    const [first, ...rest] = net.layers;
    const inputs = first.w[0].length;
    const columns = Array.from({ length: inputs }, (_, input) => Float32Array.from(first.w, row => row[input]));
    fast.set(net, { columns, bias: Float32Array.from(first.b), hidden: rest.slice(0, -2), policy: rest.at(-2) });
  }
  return fast.get(net);
}

function dense({ w, b }, input) {
  const out = new Float32Array(b.length);
  for (let row = 0; row < b.length; row++) {
    const weights = w[row];
    let sum = b[row];
    for (let col = 0; col < input.length; col++) sum += weights[col] * input[col];
    out[row] = sum < 0 ? 0 : sum;
  }
  return out;
}

// The seat to play's card, as the network scores it: the same inputs as features()
// in card-net.js, from the search's state.
function netCard(model, kind, state) {
  const seat = state.turn;
  const hand = state.hands[seat];
  if (hand.length === 1) return hand[0];
  const { at } = layout(kind, state.seats);
  const set = [];
  for (const card of hand) set.push([card, 1]);
  for (const card of state.table) set.push([at.table + card, 1]);
  for (const card of state.won[seat % 2]) set.push([at.mine + card, 1]);
  for (const card of state.won[1 - seat % 2]) set.push([at.theirs + card, 1]);
  const last = state.lastCapture ?? null;
  set.push([at.scalars, state.stock.length / Math.max(1, firstStock(kind, state.seats))],
    [at.scalars + 1, state.sweeps[seat % 2] / 5], [at.scalars + 2, state.sweeps[1 - seat % 2] / 5],
    [at.scalars + 3, last !== null && last % 2 === seat % 2 ? 1 : 0], [at.scalars + 4, last !== null && last % 2 !== seat % 2 ? 1 : 0],
    [at.scalars + 5, hand.length / 10]);
  let layer = Float32Array.from(model.bias);
  for (const [input, value] of set) {
    if (!value) continue;
    const column = model.columns[input];
    for (let row = 0; row < layer.length; row++) layer[row] += column[row] * value;
  }
  for (let row = 0; row < layer.length; row++) if (layer[row] < 0) layer[row] = 0;
  for (const next of model.hidden) layer = dense(next, layer);
  let best = hand[0], bestScore = -Infinity;
  for (const card of hand) {
    const weights = model.policy.w[card];
    let sum = model.policy.b[card];
    for (let col = 0; col < layer.length; col++) sum += weights[col] * layer[col];
    if (sum > bestScore) [best, bestScore] = [card, sum];
  }
  return best;
}

export function netRolloutMove(net, kind) {
  const model = quick(net);
  return state => {
    const card = netCard(model, kind, state);
    return [card, bestCapture(state.table, captureOptions(state.table, card).filter(taken => taken.length))];
  };
}

// budget: the milliseconds a move may take.
export const expertPolicy = (kind, budget = 1000) => async ({ view, seat, moves, memory }) => {
  const net = await loadCardNet(netName(kind, readView(view).sizes.length));
  return searchMove(view, memory, seat, moves, { budget, rolloutMove: netRolloutMove(net, kind) });
};

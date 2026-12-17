// Scopa and scopone's expert: strong's search (scopa-bot.js), the deals it imagines
// played out by the network (card-net.js) in place of the rules of thumb. The network
// picks the card; the capture is the one bestCapture picks, as in its training.
import { searchMove } from "./scopa-bot.js";
import { bestCapture, firstStock, layout, loadCardNet, netName, quickBest, quickNet } from "./card-net.js";
import { captureOptions } from "./rules.js";
import { readView } from "./views.js";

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
  return quickBest(model, set, hand);
}

export function netRolloutMove(net, kind) {
  const model = quickNet(net);
  return state => {
    const card = netCard(model, kind, state);
    return [card, bestCapture(state.table, captureOptions(state.table, card).filter(taken => taken.length))];
  };
}

// budget: the milliseconds a move may take; deals: the most deals it imagines.
export const expertPolicy = (kind, budget = 1000, deals = 200) => async ({ view, seat, moves, memory }) => {
  const net = await loadCardNet(netName(kind, readView(view).sizes.length));
  return searchMove(view, memory, seat, moves, { budget, deals, rolloutMove: netRolloutMove(net, kind) });
};

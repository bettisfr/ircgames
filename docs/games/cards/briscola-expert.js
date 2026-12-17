// Briscola for four's expert: strong's search (briscola-bot.js), the deals it imagines
// played out by the network (card-net.js) for their first cards, then by the rules of
// thumb: the network is slow, and the search wants many deals.
import { searchCard, thumbCard } from "./briscola-bot.js";
import { firstStock, layout, loadCardNet, quickBest, quickNet } from "./card-net.js";

const suit = card => Math.floor(card / 10);

// The seat to play's card, as the network scores it: the same inputs as features()
// in card-net.js (without the memory of the play), from the search's state.
function netCard(model, state) {
  const seat = state.turn;
  const hand = state.hands[seat];
  if (hand.length === 1) return hand[0];
  const { seats, table, stock, points, trumpSuit } = state;
  const { at } = layout("briscola", seats);
  const set = [];
  for (const card of hand) set.push([card, 1]);
  for (const [other, card] of table) set.push([at.table + ((other - seat + seats) % seats - 1) * 40 + card, 1]);
  if (table.length) set.push([at.lead + suit(table[0][1]), 1]);
  if (seats === 4 && !stock.length) for (const card of state.hands[(seat + 2) % 4]) set.push([at.known + 40 + card, 1]);
  for (const card of state.won[seat % 2]) set.push([at.mine + card, 1]);
  for (const card of state.won[1 - seat % 2]) set.push([at.theirs + card, 1]);
  if (stock.length) set.push([at.trump + stock.at(-1), 1]);
  set.push([at.trump + 40 + trumpSuit, 1],
    [at.scalars, stock.length / firstStock("briscola", seats)], [at.scalars + 1, points[seat % 2] / 120],
    [at.scalars + 2, points[1 - seat % 2] / 120], [at.scalars + 3, table.length / (seats - 1)], [at.scalars + 4, hand.length / 3]);
  return quickBest(model, set, hand);
}

// netPlays: how many cards of each deal the network plays (each deal's state counts them).
export function netRolloutCard(net, netPlays = Infinity) {
  const model = quickNet(net);
  return (state, random) => (state.netPlays = (state.netPlays ?? 0) + 1) <= netPlays ? netCard(model, state) : thumbCard(state, random);
}

// budget: the milliseconds a move may take.
export const expertPolicy = (budget = 1000, netPlays = Infinity) => async ({ view, seat, moves, memory }) =>
  searchCard(view, memory, seat, moves, { budget, rolloutCard: netRolloutCard(await loadCardNet("briscola4"), netPlays) });

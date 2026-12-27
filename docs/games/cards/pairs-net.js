// The experts of scopone and of tressette in pairs: networks trained by self-play
// (rl/pairs.py) that see what a player sees, score each card of the hand, and play the
// best at once. In scopone a rule picks the capture (bestCapture). The inputs are laid
// out as in training (observe), as [input, value] pairs.
import { bestCapture, features, layout, loadCardNet, quickBest, quickNet } from "./card-net.js";
import { readView } from "./views.js";

const rank = card => card % 10 + 1, suit = card => Math.floor(card / 10), sum = list => list.reduce((a, b) => a + b, 0);
const thirds = card => [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][rank(card)], power = card => [4, 5, 6, 7, 8, 9, 10, 1, 2, 3].indexOf(rank(card));

// What both games share: the hand, the cards its side and the other have taken, and those
// each seat has played, this one first (plays: in sight of all).
function common({ hand, turn, won, plays }) {
  const set = hand.map(card => [card, 1]);
  for (const card of won[turn % 2]) set.push([40 + card, 1]);
  for (const card of won[1 - turn % 2]) set.push([80 + card, 1]);
  for (let step = 0; step < 4; step++) for (const card of plays[(turn + step) % 4]) set.push([120 + 40 * step + card, 1]);
  return set;
}
// Then the table, how many cards of each rank are unseen, the table's sum if a card could
// sweep it, the sweeps, who took last, the cards in hand, who opened.
export function scoponeInputs({ hand, turn, table, won, sweeps, lastCapture, opening, plays }) {
  const set = common({ hand, turn, won, plays }), side = turn % 2, unseen = Array(10).fill(4), total = sum(table.map(rank));
  for (const card of [...hand, ...table, ...won[0], ...won[1]]) unseen[card % 10]--;
  for (const card of table) set.push([280 + card, 1]);
  unseen.forEach((count, index) => { if (count) set.push([320 + index, count / 4]); });
  if (total && total <= 10) set.push([329 + total, 1]);
  set.push([340, sweeps[side] / 5], [341, sweeps[1 - side] / 5], [344, table.length / 10], [345 + hand.length - 1, 1], [355 + (opening - turn + 4) % 4, 1]);
  if (lastCapture !== null) set.push([lastCapture % 2 === side ? 342 : 343, 1]);
  return set;
}
// Then the trick, the cards known to be in each other hand, the suit led, the suits each
// lacks and what its calls told (as card-net.js lays them out), the thirds taken, the
// cards in hand, the place in the trick, who is winning it and what is on it.
const old = layout("tressette", 4, false, true).at;
export function tressetteInputs(view, memory, seat, plays) {
  const { hand, table } = readView(view), set = common({ hand, turn: seat, won: memory.won, plays });
  const seen = features("tressette", view, memory, seat, false, true, true), leader = (seat - table.length + 4) % 4;
  const copy = (from, size, to) => { for (let i = 0; i < size; i++) if (seen[from + i]) set.push([to + i, seen[from + i]]); };
  copy(old.table, 120, 280); copy(old.known, 120, 400); copy(old.lead, 4, 520); copy(old.voids, 12, 524); copy(old.calls, 72, 536);
  set.push([608, sum(memory.won[seat % 2].map(thirds)) / 32], [609, sum(memory.won[1 - seat % 2].map(thirds)) / 32], [610 + hand.length - 1, 1], [620 + table.length, 1]);
  if (table.length) {
    const top = table.reduce((best, card, i) => suit(card) === suit(table[0]) && power(card) > power(table[best]) ? i : best, 0);
    set.push([624 + (leader + top - seat + 4) % 4 - 1, 1], [627, sum(table.map(thirds)) / 6]);
  }
  return set;
}

const nobody = [[], [], [], []];
export function pairsInputs(kind, view, memory, seat) {
  const plays = memory.plays ?? nobody;
  if (kind === "tressette") return tressetteInputs(view, memory, seat, plays);
  const { hand, table } = readView(view);
  return scoponeInputs({ ...memory, hand, table, turn: seat, plays });
}

export const pairsPolicy = kind => async ({ view, seat, moves, memory }) => {
  if (moves.length === 1) return moves[0];
  const net = quickNet(await loadCardNet(`${kind}-pairs`));
  const inputs = pairsInputs(kind, view, memory, seat);
  if (kind === "tressette") return quickBest(net, inputs, moves);
  const card = quickBest(net, inputs, [...new Set(moves.map(([played]) => played))]);
  // bestCapture sorts the cards it takes: the move goes back as it was offered.
  const options = moves.filter(([played]) => played === card), order = taken => [...taken].sort((a, b) => a - b).join();
  const best = order(bestCapture(readView(view).table, options.map(([, taken]) => taken).filter(taken => taken.length)));
  return options.find(([, taken]) => order(taken) === best);
};

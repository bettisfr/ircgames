// How a strong player plans its turn at Scala 40 and Ramino: for each card it could discard, the
// melds the others make at best, what then goes on the table's melds, and how well the
// cards left would go on. It sees only what its player does: the hand, the table and
// the cards already discarded.
import { FACES, encodeCards, isJoker, rankOf, suitOf } from "../../js/cards/french-deck.js";
import { attachToMeld, cardValue, substituteWild } from "../french/melds.js";

const faceOf = card => 13 * suitOf(card) + rankOf(card) - 1;
const face = (suit, position) => 13 * suit + (position - 1) % 13;
const without = (cards, used) => cards.filter(card => !used.includes(card));

// What the cards left are worth, before and after opening: each point left in the hand
// (points), each unseen card that would make a meld (outs), each point of the melds
// held (held), and giving away a card that fits the table (gift). Tuned by self-play.
export const weights = {
  "scala-40": {
    closed: { points: 0, outs: 1, held: 1.5, gift: 5 },
    open: { points: 1, outs: 0.5, held: 0, gift: 0 },
  },
  ramino: {
    closed: { points: 0.3, outs: 1, held: 0, gift: 5 },
    open: { points: 1, outs: 0.5, held: 0, gift: 0 },
  },
};

// The groups of three to five cards, by their lowest card's face, that make a meld: as
// faces in table order. A longer run is two shorter ones, or grows by attaching.
const groups = Array.from({ length: 52 }, () => []);
for (let suit = 0; suit < 4; suit++) {
  for (let length = 3; length <= 5; length++) {
    for (let start = 1; start + length <= 15; start++) {
      const faces = Array.from({ length }, (_, index) => face(suit, start + index));
      for (const wild of [-1, ...faces.keys()]) {
        const natural = faces.filter((_, index) => index !== wild);
        // A joker at both ends reads the same: the high one is worth more.
        if (wild === 0 && start + length <= 14) continue;
        groups[Math.min(...natural)].push({ faces, wild, points: 0, run: true, low: start === 1 });
      }
    }
  }
}
for (let rank = 1; rank <= 13; rank++) {
  for (let mask = 1; mask < 16; mask++) {
    const faces = [0, 1, 2, 3].filter(suit => mask >> suit & 1).map(suit => face(suit, rank));
    if (faces.length >= 3) groups[faces[0]].push({ faces, wild: -1, run: false });
    if (faces.length === 2 || faces.length === 3) groups[faces[0]].push({ faces: [...faces, faces[0]], wild: faces.length, run: false });
  }
}
for (const list of groups) for (const group of list) {
  group.natural = group.faces.filter((_, index) => index !== group.wild);
  group.points = group.faces.reduce((sum, value, index) => sum + (group.low && !index ? 1 : cardValue(value)), 0);
  group.hand = group.natural.reduce((sum, value) => sum + cardValue(value), 0) + (group.wild < 0 ? 0 : 25);
}

// The melds to make of these cards: those worth most to open (opening), or that take
// most points out of the hand. { melds: [[card ids in table order]], points }
function bestMelds(cards, opening) {
  const counts = new Uint8Array(52);
  let jokers = 0;
  for (const card of cards) if (isJoker(card)) jokers++; else counts[faceOf(card)]++;
  const memo = new Map();
  const visit = (from, left) => {
    while (from < 52 && !counts[from]) from++;
    if (from === 52) return null;
    const key = `${from},${left},${counts.subarray(from).join("")}${counts[0]}${counts[13]}${counts[26]}${counts[39]}`;
    if (memo.has(key)) return memo.get(key);
    let best = visit(from + 1, left);
    for (const group of groups[from]) {
      if (group.wild >= 0 && !left) continue;
      if (group.natural.some(value => !counts[value])) continue;
      for (const value of group.natural) counts[value]--;
      const rest = visit(from, left - Number(group.wild >= 0));
      for (const value of group.natural) counts[value]++;
      const value = (opening ? group.points : group.hand) + (rest?.value ?? 0);
      if (value > (best?.value ?? 0)) best = { value, group, rest };
    }
    memo.set(key, best);
    return best;
  };
  const left = [...cards];
  const take = wanted => left.splice(left.findIndex(card => wanted === null ? isJoker(card) : !isJoker(card) && faceOf(card) === wanted), 1)[0];
  const melds = [];
  let points = 0;
  for (let step = visit(0, jokers); step; step = step.rest) {
    melds.push(step.group.faces.map((value, index) => take(index === step.group.wild ? null : value)));
    points += step.group.points;
  }
  return { melds, points, left };
}

// The cards that go on these melds, one after the other, as [card, meld's index].
function attachAll(cards, table, options) {
  const melds = [...table];
  const placed = [];
  let left = [...cards];
  for (let again = true; again;) {
    again = false;
    for (const card of [...left].sort((a, b) => Number(isJoker(a)) - Number(isJoker(b)))) {
      const index = melds.findIndex(meld => attachToMeld(meld, [card], options));
      if (index < 0) continue;
      melds[index] = attachToMeld(melds[index], [card], options);
      placed.push([card, index]);
      left = without(left, [card]);
      again = true;
    }
  }
  return { placed, left };
}

// How many unseen cards would make a meld with these.
function countOuts(cards, unseen) {
  const has = new Uint8Array(52);
  for (const card of cards) if (!isJoker(card)) has[faceOf(card)] = 1;
  const at = (suit, position) => position >= 1 && position <= 14 && has[face(suit, position)];
  let outs = 0;
  for (let value = 0; value < 52; value++) {
    if (!unseen[value]) continue;
    const suit = Math.floor(value / 13), rank = value % 13 + 1;
    const run = position => (at(suit, position - 2) && at(suit, position - 1)) || (at(suit, position - 1) && at(suit, position + 1))
      || (at(suit, position + 1) && at(suit, position + 2));
    const others = [0, 1, 2, 3].filter(other => other !== suit && has[face(other, rank)]).length;
    if (others >= 2 || run(rank) || (rank === 1 && run(14))) outs += unseen[value];
  }
  return outs;
}

// The turn's plan for this hand (the drawn card in it): { discard, melds, placed,
// value }, or null when `must`, a discard taken that must be used, would find no place.
// kept: a discard taken, which may not go straight back.
export function planTurn({ hand, melds, opened, seen = [], must = null, kept = must, others = false }, rules, tuned = weights["scala-40"]) {
  const unseen = new Uint8Array(52).fill(2);
  for (const card of [...hand, ...seen, ...melds.flatMap(meld => meld.cards)]) if (!isJoker(card)) unseen[faceOf(card)]--;
  let best = null;
  const giftable = card => !isJoker(card) && melds.some(meld => attachToMeld(meld, [card], rules.meld));
  const tried = new Set();
  for (const discard of hand) {
    const name = isJoker(discard) ? FACES : faceOf(discard);
    if (discard === kept || tried.has(name)) continue;
    tried.add(name);
    const cards = without(hand, [discard]);
    const made = bestMelds(cards, !opened && rules.openingPoints > 0);
    const open = opened || (made.melds.length > 0 && made.points >= rules.openingPoints);
    const table = open ? attachAll(made.left, melds, rules.meld) : { placed: [], left: made.left };
    if (must !== null && !(open && (made.melds.some(meld => meld.includes(must)) || table.placed.some(([card]) => card === must)))) continue;
    const { left } = table;
    const w = open ? tuned.open : tuned.closed;
    const points = left.reduce((sum, card) => sum + cardValue(card), 0);
    let value = open && !left.length ? 1e6
      : -w.points * points + w.outs * countOuts(left, unseen) + (open ? 500 : w.held * made.points);
    if (others && w.gift && giftable(discard)) value -= w.gift;
    if (isJoker(discard)) value -= 60;
    if (!best || value > best.value + 1e-9) best = { discard, melds: open ? made.melds : [], placed: table.placed, value };
  }
  return best;
}

// The next move of a turn in the play phase: a joker taken back, the melds, the cards
// that go on the table's melds, then the discard.
export function nextMove({ hand, melds, opened, taken, seen, others }, rules, tuned) {
  const kept = taken !== null && hand.includes(taken) ? taken : null;
  const must = rules.discardMustBeUsed ? kept : null;
  const swap = () => {
    if (!opened || !rules.substitute) return null;
    for (const [index, meld] of melds.entries()) {
      const card = (must === null ? hand : [must, ...hand]).find(other => substituteWild(meld, other, rules.meld));
      if (card !== undefined) return ["w", index, encodeCards([card])];
    }
    return null;
  };
  // The discard taken comes first: a swap could use the cards it needs.
  if (must === null) {
    const swapped = swap();
    if (swapped) return swapped;
  }
  const plan = planTurn({ hand, melds, opened, seen, must, kept, others }, rules, tuned);
  if (!plan) return swap();
  if (plan.melds.length) return ["m", ...plan.melds.map(encodeCards)];
  if (plan.placed.length) return ["a", plan.placed[0][1], encodeCards([plan.placed[0][0]])];
  return ["d", encodeCards([plan.discard])];
}

// Whether to take the top discard: when the plan finds it a place (at Scala 40 it must).
export function wantsDiscard({ hand, melds, opened, card, seen, others }, rules, tuned) {
  if (opened && melds.some(meld => substituteWild(meld, card, rules.meld))) return true;
  return planTurn({ hand: [...hand, card], melds, opened, seen, must: card, others }, rules, tuned) !== null;
}

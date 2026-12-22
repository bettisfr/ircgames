// Scala 40: whether the top discard, once taken, can be used in the same turn, as it
// must be. It looks only at what its player sees: the hand, the melds on the table and
// the card. Used by the rules (the take is refused) and by the table (it is not offered).
import { FACES, isJoker, rankOf, suitOf } from "../../js/cards/french-deck.js";
import { attachToMeld, meldPoints, meldReadings, substituteWild } from "../french/melds.js";

const without = (cards, used) => cards.filter(card => !used.includes(card));

// The melds these cards make, one for each set of faces and way to read it, with their
// points. Up to five cards: a longer run is two shorter ones, with the same points.
function meldsIn(cards, rules) {
  const joker = cards.find(isJoker);
  const natural = (suit, rank) => cards.find(card => !isJoker(card) && suitOf(card) === suit && rankOf(card) === rank);
  const found = [];
  const add = group => {
    if (group.filter(card => card === undefined).length > (joker === undefined ? 0 : 1)) return;
    for (const meld of meldReadings(group.map(card => card ?? joker), rules.meld)) found.push({ ...meld, points: meldPoints(meld, rules.scheme) });
  };
  // Each group as it is, and with a joker in the place of each card.
  const addAll = group => {
    add(group);
    if (joker !== undefined && !group.includes(undefined)) group.forEach((_, index) => add(group.with(index, undefined)));
  };
  for (let suit = 0; suit < 4; suit++) {
    for (let length = 3; length <= 5; length++) {
      for (let start = 1; start + length <= 15; start++) {
        addAll(Array.from({ length }, (_, index) => natural(suit, (start + index - 1) % 13 + 1)));
      }
    }
  }
  for (let rank = 1; rank <= 13; rank++) {
    const suits = [0, 1, 2, 3].map(suit => natural(suit, rank));
    addAll(suits);
    for (let left = 0; left < 4; left++) addAll(suits.toSpliced(left, 1));
  }
  return found;
}

// Whether the card, in this hand, goes on a run at one of its ends, with the cards
// between from the hand (a joker for one missing).
function reaches(meld, card, hand, rules) {
  for (const [at, first, step] of [["low", meld.start - 1, -1], ["high", meld.start + meld.cards.length, 1]]) {
    const placed = [];
    for (let position = first; position >= 1 && position <= 14; position += step) {
      if (hand.length - placed.length < 2) break;
      if (attachToMeld(meld, [...placed, card], rules.meld, { at })) return true;
      const left = without(hand, [...placed, card]);
      const next = left.find(other => !isJoker(other) && suitOf(other) === meld.suit && rankOf(other) === (position - 1) % 13 + 1)
        ?? (placed.some(isJoker) ? undefined : left.find(isJoker));
      if (next === undefined) break;
      placed.push(next);
    }
  }
  return false;
}

// Whether a player who has opened can put down the card, which is in the hand, and
// still have one to discard.
function usable(card, hand, melds, rules) {
  const direct = (cards, table) => table.some(meld => substituteWild(meld, card, rules.meld)
      || (cards.length > 1 && (meld.type === "run" ? reaches(meld, card, cards, rules) : attachToMeld(meld, [card], rules.meld))))
    || (cards.length > 3 && meldsIn([card, ...without(cards, [card])], rules).some(meld => meld.cards.includes(card)));
  if (direct(hand, melds)) return true;
  // With a joker taken back first: a meld has one at most, so one is enough.
  return melds.some((meld, index) => hand.some(other => {
    const swapped = other !== card && substituteWild(meld, other, rules.meld);
    return swapped && direct([...without(hand, [other]), swapped.freed], melds.with(index, swapped.meld));
  }));
}

export function canUseDiscard({ hand, melds, opened }, card, rules) {
  const all = [card, ...hand];
  if (opened || !rules.openingPoints) return usable(card, all, melds, rules);
  const faces = cards => cards.map(other => isJoker(other) ? 52 : other % FACES).sort((a, b) => a - b).join();
  // Whether these cards make melds for the points missing and then whatever done() asks.
  // tried: what has already failed, by the cards left or by the melds laid.
  const open = (cards, laid, points, tried, name, done) => {
    if (points >= rules.openingPoints) return done(cards, laid);
    return meldsIn(cards, rules).some(meld => {
      const left = without(cards, meld.cards);
      const next = [...laid, meld];
      const total = points + meld.points;
      const key = name(left, next, total);
      if (tried.has(key)) return false;
      tried.add(key);
      return open(left, next, total, tried, name, done);
    });
  };
  // The card is in one of the melds that open, and one is left to discard…
  const tried = new Set();
  if (meldsIn(all, rules).some(meld => meld.cards.includes(card) && open(without(all, meld.cards), [meld], meld.points, tried,
    (left, _, total) => `${faces(left)}/${total}`, left => left.length > 0))) return true;
  // …or is put down after opening with others: on the table's melds, or with a joker
  // taken back from them, on the new ones too.
  const later = melds.length > 0 && (usable(card, all, melds, rules)
    || melds.some(meld => hand.some(other => substituteWild(meld, other, rules.meld))));
  return later && open(hand, [], 0, new Set(), (_, laid) => laid.map(meld => `${meld.type}${meld.start ?? ""}:${faces(meld.cards)}`).sort().join("/"),
    (left, laid) => usable(card, [card, ...left], [...melds, ...laid], rules));
}

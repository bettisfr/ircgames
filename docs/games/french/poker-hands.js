// Poker hands: the best five cards out of five to seven, as a key that compares as a
// number (higher wins, equal keys split), and the draw of five-card poker.
// Card ids as in js/cards/french-deck.js; jokers do not play.
import { isJoker, rankOf, suitOf } from "../../js/cards/french-deck.js";

// Categories, low to high, in standard poker.
export const HIGH_CARD = 0;
export const PAIR = 1;
export const TWO_PAIR = 2;
export const THREE_OF_A_KIND = 3;
export const STRAIGHT = 4;
export const FLUSH = 5;
export const FULL_HOUSE = 6;
export const FOUR_OF_A_KIND = 7;
export const STRAIGHT_FLUSH = 8;
export const categoryNames = ["highCard", "pair", "twoPair", "threeOfAKind", "straight", "flush", "fullHouse", "fourOfAKind", "straightFlush"];

// Options: lowestRank, the lowest rank in the deck (7 in Italian poker with a stripped
// deck): the ace also plays below it, in the lowest straight (A-2-3-4-5, A-7-8-9-10).
// flushBeatsFull: a flush ranks above a full house (Italian poker with a short deck).
export const pokerDefaults = Object.freeze({ lowestRank: 2, flushBeatsFull: false });

const value = card => rankOf(card) === 1 ? 14 : rankOf(card);
const strength = (category, options) => options.flushBeatsFull
  ? (category === FLUSH ? FULL_HOUSE : category === FULL_HOUSE ? FLUSH : category) : category;

// Five cards: { category, ranks (the values that break ties, in order), key }.
export function evaluateFive(cards, options = {}) {
  const chosen = { ...pokerDefaults, ...options };
  if (cards.length !== 5 || cards.some(isJoker)) throw new RangeError("Five cards without jokers");
  const values = cards.map(value).sort((a, b) => b - a);
  const counts = new Map();
  for (const item of values) counts.set(item, (counts.get(item) ?? 0) + 1);
  // Groups by size, then value: a full house's three before its pair.
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(card => suitOf(card) === suitOf(cards[0]));
  const distinct = groups.length === 5;
  let straightHigh = 0;
  if (distinct && values[0] - values[4] === 4) straightHigh = values[0];
  // The ace below the lowest rank: A-5-4-3-2, A-10-9-8-7 with a deck from the seven.
  const low = chosen.lowestRank;
  if (distinct && values[0] === 14 && values[1] === low + 3 && values[4] === low) straightHigh = low + 3;
  let category;
  let ranks;
  if (straightHigh && flush) [category, ranks] = [STRAIGHT_FLUSH, [straightHigh]];
  else if (groups[0][1] === 4) [category, ranks] = [FOUR_OF_A_KIND, groups.map(([rank]) => rank)];
  else if (groups[0][1] === 3 && groups[1][1] === 2) [category, ranks] = [FULL_HOUSE, groups.map(([rank]) => rank)];
  else if (flush) [category, ranks] = [FLUSH, values];
  else if (straightHigh) [category, ranks] = [STRAIGHT, [straightHigh]];
  else if (groups[0][1] === 3) [category, ranks] = [THREE_OF_A_KIND, groups.map(([rank]) => rank)];
  else if (groups[0][1] === 2 && groups[1][1] === 2) [category, ranks] = [TWO_PAIR, groups.map(([rank]) => rank)];
  else if (groups[0][1] === 2) [category, ranks] = [PAIR, groups.map(([rank]) => rank)];
  else [category, ranks] = [HIGH_CARD, values];
  // The key: the category's strength, then each tie-breaker, four bits each.
  const key = [strength(category, chosen), ...ranks, 0, 0, 0, 0, 0].slice(0, 6).reduce((sum, item) => sum * 16 + item, 0);
  return { category, ranks, key };
}

function* choose(items, count, start = 0, picked = []) {
  if (picked.length === count) {
    yield picked;
    return;
  }
  for (let index = start; index <= items.length - (count - picked.length); index++) {
    yield* choose(items, count, index + 1, [...picked, items[index]]);
  }
}

// The best hand of five among five to seven cards (Texas hold'em: two in the hand and
// five on the board): { category, ranks, key, cards (the five) }.
export function bestHand(cards, options = {}) {
  const playable = cards.filter(card => !isJoker(card));
  if (playable.length < 5 || playable.length > 7) throw new RangeError("Five to seven cards");
  let best = null;
  for (const five of choose(playable, 5)) {
    const hand = evaluateFive(five, options);
    if (!best || hand.key > best.key) best = { ...hand, cards: [...five] };
  }
  return best;
}

export const compareHands = (a, b, options = {}) => Math.sign(bestHand(a, options).key - bestHand(b, options).key);

// The seats holding the best hand (more than one: a split pot). hands: per seat a list
// of cards, or null for a seat out of the hand.
export function winners(hands, options = {}) {
  const keys = hands.map(cards => cards ? bestHand(cards, options).key : -1);
  const top = Math.max(...keys);
  return top < 0 ? [] : keys.flatMap((key, seat) => key === top ? [seat] : []);
}

// Five-card draw: the hand less the cards it discards, refilled from the stock's top.
// { hand, stock, discarded } or null if the cards are not in the hand or too many
// (max: at most this many cards changed; 5 for any).
export function exchangeCards(hand, discards, stock, { max = 5 } = {}) {
  if (!Array.isArray(discards) || discards.length > max || new Set(discards).size !== discards.length
    || !discards.every(card => hand.includes(card)) || discards.length > stock.length) return null;
  const drawn = stock.slice(0, discards.length);
  return { hand: [...hand.filter(card => !discards.includes(card)), ...drawn], stock: stock.slice(discards.length), discarded: [...discards] };
}

// Italian five-card poker deals a deck from rank 11 - players (from the seven for four
// players, the eight for three…), aces included.
export const strippedLowestRank = players => Math.max(2, 11 - players);

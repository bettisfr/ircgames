// Melds for the rummy family (Scala 40, Ramino, Burraco): sets of one rank and runs of
// one suit, with jokers (and, in Burraco, twos: pinelle) as wild cards. Pure functions
// over card ids (js/cards/french-deck.js); each game passes its variant as options.
//
// A meld, as analyzeMeld returns it and the table keeps it:
//   run: { type: "run", suit, start, cards, wild, represents }
//   set: { type: "set", rank, cards, wild, represents }
// cards in table order (a run from its low end up); wild[i] whether cards[i] stands in
// for another card; represents[i] the card it counts as, { suit, rank } (a set's wild
// card has the suit no natural card of the set has, or null when suits may repeat).
// A run's start is the position of its first card: 1 the ace below the two, 2–13 the
// two to the king, 14 the ace above the king (with wrap, positions go on round: 15 is
// the two again).
import { decodeCards, encodeCards, isJoker, rankOf, suitOf } from "../../js/cards/french-deck.js";

export const meldDefaults = Object.freeze({
  minLength: 3,
  sets: true,
  runs: true,
  // Sets: at most this many cards, natural cards of different suits (Scala 40), or any
  // suits (Burraco, with two decks: up to 8 natural cards and a wild one).
  maxSetSize: 4,
  setDistinctSuits: true,
  // Runs: the ace below the two (A-2-3), above the king (Q-K-A), round the corner
  // (K-A-2, only with wrap), and at most this long.
  aceLow: true,
  aceHigh: true,
  wrap: false,
  maxRunLength: 13,
  // Wild cards: jokers, twos too with pinella; at most maxWild in a meld, and at least
  // minNatural natural cards.
  jokers: true,
  pinella: false,
  maxWild: 1,
  minNatural: 1,
});

const settings = options => ({ ...meldDefaults, ...options });

// Whether a card may stand in for another (a joker; a two with pinella).
export const isWildCard = (card, options = meldDefaults) =>
  isJoker(card) ? settings(options).jokers : Boolean(settings(options).pinella) && rankOf(card) === 2;

const rankAt = position => ((position - 1) % 13 + 13) % 13 + 1;
const runFits = (start, length, options) => length <= Math.min(options.maxRunLength, options.wrap ? 13 : 14)
  && (options.wrap ? true : start >= (options.aceLow ? 1 : 2) && start + length - 1 <= (options.aceHigh ? 14 : 13));
const naturalAt = (card, suit, position) => !isJoker(card) && suitOf(card) === suit && rankOf(card) === rankAt(position);

// Places cards on a run's positions (each position one card): every card either at its
// own rank's position (natural) or, if it may, as a wild card. The placing with the
// fewest wild cards, as { cards, wild } in position order, or null.
function placeRun(cards, suit, positions, options) {
  if (cards.length !== positions.length) return null;
  const order = [...cards.keys()].sort((a, b) => Number(isWildCard(cards[a], options)) - Number(isWildCard(cards[b], options)));
  const taken = Array(positions.length).fill(-1);
  const wild = Array(positions.length).fill(false);
  let best = null;
  let wilds = 0;
  // Wild cards are interchangeable: each goes after the one before, so no two orders of
  // the same jokers are tried.
  let lastWild = -1;
  function visit(step) {
    if (best && wilds >= best.count) return;
    if (step === order.length) {
      best = { count: wilds, taken: [...taken], wild: [...wild] };
      return;
    }
    const card = cards[order[step]];
    for (let index = 0; index < positions.length; index++) {
      if (taken[index] < 0 && naturalAt(card, suit, positions[index])) {
        taken[index] = order[step];
        visit(step + 1);
        taken[index] = -1;
      }
    }
    if (!isWildCard(card, options)) return;
    const previous = lastWild;
    for (let index = previous + 1; index < positions.length; index++) {
      if (taken[index] >= 0) continue;
      taken[index] = order[step];
      wild[index] = true;
      wilds++;
      lastWild = index;
      visit(step + 1);
      lastWild = previous;
      wilds--;
      wild[index] = false;
      taken[index] = -1;
    }
  }
  visit(0);
  return best && { cards: best.taken.map(index => cards[index]), wild: best.wild };
}

const range = (start, length) => Array.from({ length }, (_, index) => start + index);
const wildCount = meld => meld.wild.filter(Boolean).length;
const meldLimits = (meld, options) => wildCount(meld) <= options.maxWild
  && meld.cards.length - wildCount(meld) >= Math.max(1, options.minNatural);

function runMeld(suit, start, placed, options) {
  const meld = {
    type: "run", suit, start: options.wrap ? ((start - 1) % 13 + 13) % 13 + 1 : start, cards: placed.cards, wild: placed.wild,
    represents: placed.cards.map((_, index) => ({ suit, rank: rankAt(start + index) })),
  };
  return meldLimits(meld, options) ? meld : null;
}

// Every way to read these cards as a run, each the placing with fewest wild cards for
// its suit and start; with ordered, only with the cards in the order given.
function runReadings(cards, options, ordered) {
  if (!options.runs || cards.length < options.minLength) return [];
  const suits = [...new Set(cards.filter(card => !isJoker(card)).map(suitOf))];
  const readings = [];
  for (const suit of suits) {
    for (let start = options.wrap ? 13 : 14; start >= 1; start--) {
      if (!runFits(start, cards.length, options)) continue;
      const positions = range(start, cards.length);
      let placed;
      if (ordered) {
        const wild = cards.map((card, index) => !naturalAt(card, suit, positions[index]));
        placed = cards.every((card, index) => !wild[index] || isWildCard(card, options)) ? { cards: [...cards], wild } : null;
      } else placed = placeRun(cards, suit, positions, options);
      const meld = placed && runMeld(suit, start, placed, options);
      if (meld) readings.push(meld);
    }
  }
  return readings;
}

// The suits a set's wild cards stand for: those none of its natural cards has, in order.
function setRepresents(rank, cards, wild, options) {
  const present = new Set(cards.filter((_, index) => !wild[index]).map(suitOf));
  const missing = [0, 1, 2, 3].filter(suit => !present.has(suit));
  let next = 0;
  return cards.map((card, index) => wild[index]
    ? { suit: options.setDistinctSuits ? missing[next++] ?? null : null, rank }
    : { suit: suitOf(card), rank });
}

function setMeld(rank, cards, options) {
  if (!options.sets || cards.length < options.minLength || cards.length > options.maxSetSize) return null;
  const wild = cards.map(card => isJoker(card) || rankOf(card) !== rank);
  if (cards.some((card, index) => wild[index] && !isWildCard(card, options))) return null;
  const suits = cards.filter((_, index) => !wild[index]).map(suitOf);
  if (options.setDistinctSuits && (new Set(suits).size !== suits.length || cards.length > 4)) return null;
  const meld = { type: "set", rank, cards: [...cards], wild, represents: setRepresents(rank, cards, wild, options) };
  return meldLimits(meld, options) ? meld : null;
}

function setReadings(cards, options) {
  const ranks = [...new Set(cards.filter(card => !isJoker(card)).map(rankOf))];
  return ranks.map(rank => setMeld(rank, cards, options)).filter(Boolean);
}

// Every valid reading of these cards as one meld: runs first (from the highest start),
// then sets. options.ordered: the cards are a run in the order given, low end first.
export function meldReadings(cards, options = {}) {
  const chosen = settings(options);
  if (!Array.isArray(cards) || new Set(cards).size !== cards.length) return [];
  const readings = [...runReadings(cards, chosen, Boolean(options.ordered)), ...setReadings(cards, chosen)];
  return readings.sort((a, b) => wildCount(a) - wildCount(b));
}

// The meld these cards make (the reading with the fewest wild cards, a run before a
// set), or null.
export const analyzeMeld = (cards, options = {}) => meldReadings(cards, options)[0] ?? null;
export const isValidMeld = (cards, options = {}) => analyzeMeld(cards, options) !== null;

// What a wild card at this index of a meld stands for, as { suit, rank }, or null if the
// card there is natural.
export const representedCard = (meld, index) => meld.wild[index] ? { ...meld.represents[index] } : null;

// The meld with more cards from a hand: a run grows at its ends (its cards keep their
// places, wild cards too), a set grows by cards of its rank. at: "low" or "high" to
// grow a run only at that end. The new meld, or null if the cards do not fit.
export function attachToMeld(meld, cards, options = {}, { at } = {}) {
  const chosen = settings(options);
  if (!cards.length || cards.some(card => meld.cards.includes(card)) || new Set(cards).size !== cards.length) return null;
  if (meld.type === "set") return setMeld(meld.rank, [...meld.cards, ...cards], chosen);
  let best = null;
  for (let low = 0; low <= cards.length; low++) {
    const high = cards.length - low;
    if ((at === "low" && high) || (at === "high" && low)) continue;
    const start = meld.start - low;
    const length = meld.cards.length + cards.length;
    if (!runFits(start, length, chosen)) continue;
    const positions = [...range(start, low), ...range(meld.start + meld.cards.length, high)];
    const placed = placeRun(cards, meld.suit, positions, chosen);
    if (!placed) continue;
    const merged = {
      cards: [...placed.cards.slice(0, low), ...meld.cards, ...placed.cards.slice(low)],
      wild: [...placed.wild.slice(0, low), ...meld.wild, ...placed.wild.slice(low)],
    };
    const grown = runMeld(meld.suit, start, merged, chosen);
    if (grown && (!best || wildCount(grown) < wildCount(best))) best = grown;
  }
  return best;
}

// Takes back a wild card from a meld on the table, putting in its place the natural
// card it stands for: { meld, freed } (freed the wild card, which goes to the hand), or
// null if the card stands for no wild card there. In a set, any card of its rank whose
// suit it lacks (any suit, if suits may repeat) replaces a wild one.
export function substituteWild(meld, card, options = {}) {
  const chosen = settings(options);
  if (isJoker(card) || meld.cards.includes(card)) return null;
  // A set's wild card stands for any suit the set lacks.
  const naturalSuits = meld.cards.filter((_, position) => !meld.wild[position]).map(suitOf);
  const index = meld.wild.findIndex((wild, position) => wild && (meld.type === "run"
    ? meld.represents[position].suit === suitOf(card) && meld.represents[position].rank === rankOf(card)
    : rankOf(card) === meld.rank && !(chosen.setDistinctSuits && naturalSuits.includes(suitOf(card)))));
  if (index < 0) return null;
  const cards = meld.cards.map((other, position) => position === index ? card : other);
  const wild = meld.wild.map((value, position) => position === index ? false : value);
  const replaced = meld.type === "run"
    ? { ...meld, cards, wild, represents: meld.represents.map(item => ({ ...item })) }
    : { ...meld, cards, wild, represents: setRepresents(meld.rank, cards, wild, chosen) };
  return { meld: replaced, freed: meld.cards[index] };
}

// Card values: ranks[rank] for a natural card (index 1 the ace … 13 the king); aceLow,
// if given, for an ace below the two in a run; joker: a number, or "represented" to
// count a wild card as the card it stands for; jokerInHand: a joker left in a hand
// (when joker is "represented"). A pinella counts as a two wherever it lies.
export const valueSchemes = Object.freeze({
  // Scala 40 and Ramino: aces 11 (1 in A-2-3), courts 10, others their number; a
  // joker as the card it replaces, 25 if left in the hand.
  scala40: Object.freeze({ ranks: [0, 11, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10], aceLow: 1, joker: "represented", jokerInHand: 25 }),
  // Burraco: jokers 30, twos 20, aces 15, eight to king 10, three to seven 5.
  burraco: Object.freeze({ ranks: [0, 15, 20, 5, 5, 5, 5, 5, 10, 10, 10, 10, 10, 10], joker: 30 }),
});

// A card's value in a hand (penalties at the end of a hand).
export function cardValue(card, scheme = valueSchemes.scala40) {
  if (isJoker(card)) return typeof scheme.joker === "number" ? scheme.joker : scheme.jokerInHand ?? 0;
  return scheme.ranks[rankOf(card)];
}

// A meld's points: Scala 40's 40 to open is the sum over the melds laid.
export function meldPoints(meld, scheme = valueSchemes.scala40) {
  return meld.cards.reduce((sum, card, index) => {
    // An ace below the two: first in its run, the two after it.
    const lowAce = meld.type === "run" && index === 0 && meld.represents[0].rank === 1 && meld.represents[1]?.rank === 2;
    if (meld.wild[index] && scheme.joker === "represented") {
      const { rank } = meld.represents[index];
      return sum + (lowAce && scheme.aceLow !== undefined ? scheme.aceLow : scheme.ranks[rank]);
    }
    if (meld.wild[index]) return sum + cardValue(card, scheme);
    return sum + (lowAce && scheme.aceLow !== undefined ? scheme.aceLow : scheme.ranks[rankOf(card)]);
  }, 0);
}

export const meldsPoints = (melds, scheme) => melds.reduce((sum, meld) => sum + meldPoints(meld, scheme), 0);
export const handPoints = (cards, scheme) => cards.reduce((sum, card) => sum + cardValue(card, scheme), 0);

// A meld from the table or a view, checked again: its cards read the same way.
export function validMeld(meld, options = {}) {
  if (!meld || typeof meld !== "object" || !Array.isArray(meld.cards) || !Array.isArray(meld.wild)) return false;
  let again;
  try {
    again = decodeMeld(encodeMeld(meld), options);
  } catch {
    return false;
  }
  return Boolean(again) && again.wild.every((value, index) => value === meld.wild[index]);
}

// A meld on the wire, short: ["r", suit, start, cards] or ["s", rank, cards], the
// cards as encodeCards writes them. decodeMeld reads it back (checking it), or null.
export const encodeMeld = meld => meld.type === "run"
  ? ["r", meld.suit, meld.start, encodeCards(meld.cards)] : ["s", meld.rank, encodeCards(meld.cards)];

export function decodeMeld(value, options = {}) {
  if (!Array.isArray(value)) return null;
  const run = value[0] === "r" && value.length === 4;
  if (!run && !(value[0] === "s" && value.length === 3)) return null;
  const cards = decodeCards(value.at(-1));
  if (!cards) return null;
  const chosen = settings(options);
  if (!run) return Number.isInteger(value[1]) ? setMeld(value[1], cards, chosen) : null;
  return meldReadings(cards, { ...options, ordered: true, sets: false })
    .find(meld => meld.suit === value[1] && meld.start === value[2]) ?? null;
}

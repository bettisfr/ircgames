// French cards as integers, for the rules: no DOM, so they load headless (as in Node).
//
// A card's id is copy * 54 + face. The face, 0..53, is suit * 13 + rank - 1 for the 52
// cards (suits in frenchSuits' order: hearts, diamonds, clubs, spades; rank 1 the ace,
// 11–13 jack, queen, king), 52 for the red joker and 53 for the black one. The copy
// tells apart the two (or more) decks of games such as Scala 40 and Burraco, so every
// card in play has its own id: with one deck the ids are 0..53, with two 0..107.
import { shuffle } from "./shuffle.js";

export const FACES = 54;
export const MAX_DECKS = 4;
export const RED_JOKER = 52;
export const BLACK_JOKER = 53;
// Suit indexes, as in french.js's frenchSuits.
export const HEARTS = 0;
export const DIAMONDS = 1;
export const CLUBS = 2;
export const SPADES = 3;
export const suitIds = ["hearts", "diamonds", "clubs", "spades"];

export const isFrenchCard = id => Number.isInteger(id) && id >= 0 && id < FACES * MAX_DECKS;
export const face = id => id % FACES;
export const copyOf = id => Math.floor(id / FACES);
export const isJoker = id => face(id) >= 52;
// Rank 1..13 and suit 0..3; null for a joker.
export const rankOf = id => isJoker(id) ? null : face(id) % 13 + 1;
export const suitOf = id => isJoker(id) ? null : Math.floor(face(id) / 13);
export const isRed = id => isJoker(id) ? face(id) === RED_JOKER : suitOf(id) < 2;
// The same card in another deck: same face, whatever the copy.
export const sameFace = (a, b) => face(a) === face(b);

export function frenchCard(suit, rank, copy = 0) {
  if (![0, 1, 2, 3].includes(suit) || !Number.isInteger(rank) || rank < 1 || rank > 13
    || !Number.isInteger(copy) || copy < 0 || copy >= MAX_DECKS) throw new RangeError("Unknown French card");
  return copy * FACES + suit * 13 + rank - 1;
}

export function joker(red = true, copy = 0) {
  if (!Number.isInteger(copy) || copy < 0 || copy >= MAX_DECKS) throw new RangeError("Unknown joker");
  return copy * FACES + (red ? RED_JOKER : BLACK_JOKER);
}

// n decks of 52 with jokers in all (at most two a deck: the first deck's red and black
// joker, then the second deck's, …), in order. Scala 40 and Burraco: decks(2, 4), 108.
// A stripped deck (Italian five-card poker): only ranks from lowestRank up, and aces.
export function decks(n = 1, jokers = 0, { lowestRank = 2 } = {}) {
  if (!Number.isInteger(n) || n < 1 || n > MAX_DECKS) throw new RangeError("1 to 4 decks");
  if (!Number.isInteger(jokers) || jokers < 0 || jokers > 2 * n) throw new RangeError("At most two jokers a deck");
  const cards = [];
  for (let copy = 0; copy < n; copy++) {
    for (let index = 0; index < 52; index++) {
      const rank = index % 13 + 1;
      if (rank === 1 || rank >= lowestRank) cards.push(copy * FACES + index);
    }
  }
  for (let index = 0; index < jokers; index++) cards.push(joker(index % 2 === 0, Math.floor(index / 2)));
  return cards;
}

// A shuffled deck, ready to deal.
export const shuffledDecks = (n = 1, jokers = 0, options) => shuffle(decks(n, jokers, options));

// Compact text for IRC views: one character for each card of the first deck (hearts
// A–M, diamonds N–Z, clubs a–m, spades n–z, jokers 0 red and 1 black), preceded by
// ".", ":" or "~" for a card of the second, third or fourth deck. A hand of 13 cards
// from two decks takes about 20 bytes, against about 45 as a JSON array of numbers.
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz01";
const copyMarks = ["", ".", ":", "~"];

export function encodeCards(cards) {
  if (!Array.isArray(cards) || !cards.every(isFrenchCard)) throw new RangeError("Not French cards");
  return cards.map(id => copyMarks[copyOf(id)] + alphabet[face(id)]).join("");
}

// The cards back from encodeCards, or null if the text is not a list of cards.
export function decodeCards(text) {
  if (typeof text !== "string" || text.length > 2 * FACES * MAX_DECKS) return null;
  const cards = [];
  let copy = 0;
  for (const char of text) {
    const mark = copyMarks.indexOf(char, 1);
    if (mark > 0) {
      if (copy) return null;
      copy = mark;
      continue;
    }
    const index = alphabet.indexOf(char);
    if (index < 0) return null;
    cards.push(copy * FACES + index);
    copy = 0;
  }
  return copy ? null : cards;
}

// A list of cards that could all be in play together: valid ids, none twice, each
// from one of the first `deckCount` decks.
export const validCards = (cards, deckCount = 1) => Array.isArray(cards)
  && cards.every(id => isFrenchCard(id) && copyOf(id) < deckCount) && new Set(cards).size === cards.length;

// A short name for logs and tests: "A♥", "10♠", "Q♦", "JK" (red joker "JK", black "jk").
const rankNames = [null, "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const suitSymbols = ["♥", "♦", "♣", "♠"];
export const shortName = id => isJoker(id) ? (face(id) === RED_JOKER ? "JK" : "jk") : rankNames[rankOf(id)] + suitSymbols[suitOf(id)];

// A hand in order: by suit (hearts, diamonds, clubs, spades, each low to high) or by
// rank (low to high, suits in order within a rank); jokers last. aceHigh: the ace after
// the king (else before the two). Copies of one card stay together.
export function sortCards(cards, by = "suit", { aceHigh = true } = {}) {
  const value = id => isJoker(id) ? 99 : rankOf(id) === 1 && aceHigh ? 14 : rankOf(id);
  const suit = id => isJoker(id) ? 9 : suitOf(id);
  return [...cards].sort((a, b) => Number(isJoker(a)) - Number(isJoker(b))
    || (by === "rank" ? value(a) - value(b) || suit(a) - suit(b) : suit(a) - suit(b) || value(a) - value(b))
    || face(a) - face(b) || a - b);
}

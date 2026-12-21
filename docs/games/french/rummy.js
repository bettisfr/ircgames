// A rummy turn, for Scala 40, Ramino and Burraco: draw from the stock or take from the
// discard pile, lay melds and attach cards (once opened), then discard to end the turn.
// Pure functions: each takes a state and returns the next one, or null if the move is
// not allowed; the game adds what is its own (Burraco's pozzetti, scores across hands).
//
// State: { hands, stock, discard (its top last), melds (each a melds.js meld with its
//   owner), turn, phase ("draw" or "play"), opened (per seat), taken (the card taken
//   from the discard pile this turn, or null), dealer, over, winner, penalties }
import { shuffledDecks } from "../../js/cards/french-deck.js";
import { shuffle } from "../../js/cards/shuffle.js";
import { analyzeMeld, attachToMeld, handPoints, meldDefaults, meldsPoints, substituteWild, valueSchemes } from "./melds.js";

export const rummyDefaults = Object.freeze({
  meld: meldDefaults,
  scheme: valueSchemes.scala40,
  // Points the first melds must reach together (Scala 40: 40), 0 for none.
  openingPoints: 40,
  // "top": take the top card; "all": take the whole pile (Burraco).
  takeDiscard: "top",
  // The card taken from the discard pile must be melded in the same turn (Scala 40).
  discardMustBeUsed: true,
  // The card taken from the discard pile may not go back on it the same turn.
  noDiscardTaken: true,
  // Attaching to melds before one's own opening, and to other players' melds.
  attachBeforeOpening: false,
  attachToOthers: true,
  // Taking back a joker from the table by putting the real card in its place.
  substitute: true,
  // A hand ends with a discard: melding may not leave the hand empty.
  mustDiscardToClose: true,
  // An empty stock takes the discard pile, but its top card, shuffled.
  reshuffleDiscard: true,
});

const settings = rules => ({ ...rummyDefaults, ...rules, meld: { ...meldDefaults, ...rules?.meld } });
const removeCards = (hand, cards) => hand.filter(card => !cards.includes(card));
const holds = (hand, cards) => cards.length > 0 && new Set(cards).size === cards.length && cards.every(card => hand.includes(card));

// A new hand: handSize cards each, dealt one at a time from the dealer's left, and one
// card face up on the discard pile; the dealer's left plays first. cards: a deck to
// deal from, already shuffled (else decks and jokers make one).
export function startRummy({ seats, handSize = 13, decks = 2, jokers = 4, dealer = 0, firstDiscard = true, cards } = {}) {
  const stock = cards ? [...cards] : shuffledDecks(decks, jokers);
  if (seats * handSize + Number(firstDiscard) > stock.length) throw new RangeError("Not enough cards");
  const hands = Array.from({ length: seats }, () => []);
  for (let round = 0; round < handSize; round++) {
    for (let offset = 1; offset <= seats; offset++) hands[(dealer + offset) % seats].push(stock.shift());
  }
  const discard = firstDiscard ? [stock.shift()] : [];
  return { hands, stock, discard, melds: [], turn: (dealer + 1) % seats, phase: "draw",
    opened: Array(seats).fill(false), taken: null, dealer, over: false, winner: null, penalties: null };
}

const playing = (state, seat, phase) => !state.over && state.turn === seat && state.phase === phase;

// Draws the stock's top card; an empty stock first takes the discard pile (all but its
// top card) shuffled, if the rules let it. null when there is nothing to draw.
export function drawFromStock(state, seat, rules) {
  const chosen = settings(rules);
  if (!playing(state, seat, "draw")) return null;
  const next = structuredClone(state);
  if (!next.stock.length && chosen.reshuffleDiscard && next.discard.length > 1) {
    next.stock = shuffle(next.discard.splice(0, next.discard.length - 1));
  }
  if (!next.stock.length) return null;
  next.hands[seat].push(next.stock.shift());
  next.phase = "play";
  return next;
}

// Takes the discard pile's top card (or, with takeDiscard "all", the whole pile).
export function takeDiscard(state, seat, rules) {
  const chosen = settings(rules);
  if (!playing(state, seat, "draw") || !state.discard.length) return null;
  const next = structuredClone(state);
  const taken = chosen.takeDiscard === "all" ? next.discard.splice(0) : [next.discard.pop()];
  next.hands[seat].push(...taken);
  next.taken = taken.at(-1);
  next.phase = "play";
  return next;
}

// Whether a hand could go on with these cards gone: one card must stay to discard.
const leavesDiscard = (state, seat, cards, chosen) => !chosen.mustDiscardToClose || state.hands[seat].length - cards.length >= 1;

// Lays new melds from the hand: groups is a list of card lists (or { cards, ordered }
// for a run in the order given). A player who has not opened must reach the opening
// points with them all together.
export function layMelds(state, seat, groups, rules) {
  const chosen = settings(rules);
  if (!playing(state, seat, "play") || !Array.isArray(groups) || !groups.length) return null;
  const lists = groups.map(group => Array.isArray(group) ? { cards: group, ordered: false } : group);
  const all = lists.flatMap(group => group.cards ?? []);
  if (!holds(state.hands[seat], all) || !leavesDiscard(state, seat, all, chosen)) return null;
  const melds = lists.map(group => analyzeMeld(group.cards, { ...chosen.meld, ordered: Boolean(group.ordered) }));
  if (melds.some(meld => !meld)) return null;
  if (!state.opened[seat] && chosen.openingPoints && meldsPoints(melds, chosen.scheme) < chosen.openingPoints) return null;
  const next = structuredClone(state);
  next.hands[seat] = removeCards(next.hands[seat], all);
  next.melds.push(...melds.map(meld => ({ ...meld, owner: seat })));
  next.opened[seat] = true;
  return next;
}

const mayTouch = (state, seat, meld, chosen) => meld && (meld.owner === seat || chosen.attachToOthers)
  && (state.opened[seat] || chosen.attachBeforeOpening);

// Attaches cards from the hand to a meld on the table (by its index in state.melds).
// at: "low" or "high" to grow a run at that end only.
export function attachCards(state, seat, meldIndex, cards, rules, { at } = {}) {
  const chosen = settings(rules);
  const meld = state.melds?.[meldIndex];
  if (!playing(state, seat, "play") || !mayTouch(state, seat, meld, chosen) || !holds(state.hands[seat], cards)
    || !leavesDiscard(state, seat, cards, chosen)) return null;
  const grown = attachToMeld(meld, cards, chosen.meld, { at });
  if (!grown) return null;
  const next = structuredClone(state);
  next.hands[seat] = removeCards(next.hands[seat], cards);
  next.melds[meldIndex] = { ...grown, owner: meld.owner };
  return next;
}

// Puts a card from the hand in place of the wild card it stands for, in a meld on the
// table; the wild card goes to the hand.
export function substituteJoker(state, seat, meldIndex, card, rules) {
  const chosen = settings(rules);
  const meld = state.melds?.[meldIndex];
  if (!chosen.substitute || !playing(state, seat, "play") || !mayTouch(state, seat, meld, chosen)
    || !state.hands[seat].includes(card)) return null;
  const done = substituteWild(meld, card, chosen.meld);
  if (!done) return null;
  const next = structuredClone(state);
  next.hands[seat] = [...removeCards(next.hands[seat], [card]), done.freed];
  next.melds[meldIndex] = { ...done.meld, owner: meld.owner };
  return next;
}

// Discards a card, ending the turn; the hand that goes out ends the deal, and every
// other hand's cards count against it (penalties, per seat; the winner's 0).
export function discardCard(state, seat, card, rules) {
  const chosen = settings(rules);
  if (!playing(state, seat, "play") || !state.hands[seat].includes(card)) return null;
  // The card taken from the pile: melded by now, if it must be; never straight back.
  if (state.taken !== null && ((chosen.discardMustBeUsed && state.hands[seat].includes(state.taken))
    || (chosen.noDiscardTaken && card === state.taken))) return null;
  const next = structuredClone(state);
  next.hands[seat] = removeCards(next.hands[seat], [card]);
  next.discard.push(card);
  next.taken = null;
  next.phase = "draw";
  next.turn = (seat + 1) % next.hands.length;
  if (!next.hands[seat].length) endHand(next, seat, chosen.scheme);
  return next;
}

// Ends the deal with this seat out (also for a game whose hand may close by melding).
export function endHand(state, winner, scheme = rummyDefaults.scheme) {
  state.over = true;
  state.winner = winner;
  state.turn = null;
  state.phase = null;
  state.penalties = handPenalties(state.hands, scheme);
  return state;
}

// What each hand's cards are worth at the end of a deal.
export const handPenalties = (hands, scheme = rummyDefaults.scheme) => hands.map(hand => handPoints(hand, scheme));

// The seats still in a game whose players drop out at a score (Scala 40: 101).
export const seatsInPlay = (scores, limit) => scores.map((score, seat) => score < limit ? seat : null).filter(seat => seat !== null);

import { fishing } from "./rules.js";
import { isView, readView } from "./views.js";

// What the pauses look at, from a view or from the host's whole board.
export const tableFacts = board => isView(board) ? readView(board)
  : { turn: board.turn, sizes: board.hands.map(hand => hand.length), table: board.table, last: board.last };

// Time before the next play after a trick, a capture or a fresh hand.
export const trickPause = 2200;
export const capturePause = 2500;
const dealPause = 1500;

export function trickLength(board) {
  return tableFacts(board).table.length;
}

// A fresh hand flies in from the deck card by card, then a back to each other seat
// (motion.js): no one plays before it has landed.
export function dealFlightMs(board) {
  const sizes = tableFacts(board).sizes;
  return 550 + 90 * (Math.max(...sizes) + sizes.length - 1) + 250;
}

function trickPauseDuration(_action, previous, next) {
  const seats = tableFacts(next).sizes.length;
  if (cardsInHands(next) > cardsInHands(previous) + seats) return dealFlightMs(next);
  return trickLength(previous) === seats - 1 && trickLength(next) === 0 ? trickPause : 0;
}

// Scopa: a capture pauses; so does the last card before a fresh hand of three, so
// it is seen on the table before the new cards come.
export const handSizes = board => tableFacts(board).sizes;
export const cardsInHands = board => handSizes(board).reduce((sum, size) => sum + size, 0);
export const newCapture = (previous, next) => {
  const before = tableFacts(previous).last;
  const after = tableFacts(next).last;
  return after?.length > 2 && before?.[1] !== after[1];
};
function capturePauseDuration(_action, previous, next) {
  if (newCapture(previous, next)) return capturePause;
  // The final discard must be visible too, before the remaining table cards are
  // awarded and the score replaces the table.
  if (tableFacts(previous).turn !== null && tableFacts(next).turn === null) return capturePause;
  return cardsInHands(next) > cardsInHands(previous) ? Math.max(dealPause, dealFlightMs(next)) : 0;
}

export const moveAnimationMs = kind => fishing(kind) ? capturePauseDuration : trickPauseDuration;

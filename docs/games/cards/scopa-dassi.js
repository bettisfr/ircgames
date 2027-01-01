// Scopa d'assi: the simple fishing game in which a card takes one table card of equal
// value, and an ace takes every card on the table.
//
// The rules chosen (with the user, 2027-01-01):
// - Three cards each and four face up on the table, as in scopa; for two players or
//   four in pairs. A layout with an ace in it is dealt again.
// - A card takes a table card of its value (no sums), and taking is compulsory when it
//   can, as in the other fishing games here.
// - An ace takes every card on the table. The game has no scope, so that capture is no
//   scopa. With an ace on the table, an ace takes only an ace.
// - An ace played on an empty table stays there.
// - At the end the cards left on the table go to the side that took last. The side with
//   more cards wins the deal (20 – 20: nobody); a match is one deal, or the best of
//   three or five, as in rubamazzo.
import { assoCaptures } from "./asso.js";
import { cardRules, deal, finished, matchTarget, rank, shuffle } from "./rules.js";

export const kind = "scopa-dassi";
const team = seat => seat % 2;
const ace = card => rank(card) === 1;

export function startScopaDassi(seats, opening = 0, scores = [0, 0], number = 1, rules = cardRules(kind)) {
  let hands, stock, table;
  do {
    hands = Array.from({ length: seats }, () => []);
    stock = shuffle();
    deal(stock, hands, 3, opening);
    table = stock.splice(0, 4);
  } while (table.some(ace));
  return { hands, stock, table, trump: null, opening, turn: opening, scores, number,
    won: [[], []], sweeps: [0, 0], lastCapture: null, breakdown: null, last: null, shown: [], rules };
}

function finish(state) {
  if (state.table.length && state.lastCapture !== null) state.won[team(state.lastCapture)].push(...state.table.splice(0));
  const [left, right] = state.won.map(pile => pile.length);
  state.breakdown = [[Number(left > right)], [Number(right > left)]];
  // Per side: the cards taken (the other two numbers are unused, as in rubamazzo).
  state.tally = state.won.map(pile => [pile.length, 0, 0]);
  state.scores = state.scores.map((score, side) => score + state.breakdown[side][0]);
  state.turn = null;
}

// A move is [card, cards taken]; "deal" from the host starts the next deal.
export function applyScopaDassi(board, seat, move, hostSeat = 0) {
  const seats = board.hands.length;
  if (board.breakdown) {
    if (move !== "deal" || seat !== hostSeat || finished(kind, board.scores, board.breakdown, matchTarget(kind, board.rules))) return null;
    return startScopaDassi(seats, (board.opening + 1) % seats, board.scores, board.number + 1, board.rules ?? cardRules(kind));
  }
  if (board.turn !== seat || !Array.isArray(move) || move.length !== 2 || !Array.isArray(move[1])) return null;
  const [card, taken] = move;
  if (!board.hands[seat].includes(card)) return null;
  const options = assoCaptures(board.table, card, false);
  const legal = options.length
    ? options.some(option => option.length === taken.length && option.every(other => taken.includes(other)))
    : !taken.length;
  if (!legal || new Set(taken).size !== taken.length) return null;
  const state = structuredClone(board);
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (taken.length) {
    state.table = state.table.filter(other => !taken.includes(other));
    state.won[team(seat)].push(card, ...taken);
    state.lastCapture = seat;
  } else state.table.push(card);
  state.last = [seat, card, ...taken];
  state.turn = (seat + 1) % seats;
  if (state.hands.some(hand => hand.length)) return state;
  if (state.stock.length) deal(state.stock, state.hands, 3, state.opening);
  else finish(state);
  return state;
}

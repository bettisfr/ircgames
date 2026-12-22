// Asso pigliatutto: scopa in which an ace takes every card on the table.
//
// The rules chosen (pagat.com, Scopa: "Asso pigliatutto" and "Scopa d'assi"):
// - Three cards each and four face up on the table, as in scopa; for two or four players.
//   A layout with an ace in it is dealt again, so no ace lies on the table at the start.
// - A card takes a table card of its value. Optionally it may take a sum, as in scopa.
// - An ace played on a table with no ace takes all its cards. That sweep is not a scopa.
// - With an ace on the table, an ace takes only an ace (the rule of equal value), and
//   clearing the table that way is a scopa, as in scopa.
// - An ace played on an empty table stays there.
// - Points as in scopa: cards, coins, settebello, primiera, scope and the re bello if
//   the table plays it; a match to 11, 21 or 31, or a single deal.
import { captureOptions, cardRules, deal, finished, fishingScore, fishingTally, matchTarget, rank, shuffle } from "./rules.js";

export const kind = "asso-pigliatutto";
const team = seat => seat % 2;
const ace = card => rank(card) === 1;

// What a card may take from the table: each capture as a list of table cards.
export function assoCaptures(table, card, sumCaptures = true) {
  if (ace(card) && table.length && !table.some(ace)) return [[...table]];
  return sumCaptures ? captureOptions(table, card) : table.filter(other => rank(other) === rank(card)).map(other => [other]);
}

// Whether this capture is an ace taking the whole table (never a scopa).
export const takesAll = (table, card, taken) => ace(card) && taken.length > 0 && !table.some(ace);

export function startAsso(seats, opening = 0, scores = [0, 0], number = 1, rules = cardRules(kind)) {
  let hands, stock, table;
  do {
    hands = Array.from({ length: seats }, () => []);
    stock = shuffle();
    deal(stock, hands, 3, opening);
    table = stock.splice(0, 4);
  } while (table.some(ace));
  return { hands, stock, table, trump: null, opening, turn: opening, scores, number,
    won: [[], []], sweeps: [0, 0], lastCapture: null, breakdown: null, last: null, shown: [], rules,
    sweepCards: [[], []] };
}

function finish(state) {
  if (state.table.length) state.won[team(state.lastCapture)].push(...state.table.splice(0));
  state.breakdown = fishingScore(state);
  state.tally = fishingTally(state);
  state.scores = state.scores.map((score, side) => score + state.breakdown[side].reduce((sum, value) => sum + value, 0));
  state.turn = null;
}

// A move is [card, cards taken]; "deal" from the host starts the next deal.
export function applyAsso(board, seat, move, hostSeat = 0) {
  const seats = board.hands.length;
  if (board.breakdown) {
    if (move !== "deal" || seat !== hostSeat || finished(kind, board.scores, board.breakdown, matchTarget(kind, board.rules))) return null;
    return startAsso(seats, (board.opening + 1) % seats, board.scores, board.number + 1, board.rules ?? cardRules(kind));
  }
  if (board.turn !== seat || !Array.isArray(move) || move.length !== 2 || !Array.isArray(move[1])) return null;
  const [card, taken] = move;
  if (!board.hands[seat].includes(card)) return null;
  const options = assoCaptures(board.table, card, board.rules?.sumCaptures);
  const legal = options.length
    ? options.some(option => option.length === taken.length && option.every(other => taken.includes(other)))
    : !taken.length;
  if (!legal || new Set(taken).size !== taken.length) return null;
  const state = structuredClone(board);
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (taken.length) {
    const all = takesAll(board.table, card, taken);
    state.table = state.table.filter(other => !taken.includes(other));
    state.won[team(seat)].push(card, ...taken);
    state.lastCapture = seat;
    if (!all && !state.table.length && (state.stock.length || state.hands.some(hand => hand.length))) {
      state.sweeps[team(seat)]++;
      state.sweepCards?.[team(seat)].push([card, ...taken]);
    }
  } else state.table.push(card);
  state.last = [seat, card, ...taken];
  state.turn = (seat + 1) % seats;
  if (state.hands.some(hand => hand.length)) return state;
  if (state.stock.length) deal(state.stock, state.hands, 3, state.opening);
  else finish(state);
  return state;
}

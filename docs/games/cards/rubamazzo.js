// Rubamazzo (rubamazzetto): take cards of equal value, and steal the other side's pile.
//
// The rules chosen (it.wikipedia.org, Rubamazzo, and the usual house rules):
// - Three cards each and four face up on the table; three more each whenever the hands
//   are empty, until the stock runs out. For two players, or four in pairs: partners
//   share one pile.
// - A card played takes one table card of the same value (no sums), or steals the
//   other side's whole pile if the pile's top card has its value. When it could do
//   either, the player chooses. Taking is compulsory: a card that can take or steal
//   cannot be just laid down.
// - The cards taken and then the card played go on the side's pile, face up: the card
//   played is its top, in sight of all. A pile stolen goes under the card played.
// - At the end the cards left on the table go to the side that took last.
// - The side with more cards wins the deal (20 – 20: nobody); a match is one deal, or
//   the best of three or five, as in briscola.
import { cardRules, deal, finished, matchTarget, rank, shuffle } from "./rules.js";

export const kind = "rubamazzo";
// A move that steals the pile: [card, steal].
export const steal = "steal";
const team = seat => seat % 2;

// What a card may do: steal (the other side's top has its value) and take each table
// card of its value ([card]). The pile tops are [side 0's, side 1's], null if empty.
export function rubamazzoOptions(table, tops, side, card) {
  const options = [];
  const top = tops?.[1 - side];
  if (Number.isInteger(top) && rank(top) === rank(card)) options.push(steal);
  for (const other of table) if (rank(other) === rank(card)) options.push([other]);
  return options;
}

export const pileTops = won => won.map(pile => pile.at(-1) ?? null);

export function startRubamazzo(seats, opening = 0, scores = [0, 0], number = 1, rules = cardRules(kind)) {
  const hands = Array.from({ length: seats }, () => []);
  const stock = shuffle();
  deal(stock, hands, 3, opening);
  const table = stock.splice(0, 4);
  // stolen: the cards the last move stole (0 when it stole nothing).
  return { hands, stock, table, trump: null, opening, turn: opening, scores, number,
    won: [[], []], sweeps: [0, 0], lastCapture: null, breakdown: null, last: null, shown: [], rules, stolen: 0 };
}

function finish(state) {
  if (state.table.length && state.lastCapture !== null) state.won[team(state.lastCapture)].push(...state.table.splice(0));
  const [left, right] = state.won.map(pile => pile.length);
  state.breakdown = [[Number(left > right)], [Number(right > left)]];
  // Per side: the cards taken (the other two numbers are unused here).
  state.tally = state.won.map(pile => [pile.length, 0, 0]);
  state.scores = state.scores.map((score, side) => score + state.breakdown[side][0]);
  state.turn = null;
}

// A move is [card, taken]: taken is [] to lay the card down, [table card] to take it,
// or "steal"; "deal" from the host starts the next deal.
export function applyRubamazzo(board, seat, move, hostSeat = 0) {
  const seats = board.hands.length;
  if (board.breakdown) {
    if (move !== "deal" || seat !== hostSeat || finished(kind, board.scores, board.breakdown, matchTarget(kind, board.rules))) return null;
    return startRubamazzo(seats, (board.opening + 1) % seats, board.scores, board.number + 1, board.rules ?? cardRules(kind));
  }
  if (board.turn !== seat || !Array.isArray(move) || move.length !== 2) return null;
  const [card, taken] = move;
  if (!board.hands[seat].includes(card)) return null;
  const side = team(seat);
  const options = rubamazzoOptions(board.table, pileTops(board.won), side, card);
  const legal = taken === steal ? options.includes(steal)
    : Array.isArray(taken) && (taken.length
      ? taken.length === 1 && options.some(option => Array.isArray(option) && option[0] === taken[0])
      : !options.length);
  if (!legal) return null;
  const state = structuredClone(board);
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  state.stolen = 0;
  if (taken === steal) {
    const robbed = state.won[1 - side];
    state.last = [seat, card, robbed.at(-1)];
    state.stolen = robbed.length;
    state.won[side].push(...robbed, card);
    state.won[1 - side] = [];
    state.lastCapture = seat;
  } else if (taken.length) {
    state.table = state.table.filter(other => other !== taken[0]);
    state.won[side].push(taken[0], card);
    state.last = [seat, card, taken[0]];
    state.lastCapture = seat;
  } else {
    state.table.push(card);
    state.last = [seat, card];
  }
  state.turn = (seat + 1) % seats;
  if (state.hands.some(hand => hand.length)) return state;
  if (state.stock.length) deal(state.stock, state.hands, 3, state.opening);
  else finish(state);
  return state;
}

// The rubamazzo part of a player's view: the tops of the piles and the last steal.
export const rubamazzoView = board => ({ tops: pileTops(board.won), stolen: board.stolen ?? 0 });

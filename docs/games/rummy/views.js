// What each rummy player may see, short enough for IRC, and checks for boards and views
// received over IRC. A view is an array (readView names its fields):
//   [turn, phase (0 draw, 1 play, null), hand sizes, own hand, stock size, discard pile
//    (Scala 40 and Ramino: its top card; Burraco: all of it), discard size, melds,
//    opened (a bit a seat), the discard taken this turn, scores, dealer, deal number,
//    seats out (a bit a seat), last move, the hand's summary once over, pozzetti
//    (Burraco: [left, taken by side, a bit each]; else 0), the match's winner, the backs
//    in sight (the first card of the stock, then of each pozzetto left: a bit each, set
//    if it is of the second deck, whose back is red)]
// Cards travel as french-deck.js's encodeCards text; a meld as its owner's digit and
// its cards in table order (a run from its low end), which read back as one meld.
import { copyOf, decodeCards, encodeCards, validCards } from "../../js/cards/french-deck.js";
import { meldReadings, validMeld } from "../french/melds.js";
import { isBurraco, KINDS, kindRules, meldOptions, sideCount, TOTAL_CARDS } from "./rules.js";

const lastCodes = new Set(["s", "p", "b", "m", "a", "w", "d"]);
const bits = flags => flags.reduce((mask, flag, index) => mask | (flag ? 1 << index : 0), 0);
const flags = (mask, count) => Array.from({ length: count }, (_, index) => Boolean((mask >> index) & 1));
const seatIndex = (value, count) => Number.isInteger(value) && value >= 0 && value < count;
const phases = { draw: 0, play: 1 };

export const encodeViewMeld = meld => `${meld.owner}${encodeCards(meld.cards)}`;

// A meld from a view: its owner and its cards, read as a run in their order or as a
// set; null if they make no meld.
export function decodeViewMeld(text, kind, owners) {
  if (typeof text !== "string" || text.length < 4 || text.length > 30) return null;
  const owner = Number(text[0]);
  const cards = decodeCards(text.slice(1));
  if (!seatIndex(owner, owners) || !cards || !validCards(cards, 2)) return null;
  const meld = meldReadings(cards, { ...meldOptions(kind), ordered: true })[0];
  return meld ? { ...meld, owner } : null;
}

export function privateView(board, seat) {
  const { kind } = board;
  const burraco = isBurraco(kind);
  const over = board.over;
  const summary = !board.summary ? null : burraco
    ? [board.summary.closer, board.summary.tally.map(line => [line.points, line.clean, line.dirty, line.close, line.pozzetto, line.hand, line.total]),
      board.hands.map(encodeCards)]
    : [board.summary.closer, board.summary.penalties, Number(board.summary.double), board.hands.map(encodeCards)];
  return [
    board.turn, over ? null : phases[board.phase], board.hands.map(hand => hand.length),
    encodeCards(board.hands[seat] ?? []), board.stock.length,
    encodeCards(burraco ? board.discard : board.discard.slice(-1)), board.discard.length,
    board.melds.map(encodeViewMeld), bits(board.opened),
    board.taken === null ? "" : encodeCards([board.taken]), board.scores, board.dealer, board.number, bits(board.out),
    board.last, summary, burraco ? [board.pozzetti.length, bits(board.pozzettoTaken)] : 0, board.champion,
    bits([board.stock, ...(burraco ? board.pozzetti : [])].map(pile => pile.length > 0 && copyOf(pile[0]) === 1)),
  ];
}

const fields = ["turn", "phase", "sizes", "hand", "stock", "discard", "discardCount", "melds", "opened", "taken",
  "scores", "dealer", "number", "out", "last", "summary", "pozzetti", "champion", "backs"];
export const isView = board => Array.isArray(board);

// A view, by name and decoded: cards as ids, melds as melds.js melds with their owner.
export function readView(kind, view) {
  const raw = Object.fromEntries(fields.map((field, index) => [field, view[index]]));
  const seats = raw.sizes.length;
  const burraco = isBurraco(kind);
  const [stockRed, ...pozzettiRed] = flags(raw.backs, 1 + (burraco ? raw.pozzetti[0] : 0));
  const summary = raw.summary && (burraco
    ? { closer: raw.summary[0], tally: raw.summary[1].map(([points, clean, dirty, close, pozzetto, hand, total]) =>
      ({ points, clean, dirty, close, pozzetto, hand, total })), hands: raw.summary[2].map(decodeCards) }
    : { closer: raw.summary[0], penalties: raw.summary[1], double: Boolean(raw.summary[2]), hands: raw.summary[3].map(decodeCards) });
  return {
    kind, turn: raw.turn, phase: raw.phase === null ? null : raw.phase ? "play" : "draw", sizes: raw.sizes,
    hand: decodeCards(raw.hand), stock: raw.stock, discard: decodeCards(raw.discard), discardCount: raw.discardCount,
    melds: raw.melds.map(text => decodeViewMeld(text, kind, sideCount(kind, seats))),
    opened: flags(raw.opened, seats), taken: raw.taken ? decodeCards(raw.taken)[0] : null,
    scores: raw.scores, dealer: raw.dealer, number: raw.number, out: flags(raw.out, seats), last: raw.last,
    summary, over: raw.summary !== null, champion: raw.champion, stockRed,
    pozzetti: burraco ? { left: raw.pozzetti[0], red: pozzettiRed, taken: flags(raw.pozzetti[1], 2) } : null,
  };
}

// The host's board or a guest's view, read as this seat sees it.
export const asView = (kind, board, seat) => readView(kind, isView(board) ? board : privateView(board, Math.max(seat, 0)));

const encoded = (value, max) => typeof value === "string" && value.length <= 2 * max && decodeCards(value) !== null
  && decodeCards(value).length <= max && validCards(decodeCards(value), 2);
const validLast = (value, count) => value === null || (Array.isArray(value) && value.length >= 2 && value.length <= 3
  && seatIndex(value[0], count) && lastCodes.has(value[1])
  && (value.length === 2 || value[2] === "z" || (value[1] === "p" && Number.isInteger(value[2]) && value[2] > 0 && value[2] <= TOTAL_CARDS)));
const score = value => Number.isSafeInteger(value) && Math.abs(value) < 1e6;
const tallyLine = line => Array.isArray(line) && line.length === 7 && line.every(score)
  && line[1] >= 0 && line[2] >= 0 && [0, 100].includes(line[3]) && [0, -100].includes(line[4]) && line[5] >= 0
  && line[6] === line[0] + 200 * line[1] + 100 * line[2] + line[3] + line[4] - line[5];

function validSummary(kind, value, count) {
  if (value === null) return true;
  if (!Array.isArray(value) || !(value[0] === null || seatIndex(value[0], count))) return false;
  const hands = value.at(-1);
  if (!Array.isArray(hands) || hands.length !== count || !hands.every(hand => encoded(hand, TOTAL_CARDS))) return false;
  if (isBurraco(kind)) return value.length === 3 && Array.isArray(value[1]) && value[1].length === 2 && value[1].every(tallyLine);
  return value.length === 4 && Array.isArray(value[1]) && value[1].length === count
    && value[1].every(points => points === null || (Number.isInteger(points) && points >= 0 && points <= 2 * 25 * TOTAL_CARDS))
    && (value[2] === 0 || value[2] === 1);
}

export function validView(kind, view, seat, count) {
  if (!KINDS.includes(kind) || !Array.isArray(view) || view.length !== fields.length || ![2, 4].includes(count)) return false;
  const [turn, phase, sizes, hand, stock, discard, discardCount, melds, opened, taken, scores, dealer, number, out, last,
    summary, pozzetti, champion, backs] = view;
  const burraco = isBurraco(kind);
  const sides = sideCount(kind, count);
  if (!Array.isArray(sizes) || sizes.length !== count || !sizes.every(size => Number.isInteger(size) && size >= 0 && size <= TOTAL_CARDS)
    || !encoded(hand, TOTAL_CARDS) || (seat >= 0 && decodeCards(hand).length !== sizes[seat]) || (seat < 0 && hand !== "")
    || !Number.isInteger(stock) || stock < 0 || !encoded(discard, TOTAL_CARDS) || !Number.isInteger(discardCount) || discardCount < 0
    || decodeCards(discard).length !== (burraco ? discardCount : Math.min(1, discardCount))
    || !Array.isArray(melds) || melds.length > 40 || !Number.isInteger(opened) || opened < 0 || opened >= 1 << count
    || !(taken === "" || (encoded(taken, 1) && decodeCards(taken).length === 1))
    || !Array.isArray(scores) || scores.length !== sides || !scores.every(value => score(value) && (burraco || value >= 0))
    || !seatIndex(dealer, count) || !Number.isInteger(number) || number < 1
    || !Number.isInteger(out) || out < 0 || out >= 1 << count || !validLast(last, count) || !validSummary(kind, summary, count)
    || !(champion === null || seatIndex(champion, sides))) return false;
  const over = summary !== null;
  if (over ? turn !== null || phase !== null : !seatIndex(turn, count) || (phase !== 0 && phase !== 1) || (out >> turn) & 1) return false;
  if (champion !== null && !over) return false;
  if (burraco ? !(Array.isArray(pozzetti) && pozzetti.length === 2 && [0, 1, 2].includes(pozzetti[0])
    && Number.isInteger(pozzetti[1]) && pozzetti[1] >= 0 && pozzetti[1] < 4
    && pozzetti[0] + Number(Boolean(pozzetti[1] & 1)) + Number(Boolean(pozzetti[1] & 2)) === 2) : pozzetti !== 0) return false;
  if (!Number.isInteger(backs) || backs < 0 || backs >= 2 << (burraco ? pozzetti[0] : 0) || (!stock && backs & 1)) return false;
  const decoded = melds.map(text => decodeViewMeld(text, kind, sides));
  if (decoded.some(meld => !meld)) return false;
  // Every card seen once, and all of them accounted for.
  const seen = [...decodeCards(hand), ...decodeCards(discard), ...decoded.flatMap(meld => meld.cards)];
  if (new Set(seen).size !== seen.length) return false;
  const total = sizes.reduce((sum, size) => sum + size, 0) + stock + discardCount
    + decoded.reduce((sum, meld) => sum + meld.cards.length, 0) + (burraco ? pozzetti[0] * kindRules.burraco.handSize : 0);
  return total === TOTAL_CARDS;
}

// The host's whole board, as kept in the browser and read back.
export function validBoard(kind, board, count) {
  if (!board || typeof board !== "object" || Array.isArray(board) || board.kind !== kind || ![2, 4].includes(count)) return false;
  const burraco = isBurraco(kind);
  const sides = sideCount(kind, count);
  const list = value => Array.isArray(value) && value.every(card => Number.isInteger(card));
  const perSeat = (value, check) => Array.isArray(value) && value.length === count && value.every(check);
  if (!perSeat(board.hands, list) || !list(board.stock) || !list(board.discard) || !Array.isArray(board.melds)
    || !perSeat(board.opened, value => typeof value === "boolean") || !perSeat(board.out, value => typeof value === "boolean")
    || !perSeat(board.openedOn, value => Number.isInteger(value) && value >= -1)
    || !Array.isArray(board.scores) || board.scores.length !== sides || !board.scores.every(score)
    || !seatIndex(board.dealer, count) || !Number.isInteger(board.number) || board.number < 1
    || !Number.isInteger(board.turns) || board.turns < 0 || typeof board.over !== "boolean"
    || !(board.champion === null || seatIndex(board.champion, sides)) || !validLast(board.last, count)
    || !(board.taken === null || Number.isInteger(board.taken))) return false;
  if (board.over ? board.turn !== null || board.phase !== null || !board.summary
    : !seatIndex(board.turn, count) || board.out[board.turn] || !["draw", "play"].includes(board.phase) || board.summary !== null) return false;
  if (!board.melds.every(meld => seatIndex(meld?.owner, sides) && validMeld(meld, meldOptions(kind)))) return false;
  if (burraco && !(Array.isArray(board.pozzetti) && board.pozzetti.length <= 2 && board.pozzetti.every(list)
    && board.pozzetti.every(cards => cards.length === kindRules.burraco.handSize)
    && Array.isArray(board.pozzettoTaken) && board.pozzettoTaken.length === 2
    && board.pozzetti.length + board.pozzettoTaken.filter(Boolean).length === 2)) return false;
  const all = [...board.hands.flat(), ...board.stock, ...board.discard, ...board.melds.flatMap(meld => meld.cards),
    ...(burraco ? board.pozzetti.flat() : [])];
  return all.length === TOTAL_CARDS && validCards(all, 2);
}

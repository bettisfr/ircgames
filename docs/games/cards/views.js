// What each card player may see, and checks for boards and views received over IRC.
// A view is [turn, scores, breakdown, hand sizes, own hand, table, trump, stock size,
// last play, deal number, revealed cards, and for tressette { target, accusi, declared }
// (the table's rules and the declarations so far)].
import { validCall } from "./parlate.js";
import { scoreSides } from "./scoring.js";
import { traversoneTargets } from "./traversone.js";
import { rubamazzoView } from "./rubamazzo.js";

const isCard = card => Number.isInteger(card) && card >= 0 && card < 40;
const cards = value => Array.isArray(value) && value.length <= 40 && value.every(isCard);
const points = value => Number.isSafeInteger(value) && value >= 0;
// Scores, and anything kept per side, have one entry per side: two (teams, or the two
// players), or one per seat in a game scored per player (scoring.js).
const scores = (value, sides = 2) => Array.isArray(value) && value.length === sides && value.every(points);
const scoreDetails = (value, sides = 2) => value === null || (Array.isArray(value) && value.length === sides
  && value.every(line => Array.isArray(line) && [1, 2, 5, 6].includes(line.length) && line.every(points)));
// Declarations: per seat, null before the first card, else a list of
// [0, suit, 3] (napoletana) or [1, rank 1–3, 3 or 4] (three or four of a kind), a
// three with the suit it lacks after it (older boards have none).
const isSuit = value => Number.isInteger(value) && value >= 0 && value < 4;
const declaration = item => Array.isArray(item) && (item[0] === 0
  ? item.length === 3 && isSuit(item[1]) && item[2] === 3
  : item[0] === 1 && [1, 2, 3].includes(item[1]) && (item.length === 3 ? [3, 4].includes(item[2])
    : item.length === 4 && item[2] === 3 && isSuit(item[3])));
const declared = (value, count) => Array.isArray(value) && value.length === count
  && value.every(list => list === null || (Array.isArray(list) && list.length <= 19 && list.every(declaration)));
const validRules = (kind, value) => value !== null && typeof value === "object" && (kind === "briscola" || kind === "rubamazzo" || kind === "scopa-dassi"
  ? Object.keys(value).length === 1 && [1, 3, 5].includes(value.bestOf)
  // Traversone: only the points to reach (traversone.js).
  : kind === "traversone" ? Object.keys(value).length === 1 && traversoneTargets.includes(value.target)
  : kind === "tressette"
    ? [0, 21, 31, 41].includes(value.target) && ["none", "initial", "always"].includes(value.accusi)
      && (Object.keys(value).length === 2 || (Object.keys(value).length === 3 && typeof value.parlate === "boolean"))
    : [0, 11, 21, 31].includes(value.target) && typeof value.reBello === "boolean"
      && (Object.keys(value).length === 2 || (kind === "asso-pigliatutto" && Object.keys(value).length === 3 && typeof value.sumCaptures === "boolean")));
// A finished scopa deal: per side, cards taken, coins taken and the primiera.
// A finished deal, per side: in scopa cards, coins and primiera; in briscola and
// tressette cards, their points (thirds in tressette) and the last trick.
const validTally = (value, sides = 2) => Array.isArray(value) && value.length === sides && value.every(line => Array.isArray(line)
  && line.length === 3 && line.every(number => Number.isInteger(number) && number >= 0 && number <= 120));
// Scopa: each sweep's cards, per side (older boards have none).
const sweepCards = (value, sides = 2) => Array.isArray(value) && value.length === sides && value.every(side => Array.isArray(side)
  && side.length <= 20 && side.every(sweep => cards(sweep) && sweep.length >= 2));
const withTally = (value, keys, sides = 2) => Object.keys(value).every(key => [...keys, "tally", "captured", "sweeps", "won", "sweepCards"].includes(key))
  && (value.sweepCards === undefined || sweepCards(value.sweepCards, sides))
  && (value.won === undefined || (Array.isArray(value.won) && value.won.length === sides && value.won.every(cards)
    && new Set(value.won.flat()).size === value.won.flat().length))
  && (value.sweeps === undefined || (scores(value.sweeps, sides) && value.sweeps.every(count => count <= 40)))
  && (value.tally === undefined || validTally(value.tally, sides))
  && (value.captured === undefined || (scores(value.captured, sides) && value.captured.reduce((a, b) => a + b, 0) <= 40));
// The rules in a view: briscola's { bestOf }, tressette's { target, accusi, declared },
// scopa's and scopone's { target, reBello, tally once a deal is over }.
const validExtra = (kind, value, count, sides = 2) => value !== null && typeof value === "object" && (kind === "briscola" || kind === "scopa-dassi"
  ? validRules(kind, { bestOf: value.bestOf }) && withTally(value, ["bestOf"], sides)
  : kind === "traversone" ? validRules(kind, { target: value.target }) && withTally(value, ["target"], sides)
  // Rubamazzo: also the top card of each side's pile (null if empty) and how many
  // cards the last move stole.
  : kind === "rubamazzo"
  ? validRules(kind, { bestOf: value.bestOf }) && withTally(value, ["bestOf", "tops", "stolen"])
    && Array.isArray(value.tops) && value.tops.length === 2 && value.tops.every(top => top === null || isCard(top))
    && Number.isInteger(value.stolen) && value.stolen >= 0 && value.stolen < 40
  : kind === "asso-pigliatutto"
  ? validRules(kind, { target: value.target, reBello: value.reBello, ...(value.sumCaptures !== undefined ? { sumCaptures: value.sumCaptures } : {}) })
    && withTally(value, ["target", "reBello", "sumCaptures"])
  : kind !== "tressette"
  ? validRules(kind, { target: value.target, reBello: value.reBello }) && withTally(value, ["target", "reBello"], sides)
  : validRules(kind, { target: value.target, accusi: value.accusi })
    && withTally(value, ["target", "accusi", "declared", "parlate", "call", "lastCall", "calls"], sides)
    && (value.calls === undefined || spokenAll(value.calls, count))
    && (value.parlate === undefined || typeof value.parlate === "boolean")
    && (value.call === undefined || spoken(value.call, count)) && (value.lastCall === undefined || spoken(value.lastCall, count))
    && (value.declared === undefined || declared(value.declared, count)));
// Every call of the deal: [seat, card led, call], at most one a trick.
const spokenAll = (value, count) => Array.isArray(value) && value.length <= 20 && value.every(item => Array.isArray(item)
  && item.length === 3 && seatIndex(item[0], count) && isCard(item[1]) && validCall(item[2]));
// What the leader of a trick said (parlate.js): [seat, call], or null.
const spoken = (value, count) => value === null || (Array.isArray(value) && value.length === 2
  && seatIndex(value[0], count) && validCall(value[1]));
const seatIndex = (value, count) => Number.isInteger(value) && value >= 0 && value < count;
// The last play: [seat, card, ...taken] in scopa; [winner, card of each seat, leader]
// in a trick (older boards have no leader).
const lastPlay = (value, count) => value === null || (Array.isArray(value) && value.length >= 2
  && seatIndex(value[0], count) && cards(value.slice(1)));

export function validBoard(board, count, kind) {
  const sides = scoreSides(kind, count);
  if (!board || ![2, 4].includes(count) || !Array.isArray(board.hands) || board.hands.length !== count
      || !board.hands.every(cards) || !cards(board.stock) || !cards(board.table)
      || !Array.isArray(board.won) || board.won.length !== sides || !board.won.every(cards)
      || !scores(board.scores, sides) || !scores(board.sweeps, sides) || !scoreDetails(board.breakdown, sides)
      || !seatIndex(board.opening, count) || !(board.turn === null ? board.breakdown !== null : seatIndex(board.turn, count))
      || !(board.trump === null || isCard(board.trump)) || !lastPlay(board.last, count)
      || !(board.lastCapture === null || seatIndex(board.lastCapture, count)) || !points(board.number) || !cards(board.shown)
      || !(board.accusi === undefined || declared(board.accusi, count))
      || !(board.call === undefined || spoken(board.call, count)) || !(board.lastCall === undefined || spoken(board.lastCall, count))
      || !(board.calls === undefined || spokenAll(board.calls, count))
      || !(board.plays === undefined || (Array.isArray(board.plays) && board.plays.length === count && board.plays.every(cards)))
      || !(board.rules === undefined || (kind ? [kind] : ["briscola", "tressette", "scopa", "asso-pigliatutto"]).some(game => validRules(game, board.rules)))
      || !(board.tally === undefined || validTally(board.tally, sides))
      || !(board.sweepCards === undefined || sweepCards(board.sweepCards, sides))) return false;
  const all = [...board.hands.flat(), ...board.stock, ...board.table, ...board.won.flat()];
  return all.length === 40 && new Set(all).size === 40;
}

export function canSeePartner(kind, seats, seat, stock) {
  return kind === "briscola" && seats === 4 && seatIndex(seat, seats) && stock === 0;
}

// A player's view travels as an array, to keep IRC messages short; the code reads it
// by name, through readView (and asView, which also takes the host's whole board).
const viewFields = ["turn", "totals", "breakdown", "sizes", "hand", "table", "trump", "stock",
  "last", "number", "revealed", "extra"];
export const readView = view => Object.fromEntries(viewFields.map((field, index) => [field, view[index]]));
const packView = fields => viewFields.slice(0, fields.extra === undefined ? -1 : undefined).map(field => fields[field]);
// Guests hold views (arrays); the host holds the whole board (an object).
export const isView = board => Array.isArray(board);
export const asView = (kind, board, seat = 0) => readView(isView(board) ? board : privateView(kind, board, seat));

export function privateView(kind, board, seat) {
  const revealed = canSeePartner(kind, board.hands.length, seat, board.stock.length)
    ? board.hands[(seat + 2) % 4] : board.shown;
  return packView({
    turn: board.turn, totals: board.scores, breakdown: board.breakdown, sizes: board.hands.map(hand => hand.length),
    hand: board.hands[seat] ?? [], table: board.table, trump: board.trump, stock: board.stock.length,
    last: board.last, number: board.number, revealed, extra: viewRules(kind, board),
  });
}

function viewRules(kind, board) {
  const tally = { captured: board.won.map(cards => cards.length), ...(board.tally ? { tally: board.tally, won: board.won, ...(board.sweepCards ? { sweepCards: board.sweepCards } : {}) } : {}) };
  if (kind === "briscola" || kind === "scopa-dassi") return board.rules ? { bestOf: board.rules.bestOf, ...tally } : undefined;
  if (kind === "traversone") return board.rules ? { target: board.rules.target, ...tally } : undefined;
  if (kind === "rubamazzo") return board.rules ? { bestOf: board.rules.bestOf, ...rubamazzoView(board), ...tally } : undefined;
  if (kind === "scopa" || kind === "scopone" || kind === "asso-pigliatutto") return board.rules
    ? { target: board.rules.target, reBello: board.rules.reBello, ...(kind === "asso-pigliatutto" && board.rules.sumCaptures !== undefined ? { sumCaptures: board.rules.sumCaptures } : {}), sweeps: board.sweeps, ...tally } : undefined;
  if (kind !== "tressette" || !(board.rules || board.accusi)) return undefined;
  return {
    target: board.rules?.target ?? 21, accusi: board.rules?.accusi ?? "initial",
    ...(board.accusi ? { declared: board.accusi } : {}),
    ...(board.call !== undefined ? { parlate: true, call: board.call, lastCall: board.lastCall, calls: board.calls ?? [] } : {}), ...tally,
  };
}

export function validView(kind, view, seat, count) {
  if (!Array.isArray(view) || (view.length !== 11 && view.length !== 12)) return false;
  const { turn, totals, breakdown, sizes, hand, table, trump, stock, last, number, revealed, extra } = readView(view);
  const sides = scoreSides(kind, count);
  if (view.length === 12 && !validExtra(kind, extra, count, sides)) return false;
  return (turn === null ? breakdown !== null : seatIndex(turn, count)) && scores(totals, sides)
    && scoreDetails(breakdown, sides) && Array.isArray(sizes) && sizes.length === count
    && sizes.every(size => Number.isInteger(size) && size >= 0 && size <= 10)
    && cards(hand) && hand.length === sizes[seat] && new Set(hand).size === hand.length && cards(table)
    && (trump === null || isCard(trump)) && points(stock) && stock <= 40
    && lastPlay(last, count) && points(number) && cards(revealed)
    && (!revealed.length || kind === "tressette" || (canSeePartner(kind, count, seat, stock)
      && revealed.length === sizes[(seat + 2) % 4] && new Set(revealed).size === revealed.length
      && revealed.every(card => !hand.includes(card) && !table.includes(card))));
}

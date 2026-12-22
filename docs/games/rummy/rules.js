// The rummy family's matches: Scala 40, Ramino and Burraco, on french/rummy.js's turn
// (draw, meld, attach, discard) and french/melds.js's melds. Pure functions over the
// host's whole board; views.js makes what each player may see.
//
// Scala 40 (two decks and four jokers, 13 cards each): the first melds of a player
//   must be worth 40 together (aces 11, or 1 in A-2-3; courts 10; a joker as the card
//   it stands for); the top discard may be taken only to meld it in the same turn (so
//   a player who has not opened takes it only to open), so it cannot be taken when
//   there is no way to use it, and may be put back; once opened, a player attaches to
//   any meld and takes back a joker by putting the card it stands for in its place.
//   One wild card a meld; sets of different suits, at most four; runs with the ace low (A-2-3) or high (Q-K-A),
//   never round the corner. A hand closes by discarding the last card; the others pay
//   what their cards are worth (a joker 25). At 101 a player is out; the last one in
//   wins.
// Ramino: the same, but any meld opens (no 40), the top discard may be taken freely
//   (never discarded again in that turn), and closing in one turn without having
//   melded before ("in mano") doubles what the others pay.
// Burraco (11 cards each and two pozzetti of 11): partners share their melds; jokers
//   and twos (pinelle) are wild, one a meld; sets of any suits (no set of twos); runs
//   up to 14 cards, ace low or high. The whole discard pile is taken. A side's first
//   player to empty the hand takes a pozzetto: at once and plays on if by melding, on
//   the next turn if by discarding. A side closes by discarding its last card once it
//   has taken its pozzetto and has a burraco (seven or more cards: clean 200, with a
//   wild card 100); a hand never empties otherwise. Putting the card a wild one stands
//   for into a run moves the wild card to an end. A hand also ends when the stock is
//   empty after a turn. Scores: the melded cards (joker 30, two 20, ace 15, eight to
//   king 10, three to seven 5), the burraco bonuses, 100 for closing, less the cards
//   left in the hands and 100 for a pozzetto never taken; 2005 wins.
import { encodeCards, decodeCards, isJoker, rankOf } from "../../js/cards/french-deck.js";
import { attachToMeld, handPoints, isValidMeld, isWildCard, meldDefaults, meldPoints, substituteWild, valueSchemes } from "../french/melds.js";
import { attachCards, discardCard, drawFromStock, handPenalties, layMelds, rummyDefaults, seatsInPlay,
  startRummy, substituteJoker, takeDiscard } from "../french/rummy.js";
import { canUseDiscard } from "./take.js";

export const KINDS = ["scala-40", "ramino", "burraco"];
export const TOTAL_CARDS = 108;

const scala40Rules = Object.freeze({
  ...rummyDefaults, meld: meldDefaults, scheme: valueSchemes.scala40, openingPoints: 40,
  takeDiscard: "top", discardMustBeUsed: true,
});
const raminoRules = Object.freeze({ ...scala40Rules, openingPoints: 0, discardMustBeUsed: false });
const burracoRules = Object.freeze({
  ...rummyDefaults, scheme: valueSchemes.burraco, openingPoints: 0, takeDiscard: "all",
  discardMustBeUsed: false, attachBeforeOpening: true, attachToOthers: true, substitute: false,
  mustDiscardToClose: false, reshuffleDiscard: false,
  meld: Object.freeze({ ...meldDefaults, pinella: true, setDistinctSuits: false, maxSetSize: 9, maxRunLength: 14 }),
});

// Each game's rules: rummy.js's turn, and the match around it.
export const kindRules = Object.freeze({
  "scala-40": Object.freeze({ turn: scala40Rules, handSize: 13, limit: 101, canReturn: true, inHandDouble: false }),
  ramino: Object.freeze({ turn: raminoRules, handSize: 13, limit: 101, canReturn: false, inHandDouble: true }),
  burraco: Object.freeze({ turn: burracoRules, handSize: 11, target: 2005, pozzetti: true }),
});

export const isBurraco = kind => kind === "burraco";
export const meldOptions = kind => kindRules[kind].turn.meld;
// Who owns a meld: in Burraco a side (partners share them), else the seat.
export const meldOwner = (kind, seat) => isBurraco(kind) ? seat % 2 : seat;
export const sideCount = (kind, seats) => isBurraco(kind) ? 2 : seats;

// A burraco: seven cards or more; clean without wild cards.
export const isBurracoMeld = meld => meld.cards.length >= 7;
export const isCleanMeld = meld => meld.wild.every(wild => !wild);
export const burracoBonus = meld => !isBurracoMeld(meld) ? 0 : isCleanMeld(meld) ? 200 : 100;

// A Burraco side may close once it has its pozzetto and a burraco.
export const canClose = (board, side) => Boolean(board.pozzettoTaken?.[side])
  && board.melds.some(meld => meld.owner === side && isBurracoMeld(meld));

// The seat after this one still in the match.
function nextInPlay(board, seat) {
  const count = board.hands.length;
  for (let step = 1; step <= count; step++) {
    const next = (seat + step) % count;
    if (!board.out[next]) return next;
  }
  return seat;
}

// A hand: dealt by `dealer` to the seats still in, its left first; in Burraco, two
// pozzetti of 11 set aside.
export function dealHand(kind, { seats, dealer, out = Array(seats).fill(false), scores, number = 1, cards }) {
  const rules = kindRules[kind];
  const active = [...Array(seats).keys()].filter(seat => !out[seat]);
  const dealt = startRummy({ seats: active.length, handSize: rules.handSize, dealer: active.indexOf(dealer), cards });
  const hands = Array.from({ length: seats }, () => []);
  active.forEach((seat, index) => { hands[seat] = dealt.hands[index]; });
  const board = {
    kind, hands, stock: dealt.stock, discard: dealt.discard, melds: [], turn: active[(active.indexOf(dealer) + 1) % active.length],
    phase: "draw", opened: Array(seats).fill(false), taken: null, dealer, over: false, winner: null, penalties: null,
    out: [...out], scores: scores ? [...scores] : Array(sideCount(kind, seats)).fill(0), number, turns: 0,
    openedOn: Array(seats).fill(-1), last: null, summary: null, champion: null,
  };
  if (rules.pozzetti) {
    board.pozzetti = [board.stock.splice(0, rules.handSize), board.stock.splice(0, rules.handSize)];
    board.pozzettoTaken = [false, false];
  }
  return board;
}

// A new match: the starter plays first, so the seat before it deals.
export const newMatch = (kind, seats, starter = 0) => dealHand(kind, { seats, dealer: (starter + seats - 1) % seats });

// The cards a move names, or null: encoded text (js/cards/french-deck.js), no card twice.
function cardsOf(text, max = 40) {
  if (typeof text !== "string" || text.length > 2 * max) return null;
  const cards = decodeCards(text);
  return cards && cards.length && cards.length <= max && new Set(cards).size === cards.length
    && cards.every(card => card < TOTAL_CARDS) ? cards : null;
}

const ends = new Map([[undefined, undefined], ["l", "low"], ["h", "high"]]);

// Whether this seat may take the discards, on the host's board or on the seat's view: in
// Scala 40, only if the card can be used in this turn.
export function mayTakeDiscard(kind, { hands, hand, melds, opened, discard }, seat) {
  const { turn } = kindRules[kind];
  return discard.length > 0 && (!turn.discardMustBeUsed || canUseDiscard({ hand: hand ?? hands[seat], melds, opened: opened[seat] }, discard.at(-1), turn));
}

// Applies a move of this seat, or returns null if the rules do not allow it. Moves:
//   "stock" draw · "pile" take the discard (Burraco: the whole pile) · "back" put the
//   discard taken back (Scala 40) · ["m", cards, …] lay new melds, each encoded cards (in a
//   run's order, to say where its joker goes) ·
//   ["a", meld, cards, "l"|"h"?] attach to a meld (a run's low or high end) ·
//   ["w", meld, card] take a joker back with the card it stands for · ["d", card]
//   discard · "deal" (the host, once a hand is over) the next hand.
export function applyMove(board, seat, move, hostSeat = 0) {
  if (move === "deal") return seat === hostSeat && board.over && board.champion === null ? nextHand(board) : null;
  if (board.over || board.champion !== null || board.turn !== seat) return null;
  const { kind } = board;
  const rules = kindRules[kind];
  const turn = rules.turn;
  let next = null;
  if (move === "stock") {
    next = drawFromStock(board, seat, turn);
    if (!next && board.phase === "draw" && !isBurraco(kind)) {
      // Nothing left to draw, not even by turning the discards over: the hand ends,
      // and nobody pays.
      next = finishHand(structuredClone(board), null);
      next.last = [seat, "s"];
      return next;
    }
    if (next) next.last = [seat, "s"];
    return next;
  }
  if (move === "pile") {
    if (!mayTakeDiscard(kind, board, seat)) return null;
    next = takeDiscard(board, seat, turn);
    if (next) next.last = [seat, "p", board.discard.length];
    return next;
  }
  if (move === "back") {
    if (!rules.canReturn || board.phase !== "play" || board.taken === null || !board.hands[seat].includes(board.taken)) return null;
    next = structuredClone(board);
    next.hands[seat] = next.hands[seat].filter(card => card !== board.taken);
    next.discard.push(board.taken);
    next.taken = null;
    next.phase = "draw";
    next.last = [seat, "b"];
    return next;
  }
  if (!Array.isArray(move) || typeof move[0] !== "string") return null;
  const [type, ...rest] = move;
  if (type === "m") {
    if (!rest.length || rest.length > 9) return null;
    const groups = rest.map(text => cardsOf(text, 14));
    if (groups.some(group => !group)) return null;
    if (isBurraco(kind) && groups.some(group => isSetOfTwos(group, turn.meld))) return null;
    // Cards sent in a run's order lie so: a joker at the end its player chose.
    next = layMelds(board, seat, groups.map(cards => isValidMeld(cards, { ...turn.meld, ordered: true }) ? { cards, ordered: true } : cards), turn);
    if (!next) return null;
    if (!board.opened[seat]) next.openedOn[seat] = board.turns;
    if (isBurraco(kind)) {
      for (let index = board.melds.length; index < next.melds.length; index++) next.melds[index].owner = seat % 2;
    }
    next.last = [seat, "m"];
  } else if (type === "a") {
    const [index, text, at] = rest;
    const cards = cardsOf(text, 14);
    if (!Number.isInteger(index) || !cards || !ends.has(at) || rest.length > 3) return null;
    const meld = board.melds[index];
    if (!meld || (isBurraco(kind) && meld.owner !== seat % 2)) return null;
    next = attachCards(board, seat, index, cards, turn, { at: ends.get(at) }) ?? (isBurraco(kind) ? shiftWild(board, seat, index, cards) : null);
    if (!next) return null;
    next.last = [seat, "a"];
  } else if (type === "w") {
    const [index, text] = rest;
    const cards = cardsOf(text, 1);
    if (!Number.isInteger(index) || !cards || rest.length !== 2) return null;
    next = substituteJoker(board, seat, index, cards[0], turn);
    if (!next) return null;
    next.last = [seat, "w"];
  } else if (type === "d") {
    const cards = cardsOf(rest[0], 1);
    if (!cards || rest.length !== 1) return null;
    return discard(board, seat, cards[0]);
  } else return null;
  if (isBurraco(kind)) next = burracoAfterMeld(next, seat);
  return next && !stuckWithTaken(next, seat) ? next : null;
}

// Ramino and Burraco: the card taken from the discards cannot go straight back, so a
// player may not put down all the others and be left with it alone, unless it still
// goes on a meld. In Scala 40 it must be used anyway, or put back.
function stuckWithTaken(board, seat) {
  const hand = board.hands[seat];
  if (kindRules[board.kind].canReturn || board.taken === null || hand.length !== 1 || hand[0] !== board.taken) return false;
  const card = encodeCards(hand);
  return !board.melds.some((_, index) => ["a", "w"].some(type => applyMove(board, seat, [type, index, card])));
}

// Burraco has no set of twos: twos are wild.
function isSetOfTwos(cards, options) {
  const natural = cards.filter(card => !isJoker(card));
  return natural.length > 0 && natural.every(card => rankOf(card) === 2) && isWildCard(natural[0], options);
}

// Burraco: the card a run's wild card stands for, put in its place; the wild card
// moves to an end of the run.
function shiftWild(board, seat, index, cards) {
  if (cards.length !== 1 || board.phase !== "play" || !board.hands[seat].includes(cards[0])) return null;
  const options = meldOptions(board.kind);
  const meld = board.melds[index];
  if (meld.type !== "run") return null;
  const swapped = substituteWild(meld, cards[0], options);
  const moved = swapped && attachToMeld(swapped.meld, [swapped.freed], options);
  if (!moved) return null;
  const next = structuredClone(board);
  next.hands[seat] = next.hands[seat].filter(card => card !== cards[0]);
  next.melds[index] = { ...moved, owner: meld.owner };
  return next;
}

// Burraco: a hand emptied by melding takes the side's pozzetto and plays on; with the
// pozzetto taken, a hand must keep a card to close with, and only a side that may
// close keeps just one.
function burracoAfterMeld(next, seat) {
  const side = seat % 2;
  const hand = next.hands[seat];
  if (!hand.length) {
    if (next.pozzettoTaken[side]) return null;
    takePozzetto(next, seat);
    next.last = [seat, next.last[1], "z"];
    return next;
  }
  if (hand.length === 1 && next.pozzettoTaken[side] && !canClose(next, side)) return null;
  return next;
}

function takePozzetto(board, seat) {
  board.hands[seat] = board.pozzetti.shift();
  board.pozzettoTaken[seat % 2] = true;
}

// A discard ends the turn; the last card closes the hand (in Burraco only for a side
// that may close, and before its pozzetto it takes the pozzetto instead).
function discard(board, seat, card) {
  const { kind } = board;
  const turn = kindRules[kind].turn;
  const burraco = isBurraco(kind);
  if (burraco && board.hands[seat].length === 1 && board.pozzettoTaken[seat % 2] && !canClose(board, seat % 2)) return null;
  const next = discardCard(board, seat, card, turn);
  if (!next) return null;
  next.turns = board.turns + 1;
  next.last = [seat, "d"];
  if (!burraco) {
    if (next.over) return finishHand(next, seat);
    next.turn = nextInPlay(next, seat);
    return next;
  }
  if (next.over) {
    // Burraco: rummy.js ended the hand on an empty hand; Burraco decides here.
    Object.assign(next, { over: false, winner: null, penalties: null, phase: "draw", turn: (seat + 1) % next.hands.length });
    if (!board.pozzettoTaken[seat % 2]) {
      takePozzetto(next, seat);
      next.last = [seat, "d", "z"];
    } else return finishHand(next, seat);
  }
  return next.stock.length ? next : finishHand(next, null);
}

// The hand is over: closer the seat that went out, or null (the stock ran out).
function finishHand(board, closer) {
  Object.assign(board, { over: true, winner: closer, turn: null, phase: null, taken: null });
  if (isBurraco(board.kind)) scoreBurraco(board, closer);
  else scorePenalties(board, closer);
  return board;
}

// Scala 40 and Ramino: each other player pays what its cards are worth (Ramino:
// double for a hand closed in one go); at the limit a player is out.
function scorePenalties(board, closer) {
  const rules = kindRules[board.kind];
  const double = Boolean(rules.inHandDouble && closer !== null && board.openedOn[closer] === board.turns - 1);
  // With no card left to draw nobody closed, and nobody pays.
  const penalties = handPenalties(board.hands, rules.turn.scheme)
    .map((points, seat) => board.out[seat] ? null : closer === null ? 0 : points * (double ? 2 : 1));
  board.penalties = penalties;
  penalties.forEach((points, seat) => { if (points !== null) board.scores[seat] += points; });
  const before = [...board.out];
  board.out = board.scores.map((score, seat) => before[seat] || score >= rules.limit);
  const left = seatsInPlay(board.scores, rules.limit).filter(seat => !before[seat]);
  board.summary = { closer, penalties, double };
  if (left.length <= 1) {
    // The last one in wins; if all went out at once, the lowest score.
    board.champion = left.length ? left[0]
      : board.scores.indexOf(Math.min(...board.scores.filter((_, seat) => !before[seat])));
  }
}

// Burraco: each side's melds, burraco bonuses, closing, cards left and pozzetto.
export function burracoTally(board, closer) {
  const scheme = kindRules.burraco.turn.scheme;
  return [0, 1].map(side => {
    const melds = board.melds.filter(meld => meld.owner === side);
    const points = melds.reduce((sum, meld) => sum + meldPoints(meld, scheme), 0);
    const clean = melds.filter(meld => isBurracoMeld(meld) && isCleanMeld(meld)).length;
    const dirty = melds.filter(meld => isBurracoMeld(meld) && !isCleanMeld(meld)).length;
    const close = closer !== null && closer % 2 === side ? 100 : 0;
    const pozzetto = board.pozzettoTaken[side] ? 0 : -100;
    const hand = board.hands.reduce((sum, cards, seat) => seat % 2 === side ? sum + handPoints(cards, scheme) : sum, 0);
    return { points, clean, dirty, close, pozzetto, hand, total: points + 200 * clean + 100 * dirty + close + pozzetto - hand };
  });
}

function scoreBurraco(board, closer) {
  const tally = burracoTally(board, closer);
  board.penalties = null;
  board.summary = { closer, tally };
  tally.forEach((line, side) => { board.scores[side] += line.total; });
  const { target } = kindRules.burraco;
  if (Math.max(...board.scores) >= target && board.scores[0] !== board.scores[1]) {
    board.champion = board.scores[0] > board.scores[1] ? 0 : 1;
  }
}

// The next hand: the next seat still in deals.
function nextHand(board) {
  const dealer = nextInPlay(board, board.dealer);
  return dealHand(board.kind, { seats: board.hands.length, dealer, out: board.out, scores: board.scores, number: board.number + 1 });
}

export const handOver = board => board.over;
export const matchOver = board => board.champion !== null;

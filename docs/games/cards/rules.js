import { callTrue } from "./parlate.js";
import { shuffle as shuffleCards } from "../../js/cards/shuffle.js";
import { leader, perPlayerKinds, sideOf } from "./scoring.js";
import { cappottoBreakdown, matchOver, traversoneTargets } from "./traversone.js";
const deck = Array.from({ length: 40 }, (_, card) => card);
export const rank = card => card % 10 + 1;
export const suit = card => Math.floor(card / 10);
const team = seat => seat % 2;
// Trick games scored per player (scoring.js) keep one pile and score per seat: a seat's
// side is then the seat itself. The sides are as many as the scores.
const sideIn = (state, seat) => sideOf(seat, state.won.length);
const briscolaOrder = [2, 4, 5, 6, 7, 8, 9, 10, 3, 1];
const tressetteOrder = [4, 5, 6, 7, 8, 9, 10, 1, 2, 3];
const briscolaPoints = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
const tressetteThirds = [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1];
const primieraPoints = [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10];
export const targets = { briscola: 61, tressette: 21, scopa: 11, scopone: 11, "asso-pigliatutto": 11, traversone: 21 };
// The fishing games (cards taken from the table): rubamazzo, asso pigliatutto and
// scopa d'assi have their own rules modules (rubamazzo.js, asso.js, scopa-dassi.js).
export const fishing = kind => ["scopa", "scopone", "rubamazzo", "asso-pigliatutto", "scopa-dassi"].includes(kind);
// Games that count deals won, over a match of 1, 3 or 5 deals.
export const bestOfMatch = kind => kind === "briscola" || kind === "rubamazzo" || kind === "scopa-dassi";

const tressetteLike = kind => kind === "tressette" || kind === "traversone";
export const shuffle = (items = deck) => shuffleCards(items);
export function deal(stock, hands, count, opening) {
  for (let round = 0; round < count; round++) {
    for (let offset = 0; offset < hands.length; offset++) {
      hands[(opening + offset) % hands.length].push(stock.shift());
    }
  }
}

// Tressette declarations (accusi) in a starting hand: a napoletana (ace, two and three
// of one suit) is worth 3; three aces, twos or threes are worth 3, all four 4. Each is
// [type, suit or rank, points]: type 0 for a napoletana (with its suit), 1 for a set
// (with its rank); a set of three adds the suit it lacks, which the player names.
export function declarations(hand) {
  const found = [];
  for (let cardSuit = 0; cardSuit < 4; cardSuit++) {
    if ([1, 2, 3].every(cardRank => hand.includes(cardSuit * 10 + cardRank - 1))) found.push([0, cardSuit, 3]);
  }
  for (const cardRank of [1, 2, 3]) {
    const count = hand.filter(card => rank(card) === cardRank).length;
    if (count === 4) found.push([1, cardRank, 4]);
    else if (count === 3) found.push([1, cardRank, 3, [0, 1, 2, 3].find(cardSuit => !hand.includes(cardSuit * 10 + cardRank - 1))]);
  }
  return found;
}

// Every newly completed combination scores in full, even when it reuses cards
// from an earlier declaration. After the opening, it must include the card drawn.
export function laterDeclarations(declared, hand, drawn) {
  const list = declared.map(item => [...item]);
  for (const found of declarations(hand)) {
    if (drawn !== undefined && (found[0] === 0 ? suit(drawn) !== found[1] || rank(drawn) > 3 : rank(drawn) !== found[1])) continue;
    if (!list.some(item => item.length === found.length && item.every((value, index) => value === found[index]))) list.push(found);
  }
  return list;
}

export const declarationPoints = list => (list ?? []).reduce((sum, [, , points]) => sum + points, 0);

// The rules a table chose, with the defaults: tressette to 21 with declarations from
// the starting hand and later draws; briscola defaults to the best of 3 deals.
export const tressetteTargets = [0, 21, 31, 41];
// Declarations: none, from the starting hand only, or also those the drawn cards
// complete later (declared immediately after drawing).
export const accusiModes = ["none", "initial", "always"];
export const briscolaMatches = [1, 3, 5];
export const scopaTargets = [0, 11, 21, 31];
export function cardRules(kind, options = {}) {
  if (bestOfMatch(kind)) return { bestOf: briscolaMatches.includes(options?.bestOf) ? options.bestOf : 3 };
  if (kind === "traversone") return { target: traversoneTargets.includes(options?.target) ? options.target : 21 };
  if (fishing(kind)) return {
    target: scopaTargets.includes(options?.target) ? options.target : 11,
    reBello: typeof options?.reBello === "boolean" ? options.reBello : true,
    ...(kind === "asso-pigliatutto" ? { sumCaptures: options?.sumCaptures === true } : {}),
  };
  if (kind !== "tressette") return undefined;
  return {
    target: tressetteTargets.includes(options?.target) ? options.target : 21,
    accusi: accusiModes.includes(options?.accusi) ? options.accusi : "always",
    // In pairs, the player who leads a trick may declare (parlate.js).
    parlate: typeof options?.parlate === "boolean" ? options.parlate : true,
  };
}

export function startDeal(kind, seats, opening = 0, scores = [0, 0], number = 1, rules = cardRules(kind)) {
  const hands = Array.from({ length: seats }, () => []);
  const stock = shuffle(deck);
  deal(stock, hands, kind === "briscola" || kind === "scopa" ? 3 : 10, opening);
  const table = kind === "scopa" ? stock.splice(0, 4) : [];
  if (table.filter(card => rank(card) === 10).length >= 3) return startDeal(kind, seats, opening, scores, number, rules);
  if (kind === "briscola") stock.push(stock.shift());
  const trump = kind === "briscola" ? stock.at(-1) : null;
  // accusi: null until a player's first card, then what that player declared.
  const accusi = rules && rules.accusi !== "none" && !perPlayerKinds.has(kind) ? Array(seats).fill(null) : undefined;
  // In tressette everyone sees, and a player remembers, who has shown no card of a suit
  // led (voids, one bit per suit) and the cards each player drew face up (drawn).
  // In briscola, the tricks so far in play order, each with its leader first: how each
  // player has played is in sight of all, and the expert bot remembers it.
  // Tressette in pairs with parlate: what the leader of the trick on the table said
  // (call), and of the last trick (lastCall), as [seat, call], or null; every call of
  // the deal (calls), as [seat, card led, call]. In pairs, and in scopone, the cards each
  // seat played (plays).
  // Traversone keeps the voids too (no one draws there).
  const memory = kind === "traversone" ? { voids: Array(seats).fill(0), drawn: Array.from({ length: seats }, () => []) }
    : kind === "tressette"
    ? { voids: Array(seats).fill(0), drawn: Array.from({ length: seats }, () => []),
      ...(seats === 4 ? { plays: Array.from({ length: seats }, () => []) } : {}),
      ...(rules?.parlate && seats === 4 ? { call: null, lastCall: null, calls: [] } : {}) }
    : kind === "briscola" ? { tricks: [] }
    // Scopa: each sweep's cards, per side, the card played first, for the deal's detail.
    : fishing(kind) ? { sweepCards: [[], []], ...(kind === "scopone" ? { plays: Array.from({ length: seats }, () => []) } : {}) } : {};
  return { hands, stock, table, trump, opening, turn: opening, scores, number,
    won: scores.map(() => []), sweeps: scores.map(() => 0), lastCapture: null, breakdown: null, last: null, shown: [], accusi, rules, ...memory };
}

export function captureOptions(table, card) {
  const value = rank(card);
  const equal = table.filter(other => rank(other) === value);
  if (equal.length) return equal.map(other => [other]);
  const options = [];
  function visit(index, remaining, taken) {
    if (!remaining) {
      options.push(taken);
      return;
    }
    for (let i = index; i < table.length; i++) {
      const other = table[i];
      if (rank(other) < value && rank(other) <= remaining) visit(i + 1, remaining - rank(other), [...taken, other]);
    }
  }
  visit(0, value, []);
  return options;
}

export function playableCards(kind, hand, table) {
  if (!tressetteLike(kind) || !table.length) return hand;
  const matching = hand.filter(card => suit(card) === suit(table[0]));
  return matching.length ? matching : hand;
}

export function orderedHand(kind, hand, trump) {
  if (tressetteLike(kind)) {
    return [...hand].sort((a, b) => suit(a) - suit(b)
      || tressetteOrder.indexOf(rank(b)) - tressetteOrder.indexOf(rank(a)));
  }
  if (kind !== "briscola") return [...hand].sort((a, b) => a - b);
  const trumpSuit = suit(trump);
  return [...hand].sort((a, b) =>
    Number(suit(b) === trumpSuit) - Number(suit(a) === trumpSuit)
    || briscolaOrder.indexOf(rank(b)) - briscolaOrder.indexOf(rank(a))
    || suit(a) - suit(b));
}

function trickWinner(kind, cards, trump) {
  const order = kind === "briscola" ? briscolaOrder : tressetteOrder;
  const lead = suit(cards[0]);
  const strength = card => {
    const cardSuit = suit(card);
    const value = order.indexOf(rank(card));
    if (kind === "briscola" && cardSuit === suit(trump)) return 20 + value;
    return cardSuit === lead ? 10 + value : 0;
  };
  return cards.reduce((best, card, index) => strength(card) > strength(cards[best]) ? index : best, 0);
}

function primiera(cards) {
  const best = [0, 0, 0, 0];
  for (const card of cards) best[suit(card)] = Math.max(best[suit(card)], primieraPoints[rank(card)]);
  return best.every(Boolean) ? best.reduce((sum, value) => sum + value, 0) : 0;
}

export function fishingScore(state) {
  const [left, right] = state.won;
  const coins = cards => cards.filter(card => suit(card) === 0).length;
  const compare = (a, b) => [Number(a > b), Number(b > a)];
  const most = compare(left.length, right.length);
  const money = compare(coins(left), coins(right));
  const prime = compare(primiera(left), primiera(right));
  // The re bello (king of coins, card 9) is worth a point too, if the table plays it.
  return state.won.map((cards, side) => [most[side], money[side], Number(cards.includes(6)), prime[side], state.sweeps[side],
    ...(state.rules?.reBello ? [Number(cards.includes(9))] : [])]);
}

// What each side's points rest on: cards taken, coins taken, and the primiera.
export const fishingTally = state => state.won.map(cards => [cards.length, cards.filter(card => suit(card) === 0).length, primiera(cards)]);

function finish(kind, state) {
  if (fishing(kind)) {
    if (state.table.length) state.won[team(state.lastCapture)].push(...state.table.splice(0));
    state.breakdown = fishingScore(state);
    state.tally = fishingTally(state);
  } else {
    const points = kind === "briscola" ? briscolaPoints : tressetteThirds;
    // What the points rest on, per side: cards taken, their points (thirds in
    // tressette) and whether the side took the last trick.
    state.tally = state.won.map((cards, side) => [cards.length,
      cards.reduce((sum, card) => sum + points[rank(card)], 0), Number(side === sideIn(state, state.lastCapture))]);
    state.breakdown = state.won.map((cards, side) => {
      const total = cards.reduce((sum, card) => sum + points[rank(card)], 0);
      if (kind === "briscola") return [total];
      const tricks = Math.floor(total / 3) + Number(side === sideIn(state, state.lastCapture));
      if (!state.accusi) return [tricks];
      const declared = state.accusi.reduce((sum, list, seat) => sum + (sideIn(state, seat) === side ? declarationPoints(list) : 0), 0);
      return [tricks, declared];
    });
    // Traversone: who takes every point scores none, the others the whole deal.
    if (kind === "traversone") state.breakdown = cappottoBreakdown(state.breakdown, state.tally);
  }
  if (kind === "briscola") {
    // Briscola counts deals won (a 60–60 deal goes to nobody); the points are in the breakdown.
    const [left, right] = state.breakdown.map(([points]) => points);
    state.scores = state.scores.map((score, side) => score + Number(side === 0 ? left > right : right > left));
  } else {
    state.scores = state.scores.map((score, side) => score + state.breakdown[side].reduce((sum, value) => sum + value, 0));
  }
  state.turn = null;
}

function fishingMove(kind, state, seat, card, taken) {
  if (taken.length) {
    state.table = state.table.filter(other => !taken.includes(other));
    state.won[team(seat)].push(card, ...taken);
    state.lastCapture = seat;
    if (!state.table.length && (state.stock.length || state.hands.some(hand => hand.length))) {
      state.sweeps[team(seat)]++;
      state.sweepCards?.[team(seat)].push([card, ...taken]);
    }
  } else state.table.push(card);
  state.last = [seat, card, ...taken];
  state.turn = (seat + 1) % state.hands.length;
  if (state.hands.some(hand => hand.length)) return;
  if (state.stock.length) deal(state.stock, state.hands, 3, state.opening);
  else finish(kind, state);
}

function trickMove(kind, state, seat, card) {
  const seats = state.hands.length;
  state.table.push(card);
  state.turn = (seat + 1) % seats;
  if (state.table.length < seats) return;
  const winner = (state.turn + trickWinner(kind, state.table, state.trump)) % seats;
  // state.turn leads the trick again: card i was played by seat state.turn + i.
  if (state.voids) {
    state.table.forEach((card, index) => {
      if (suit(card) !== suit(state.table[0])) state.voids[(state.turn + index) % seats] |= 1 << suit(state.table[0]);
    });
  }
  state.won[sideIn(state, winner)].push(...state.table);
  state.tricks?.push([state.turn, ...state.table]);
  // The trick in seat order (state.turn is its leader again): index i is seat i's card,
  // so the last trick can show who played what; then its leader, to show who began it.
  state.last = [winner, ...state.table.map((_, index) => state.table[(index - state.turn + seats) % seats]), state.turn];
  state.table = [];
  state.turn = state.lastCapture = winner;
  state.shown = kind === "tressette" ? state.stock.slice(0, seats) : [];
  if (state.stock.length) {
    const drawn = state.stock.slice(0, seats);
    state.stock.slice(0, seats).forEach((card, offset) => state.drawn?.[(winner + offset) % seats].push(card));
    deal(state.stock, state.hands, 1, winner);
    if (state.accusi && state.rules?.accusi === "always") {
      drawn.forEach((card, offset) => {
        const owner = (winner + offset) % seats;
        state.accusi[owner] = laterDeclarations(state.accusi[owner] ?? [], state.hands[owner], card);
      });
    }
  }
  if (!state.hands.some(hand => hand.length)) finish(kind, state);
}

// target: the points to reach, or for briscola the number of deals in the match.
// What finished() measures a match against, from a table's rules.
export const matchTarget = (kind, rules) => bestOfMatch(kind) ? rules?.bestOf ?? 1 : rules?.target ?? targets[kind];

export function finished(kind, scores, breakdown, target = targets[kind]) {
  if (!breakdown) return false;
  if (bestOfMatch(kind)) return target === 1 || target === 61 || Math.max(...scores) > target / 2;
  // Traversone: the fewest points win (traversone.js).
  if (kind === "traversone") return matchOver(scores, target);
  if (target === 0) return true;
  return Math.max(...scores) >= target && leader(scores) !== null;
}

export function applyCardMove(kind, board, seat, move, hostSeat = 0) {
  if (board.breakdown) {
    if (move !== "deal" || seat !== hostSeat || finished(kind, board.scores, board.breakdown, matchTarget(kind, board.rules))) return null;
    return startDeal(kind, board.hands.length, (board.opening + 1) % board.hands.length, board.scores, board.number + 1,
      board.rules ?? cardRules(kind));
  }
  if (board.turn !== seat) return null;
  const isFishing = fishing(kind);
  // Tressette in pairs: the leader may play [card, call], declaring (parlate.js).
  const calling = kind === "tressette" && Array.isArray(move);
  if (calling && (move.length !== 2 || board.call === undefined || board.table.length
    || !callTrue(move[1], board.hands[seat], move[0]))) return null;
  const card = (isFishing || calling) && Array.isArray(move) ? move[0] : move;
  if (!playableCards(kind, board.hands[seat], board.table).includes(card)) return null;
  let taken = [];
  if (isFishing) {
    if (!Array.isArray(move) || !Array.isArray(move[1]) || move.length !== 2) return null;
    taken = move[1];
    const options = captureOptions(board.table, card);
    if (options.length ? !options.some(option => option.length === taken.length && option.every(other => taken.includes(other))) : taken.length) return null;
  }
  const state = structuredClone(board);
  // A player declares with the first card of the deal, from the hand as dealt.
  if (state.accusi?.[seat] === null) state.accusi[seat] = declarations(state.hands[seat]);
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  // The cards each seat played, in order, as all have seen: the experts remember them, and
  // what a call said of a suit's length is less what its speaker played of it since.
  if (state.plays) state.plays = state.plays.map((cards, other) => other === seat ? [...cards, card] : cards);
  if (isFishing) fishingMove(kind, state, seat, card, taken);
  else {
    const leading = !state.table.length;
    if (leading && state.call !== undefined) state.call = calling ? [seat, move[1]] : null;
    if (calling) state.calls = [...(state.calls ?? []), [seat, card, move[1]]];
    trickMove(kind, state, seat, card);
    // The trick done, its call goes with it, to the last trick.
    if (!leading && !state.table.length && state.call !== undefined) {
      state.lastCall = state.call;
      state.call = null;
    }
  }
  return state;
}

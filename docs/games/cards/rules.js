const deck = Array.from({ length: 40 }, (_, card) => card);
export const rank = card => card % 10 + 1;
export const suit = card => Math.floor(card / 10);
const team = seat => seat % 2;
const briscolaOrder = [2, 4, 5, 6, 7, 8, 9, 10, 3, 1];
const tressetteOrder = [4, 5, 6, 7, 8, 9, 10, 1, 2, 3];
const briscolaPoints = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
const tressetteThirds = [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1];
const primieraPoints = [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10];
export const targets = { briscola: 61, tressette: 21, scopa: 11, scopone: 11 };
export const fishing = kind => kind === "scopa" || kind === "scopone";

function shuffle() {
  const shuffled = [...deck];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const limit = 2 ** 32 - (2 ** 32 % (index + 1));
    let random;
    do random = crypto.getRandomValues(new Uint32Array(1))[0]; while (random >= limit);
    const swap = random % (index + 1);
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

function deal(stock, hands, count, opening) {
  for (let round = 0; round < count; round++) {
    for (let offset = 0; offset < hands.length; offset++) {
      hands[(opening + offset) % hands.length].push(stock.shift());
    }
  }
}

export function startDeal(kind, seats, opening = 0, scores = [0, 0], number = 1) {
  const hands = Array.from({ length: seats }, () => []);
  const stock = shuffle();
  deal(stock, hands, kind === "briscola" || kind === "scopa" ? 3 : 10, opening);
  const table = kind === "scopa" ? stock.splice(0, 4) : [];
  if (table.filter(card => rank(card) === 10).length >= 3) return startDeal(kind, seats, opening, scores, number);
  if (kind === "briscola") stock.push(stock.shift());
  const trump = kind === "briscola" ? stock.at(-1) : null;
  return { hands, stock, table, trump, opening, turn: opening, scores, number,
    won: [[], []], sweeps: [0, 0], lastCapture: null, breakdown: null, last: null, shown: [] };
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
  if (kind !== "tressette" || !table.length) return hand;
  const matching = hand.filter(card => suit(card) === suit(table[0]));
  return matching.length ? matching : hand;
}

export function orderedHand(kind, hand, trump) {
  if (kind === "tressette") {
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

function fishingScore(state) {
  const [left, right] = state.won;
  const coins = cards => cards.filter(card => suit(card) === 0).length;
  const compare = (a, b) => [Number(a > b), Number(b > a)];
  const most = compare(left.length, right.length);
  const money = compare(coins(left), coins(right));
  const prime = compare(primiera(left), primiera(right));
  return state.won.map((cards, side) => [most[side], money[side], Number(cards.includes(6)), prime[side], state.sweeps[side]]);
}

function finish(kind, state) {
  if (fishing(kind)) {
    if (state.table.length) state.won[team(state.lastCapture)].push(...state.table.splice(0));
    state.breakdown = fishingScore(state);
  } else {
    const points = kind === "briscola" ? briscolaPoints : tressetteThirds;
    state.breakdown = state.won.map((cards, side) => {
      const total = cards.reduce((sum, card) => sum + points[rank(card)], 0);
      return [kind === "briscola" ? total : Math.floor(total / 3) + Number(side === team(state.lastCapture))];
    });
  }
  state.scores = state.scores.map((score, side) => score + state.breakdown[side].reduce((sum, value) => sum + value, 0));
  state.turn = null;
}

function fishingMove(kind, state, seat, card, taken) {
  if (taken.length) {
    state.table = state.table.filter(other => !taken.includes(other));
    state.won[team(seat)].push(card, ...taken);
    state.lastCapture = seat;
    if (!state.table.length && (state.stock.length || state.hands.some(hand => hand.length))) state.sweeps[team(seat)]++;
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
  state.won[team(winner)].push(...state.table);
  state.last = [winner, ...state.table];
  state.table = [];
  state.turn = state.lastCapture = winner;
  state.shown = kind === "tressette" ? state.stock.slice(0, seats) : [];
  if (state.stock.length) deal(state.stock, state.hands, 1, winner);
  if (!state.hands.some(hand => hand.length)) finish(kind, state);
}

export function finished(kind, scores, breakdown) {
  return Boolean(breakdown) && (kind === "briscola" || (Math.max(...scores) >= targets[kind] && scores[0] !== scores[1]));
}

export function applyCardMove(kind, board, seat, move, hostSeat = 0) {
  if (board.breakdown) {
    if (move !== "deal" || seat !== hostSeat || finished(kind, board.scores, board.breakdown)) return null;
    return startDeal(kind, board.hands.length, (board.opening + 1) % board.hands.length, board.scores, board.number + 1);
  }
  if (board.turn !== seat) return null;
  const isFishing = fishing(kind);
  const card = isFishing && Array.isArray(move) ? move[0] : move;
  if (!playableCards(kind, board.hands[seat], board.table).includes(card)) return null;
  let taken = [];
  if (isFishing) {
    if (!Array.isArray(move) || !Array.isArray(move[1]) || move.length !== 2) return null;
    taken = move[1];
    const options = captureOptions(board.table, card);
    if (options.length ? !options.some(option => option.length === taken.length && option.every(other => taken.includes(other))) : taken.length) return null;
  }
  const state = structuredClone(board);
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (isFishing) fishingMove(kind, state, seat, card, taken);
  else trickMove(kind, state, seat, card);
  return state;
}

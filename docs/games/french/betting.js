// Poker betting (Texas hold'em, five-card poker): stacks, blinds and a rotating dealer,
// check, call, bet, raise, fold and all-in with the minimum raise, the end of a betting
// round, the main pot and side pots, and their sharing among the best hands.
// Pure functions over a state; each move returns the next state, or null if illegal.
//
// State: { stacks (chips behind), committed (put in this hand, antes included), bets
//   (this round), folded, inHand (dealt in), acted (since the last full raise), dealer,
//   toAct (the seat to act, or null when the round is over), currentBet, minRaise (the
//   last full raise, at least the big blind), blinds { small, big, ante }, round,
//   finished (only one player left) }
// Amounts for bet and raise are what the seat's bet becomes this round ("raise to").

const seatsFrom = (count, from) => Array.from({ length: count }, (_, offset) => (from + 1 + offset) % count);
const canAct = (state, seat) => state.inHand[seat] && !state.folded[seat] && state.stacks[seat] > 0;
const live = state => state.inHand.flatMap((dealt, seat) => dealt && !state.folded[seat] ? [seat] : []);

// The seat after this one that is still dealt in, or null.
export function nextSeat(state, from, test = seat => canAct(state, seat)) {
  return seatsFrom(state.stacks.length, from).find(test) ?? null;
}

// The next dealer: the next seat with chips.
export const nextDealer = (stacks, dealer) => seatsFrom(stacks.length, dealer).find(seat => stacks[seat] > 0) ?? null;

function put(state, seat, amount, blind = true) {
  const paid = Math.min(amount, state.stacks[seat]);
  state.stacks[seat] -= paid;
  state.committed[seat] += paid;
  if (blind) state.bets[seat] += paid;
  return paid;
}

// A new hand: antes, then the small and big blind left of the dealer (heads-up, the
// dealer posts the small blind and acts first before the flop). Seats without chips sit
// out. null if fewer than two players have chips.
export function startBetting(stacks, dealer, { small, big, ante = 0 }) {
  const count = stacks.length;
  const inHand = stacks.map(stack => stack > 0);
  const players = inHand.filter(Boolean).length;
  if (players < 2 || !inHand[dealer]) return null;
  const state = {
    stacks: [...stacks], committed: Array(count).fill(0), bets: Array(count).fill(0), folded: Array(count).fill(false),
    inHand, acted: Array(count).fill(false), dealer, toAct: null, currentBet: big, minRaise: big,
    blinds: { small, big, ante }, round: 0, finished: false,
  };
  if (ante) for (let seat = 0; seat < count; seat++) if (inHand[seat]) put(state, seat, ante, false);
  const dealt = seat => state.inHand[seat];
  const smallSeat = players === 2 ? dealer : nextSeat(state, dealer, dealt);
  const bigSeat = nextSeat(state, smallSeat, dealt);
  put(state, smallSeat, small);
  put(state, bigSeat, big);
  state.smallBlind = smallSeat;
  state.bigBlind = bigSeat;
  state.toAct = nextSeat(state, bigSeat);
  settle(state, bigSeat);
  return state;
}

// What the seat to act may do: { fold, check, call (chips), bet or raise ({ min, max }
// "to" amounts), allIn (the bet it would make, or 0) }.
export function legalActions(state, seat = state.toAct) {
  const none = { fold: false, check: false, call: 0, bet: null, raise: null, allIn: 0 };
  if (seat === null || state.toAct !== seat || !canAct(state, seat)) return none;
  const stack = state.stacks[seat];
  const toCall = Math.min(state.currentBet - state.bets[seat], stack);
  const most = state.bets[seat] + stack;
  // After an all-in that was less than a full raise, who has acted may only call or fold.
  const mayRaise = !state.acted[seat] && stack > toCall && live(state).some(other => other !== seat && canAct(state, other));
  const range = min => ({ min: Math.min(min, most), max: most });
  const opening = state.currentBet === 0;
  return {
    fold: true,
    check: toCall === 0,
    call: toCall,
    bet: opening && mayRaise ? range(state.blinds.big) : null,
    raise: !opening && mayRaise ? range(state.currentBet + state.minRaise) : null,
    allIn: mayRaise || stack <= toCall ? most : 0,
  };
}

// A move: { type: "fold" | "check" | "call" | "bet" | "raise" | "allIn", amount } with
// amount, for bet and raise, what the bet becomes ("raise to").
export function act(state, seat, action) {
  const legal = legalActions(state, seat);
  if (!legal.fold || !action || typeof action !== "object") return null;
  const next = structuredClone(state);
  const { type } = action;
  let to = null;
  if (type === "fold") next.folded[seat] = true;
  else if (type === "check") {
    if (!legal.check) return null;
  } else if (type === "call") {
    if (!legal.call) return null;
    put(next, seat, legal.call);
  } else if (type === "bet" || type === "raise" || type === "allIn") {
    const range = type === "allIn" ? (legal.allIn ? { min: legal.allIn, max: legal.allIn } : null) : legal[type];
    to = type === "allIn" ? legal.allIn : action.amount;
    if (!range || !Number.isInteger(to) || to < range.min || to > range.max) return null;
    put(next, seat, to - next.bets[seat]);
  } else return null;
  next.acted[seat] = true;
  if (to !== null && to > state.currentBet) {
    const raise = to - state.currentBet;
    // A full raise reopens the betting for everyone else; a short all-in does not.
    if (raise >= state.minRaise) {
      next.minRaise = raise;
      next.acted = next.acted.map((_, other) => other === seat);
    }
    next.currentBet = to;
  }
  settle(next, seat);
  return next;
}

// Who acts next, or that the round (or the hand) is over.
function settle(state, from) {
  const players = live(state);
  if (players.length === 1) {
    state.finished = true;
    state.toAct = null;
    returnUncalled(state);
    return;
  }
  const waiting = seat => canAct(state, seat) && (!state.acted[seat] || state.bets[seat] < state.currentBet);
  const able = players.filter(seat => canAct(state, seat));
  // One player left with chips, matching the bet: there is no one to bet against.
  if (able.length <= 1 && able.every(seat => state.bets[seat] >= state.currentBet)) state.toAct = null;
  else state.toAct = nextSeat(state, from, waiting);
  if (state.toAct === null) returnUncalled(state);
}

// A bet no one called goes back to who made it.
function returnUncalled(state) {
  const order = [...state.bets.keys()].sort((a, b) => state.bets[b] - state.bets[a]);
  const [top, second] = order;
  const extra = state.bets[top] - (state.bets[second] ?? 0);
  if (extra > 0) {
    state.bets[top] -= extra;
    state.committed[top] -= extra;
    state.stacks[top] += extra;
  }
}

export const roundOver = state => state.toAct === null;
// No more betting this hand: one player left, or at most one with chips to bet.
export const bettingClosed = state => state.finished || live(state).filter(seat => canAct(state, seat)).length < 2;
export const potTotal = state => state.committed.reduce((sum, chips) => sum + chips, 0);

// The next betting round (after the flop, the turn, the river; after the draw): bets
// start again from the dealer's left. null if the round is not over.
export function nextRound(state) {
  if (!roundOver(state) || state.finished) return null;
  const next = structuredClone(state);
  next.bets = next.bets.map(() => 0);
  next.acted = next.acted.map(() => false);
  next.currentBet = 0;
  next.minRaise = next.blinds.big;
  next.round++;
  next.toAct = bettingClosed(next) ? null : nextSeat(next, next.dealer);
  return next;
}

// The main pot and the side pots from what each seat put in: [{ amount, eligible }],
// eligible the seats still in the hand that may win it.
export function pots(committed, folded) {
  const levels = [...new Set(committed.filter((chips, seat) => chips > 0 && !folded[seat]))].sort((a, b) => a - b);
  const result = [];
  let previous = 0;
  for (const level of levels) {
    const amount = committed.reduce((sum, chips) => sum + Math.max(0, Math.min(chips, level) - previous), 0);
    const eligible = committed.flatMap((chips, seat) => chips >= level && !folded[seat] ? [seat] : []);
    const last = result.at(-1);
    if (last && last.eligible.length === eligible.length) last.amount += amount;
    else result.push({ amount, eligible });
    previous = level;
  }
  // Chips folded above the highest live bet join the last pot.
  const rest = committed.reduce((sum, chips) => sum + Math.max(0, chips - previous), 0);
  if (rest && result.length) result.at(-1).amount += rest;
  return result;
}

// What each seat wins: every pot goes to the best hands among its eligible seats, in
// equal shares; odd chips go one each to the winners first after the dealer. keys: per
// seat a hand key (poker-hands.js, higher wins), or null for a seat out of the hand.
export function distribute(potList, keys, dealer) {
  const won = keys.map(() => 0);
  const count = keys.length;
  for (const { amount, eligible } of potList) {
    const contenders = eligible.filter(seat => keys[seat] !== null && keys[seat] !== undefined);
    if (!contenders.length) continue;
    const best = Math.max(...contenders.map(seat => keys[seat]));
    const winning = contenders.filter(seat => keys[seat] === best)
      .sort((a, b) => (a - dealer - 1 + count) % count - (b - dealer - 1 + count) % count);
    const share = Math.floor(amount / winning.length);
    winning.forEach((seat, index) => { won[seat] += share + Number(index < amount % winning.length); });
  }
  return won;
}

// The hand's end: the pots shared (keys as for distribute; when one player is left, it
// takes everything without showing). { stacks, won }.
export function showdown(state, keys = state.inHand.map(() => 0)) {
  const playing = state.folded.map((folded, seat) => state.inHand[seat] && !folded);
  const effective = keys.map((key, seat) => playing[seat] ? key : null);
  const won = distribute(pots(state.committed, state.folded.map((folded, seat) => folded || !state.inHand[seat])), effective, state.dealer);
  return { stacks: state.stacks.map((stack, seat) => stack + won[seat]), won };
}

// Chips to show an amount with (poker/piece.js has 1, 5, 25, 100 and 500): the fewest,
// largest first, as [{ value, count }].
export const chipValues = [500, 100, 25, 5, 1];
export function chipBreakdown(amount) {
  let rest = Math.max(0, Math.floor(amount));
  return chipValues.flatMap(value => {
    const count = Math.floor(rest / value);
    rest -= count * value;
    return count ? [{ value, count }] : [];
  });
}

// An amount kept within a bet's range ({ min, max }) and rounded to the step.
export function clampBet(amount, range, step = 1) {
  if (!range) return 0;
  const rounded = Math.round(amount / step) * step;
  return Math.min(range.max, Math.max(range.min, Number.isFinite(rounded) ? rounded : range.min));
}

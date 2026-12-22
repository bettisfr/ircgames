// Scopa and scopone bots.
//
// Medium plays by rules of thumb: for each card and capture it may make it counts what
// it takes (a sweep, the settebello, coins, sevens for the primiera, cards) and what it
// risks: a table the next player could sweep, a seven or the settebello left lying, a
// good card thrown down for nothing. Easy is the same with one careless move in three.
//
// Strong imagines the hidden hands: it deals the cards it has not seen at random into
// the other hands and the stock, plays each deal out to its end with the rules of
// thumb, once for each move it could make, and keeps the move that does best.
//
// The same bots play asso pigliatutto (assoBots): a state with ace set takes its
// captures from asso.js, and an ace that takes the whole table makes no scopa.
import { withSlips } from "../bot-kit.js";
import { readView } from "./views.js";
import { captureOptions } from "./rules.js";
import { assoCaptures, takesAll } from "./asso.js";

const rank = card => card % 10 + 1;
const suit = card => Math.floor(card / 10);
const team = seat => seat % 2;
const settebello = 6;
const reBello = 9;
const primieraPoints = [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10];
const key = ([card, taken]) => `${card}:${[...taken].sort((a, b) => a - b).join(",")}`;

function copy(state) {
  return { ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock], table: [...state.table],
    won: state.won.map(cards => [...cards]), sweeps: [...state.sweeps] };
}

const movesOf = state => state.hands[state.turn].flatMap(card => {
  const options = state.ace ? assoCaptures(state.table, card, state.sumCaptures) : captureOptions(state.table, card);
  return options.length ? options.map(taken => [card, taken]) : [[card, []]];
});

function play(state, [card, taken]) {
  const seat = state.turn;
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (taken.length) {
    const all = state.ace && takesAll(state.table, card, taken);
    state.table = state.table.filter(other => !taken.includes(other));
    state.won[team(seat)].push(card, ...taken);
    state.lastCapture = seat;
    if (!all && !state.table.length && (state.stock.length || state.hands.some(hand => hand.length))) state.sweeps[team(seat)]++;
  } else state.table.push(card);
  state.turn = (seat + 1) % state.seats;
  if (state.hands.some(hand => hand.length)) return;
  if (state.stock.length) {
    for (let round = 0; round < 3; round++) {
      for (let offset = 0; offset < state.seats; offset++) state.hands[(state.opening + offset) % state.seats].push(state.stock.shift());
    }
  } else if (state.table.length && state.lastCapture !== null) {
    state.won[team(state.lastCapture)].push(...state.table.splice(0));
  }
}

const over = state => state.hands.every(hand => !hand.length) && !state.stock.length;

function primiera(cards) {
  const best = [0, 0, 0, 0];
  for (const card of cards) best[suit(card)] = Math.max(best[suit(card)], primieraPoints[rank(card)]);
  return best.every(Boolean) ? best.reduce((sum, value) => sum + value, 0) : 0;
}

// The deal's points for the side, less the other's, with what they rest on (cards,
// coins, primiera) as tiebreaks.
function outcome(state, side) {
  const [mine, theirs] = [state.won[side], state.won[1 - side]];
  const coins = cards => cards.filter(card => suit(card) === 0).length;
  const compare = (a, b) => Math.sign(a - b);
  let points = compare(mine.length, theirs.length) + compare(coins(mine), coins(theirs))
    + compare(primiera(mine), primiera(theirs)) + (mine.includes(settebello) ? 1 : -1)
    + state.sweeps[side] - state.sweeps[1 - side];
  if (state.reBello) points += mine.includes(reBello) ? 1 : -1;
  return points + (mine.length - theirs.length) * .02 + (coins(mine) - coins(theirs)) * .05
    + (primiera(mine) - primiera(theirs)) * .004;
}

// What a card is worth to a side's pile.
function cardWorth(card, withReBello) {
  let worth = .15;
  if (suit(card) === 0) worth += .4;
  if (card === settebello) worth += 3;
  if (withReBello && card === reBello) worth += 1;
  worth += [0, .25, 0, 0, 0, 0, .3, .6, 0, 0, 0][rank(card)];
  return worth;
}

// How likely someone among the players still to come before the side plays again holds
// a card of this rank, out of the unseen cards.
function chance(unseen, wanted, cardsHeld) {
  if (!unseen.length) return 0;
  const count = unseen.filter(card => rank(card) === wanted).length;
  return 1 - (1 - count / unseen.length) ** cardsHeld;
}

function thumbScores(state, unseen) {
  const seat = state.turn;
  const next = (seat + 1) % state.seats;
  const nextHeld = state.hands[next]?.length || 3;
  const lastPlay = state.stock.length === 0 && state.hands.every((hand, other) => other === seat ? hand.length === 1 : !hand.length);
  return movesOf(state).map(move => {
    const [card, taken] = move;
    const left = state.table.filter(other => !taken.includes(other));
    if (!taken.length) left.push(card);
    let worth = 0;
    // Asso pigliatutto: an ace that takes the whole table makes no scopa, and is spent.
    const all = state.ace && takesAll(state.table, card, taken);
    if (taken.length) {
      worth += [card, ...taken].reduce((sum, other) => sum + cardWorth(other, state.reBello), 0);
      if (!left.length && !lastPlay) worth += all ? 1 : 6;
      if (all) worth -= .8;
    } else worth -= cardWorth(card, state.reBello) * .8;
    // An ace of the next player's would take a table without aces whole.
    if (state.ace && left.length && !lastPlay && !left.some(other => rank(other) === 1)) {
      worth -= chance(unseen, 1, nextHeld) * left.reduce((sum, other) => sum + cardWorth(other, state.reBello), 0);
    }
    // What the next player (an opponent) could do with the table left.
    if (left.length && !lastPlay) {
      const sum = left.reduce((total, other) => total + rank(other), 0);
      if (sum <= 10) worth -= 6 * chance(unseen, sum, nextHeld);
      for (const other of left) {
        if (other === settebello) worth -= 3 * chance(unseen, 7, nextHeld);
        else if (rank(other) === 7) worth -= .6 * chance(unseen, 7, nextHeld);
      }
    }
    return [move, worth];
  });
}

function thumbMove(state, unseen, random) {
  const scored = thumbScores(state, unseen);
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([move]) => move);
  return choices[Math.floor(random() * choices.length)];
}

// What the bot knows: its hand, the table, the cards taken, the size of each hand and
// of the stock, and in scopone nothing more (no hand is ever shown).
function known(view, memory, seat, ace = false) {
  const { hand, table, stock, sizes, revealed, extra } = readView(view);
  const gone = memory?.won ?? [[], []];
  const seen = new Set([...hand, ...table, ...gone.flat(), ...revealed]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  return { seats: sizes.length, hand, table, stock, sizes, unseen, won: gone.map(cards => [...cards]),
    reBello: extra?.reBello ?? true, sweeps: memory?.sweeps ?? [0, 0], lastCapture: memory?.lastCapture ?? null,
    opening: memory?.opening ?? 0, ace, sumCaptures: extra?.sumCaptures };
}

function sample(facts, seat, random) {
  const pool = [...facts.unseen];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  const hands = facts.sizes.map((size, other) => other === seat ? [...facts.hand] : pool.splice(0, size));
  return { seats: facts.seats, hands, stock: pool.splice(0, facts.stock), table: [...facts.table], turn: seat,
    won: facts.won.map(cards => [...cards]), sweeps: [...facts.sweeps], lastCapture: facts.lastCapture,
    opening: facts.opening, reBello: facts.reBello, ace: facts.ace, sumCaptures: facts.sumCaptures };
}

function rollout(state, side, unseen, random, rolloutMove) {
  let hidden = [...unseen];
  while (!over(state)) {
    const own = state.hands[state.turn];
    const move = rolloutMove(state, hidden.filter(card => !own.includes(card)), random);
    hidden = hidden.filter(card => card !== move[0]);
    play(state, move);
  }
  return outcome(state, side);
}

const stateOf = (facts, seat) => ({ seats: facts.seats, hands: facts.sizes.map((size, other) => other === seat ? facts.hand : Array(size).fill(-1)),
  stock: Array(facts.stock).fill(-1), table: facts.table, turn: seat, reBello: facts.reBello, ace: facts.ace, sumCaptures: facts.sumCaptures });

const thumbPolicy = ace => ({ view, seat, moves, memory, pick }) => {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat, ace);
  const allowed = new Set(moves.map(key));
  const scored = thumbScores(stateOf(facts, seat), facts.unseen).filter(([move]) => allowed.has(key(move)));
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([move]) => move);
  const chosen = choices.length ? choices[pick(choices.length)] : null;
  return chosen ? moves.find(move => key(move) === key(chosen)) : moves[pick(moves.length)];
};

export const mediumPolicy = thumbPolicy(false);
export const easyPolicy = withSlips(mediumPolicy, 3);

// rolloutMove(state, unseen, random) plays the deals out (the rules of thumb, or the
// expert's network); budget: the milliseconds it may think, after eight deals.
// ace: play asso pigliatutto's rules.
export function searchMove(view, memory, seat, moves, { deals = 200, random = Math.random, budget = 250, rolloutMove = thumbMove, stats = null, ace = false } = {}) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat, ace);
  const side = team(seat);
  const totals = new Map(moves.map(move => [key(move), 0]));
  // Strong thinks at most a quarter of a second: the page waits while it thinks.
  const deadline = performance.now() + budget;
  let round = 0;
  for (; round < deals && (round < 8 || performance.now() < deadline); round++) {
    const deal = sample(facts, seat, random);
    const hidden = [...deal.hands.flat(), ...deal.stock].filter(card => !facts.hand.includes(card));
    for (const move of moves) {
      const state = copy(deal);
      play(state, move);
      totals.set(key(move), totals.get(key(move)) + rollout(state, side, hidden.filter(card => card !== move[0]), random, rolloutMove));
    }
  }
  // stats: an object that gets how many deals the search imagined.
  if (stats) stats.deals = round;
  const best = Math.max(...totals.values());
  const choices = moves.filter(move => totals.get(key(move)) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const strongPolicy = ({ view, seat, moves, memory }) => searchMove(view, memory, seat, moves);

// Asso pigliatutto's bots: the same, by its rules. The expert searches as strong does,
// for budget milliseconds (in a worker, experts.js) and up to deals deals.
const assoMedium = thumbPolicy(true);
export const assoBots = {
  easyPolicy: withSlips(assoMedium, 3), mediumPolicy: assoMedium,
  strongPolicy: ({ view, seat, moves, memory }) => searchMove(view, memory, seat, moves, { ace: true }),
};
export const assoExpert = (budget = 1000, deals = 1000) => ({ view, seat, moves, memory }) =>
  searchMove(view, memory, seat, moves, { ace: true, budget, deals });

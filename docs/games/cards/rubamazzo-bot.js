// Rubamazzo bots.
//
// Medium plays by rules of thumb: a steal is worth the pile it takes (and twice that,
// since the other side loses it), a capture the two cards it banks; then it counts
// what it risks: its own pile stolen by an opponent holding a card of the pile's new
// top, a card laid down for an opponent to take. Easy is the same with one careless
// move in three.
//
// Strong imagines the hidden hands: it deals the cards it has not seen at random into
// the other hands and the stock, plays each deal out with the rules of thumb, once for
// each move it could make, and keeps the move that does best. The expert does the
// same with more deals and more time (a second, in a worker: experts.js); a deal plays
// out in microseconds, so it imagines thousands.
import { withSlips } from "../bot-kit.js";
import { readView } from "./views.js";
import { rubamazzoOptions, steal } from "./rubamazzo.js";

const rank = card => card % 10 + 1;
const team = seat => seat % 2;
const key = ([card, taken]) => `${card}:${taken === steal ? steal : taken.join(",")}`;
const top = pile => pile.length ? pile[pile.length - 1] : null;

function copy(state) {
  return { ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock], table: [...state.table],
    won: state.won.map(cards => [...cards]) };
}

const movesOf = state => {
  const side = team(state.turn);
  const tops = state.won.map(top);
  return state.hands[state.turn].flatMap(card => {
    const options = rubamazzoOptions(state.table, tops, side, card);
    return options.length ? options.map(option => [card, option]) : [[card, []]];
  });
};

function play(state, [card, taken]) {
  const seat = state.turn;
  const side = team(seat);
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (taken === steal) {
    state.won[side].push(...state.won[1 - side], card);
    state.won[1 - side] = [];
    state.lastCapture = seat;
  } else if (taken.length) {
    state.table = state.table.filter(other => other !== taken[0]);
    state.won[side].push(taken[0], card);
    state.lastCapture = seat;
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

// The deal won (1), tied (0) or lost (-1), with the margin as a tiebreak.
function outcome(state, side) {
  const difference = state.won[side].length - state.won[1 - side].length;
  return Math.sign(difference) + difference * .02;
}

// How likely the opponents, holding cardsHeld cards between them, hold one of this
// rank, out of the unseen cards.
function chance(unseen, wanted, cardsHeld) {
  if (!unseen.length || !cardsHeld) return 0;
  const count = unseen.filter(card => rank(card) === wanted).length;
  return 1 - (1 - count / unseen.length) ** cardsHeld;
}

function thumbScores(state, unseen) {
  const seat = state.turn;
  const side = team(seat);
  // The opponents' cards before this seat plays again: the next one's, and in pairs
  // the other opponent's too.
  const held = state.hands.reduce((sum, hand, other) => sum + (team(other) !== side ? hand.length || (state.stock.length ? 3 : 0) : 0), 0);
  const mine = state.won[side].length;
  const theirs = state.won[1 - side].length;
  const ownTop = top(state.won[side]);
  return movesOf(state).map(move => {
    const [card, taken] = move;
    let worth = 0;
    let pile = mine;
    let pileTop = ownTop;
    if (taken === steal) {
      worth += 2 * theirs + 1;
      pile += theirs + 1;
      pileTop = card;
    } else if (taken.length) {
      worth += 2;
      pile += 2;
      pileTop = card;
    } else {
      // A card laid down: an opponent with its rank takes it, and its pile grows.
      worth -= 1.2 * chance(unseen, rank(card), held);
    }
    // The own pile, with its new top, stolen: what it holds, twice.
    if (pileTop !== null && pile) worth -= 2 * pile * chance(unseen, rank(pileTop), held);
    return [move, worth];
  });
}

function thumbMove(state, unseen, random) {
  const scored = thumbScores(state, unseen);
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([move]) => move);
  return choices[Math.floor(random() * choices.length)];
}

// What the bot knows: its hand, the table, the piles (every card in them was seen
// taken), and the size of each hand and of the stock.
function known(view, memory) {
  const { hand, table, stock, sizes } = readView(view);
  const won = memory?.won ?? [[], []];
  const seen = new Set([...hand, ...table, ...won.flat()]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  return { seats: sizes.length, hand, table, stock, sizes, unseen, won: won.map(cards => [...cards]),
    lastCapture: memory?.lastCapture ?? null, opening: memory?.opening ?? 0 };
}

const stateOf = (facts, seat) => ({ seats: facts.seats, hands: facts.sizes.map((size, other) => other === seat ? facts.hand : Array(size).fill(-1)),
  stock: Array(facts.stock).fill(-1), table: facts.table, won: facts.won, turn: seat });

function sample(facts, seat, random) {
  const pool = [...facts.unseen];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  const hands = facts.sizes.map((size, other) => other === seat ? [...facts.hand] : pool.splice(0, size));
  return { seats: facts.seats, hands, stock: pool.splice(0, facts.stock), table: [...facts.table], turn: seat,
    won: facts.won.map(cards => [...cards]), lastCapture: facts.lastCapture, opening: facts.opening };
}

// Plays the deal out with the rules of thumb.
function rollout(state, side, unseen, random) {
  let hidden = [...unseen];
  while (!over(state)) {
    const own = state.hands[state.turn];
    const move = thumbMove(state, hidden.filter(card => !own.includes(card)), random);
    hidden = hidden.filter(card => card !== move[0]);
    play(state, move);
  }
  return outcome(state, side);
}

const choose = (scored, moves, pick) => {
  const allowed = new Set(moves.map(key));
  const legal = scored.filter(([move]) => allowed.has(key(move)));
  if (!legal.length) return moves[pick(moves.length)];
  const best = Math.max(...legal.map(([, score]) => score));
  const choices = legal.filter(([, score]) => score >= best - 1e-9).map(([move]) => move);
  const chosen = choices[pick(choices.length)];
  return moves.find(move => key(move) === key(chosen));
};

export const mediumPolicy = ({ view, seat, moves, memory, pick }) => {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory);
  return choose(thumbScores(stateOf(facts, seat), facts.unseen), moves, pick);
};

export const easyPolicy = withSlips(mediumPolicy, 3);

// deals: the most deals it imagines; budget: the milliseconds it may think, after
// eight deals.
export function searchMove(view, memory, seat, moves, { deals = 300, random = Math.random, budget = 250, stats = null } = {}) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory);
  const side = team(seat);
  const totals = new Map(moves.map(move => [key(move), 0]));
  const deadline = performance.now() + budget;
  let round = 0;
  for (; round < deals && (round < 8 || performance.now() < deadline); round++) {
    const deal = sample(facts, seat, random);
    const hidden = [...deal.hands.flat(), ...deal.stock].filter(card => !facts.hand.includes(card));
    for (const move of moves) {
      const state = copy(deal);
      play(state, move);
      totals.set(key(move), totals.get(key(move)) + rollout(state, side, hidden.filter(card => card !== move[0]), random));
    }
  }
  if (stats) stats.deals = round;
  const best = Math.max(...totals.values());
  const choices = moves.filter(move => totals.get(key(move)) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const strongPolicy = ({ view, seat, moves, memory }) => searchMove(view, memory, seat, moves);
export const expertPolicy = (budget = 1000, deals = 3000) => ({ view, seat, moves, memory }) =>
  searchMove(view, memory, seat, moves, { budget, deals });

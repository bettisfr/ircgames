// Scopa d'assi bots: a card takes a card of equal value, an ace takes the whole
// table, and the deal goes to the side with more cards. Every capture is worth its
// cards, and an ace that sweeps the table is the biggest move of all.
//
// Medium plays by rules of thumb: take the most cards, sweep when it can, and avoid
// leaving a table an opponent's ace could sweep whole. Easy is the same with one
// careless move in three. Strong imagines the hidden hands, plays each deal out and
// keeps the move that takes the most cards, a quarter of a second at most.
import { withSlips } from "../bot-kit.js";
import { readView } from "./views.js";
import { assoCaptures } from "./asso.js";

const team = seat => seat % 2;
const key = ([card, taken]) => `${card}:${[...taken].sort((a, b) => a - b).join(",")}`;

function copy(state) {
  return { ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock], table: [...state.table],
    won: state.won.map(cards => [...cards]) };
}

const movesOf = state => state.hands[state.turn].flatMap(card => {
  const options = assoCaptures(state.table, card, false);
  return options.length ? options.map(taken => [card, taken]) : [[card, []]];
});

function play(state, [card, taken]) {
  const seat = state.turn;
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (taken.length) {
    state.table = state.table.filter(other => !taken.includes(other));
    state.won[team(seat)].push(card, ...taken);
    state.lastCapture = seat;
  } else state.table.push(card);
  state.turn = (seat + 1) % state.seats;
  if (state.hands.some(hand => hand.length)) return;
  if (state.stock.length) {
    for (let round = 0; round < 3; round++)
      for (let offset = 0; offset < state.seats; offset++) state.hands[(state.opening + offset) % state.seats].push(state.stock.shift());
  } else if (state.table.length && state.lastCapture !== null) {
    state.won[team(state.lastCapture)].push(...state.table.splice(0));
  }
}

const over = state => state.hands.every(hand => !hand.length) && !state.stock.length;

// The deal's outcome for a side: more cards win; the count keeps a small edge
// meaningful through the rollouts.
function outcome(state, side) {
  const mine = state.won[side].length, theirs = state.won[1 - side].length;
  return Math.sign(mine - theirs) + (mine - theirs) * 0.02;
}

// The chance an opponent among those still to play holds an ace, out of the unseen.
function aceChance(unseen, cardsHeld) {
  if (!unseen?.length) return 0;
  const aces = unseen.filter(card => card % 10 === 0).length;
  return 1 - (1 - aces / unseen.length) ** cardsHeld;
}

function thumbScores(state, unseen) {
  const seat = state.turn;
  const lastPlay = state.stock.length === 0 && state.hands.every((hand, other) => other === seat ? hand.length === 1 : !hand.length);
  return movesOf(state).map(move => {
    const [card, taken] = move;
    const left = state.table.filter(other => !taken.includes(other));
    if (!taken.length) left.push(card);
    let worth = 0;
    if (taken.length) {
      worth += taken.length + 1; // the cards taken, plus the card played
      if (!left.length && !lastPlay) worth += 1; // leave the next player nothing
    } else worth -= 1;
    // A table without an ace can be swept whole by the next opponent's ace.
    if (left.length && !left.some(other => other % 10 === 0)) {
      const next = (seat + 1) % state.seats;
      worth -= aceChance(unseen, state.hands[next]?.length || 3) * left.length;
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
// of the stock.
function known(view, memory, seat) {
  const { hand, table, stock, sizes, revealed } = readView(view);
  const gone = memory?.won ?? [[], []];
  const seen = new Set([...hand, ...table, ...gone.flat(), ...revealed]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  return { seats: sizes.length, hand, table, stock, sizes, unseen, won: gone.map(cards => [...cards]),
    lastCapture: memory?.lastCapture ?? null, opening: memory?.opening ?? 0 };
}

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

const stateOf = (facts, seat) => ({ seats: facts.seats, hands: facts.sizes.map((size, other) => other === seat ? facts.hand : Array(size).fill(-1)),
  stock: Array(facts.stock).fill(-1), table: facts.table, turn: seat, won: facts.won.map(cards => [...cards]),
  lastCapture: facts.lastCapture, opening: facts.opening });

const thumbPolicy = ({ view, seat, moves, memory, pick }) => {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const allowed = new Set(moves.map(key));
  const scored = thumbScores(stateOf(facts, seat), facts.unseen).filter(([move]) => allowed.has(key(move)));
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([move]) => move);
  const chosen = choices.length ? choices[pick(choices.length)] : null;
  return chosen ? moves.find(move => key(move) === key(chosen)) : moves[pick(moves.length)];
};

export const mediumPolicy = thumbPolicy;
export const easyPolicy = withSlips(mediumPolicy, 3);

// The deal is played out with the rules of thumb; unseen is unused here (kept for the
// signature the Oracle's script expects, ceiling/oracle.mjs).
function rollout(state, side, _unseen, random) {
  while (!over(state)) play(state, thumbMove(state, null, random));
  return outcome(state, side);
}

// Strong: imagine where the hidden cards lie, play each deal out and keep the move that
// takes the most cards. deals and budget let a caller (the Oracle) ask for a faster or
// deeper search.
export function searchMove(view, memory, seat, moves, { deals = 200, budget = 250, random = Math.random } = {}) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const side = team(seat);
  const totals = new Map(moves.map(move => [key(move), 0]));
  const deadline = performance.now() + budget;
  let round = 0;
  for (; round < deals && (round < 8 || performance.now() < deadline); round++) {
    const deal = sample(facts, seat, random);
    for (const move of moves) {
      const state = copy(deal);
      play(state, move);
      totals.set(key(move), totals.get(key(move)) + rollout(state, side, null, random));
    }
  }
  const best = Math.max(...totals.values());
  const choices = moves.filter(move => totals.get(key(move)) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const strongPolicy = ({ view, seat, moves, memory }) => searchMove(view, memory, seat, moves);

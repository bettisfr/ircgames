// Briscola bots, for two players or two pairs.
//
// Medium plays by rules of thumb: it weighs each card by the points the trick would
// bring or cost, how likely the players still to come are to beat it, and how dear
// the card is to keep (a high trump, an ace or a three). Easy is the same with one
// careless card in three.
//
// Strong searches. It cannot see the other hands, so it imagines them: it deals the
// cards it has not seen (none of those played, which it remembers) at random into the
// other hands and the stock, many times over, and for each such deal plays the game out
// to the end, with every player following the rules of thumb, once for each card it
// could play. The card that does best over all those deals is its choice. Once the
// stock is empty the deals are short: it plays each out exactly (minimax) instead.
import { withSlips } from "../bot-kit.js";
import { readView } from "./views.js";

const rank = card => card % 10 + 1;
const suit = card => Math.floor(card / 10);
const order = [2, 4, 5, 6, 7, 8, 9, 10, 3, 1];
const strengthOf = card => order.indexOf(rank(card));
const pointsOf = card => [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4][rank(card)];
const team = seat => seat % 2;

// The game as the search plays it: hands, the stock (drawn from the front, the trump
// card last), the trick so far as [seat, card] pairs, who is to play, the points each
// side has taken and the cards themselves.
function copy(state) {
  return { ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock],
    table: state.table.map(play => [...play]), points: [...state.points], won: state.won.map(cards => [...cards]) };
}

// The index in the trick of the card that takes it.
function winning(table, trumpSuit) {
  const lead = suit(table[0][1]);
  const power = card => suit(card) === trumpSuit ? 20 + strengthOf(card) : suit(card) === lead ? 10 + strengthOf(card) : 0;
  return table.reduce((best, [, card], index) => power(card) > power(table[best][1]) ? index : best, 0);
}

function play(state, card) {
  const seat = state.turn;
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  state.table.push([seat, card]);
  state.turn = (seat + 1) % state.seats;
  if (state.table.length < state.seats) return;
  const [winner] = state.table[winning(state.table, state.trumpSuit)];
  state.points[team(winner)] += state.table.reduce((sum, [, other]) => sum + pointsOf(other), 0);
  for (const [, other] of state.table) state.won[team(winner)].push(other);
  state.table = [];
  state.turn = winner;
  if (state.stock.length) {
    for (let offset = 0; offset < state.seats; offset++) state.hands[(winner + offset) % state.seats].push(state.stock.shift());
  }
}

const over = state => state.hands.every(hand => !hand.length) && !state.table.length;

// What keeping a card is worth: trumps, the higher the dearer; aces and threes.
function dearness(card, trumpSuit) {
  if (suit(card) === trumpSuit) return 4 + strengthOf(card) * .7 + pointsOf(card) * .3;
  return pointsOf(card) >= 10 ? 1.5 : 0;
}

// The rules of thumb: the card with the best expected worth for the side.
function thumbScores(state) {
  const seat = state.turn;
  const { trumpSuit, seats } = state;
  const after = seats - state.table.length - 1;
  const partnerLater = seats === 4 && state.table.length < 2;
  return state.hands[seat].map(card => {
    const trick = [...state.table, [seat, card]];
    const [winner, top] = trick[winning(trick, trumpSuit)];
    const points = trick.reduce((sum, [, other]) => sum + pointsOf(other), 0);
    let worth;
    if (!after) worth = team(winner) === team(seat) ? points : -points;
    else {
      // How likely the players still to come take a trick the side now holds: a trump
      // or a high card is safer; the more players to come, the likelier.
      const top_strength = strengthOf(top);
      const safe = suit(top) === trumpSuit ? .55 + top_strength * .045 : top_strength >= 8 ? .45 : .2;
      const beaten = 1 - safe ** after;
      if (team(winner) === team(seat)) worth = points * (1 - 2 * beaten);
      // Losing it for now: the points are likely gone, unless a partner plays later.
      else worth = -points * (partnerLater ? .4 : .85);
    }
    return worth - dearness(card, trumpSuit) + (team(winner) === team(seat) ? .1 : 0);
  });
}

export function thumbCard(state, random) {
  const hand = state.hands[state.turn];
  if (hand.length === 1) return hand[0];
  const scores = thumbScores(state);
  const best = Math.max(...scores);
  const choices = hand.filter((_, index) => scores[index] >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

// The game from the bot's seat, as far as it knows it: its hand, the trick, the stock's
// size and its last card (the trump card), the cards gone, and in a game of pairs the
// partner's hand once the stock is empty.
function known(view, memory, seat) {
  const { turn, hand, table, trump, stock, sizes, revealed } = readView(view);
  const seats = sizes.length;
  const leader = (turn - table.length + seats) % seats;
  const gone = memory?.won?.flat() ?? [];
  const partner = seats === 4 && revealed.length ? (seat + 2) % 4 : null;
  const seen = new Set([...hand, ...table, ...gone, ...(stock ? [trump] : []), ...(partner === null ? [] : revealed)]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  const points = [0, 0];
  (memory?.won ?? [[], []]).forEach((cards, side) => { points[side] = cards.reduce((sum, card) => sum + pointsOf(card), 0); });
  return {
    seats, hand, sizes, stock, trump, partner, revealed, unseen, points, won: (memory?.won ?? [[], []]).map(cards => [...cards]),
    table: table.map((card, index) => [(leader + index) % seats, card]),
  };
}

// One deal of the unseen cards that fits what the bot knows.
function sample(facts, seat, random) {
  const pool = [...facts.unseen];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  const hands = facts.sizes.map((size, other) => {
    if (other === seat) return [...facts.hand];
    if (other === facts.partner) return [...facts.revealed];
    return pool.splice(0, size);
  });
  const stock = facts.stock ? [...pool.splice(0, facts.stock - 1), facts.trump] : [];
  return { seats: facts.seats, hands, stock, trumpSuit: suit(facts.trump), table: facts.table.map(play => [...play]),
    turn: seat, points: [...facts.points], won: facts.won.map(cards => [...cards]) };
}

// How good the end is for the side: the points ahead, and winning (over 60) above all.
const outcome = (state, side) => state.points[side] - state.points[1 - side]
  + (state.points[side] > 60 ? 40 : state.points[1 - side] > 60 ? -40 : 0);

function rollout(state, side, random, rolloutCard) {
  while (!over(state)) play(state, rolloutCard(state, random));
  return outcome(state, side);
}

// The exact value of a deal with every card known: the side to move picks its best.
function minimax(state, side, alpha, beta) {
  if (over(state)) return outcome(state, side);
  const mine = team(state.turn) === side;
  let best = mine ? -Infinity : Infinity;
  for (const card of state.hands[state.turn]) {
    const next = copy(state);
    play(next, card);
    const value = minimax(next, side, alpha, beta);
    if (mine) {
      best = Math.max(best, value);
      alpha = Math.max(alpha, value);
    } else {
      best = Math.min(best, value);
      beta = Math.min(beta, value);
    }
    if (alpha >= beta) break;
  }
  return best;
}

// The card the bot plays from its view: moves are its hand (or a card of it).
function choose(view, memory, seat, moves, decide) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const state = sample(facts, seat, Math.random);
  return decide(state, facts, moves);
}

export const mediumPolicy = ({ view, seat, moves, memory, pick }) => choose(view, memory, seat, moves, state => {
  const scores = thumbScores(state);
  const best = Math.max(...scores);
  const choices = state.hands[seat].filter((card, index) => scores[index] >= best - 1e-9 && moves.includes(card));
  return choices.length ? choices[pick(choices.length)] : moves[pick(moves.length)];
});

export const easyPolicy = withSlips(mediumPolicy, 3);

// Strong: the card that does best over many imagined deals. budget: the milliseconds
// it may take; rolloutCard: how the players play the deals out (the expert's network).
export function searchCard(view, memory, seat, moves, { deals = 500, random = Math.random, budget = 250, rolloutCard = thumbCard, stats = null } = {}) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const side = team(seat);
  const totals = new Map(moves.map(card => [card, 0]));
  // With the stock gone and few cards left the deals are small enough to solve.
  const exact = facts.stock === 0;
  // Without a stock, a single hidden hand is no secret: it holds all the unseen cards.
  const hidden = facts.sizes.filter((size, other) => size && other !== seat && other !== facts.partner).length;
  const count = exact ? (hidden <= 1 ? 1 : Math.min(deals, 40)) : deals;
  // Strong takes at most a quarter of a second: the page waits while it thinks.
  const deadline = performance.now() + budget;
  let round = 0;
  for (; round < count && (round < 8 || performance.now() < deadline); round++) {
    const deal = sample(facts, seat, random);
    for (const card of moves) {
      const state = copy(deal);
      play(state, card);
      totals.set(card, totals.get(card) + (exact ? minimax(state, side, -Infinity, Infinity) : rollout(state, side, random, rolloutCard)));
    }
  }
  // stats: an object that gets how many deals the search imagined.
  if (stats) stats.deals = round;
  const best = Math.max(...totals.values());
  const choices = moves.filter(card => totals.get(card) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const strongPolicy = ({ view, seat, moves, memory }) => searchCard(view, memory, seat, moves);

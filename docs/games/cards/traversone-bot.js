// Traversone bots: four players each for themselves, taking as few points as they can.
//
// Medium plays by rules of thumb: for each card it may play (following suit when it
// must) it weighs the points the trick would cost it now (how likely it is to take
// the trick: none of the players still to come can beat a card once every stronger
// one of the suit is gone; one who must follow with nothing lower will) against how
// dear the card is to keep (a high card with low ones of its suit still out takes a
// trick later, an ace kept is a point waiting to be won). Easy is the same with one
// careless card in three.
//
// Strong imagines the hidden hands: it deals the cards it has not seen at random, as
// a player would know them (one who did not follow a suit has none of it), plays each
// deal out with the rules of thumb, once for each card it could play, and keeps the
// card that costs it least on average. When few cards are left it plays the deals out
// exactly, each player taking as little as it can (max-n). The expert is the same
// search with more time and deals (in a worker, experts.js): at most two seconds a move.
import { withSlips } from "../bot-kit.js";
import { readView } from "./views.js";
import { deckThirds, fullDeal } from "./traversone.js";

const rank = card => card % 10 + 1;
const suit = card => Math.floor(card / 10);
const order = [4, 5, 6, 7, 8, 9, 10, 1, 2, 3];
const powerOf = card => order.indexOf(rank(card));
const thirdsOf = card => [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][rank(card)];

function copy(state) {
  return { ...state, hands: state.hands.map(hand => [...hand]), table: state.table.map(play => [...play]),
    thirds: [...state.thirds], voids: [...state.voids] };
}

const legal = (state, seat = state.turn) => {
  const hand = state.hands[seat];
  if (!state.table.length) return hand;
  const lead = suit(state.table[0][1]);
  const following = hand.filter(card => suit(card) === lead);
  return following.length ? following : hand;
};

function winning(table) {
  const lead = suit(table[0][1]);
  return table.reduce((best, [, card], index) =>
    suit(card) === lead && powerOf(card) > powerOf(table[best][1]) ? index : best, 0);
}

function play(state, card) {
  const seat = state.turn;
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (state.table.length && suit(card) !== suit(state.table[0][1])) state.voids[seat] |= 1 << suit(state.table[0][1]);
  state.table.push([seat, card]);
  state.turn = (seat + 1) % state.seats;
  if (state.table.length < state.seats) return;
  const [winner] = state.table[winning(state.table)];
  state.thirds[winner] += state.table.reduce((sum, [, other]) => sum + thirdsOf(other), 0);
  state.table = [];
  state.turn = state.lastWinner = winner;
}

const over = state => state.hands.every(hand => !hand.length) && !state.table.length;

// The deal's points, per seat, as rules.js counts them (cappotto included).
function points(state) {
  const scored = state.thirds.map((thirds, seat) => Math.floor(thirds / 3) + Number(seat === state.lastWinner));
  const full = state.thirds.findIndex((thirds, seat) => thirds === deckThirds && seat === state.lastWinner);
  return full < 0 ? scored : scored.map((_, seat) => seat === full ? 0 : fullDeal);
}

// What a deal is worth to a seat: the fewer its points the better, its thirds left
// over (that may round up in a later deal… or here, add to a point) as a tiebreak.
const utility = (state, scored, seat) => -scored[seat] - state.thirds[seat] / 30;

// The rules of thumb, in thirds of a point: for each legal card, what keeping it would
// cost later, less what playing it may cost now.
function thumbScores(state, unseen) {
  const seat = state.turn;
  const after = state.seats - state.table.length - 1;
  const lastTrick = state.hands[seat].length === 1;
  // The players still to come, and whether each may hold the suit (not void).
  const later = Array.from({ length: after }, (_, step) => (seat + 1 + step) % state.seats);
  return legal(state).map(card => {
    const trick = [...state.table, [seat, card]];
    const [winner, top] = trick[winning(trick)];
    const lead = suit(trick[0][1]);
    const thirds = trick.reduce((sum, [, other]) => sum + thirdsOf(other), 0) + (lastTrick ? 3 : 0);
    const outLead = unseen.filter(other => suit(other) === lead);
    const stronger = outLead.filter(other => powerOf(other) > powerOf(top)).length;
    const weaker = outLead.length - stronger;
    const following = later.filter(other => !(state.voids[other] & 1 << lead)).length;
    // Those who cannot follow throw their dearest cards: about a point and a half each.
    const thrown = (after - following) * 1.6 + following * .5;
    let take;
    if (winner !== seat) take = 0;
    else if (!after) take = 1;
    else if (!stronger || !following) take = 1;
    // Nothing lower left of the suit: whoever follows must beat it.
    else if (!weaker) take = 0;
    else take = Math.max(.05, 1 - (stronger / (stronger + weaker)) * Math.min(1, .45 + .3 * following));
    const now = take * (thirds + (winner === seat ? thrown : 0));
    return [card, keepCost(card, state.hands[seat], unseen) - now];
  });
}

// What a card in hand may cost later: a high one with lower ones of its suit still
// out takes a trick (and what is thrown on it) when the suit comes round; a card that
// counts is a gift waiting for whoever takes it, best given away.
function keepCost(card, hand, unseen) {
  const outSuit = unseen.filter(other => suit(other) === suit(card));
  const stronger = outSuit.filter(other => powerOf(other) > powerOf(card)).length;
  const weaker = outSuit.length - stronger;
  // Lower cards of its own suit in hand can be played first: they shelter it.
  const shelter = hand.filter(other => other !== card && suit(other) === suit(card) && powerOf(other) < powerOf(card)).length;
  const exposure = weaker ? weaker / (weaker + stronger + 1) : 0;
  return exposure * (3 + thirdsOf(card)) / (1 + .5 * shelter) + .35 * thirdsOf(card);
}

function thumbCard(state, unseen, random) {
  const scored = thumbScores(state, unseen);
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([card]) => card);
  return choices[Math.floor(random() * choices.length)];
}

// What the bot knows: its hand, the trick, the cards gone and who took them, the suits
// each seat has shown it lacks.
function known(view, memory, seat) {
  const { turn, hand, table, sizes } = readView(view);
  const seats = sizes.length;
  const leader = (turn - table.length + seats) % seats;
  const won = memory?.won?.length === seats ? memory.won : sizes.map(() => []);
  const gone = new Set([...won.flat(), ...table]);
  const seen = new Set([...hand, ...gone]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  const voids = [...(memory?.voids ?? Array(seats).fill(0))];
  return {
    seats, hand, sizes, unseen, voids,
    thirds: won.map(cards => cards.reduce((sum, card) => sum + thirdsOf(card), 0)),
    table: table.map((card, index) => [(leader + index) % seats, card]),
  };
}

// One deal of the unseen cards that fits what the bot knows: the scarcest cards
// (those fewest seats may hold) placed first.
function sample(facts, seat, random) {
  const shuffle = list => {
    for (let index = list.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [list[index], list[swap]] = [list[swap], list[index]];
    }
    return list;
  };
  for (let attempt = 0; attempt < 30; attempt++) {
    const hands = facts.sizes.map((_, other) => other === seat ? [...facts.hand] : []);
    const space = facts.sizes.map((size, other) => other === seat ? 0 : size);
    const respect = attempt < 29;
    const holders = card => facts.sizes.map((_, other) => other)
      .filter(other => space[other] > 0 && !(respect && facts.voids[other] & 1 << suit(card)));
    const cards = shuffle([...facts.unseen]).sort((a, b) => holders(a).length - holders(b).length);
    let failed = false;
    for (const card of cards) {
      const options = holders(card);
      if (!options.length) {
        failed = true;
        break;
      }
      const other = options[Math.floor(random() * options.length)];
      hands[other].push(card);
      space[other]--;
    }
    if (!failed && space.every(left => left === 0)) {
      return { seats: facts.seats, hands, table: facts.table.map(entry => [...entry]), turn: seat,
        thirds: [...facts.thirds], voids: [...facts.voids], lastWinner: null };
    }
  }
  return null;
}

function rollout(state, seat, random) {
  // In a rollout every player knows only what was played, as the real ones do.
  const gone = new Set(state.table.map(([, card]) => card));
  let unseen = state.hands.flat().filter(card => !gone.has(card));
  while (!over(state)) {
    const card = thumbCard(state, unseen.filter(other => !state.hands[state.turn].includes(other)), random);
    unseen = unseen.filter(other => other !== card);
    play(state, card);
  }
  return utility(state, points(state), seat);
}

// Max-n: each player, on its turn, takes the card best for itself; the values of the
// deal for every seat.
function maxn(state) {
  if (over(state)) {
    const scored = points(state);
    return scored.map((_, seat) => utility(state, scored, seat));
  }
  const mover = state.turn;
  let best = null;
  for (const card of legal(state)) {
    const next = copy(state);
    play(next, card);
    const values = maxn(next);
    if (!best || values[mover] > best[mover]) best = values;
  }
  return best;
}

// The card that does best over many imagined deals. budget: the milliseconds it may
// take; deals: the most deals it imagines; stats: an object that gets how many it did.
export function searchCard(view, memory, seat, moves, { deals = 300, random = Math.random, budget = 250, stats = null } = {}) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const left = facts.sizes.reduce((sum, size) => sum + size, 0);
  // Twelve cards or fewer in the hands: the deals are played out exactly.
  const exact = left <= 12;
  const count = exact ? Math.min(deals, 60) : deals;
  const totals = new Map(moves.map(card => [card, 0]));
  const deadline = performance.now() + budget;
  let round = 0;
  for (; round < count && (round < 8 || performance.now() < deadline); round++) {
    const deal = sample(facts, seat, random);
    if (!deal) continue;
    for (const card of moves) {
      const state = copy(deal);
      play(state, card);
      totals.set(card, totals.get(card) + (exact ? maxn(state)[seat] : rollout(state, seat, random)));
    }
  }
  if (stats) stats.deals = round;
  const best = Math.max(...totals.values());
  const choices = moves.filter(card => totals.get(card) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const mediumPolicy = ({ view, seat, moves, memory, pick }) => {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const state = { seats: facts.seats, hands: facts.sizes.map((_, other) => other === seat ? facts.hand : []),
    table: facts.table, turn: seat, voids: facts.voids };
  const scored = thumbScores(state, facts.unseen).filter(([card]) => moves.includes(card));
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([card]) => card);
  return choices.length ? choices[pick(choices.length)] : moves[pick(moves.length)];
};

export const easyPolicy = withSlips(mediumPolicy, 3);

// Strong takes at most a quarter of a second: it thinks on the page.
export const strongPolicy = ({ view, seat, moves, memory }) => searchCard(view, memory, seat, moves);

// The expert: more deals and more time, in a worker (experts.js).
export const expertPolicy = (budget = 2000, deals = 2000) => ({ view, seat, moves, memory }) =>
  searchCard(view, memory, seat, moves, { budget, deals });

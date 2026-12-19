// Tressette bots, for two players or two pairs.
//
// Medium plays by rules of thumb: for each card it may play (following suit when it
// can) it weighs the thirds the trick would bring or cost, how likely the players
// still to come are to beat it (none can, once every stronger card of the suit is
// gone), and how dear the card is to keep (threes and twos win tricks later). Easy is
// the same with one careless card in three.
//
// Strong imagines the hidden hands: it deals the cards it has not seen at random, but
// as a player would know them (a player who did not follow a suit has none of it; at
// two, the cards the other drew face up are in its hand), plays each deal out with the
// rules of thumb, once for each card it could play, and keeps the card that does best.
// When few cards are left it plays the deals out exactly (minimax).
import { withSlips } from "../bot-kit.js";
import { readView } from "./views.js";
import { lengthTold, piecesTold } from "./parlate.js";

const rank = card => card % 10 + 1;
const suit = card => Math.floor(card / 10);
const order = [4, 5, 6, 7, 8, 9, 10, 1, 2, 3];
const powerOf = card => order.indexOf(rank(card));
const thirdsOf = card => [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1][rank(card)];
const team = seat => seat % 2;

function copy(state) {
  return { ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock],
    table: state.table.map(play => [...play]), thirds: [...state.thirds] };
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
  state.table.push([seat, card]);
  state.turn = (seat + 1) % state.seats;
  if (state.table.length < state.seats) return;
  const [winner] = state.table[winning(state.table)];
  state.thirds[team(winner)] += state.table.reduce((sum, [, other]) => sum + thirdsOf(other), 0);
  state.table = [];
  state.turn = state.lastWinner = winner;
  if (state.stock.length) {
    for (let offset = 0; offset < state.seats; offset++) state.hands[(winner + offset) % state.seats].push(state.stock.shift());
  }
}

const over = state => state.hands.every(hand => !hand.length) && !state.table.length;

// The deal's points for the side, less the other's: whole points from the thirds and
// the last trick, with the thirds left over as a tiebreak.
function outcome(state, side) {
  const points = state.thirds.map((thirds, other) => Math.floor(thirds / 3) + (team(state.lastWinner) === other ? 1 : 0));
  return points[side] - points[1 - side] + (state.thirds[side] - state.thirds[1 - side]) / 20;
}

// How dear a card is to keep: threes and twos take tricks later.
const dearness = card => [0, 0, .7, 1, 0, 0, 0, 0, 0, 0, 0][rank(card)];

// friends: the cards the seat knows its partner holds (from the partner's calls);
// state.asked: the cards each seat asked its partner for ([seat, card]).
// Whether a request is answered only once the sure tricks of other suits are taken
// (true), or at once (false: as before, kept for benches).
export const thumbOptions = { cashFirst: true };

function thumbScores(state, unseen, friends = []) {
  const seat = state.turn;
  const after = state.seats - state.table.length - 1;
  const partnerLater = state.seats === 4 && state.table.length < 2;
  const partner = state.seats === 4 ? (seat + 2) % 4 : -1;
  const threats = friends.length ? unseen.filter(card => !friends.includes(card)) : unseen;
  const asked = new Set((state.asked ?? []).filter(([asker]) => asker === partner).map(([, card]) => card));
  // Leading: the cards that take a trick for sure (no card still out beats them) and
  // are worth something.
  const cashFirst = thumbOptions.cashFirst && !state.table.length && asked.size;
  const sure = cashFirst ? legal(state).filter(card => thirdsOf(card)
    && !unseen.some(other => suit(other) === suit(card) && powerOf(other) > powerOf(card))) : [];
  return legal(state).map(card => {
    const trick = [...state.table, [seat, card]];
    const [winner, top] = trick[winning(trick)];
    const thirds = trick.reduce((sum, [, other]) => sum + thirdsOf(other), 0);
    const lead = suit(trick[0][1]);
    // The partner, still to play, holds a card of the suit no other can beat: the
    // trick is the pair's, whoever leads it now (a liscio led to a partner's three).
    const friendTop = partnerLater ? Math.max(-1, ...friends.filter(other => suit(other) === lead).map(powerOf)) : -1;
    const ours = friendTop > powerOf(top)
      && !threats.some(other => suit(other) === lead && powerOf(other) > friendTop);
    // A card the partner asked for (chiedo), given: at once when following; when
    // leading, only once no sure trick of another suit is left to take first (a
    // napoletana of clubs is cashed before the asked three of swords goes back).
    const given = asked.has(card) && !(cashFirst && sure.some(other => suit(other) !== suit(card))) ? 1.5 : 0;
    let worth;
    if (ours) worth = thirds + .4;
    else if (!after) worth = team(winner) === team(seat) ? thirds : -thirds;
    else {
      // The stronger cards of the suit still out: none, and the trick is safe.
      const stronger = unseen.filter(other => suit(other) === suit(top) && powerOf(other) > powerOf(top)).length;
      const beaten = stronger ? Math.min(.95, 1 - (1 - Math.min(.9, .25 + .15 * stronger)) ** after) : 0;
      if (team(winner) === team(seat)) worth = thirds * (1 - 2 * beaten) + (beaten ? 0 : .4);
      else worth = -thirds * (partnerLater ? .4 : .9);
    }
    return [card, given + worth - dearness(card) * (given || (team(winner) === team(seat) && !after) ? 0 : 1)];
  });
}

function thumbCard(state, unseen, random) {
  const partner = state.seats === 4 ? (state.turn + 2) % 4 : -1;
  const friends = state.told ? [...state.told].filter(([card, holder]) => holder === partner
    && state.hands[partner].includes(card)).map(([card]) => card) : [];
  const scored = thumbScores(state, unseen, friends);
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([card]) => card);
  return choices[Math.floor(random() * choices.length)];
}

// What the bot knows: its hand, the trick, the cards gone, the suits each seat lacks,
// the cards the other players drew face up and still hold; and in pairs, from what the
// leaders said (parlate.js), the pieces (three, two, ace) each speaker holds or lacks
// in the suit it led, and that one who said "volo" has no more of it. No one draws in
// pairs, so a piece told held and not yet played is still in the speaker's hand.
const pieceCards = cardSuit => ({ 3: cardSuit * 10 + 2, 2: cardSuit * 10 + 1, A: cardSuit * 10 });
function known(view, memory, seat) {
  const { turn, hand, table, stock, sizes, extra } = readView(view);
  const seats = sizes.length;
  const leader = (turn - table.length + seats) % seats;
  const gone = new Set([...(memory?.won?.flat() ?? []), ...table]);
  const held = sizes.map((_, other) => other === seat ? [] : (memory?.drawn?.[other] ?? []).filter(card => !gone.has(card)));
  const voids = [...(memory?.voids ?? Array(seats).fill(0))];
  const banned = sizes.map(() => new Set());
  // What all at the table know from the calls: where the pieces told are (told, card to
  // seat, the bot's own included, for the deals it imagines), and the cards asked for.
  const told = new Map();
  const asked = [];
  for (const [speaker, led, call] of Array.isArray(extra?.calls) ? extra.calls : []) {
    const [type, value] = call.split(":");
    if (type === "chiedo") asked.push([speaker, pieceCards(suit(led))[value]]);
    if (call === "volo" && speaker !== seat) voids[speaker] |= 1 << suit(led);
    const pieces = piecesTold(call);
    if (pieces === null) continue;
    for (const [piece, card] of Object.entries(pieceCards(suit(led)))) {
      if (!pieces.includes(piece)) {
        if (speaker !== seat) banned[speaker].add(card);
      } else if (!gone.has(card)) {
        told.set(card, speaker);
        if (speaker !== seat && !held[speaker].includes(card)) held[speaker].push(card);
      }
    }
  }
  const seen = new Set([...hand, ...gone, ...held.flat()]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  const thirds = [0, 0];
  (memory?.won ?? [[], []]).forEach((cards, side) => { thirds[side] = cards.reduce((sum, card) => sum + thirdsOf(card), 0); });
  return {
    seats, hand, sizes, stock, held, unseen, thirds, voids, banned, told, asked, lengths: suitLengths(extra, memory, seat),
    table: table.map((card, index) => [(leader + index) % seats, card]),
  };
}

// What the calls say of how many cards of a suit a speaker holds now: the length it
// told (the last call of that suit), less what it has played of the suit since.
// [{ seat, suit, exact, count }], from the cards each seat played (memory.plays).
function suitLengths(extra, memory, seat) {
  if (!Array.isArray(extra?.calls) || !memory?.plays) return [];
  const latest = new Map();
  for (const [speaker, led, call] of extra.calls) {
    const told = lengthTold(call);
    if (speaker !== seat && told) latest.set(`${speaker}:${suit(led)}`, [speaker, led, told]);
  }
  return [...latest.values()].flatMap(([speaker, led, [exact, length]]) => {
    const plays = memory.plays[speaker] ?? [];
    const from = plays.indexOf(led);
    if (from < 0) return [];
    const since = plays.slice(from).filter(card => suit(card) === suit(led)).length;
    return [{ seat: speaker, suit: suit(led), exact, count: Math.max(0, length - since) }];
  });
}

// One deal of the unseen cards that fits what the bot knows; the scarcest cards
// (those few seats may hold) are placed first.
function sample(facts, seat, random) {
  const shuffle = list => {
    for (let index = list.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [list[index], list[swap]] = [list[swap], list[index]];
    }
    return list;
  };
  const room = facts.sizes.map((size, other) => other === seat ? 0 : size - facts.held[other].length);
  for (let attempt = 0; attempt < 30; attempt++) {
    const hands = facts.sizes.map((_, other) => other === seat ? [...facts.hand] : [...facts.held[other]]);
    const space = [...room];
    const stock = [];
    const respect = attempt < 29;
    // The lengths told: each speaker first gets the cards of the suit it still holds
    // (beyond the pieces it told), and, told exactly, no more of it.
    const full = facts.sizes.map(() => 0);
    let left = facts.unseen;
    if (respect) {
      for (const { seat: other, suit: cardSuit, exact, count } of facts.lengths ?? []) {
        const need = count - hands[other].filter(card => suit(card) === cardSuit).length;
        const options = shuffle(left.filter(card => suit(card) === cardSuit && !facts.banned[other].has(card)));
        if (need > 0 && need <= Math.min(options.length, space[other])) {
          const taken = options.slice(0, need);
          hands[other].push(...taken);
          space[other] -= need;
          left = left.filter(card => !taken.includes(card));
        }
        if (exact) full[other] |= 1 << cardSuit;
      }
    }
    const holders = card => facts.sizes.map((_, other) => other)
      .filter(other => space[other] > 0 && !(respect && ((facts.voids[other] | full[other]) & (1 << suit(card)) || facts.banned[other].has(card))));
    const cards = shuffle([...left]).sort((a, b) => holders(a).length - holders(b).length);
    let failed = false;
    for (const card of cards) {
      const options = holders(card);
      // The stock takes what the hands do not; a card no hand may hold must be there.
      const free = facts.stock - stock.length;
      if (free > 0 && (!options.length || random() * (free + options.reduce((sum, other) => sum + space[other], 0)) < free)) {
        stock.push(card);
        continue;
      }
      if (!options.length) {
        failed = true;
        break;
      }
      const other = options[Math.floor(random() * options.length)];
      hands[other].push(card);
      space[other]--;
    }
    if (!failed && space.every(left => left === 0)) {
      return { seats: facts.seats, hands, stock: shuffle(stock), table: facts.table.map(entry => [...entry]),
        turn: seat, thirds: [...facts.thirds], lastWinner: null, told: facts.told, asked: facts.asked };
    }
  }
  return null;
}

function rollout(state, side, random) {
  // The cards no one at the table holds yet, from where the players sit: in a rollout
  // every player is taken to know only what was played, as the real ones do.
  const gone = new Set(state.table.map(([, card]) => card));
  let unseen = [...state.hands.flat(), ...state.stock].filter(card => !gone.has(card));
  while (!over(state)) {
    const card = thumbCard(state, unseen.filter(other => !state.hands[state.turn].includes(other)), random);
    unseen = unseen.filter(other => other !== card);
    play(state, card);
  }
  return outcome(state, side);
}

function minimax(state, side, alpha, beta) {
  if (over(state)) return outcome(state, side);
  const mine = team(state.turn) === side;
  let best = mine ? -Infinity : Infinity;
  for (const card of legal(state)) {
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

export const mediumPolicy = ({ view, seat, moves, memory, pick }) => {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const state = { seats: facts.seats, hands: facts.sizes.map((_, other) => other === seat ? facts.hand : []),
    table: facts.table, turn: seat, asked: facts.asked };
  // The cards that may yet beat its own, but for those it knows its partner holds.
  const partner = facts.seats === 4 ? (seat + 2) % 4 : -1;
  const scored = thumbScores(state, [...facts.unseen, ...facts.held.flat()], facts.held[partner] ?? [])
    .filter(([card]) => moves.includes(card));
  const best = Math.max(...scored.map(([, score]) => score));
  const choices = scored.filter(([, score]) => score >= best - 1e-9).map(([card]) => card);
  return choices.length ? choices[pick(choices.length)] : moves[pick(moves.length)];
};

export const easyPolicy = withSlips(mediumPolicy, 3);

// Strong: the card that does best over many imagined deals. budget: the milliseconds
// it may take; stats: an object that gets how many deals it imagined.
export function searchCard(view, memory, seat, moves, { deals = 300, random = Math.random, budget = 250, stats = null } = {}) {
  if (moves.length === 1) return moves[0];
  const facts = known(view, memory, seat);
  const side = team(seat);
  const left = facts.sizes.reduce((sum, size) => sum + size, 0) + facts.stock;
  const exact = facts.stock === 0 && left <= 10;
  const hidden = facts.sizes.filter((size, other) => other !== seat && size > facts.held[other].length).length;
  // Exactly, with no hidden hand, one deal says it all.
  const count = exact ? (hidden <= 1 ? 1 : 40) : deals;
  const totals = new Map(moves.map(card => [card, 0]));
  // Strong takes at most a quarter of a second: the page waits while it thinks.
  const deadline = performance.now() + budget;
  let round = 0;
  for (; round < count && (round < 8 || performance.now() < deadline); round++) {
    const deal = sample(facts, seat, random);
    if (!deal) continue;
    for (const card of moves) {
      const state = copy(deal);
      play(state, card);
      totals.set(card, totals.get(card) + (exact ? minimax(state, side, -Infinity, Infinity) : rollout(state, side, random)));
    }
  }
  if (stats) stats.deals = round;
  const best = Math.max(...totals.values());
  const choices = moves.filter(card => totals.get(card) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

export const strongPolicy = ({ view, seat, moves, memory }) => searchCard(view, memory, seat, moves);

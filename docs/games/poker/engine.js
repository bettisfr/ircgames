// Poker tournaments at the table: no-limit Texas hold'em and five-card draw (poker
// classico), on the shared French deck (js/cards/french-deck.js), betting
// (french/betting.js) and hand evaluator (french/poker-hands.js). Everyone starts with
// the same stack; blinds (hold'em) or antes (draw) rise every few hands; a player with no
// chips left is out, and the last one with chips wins.
//
// The host keeps the whole board; each player gets a view (privateView) with only the own
// cards, the community cards and the hands that were shown. Pure functions: a move returns
// the next board, or null if illegal.
//
// Board: { variant, rules { stack, every, deck }, hand (number, from 1), phase ("bet",
//   "draw", "over"), bet (betting.js's state), aggressor (who bet or raised last in this
//   round, or null), cards (per seat, the hole cards or the hand of five), stock (the cards
//   left, top first), community (hold'em), discards (draw), drawn (draw: per seat the
//   cards changed, null before), drawTurn, lowestRank (draw with a short deck), result,
//   last ([seat, action code, amount]), places (per seat: 0 while in, else the place) }
//
// Rule choices, documented in the README:
// - No burn cards: they change nothing when the deck is shuffled fairly.
// - Hold'em: blinds only, no antes; heads-up the dealer posts the small blind.
// - Draw: an ante from everyone, no blinds; the first betting round starts at the dealer's
//   left with no opening requirement (any hand may open); one exchange of up to four
//   cards, all-in players included; a second betting round; showdown. If the stock runs
//   short for an exchange, the discards are shuffled into it.
// - Short deck (draw only): ranks from 11 − players up, aces included (the ace also plays
//   low, A-7-8-9-10 with four players); a flush beats a full house.
// - Showdown: when a player is all-in, every hand still in is turned up; otherwise the
//   last player to bet or raise in the last round shows first (with no bet, the first
//   after the dealer), then each player in turn shows only if the hand wins or ties a pot
//   it plays for against those already shown, else it is mucked unseen. Folded hands are
//   never shown.
// - Players knocked out in the same hand: the one who began it with more chips places
//   higher.
import { act, legalActions, nextDealer, nextRound, nextSeat, pots, roundOver, showdown, startBetting } from "../french/betting.js";
import { bestHand, exchangeCards, strippedLowestRank } from "../french/poker-hands.js";
import { decks, decodeCards, encodeCards, rankOf, shuffledDecks, validCards } from "../../js/cards/french-deck.js";
import { shuffle } from "../../js/cards/shuffle.js";

export const HOLDEM = "holdem";
export const DRAW = "draw";
export const phases = ["bet", "draw", "over"];
export const actionCodes = ["fold", "check", "call", "bet", "raise", "allIn", "draw"];
export const stackChoices = [500, 1000, 2000];
export const everyChoices = [0, 5, 10, 20];
export const deckChoices = ["full", "short"];
export const MAX_EXCHANGE = 4;
export const cardsDealt = variant => variant === HOLDEM ? 2 : 5;

// The stakes level by level: hold'em's small and big blinds, draw's ante and least bet.
// Past the table, each level doubles the last.
const levelTable = [[10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400],
  [300, 600], [400, 800], [500, 1000], [750, 1500], [1000, 2000]];
export function stakes(level) {
  const last = levelTable.length - 1;
  const factor = 2 ** Math.max(0, level - last);
  return levelTable[Math.min(level, last)].map(value => value * factor);
}
export const levelOf = (hand, every) => every ? Math.floor((hand - 1) / every) : 0;
// Hands left before the stakes rise (null: they never do).
export const handsToNextLevel = (hand, every) => every ? every - ((hand - 1) % every) : null;
export function blindsFor(variant, hand, every) {
  const [small, big] = stakes(levelOf(hand, every));
  return variant === HOLDEM ? { small, big, ante: 0 } : { small: 0, big, ante: small };
}

// The rules a table plays by, from the options the host chose.
export function rulesFrom(variant, options = {}) {
  const stack = stackChoices.includes(options.stack) ? options.stack : 1000;
  const chosen = variant === HOLDEM ? options.blindsEvery : options.antesEvery;
  const every = everyChoices.includes(chosen) ? chosen : 10;
  const deck = variant === DRAW && options.deck === "short" ? "short" : "full";
  return { stack, every, deck };
}

const seatList = count => Array.from({ length: count }, (_, seat) => seat);
const liveSeats = bet => seatList(bet.stacks.length).filter(seat => bet.inHand[seat] && !bet.folded[seat]);
// The hand's evaluation options: Italian short-deck poker's lowest rank and flush over full.
export const handOptions = lowestRank => lowestRank > 2 ? { lowestRank, flushBeatsFull: true } : {};
export const deckSize = lowestRank => 4 * (15 - lowestRank);

// The ante-only start of a draw hand: everyone puts the ante in; the betting starts at the
// dealer's left with no bet to call, the least bet being `big`.
function startAnte(stacks, dealer, { big, ante }) {
  const count = stacks.length;
  const inHand = stacks.map(stack => stack > 0);
  if (inHand.filter(Boolean).length < 2 || !inHand[dealer]) return null;
  const state = {
    stacks: [...stacks], committed: Array(count).fill(0), bets: Array(count).fill(0), folded: Array(count).fill(false),
    inHand, acted: Array(count).fill(false), dealer, toAct: null, currentBet: 0, minRaise: big,
    blinds: { small: 0, big, ante }, round: 0, finished: false, smallBlind: null, bigBlind: null,
  };
  for (let seat = 0; seat < count; seat++) {
    if (!inHand[seat]) continue;
    const paid = Math.min(ante, state.stacks[seat]);
    state.stacks[seat] -= paid;
    state.committed[seat] += paid;
  }
  const able = seatList(count).filter(seat => inHand[seat] && state.stacks[seat] > 0);
  state.toAct = able.length >= 2 ? nextSeat(state, dealer) : null;
  return state;
}

// A new tournament: the starter deals first.
export function newTournament(variant, seats, starter, options, deck) {
  const rules = rulesFrom(variant, options);
  return startHand({ variant, rules, hand: 0, stacks: Array(seats).fill(rules.stack), places: Array(seats).fill(0) }, starter, deck);
}

// The next hand, dealt by `dealer`. deck: the cards in order (tests), else shuffled.
export function startHand({ variant, rules, hand: previous, stacks, places }, dealer, deck) {
  const hand = previous + 1;
  const players = stacks.filter(stack => stack > 0).length;
  const blinds = blindsFor(variant, hand, rules.every);
  const lowestRank = variant === DRAW && rules.deck === "short" ? strippedLowestRank(players) : 2;
  const cards = deck ?? shuffledDecks(1, 0, { lowestRank });
  const bet = variant === HOLDEM ? startBetting(stacks, dealer, blinds) : startAnte(stacks, dealer, blinds);
  if (!bet) return null;
  // One card at a time, from the dealer's left.
  const order = seatList(stacks.length).map(step => (dealer + 1 + step) % stacks.length).filter(seat => bet.inHand[seat]);
  const held = stacks.map(() => []);
  let top = 0;
  for (let round = 0; round < cardsDealt(variant); round++) for (const seat of order) held[seat].push(cards[top++]);
  const board = {
    variant, rules, hand, phase: "bet", bet, aggressor: null, cards: held, stock: cards.slice(top), community: [],
    discards: [], drawn: stacks.map(() => null), drawTurn: null, lowestRank, result: null, last: null, places: [...places],
  };
  return bet.toAct === null ? advance(board) : board;
}

// The seat that deals the next hand, once this one is over.
export const nextDealerSeat = board => nextDealer(board.bet.stacks, board.bet.dealer);
export const tournamentOver = board => board.phase === "over" && board.bet.stacks.filter(stack => stack > 0).length <= 1;

// A move: { type, amount } as betting.js's act takes it; { type: "draw", cards } to change
// those cards; "deal" for the next hand, by its dealer.
export function applyMove(board, seat, move) {
  if (!board || !Number.isInteger(seat) || seat < 0 || seat >= board.cards.length) return null;
  if (board.phase === "over") {
    if (move !== "deal" || tournamentOver(board) || seat !== nextDealerSeat(board)) return null;
    return startHand({ ...board, stacks: board.bet.stacks }, seat);
  }
  if (!move || typeof move !== "object" || Array.isArray(move)) return null;
  if (board.phase === "draw") {
    if (seat !== board.drawTurn || move.type !== "draw" || Object.keys(move).length !== 2 || !Array.isArray(move.cards)) return null;
    return exchange(board, seat, move.cards);
  }
  if (!Object.keys(move).every(key => key === "type" || key === "amount") || !actionCodes.slice(0, 6).includes(move.type)) return null;
  const legal = legalActions(board.bet, seat);
  const bet = act(board.bet, seat, move);
  if (!bet) return null;
  const amount = { fold: 0, check: 0, call: board.bet.bets[seat] + legal.call, allIn: legal.allIn }[move.type] ?? move.amount;
  const next = { ...board, bet, last: [seat, actionCodes.indexOf(move.type), amount] };
  if (bet.currentBet > board.bet.currentBet) next.aggressor = seat;
  return roundOver(bet) ? advance(next) : next;
}

// A betting round is over: the next street, the draw, or the showdown.
function advance(board) {
  let next = board;
  if (next.bet.finished) return settleHand(next);
  if (next.variant === HOLDEM) {
    for (;;) {
      if (next.community.length === 5) return settleHand(next);
      const count = next.community.length ? 1 : 3;
      const bet = nextRound(next.bet);
      next = { ...next, phase: "bet", bet, aggressor: null,
        community: [...next.community, ...next.stock.slice(0, count)], stock: next.stock.slice(count) };
      if (bet.toAct !== null) return next;
    }
  }
  if (next.bet.round > 0) return settleHand(next);
  const live = liveSeats(next.bet);
  return { ...next, phase: "draw", drawTurn: nextSeat(next.bet, next.bet.dealer, seat => live.includes(seat)) };
}

function exchange(board, seat, discards) {
  const hand = board.cards[seat];
  if (discards.length > MAX_EXCHANGE || new Set(discards).size !== discards.length || !discards.every(card => hand.includes(card))) return null;
  let { stock, discards: pile } = board;
  // The stock run short: the discards so far, shuffled, go under it.
  if (stock.length < discards.length) {
    stock = [...stock, ...shuffle(pile)];
    pile = [];
  }
  const done = exchangeCards(hand, discards, stock, { max: MAX_EXCHANGE });
  if (!done) return null;
  const cards = board.cards.map((held, other) => other === seat ? done.hand : held);
  const drawn = board.drawn.map((count, other) => other === seat ? discards.length : count);
  const next = { ...board, cards, drawn, stock: done.stock, discards: [...pile, ...discards], last: [seat, actionCodes.indexOf("draw"), discards.length] };
  const live = liveSeats(board.bet);
  const following = nextSeat(board.bet, seat, other => live.includes(other) && drawn[other] === null);
  if (following !== null) return { ...next, drawTurn: following };
  const bet = nextRound(board.bet);
  const betting = { ...next, phase: "bet", drawTurn: null, bet, aggressor: null };
  return bet.toAct === null ? settleHand(betting) : betting;
}

// The cards a seat plays its best five from.
export const playingCards = (variant, own, community) => variant === HOLDEM ? [...own, ...community] : [...own];

// Which live hands are turned up at the showdown (see the rule choices above).
export function revealedSeats(bet, keys, potList, aggressor) {
  const live = liveSeats(bet);
  if (live.length < 2) return [];
  if (live.some(seat => bet.stacks[seat] === 0)) return live;
  const first = aggressor !== null && live.includes(aggressor) ? aggressor : nextSeat(bet, bet.dealer, seat => live.includes(seat));
  const order = seatList(bet.stacks.length).map(step => (first + step) % bet.stacks.length).filter(seat => live.includes(seat));
  const best = potList.map(() => -1);
  const shown = [];
  for (const seat of order) {
    const mine = potList.flatMap((pot, index) => pot.eligible.includes(seat) ? [index] : []);
    if (!mine.some(index => keys[seat] >= best[index])) continue;
    shown.push(seat);
    for (const index of mine) best[index] = Math.max(best[index], keys[seat]);
  }
  return shown.sort((a, b) => a - b);
}

// The hand's end: the pots to the best hands (or to the last player in), the hands to
// show, the players knocked out.
function settleHand(board) {
  const { bet } = board;
  const live = liveSeats(bet);
  const options = handOptions(board.lowestRank);
  const showing = live.length > 1;
  const keys = bet.stacks.map((_, seat) => showing && live.includes(seat)
    ? bestHand(playingCards(board.variant, board.cards[seat], board.community), options).key : null);
  const out = bet.folded.map((folded, seat) => folded || !bet.inHand[seat]);
  const potList = pots(bet.committed, out);
  const { stacks, won } = showdown(bet, showing ? keys.map(key => key ?? 0) : undefined);
  const potWinners = potList.map(pot => {
    const contenders = pot.eligible.filter(seat => live.includes(seat));
    if (!showing) return contenders;
    const top = Math.max(...contenders.map(seat => keys[seat]));
    return contenders.filter(seat => keys[seat] === top);
  });
  const shown = showing ? revealedSeats(bet, keys, potList, board.aggressor) : [];
  // Knocked out: who had chips as the hand began and has none now; the bigger starting
  // stack places higher.
  const places = [...board.places];
  const remaining = stacks.filter(stack => stack > 0).length;
  const busted = seatList(stacks.length).filter(seat => bet.inHand[seat] && stacks[seat] === 0)
    .sort((a, b) => (bet.stacks[b] + bet.committed[b]) - (bet.stacks[a] + bet.committed[a]) || a - b);
  busted.forEach((seat, index) => { places[seat] = remaining + 1 + index; });
  if (remaining === 1) places[stacks.findIndex(stack => stack > 0)] = 1;
  const zeros = stacks.map(() => 0);
  return {
    ...board, phase: "over", drawTurn: null, places,
    bet: { ...bet, stacks, committed: zeros, bets: [...zeros], toAct: null },
    result: {
      won, shown: stacks.map((_, seat) => shown.includes(seat) ? [...board.cards[seat]] : null),
      pots: potList.map((pot, index) => [pot.amount, potWinners[index]]),
    },
  };
}

// Whose move: the seat to bet, to draw, or the next dealer (null once the tournament is over).
export function turnOf(board) {
  if (board.phase === "bet") return board.bet.toAct;
  if (board.phase === "draw") return board.drawTurn;
  return tournamentOver(board) ? null : nextDealerSeat(board);
}

// A player's view travels as an array, to fit in one IRC message:
// [phase, hand, dealer, turn, stacks, committed, bets, flags (1 dealt in, 2 folded,
//  4 acted), currentBet, minRaise, round, own cards, cards held per seat, community cards
//  (hold'em) or cards changed per seat (draw, -1 before), result ([won, shown hands,
//  pots [amount, winners]] or null), last move, places, [stack, every, short deck],
//  lowestRank]. Cards as french-deck.js's encodeCards.
export function privateView(board, seat) {
  const { bet, result } = board;
  return [
    phases.indexOf(board.phase), board.hand, bet.dealer, turnOf(board),
    [...bet.stacks], [...bet.committed], [...bet.bets],
    bet.inHand.map((dealt, other) => (dealt ? 1 : 0) | (bet.folded[other] ? 2 : 0) | (bet.acted[other] ? 4 : 0)),
    bet.currentBet, bet.minRaise, bet.round,
    encodeCards(board.cards[seat] ?? []), board.cards.map(cards => cards.length),
    board.variant === HOLDEM ? encodeCards(board.community) : board.drawn.map(count => count ?? -1),
    result && [[...result.won], result.shown.map(cards => cards ? encodeCards(cards) : ""), result.pots.map(([amount, seats]) => [amount, [...seats]])],
    board.last && [...board.last], [...board.places],
    [board.rules.stack, board.rules.every, board.rules.deck === "short" ? 1 : 0], board.lowestRank,
  ];
}

// A view by name, with its cards decoded and the betting state rebuilt (for legalActions).
export function readView(view, variant) {
  const [phase, hand, dealer, turn, stacks, committed, bets, flags, currentBet, minRaise, round, own, counts,
    table, result, last, places, [stack, every, short], lowestRank] = view;
  const inHand = flags.map(flag => Boolean(flag & 1));
  const folded = flags.map(flag => Boolean(flag & 2));
  const bet = {
    stacks, committed, bets, folded, inHand, acted: flags.map(flag => Boolean(flag & 4)), dealer,
    toAct: phase === 0 ? turn : null, currentBet, minRaise, blinds: blindsFor(variant, hand, every), round,
    finished: inHand.filter((dealt, seat) => dealt && !folded[seat]).length === 1,
  };
  return {
    variant, phase: phases[phase], hand, dealer, turn, bet, cards: decodeCards(own), counts,
    community: variant === HOLDEM ? decodeCards(table) : [], drawn: variant === DRAW ? table : null,
    result: result && { won: result[0], shown: result[1].map(text => text ? decodeCards(text) : null), pots: result[2] },
    last, places, rules: { stack, every, deck: short ? "short" : "full" }, lowestRank,
  };
}
export const isView = board => Array.isArray(board);
// The view of either the host's whole board or a guest's view.
export const asView = (variant, board, seat = 0) => readView(isView(board) ? board : privateView(board, Math.max(seat, 0)), variant);

// --- Checks for what arrives over IRC ---
const chips = value => Number.isSafeInteger(value) && value >= 0;
const seatOf = (value, count) => Number.isInteger(value) && value >= 0 && value < count;
const chipList = (value, count) => Array.isArray(value) && value.length === count && value.every(chips);
const seatsList = (value, count) => Array.isArray(value) && value.length <= count && value.every(seat => seatOf(seat, count))
  && new Set(value).size === value.length;
const inDeck = (cards, lowestRank) => validCards(cards) && cards.every(card => rankOf(card) !== null
  && (rankOf(card) === 1 || rankOf(card) >= lowestRank));

export function validView(variant, view, seat, count) {
  if (!Array.isArray(view) || view.length !== 19 || ![2, 4].includes(count) || !seatOf(seat, count)) return false;
  const [phase, hand, dealer, turn, stacks, committed, bets, flags, currentBet, minRaise, round, own, counts,
    table, result, last, places, rules, lowestRank] = view;
  if (![0, 1, 2].includes(phase) || !Number.isSafeInteger(hand) || hand < 1 || !seatOf(dealer, count)
    || !(turn === null || seatOf(turn, count)) || !chipList(stacks, count) || !chipList(committed, count) || !chipList(bets, count)
    || !Array.isArray(flags) || flags.length !== count || !flags.every(flag => Number.isInteger(flag) && flag >= 0 && flag < 8)
    || !chips(currentBet) || !chips(minRaise) || !Number.isInteger(round) || round < 0 || round > (variant === HOLDEM ? 3 : 1)
    || typeof own !== "string" || !chipList(counts, count) || !chipList(places, count)
    || !Array.isArray(rules) || rules.length !== 3 || !stackChoices.includes(rules[0]) || !everyChoices.includes(rules[1])
    || ![0, 1].includes(rules[2]) || (variant === HOLDEM && rules[2] !== 0)) return false;
  const expectedLowest = rules[2] ? [9, 8, 7].includes(lowestRank) : lowestRank === 2;
  if (!expectedLowest) return false;
  // Chips are never made or lost: what is behind and in the pot is what everyone began with.
  const total = [...stacks, ...committed].reduce((sum, value) => sum + value, 0);
  if (total !== rules[0] * count || bets.some((value, index) => value > committed[index])) return false;
  const inHand = flags.map(flag => Boolean(flag & 1));
  const folded = flags.map(flag => Boolean(flag & 2));
  if (folded.some((value, index) => value && !inHand[index]) || inHand.filter(Boolean).length < 2) return false;
  if (!inHand[dealer] || (phase === 1 && variant !== DRAW)) return false;
  const size = cardsDealt(variant);
  if (!counts.every((held, index) => held === (inHand[index] ? size : 0))) return false;
  const cards = decodeCards(own);
  if (!cards || cards.length !== counts[seat] || !inDeck(cards, lowestRank)) return false;
  let community = [];
  if (variant === HOLDEM) {
    community = decodeCards(table);
    if (!community || ![0, 3, 4, 5].includes(community.length) || !inDeck(community, lowestRank)) return false;
    if (phase === 0 && community.length !== [0, 3, 4, 5][round]) return false;
  } else if (!Array.isArray(table) || table.length !== count
    || !table.every((value, index) => Number.isInteger(value) && value >= -1 && value <= MAX_EXCHANGE && (inHand[index] || value === -1))) return false;
  const live = inHand.flatMap((dealt, index) => dealt && !folded[index] ? [index] : []);
  // Whose move: who can bet, who has yet to draw, or the next dealer.
  if (phase === 0 && !(turn !== null && live.includes(turn) && stacks[turn] > 0)) return false;
  if (phase === 1 && !(turn !== null && live.includes(turn) && table[turn] === -1)) return false;
  const remaining = stacks.filter(value => value > 0).length;
  if (phase === 2 && (committed.some(Boolean) || (remaining > 1 ? !(turn !== null && stacks[turn] > 0) : turn !== null))) return false;
  if (phase !== 2 && (result !== null || live.length < 1)) return false;
  // Places: 0 while in the tournament, each other place once; only the winner is placed
  // while holding chips.
  const placed = places.filter(Boolean);
  if (new Set(placed).size !== placed.length || places.some((place, index) => place > count
    || (place > 1 && stacks[index] > 0) || (place === 0 && stacks[index] === 0 && (phase === 2 || !inHand[index])))) return false;
  if (!(last === null || (Array.isArray(last) && last.length === 3 && seatOf(last[0], count)
    && Number.isInteger(last[1]) && last[1] >= 0 && last[1] < actionCodes.length && chips(last[2])))) return false;
  if (phase === 2) {
    if (!Array.isArray(result) || result.length !== 3 || !chipList(result[0], count) || !Array.isArray(result[1])
      || result[1].length !== count || !Array.isArray(result[2])) return false;
    const shown = result[1].map(text => typeof text === "string" ? (text ? decodeCards(text) : []) : null);
    if (shown.some((list, index) => !list || (list.length && (list.length !== size || !live.includes(index))))) return false;
    if (result[1][seat] && result[1][seat] !== own) return false;
    const seen = [...cards, ...community, ...shown.flatMap((list, index) => index === seat ? [] : list)];
    if (!inDeck(seen, lowestRank)) return false;
    if (!result[2].every(pot => Array.isArray(pot) && pot.length === 2 && chips(pot[0]) && seatsList(pot[1], count)
      && pot[1].length > 0 && pot[1].every(winner => live.includes(winner)))) return false;
    const potSum = result[2].reduce((sum, [amount]) => sum + amount, 0);
    if (potSum !== result[0].reduce((sum, value) => sum + value, 0)) return false;
  } else if (!inDeck([...cards, ...community], lowestRank)) return false;
  return true;
}

// The host's whole board, as stored and restored: shape, the deck's cards each once, and
// every seat's view valid.
export function validBoard(variant, board, count) {
  if (!board || typeof board !== "object" || Array.isArray(board) || board.variant !== variant || ![2, 4].includes(count)) return false;
  const { bet, cards, stock, community, discards, drawn, lowestRank } = board;
  if (!bet || typeof bet !== "object" || !Array.isArray(cards) || cards.length !== count || !Array.isArray(stock)
    || !Array.isArray(community) || !Array.isArray(discards) || !Array.isArray(drawn) || drawn.length !== count
    || !phases.includes(board.phase) || !Array.isArray(bet.folded) || !Array.isArray(bet.inHand) || !Array.isArray(bet.acted)
    || !chipList(bet.stacks, count) || !chipList(bet.committed, count) || !chipList(bet.bets, count)
    || !Number.isInteger(lowestRank) || !(board.aggressor === null || seatOf(board.aggressor, count))
    || !(board.drawTurn === null || seatOf(board.drawTurn, count))
    || !board.rules || board.rules.deck !== (variant === DRAW && board.rules.deck === "short" ? "short" : "full")) return false;
  const all = [...cards.flat(), ...stock, ...community, ...discards];
  if (!inDeck(all, lowestRank) || all.length !== deckSize(lowestRank)) return false;
  if (board.phase === "over" && !board.result) return false;
  try {
    return seatList(count).every(seat => validView(variant, privateView(board, seat), seat, count));
  } catch {
    return false;
  }
}

// The full deck a hand is dealt from (for bots: the cards they have not seen).
export const fullDeck = lowestRank => decks(1, 0, { lowestRank });

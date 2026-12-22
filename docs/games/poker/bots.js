// Poker bots, from a seat's own view only (its cards, the community cards, the chips):
// the moves a bot may try, and two policies (js/table/bots.js).
// - easy: plays by the category of its hand, with a beginner's slips.
// - strong: estimates its equity by Monte Carlo against the players still in (random
//   hands, in draw shaped by how many cards each changed), then weighs it against the
//   price of a call; within a fixed time budget, far under the four seconds a move.
import { legalActions, potTotal } from "../french/betting.js";
import { bestHand, evaluateFive, FLUSH, FULL_HOUSE, HIGH_CARD, PAIR, STRAIGHT, THREE_OF_A_KIND, TWO_PAIR } from "../french/poker-hands.js";
import { rankOf, suitOf } from "../../js/cards/french-deck.js";
import { withSlips } from "../bot-kit.js";
import { DRAW, HOLDEM, MAX_EXCHANGE, asView, fullDeck, handOptions, playingCards } from "./engine.js";

const value = card => rankOf(card) === 1 ? 14 : rankOf(card);
const potFractions = [1 / 3, 1 / 2, 2 / 3, 1, 3 / 2, 2];

// Every subset of the hand of up to `most` cards, each in the hand's order.
function subsets(cards, most) {
  const sorted = [...cards].sort((a, b) => a - b);
  const result = [[]];
  for (const card of sorted) {
    for (const subset of [...result]) if (subset.length < most) result.push([...subset, card]);
  }
  return result.sort((a, b) => a.length - b.length);
}

// The moves a bot may try: the next deal, every exchange of up to four cards, or check or
// call, fold (only facing a bet), bets and raises at a few sizes, all-in.
export function botMoves(variant, board, seat) {
  const view = asView(variant, board, seat);
  if (view.turn !== seat) return [];
  if (view.phase === "over") return ["deal"];
  if (view.phase === "draw") return subsets(view.cards, MAX_EXCHANGE).map(cards => ({ type: "draw", cards }));
  const legal = legalActions(view.bet, seat);
  const moves = [];
  if (legal.check) moves.push({ type: "check" });
  else if (legal.call) moves.push({ type: "call" });
  if (legal.fold && !legal.check) moves.push({ type: "fold" });
  const kind = legal.bet ? "bet" : legal.raise ? "raise" : null;
  if (kind) {
    const range = legal[kind];
    const pot = potTotal(view.bet) + legal.call;
    const step = view.bet.blinds.small || view.bet.blinds.ante || 1;
    const amounts = new Set([range.min, ...potFractions.map(fraction => {
      const to = view.bet.currentBet + Math.round(fraction * pot / step) * step;
      return Math.min(range.max, Math.max(range.min, to));
    })]);
    for (const amount of [...amounts].sort((a, b) => a - b)) if (amount < range.max) moves.push({ type: kind, amount });
  }
  if (legal.allIn) moves.push({ type: "allIn" });
  return moves;
}

// --- Draw: which cards to change ---
// The classic choices: keep a made hand, the cards of a set or pairs, four to a flush or
// an open straight; else the best one or two high cards.
export function chooseDiscards(cards, lowestRank = 2) {
  if (cards.length !== 5) return [];
  const hand = evaluateFive(cards, handOptions(lowestRank));
  if ([STRAIGHT, FLUSH, FULL_HOUSE].includes(hand.category) || hand.category > FULL_HOUSE) return [];
  const counts = new Map();
  for (const card of cards) counts.set(value(card), (counts.get(value(card)) ?? 0) + 1);
  const grouped = cards.filter(card => counts.get(value(card)) >= 2);
  if (hand.category === TWO_PAIR) return cards.filter(card => counts.get(value(card)) === 1);
  if (hand.category === THREE_OF_A_KIND) return cards.filter(card => counts.get(value(card)) === 1);
  // Four to a flush.
  for (let suit = 0; suit < 4; suit++) {
    const same = cards.filter(card => suitOf(card) === suit);
    if (same.length === 4 && hand.category === HIGH_CARD) return cards.filter(card => suitOf(card) !== suit);
  }
  // Four to a straight, open at both ends (or with the ace low).
  if (hand.category === HIGH_CARD) {
    const values = [...new Set(cards.map(value))].sort((a, b) => a - b);
    for (const skip of cards) {
      const rest = cards.filter(card => card !== skip).map(value).sort((a, b) => a - b);
      const run = rest[0] === lowestRank && rest[3] === 14 ? [lowestRank - 1, ...rest.slice(0, 3)] : rest;
      if (new Set(run).size === 4 && run[3] - run[0] === 3 && values.length === 5) return [skip];
    }
  }
  if (hand.category === PAIR) return cards.filter(card => counts.get(value(card)) === 1);
  // Nothing: keep the highest card (the ace with its best companion), change four.
  const sorted = [...cards].sort((a, b) => value(b) - value(a));
  return sorted.slice(1);
}

// --- Hand strength ---
// A rough strength in [0, 1] from the category and the cards, for the easy bot.
function roughStrength(view, seat) {
  const own = view.cards;
  if (view.variant === HOLDEM && view.community.length === 0) {
    const [a, b] = own.map(value).sort((x, y) => y - x);
    let score = (a + b) / 28;
    if (a === b) score = .55 + a / 40;
    if (suitOf(own[0]) === suitOf(own[1])) score += .05;
    if (a - b === 1) score += .03;
    return Math.min(1, score);
  }
  const hand = bestHand(playingCards(view.variant, own, view.community), handOptions(view.lowestRank));
  const base = [.1, .35, .58, .7, .8, .85, .92, .97, .99][hand.category];
  return Math.min(1, base + hand.ranks[0] / 140);
}

// Equity in [0, 1] by Monte Carlo: the share of the pots this hand would win against
// random hands for the other players still in, the board completed at random.
export function equity(view, seat, { budgetMs = 300, most = 4000, random = Math.random } = {}) {
  const options = handOptions(view.lowestRank);
  const own = view.cards;
  const seen = new Set([...own, ...view.community]);
  const unseen = fullDeck(view.lowestRank).filter(card => !seen.has(card));
  const opponents = view.bet.inHand.flatMap((dealt, other) => dealt && !view.bet.folded[other] && other !== seat ? [other] : []);
  if (!opponents.length) return 1;
  const drawPhaseOver = view.variant === DRAW && (view.phase !== "draw" && view.bet.round > 0);
  const started = Date.now();
  let total = 0;
  let runs = 0;
  const deck = [...unseen];
  const draw = count => {
    // A partial Fisher–Yates: the next `count` cards at random off the top of what is left.
    const picked = [];
    for (let index = 0; index < count; index++) {
      const swap = index + Math.floor(random() * (deck.length - index));
      [deck[index], deck[swap]] = [deck[swap], deck[index]];
      picked.push(deck[index]);
    }
    deck.splice(0, count);
    return picked;
  };
  while (runs < most && (runs % 50 || Date.now() - started < budgetMs)) {
    deck.splice(0, deck.length, ...unseen);
    let mine;
    let theirs;
    if (view.variant === HOLDEM) {
      const holes = opponents.map(() => draw(2));
      const board = [...view.community, ...draw(5 - view.community.length)];
      mine = bestHand([...own, ...board], options).key;
      theirs = holes.map(hole => bestHand([...hole, ...board], options).key);
    } else {
      let hand = own;
      if (!drawPhaseOver && view.drawn?.[seat] === -1) {
        const discards = chooseDiscards(own, view.lowestRank);
        hand = [...own.filter(card => !discards.includes(card)), ...draw(discards.length)];
      }
      mine = evaluateFive(hand, options).key;
      theirs = opponents.map(other => {
        const changed = view.drawn?.[other] ?? -1;
        let five = draw(5);
        // Before their draw, they will improve as the bot would.
        if (changed === -1) {
          const discards = chooseDiscards(five, view.lowestRank);
          five = [...five.filter(card => !discards.includes(card)), ...draw(discards.length)];
        } else {
          // After it, a hand that changed few cards was kept for a reason: redraw a few
          // times for one at least that good.
          const least = [STRAIGHT, TWO_PAIR, THREE_OF_A_KIND, PAIR][changed] ?? HIGH_CARD;
          for (let tries = 0; tries < 6 && evaluateFive(five, options).category < least; tries++) {
            deck.push(...five);
            five = draw(5);
          }
        }
        return evaluateFive(five, options).key;
      });
    }
    const best = Math.max(mine, ...theirs);
    if (mine === best) total += 1 / (1 + theirs.filter(key => key === best).length);
    runs++;
  }
  return runs ? total / runs : 0;
}

// --- Policies ---
const find = (moves, type) => moves.find(move => move?.type === type);
// The bet or raise among the moves closest to this "to" amount.
function sized(moves, to) {
  const sizes = moves.filter(move => move.type === "bet" || move.type === "raise");
  if (!sizes.length) return null;
  return sizes.reduce((best, move) => Math.abs(move.amount - to) < Math.abs(best.amount - to) ? move : best);
}
const sameCards = (a, b) => a.length === b.length && [...a].sort((x, y) => x - y).every((card, index) => card === [...b].sort((x, y) => x - y)[index]);

// A decision from a strength in [0, 1] (an equity, or the rough strength).
function decide({ moves, view, seat, pick }, raw, { bluff, aggression, caution = 0 }) {
  if (moves.includes("deal")) return "deal";
  if (view.phase === "draw") {
    const discards = chooseDiscards(view.cards, view.lowestRank);
    return moves.find(move => sameCards(move.cards, discards)) ?? moves[0];
  }
  const legal = legalActions(view.bet, seat);
  const pot = potTotal(view.bet);
  const toCall = legal.call;
  const stack = view.bet.stacks[seat];
  const odds = toCall / (pot + toCall);
  // A big bet to call says the other hand is better than a random one.
  const strength = raw - caution * Math.min(1, toCall / Math.max(1, pot - toCall));
  const opponents = view.bet.inHand.filter((dealt, other) => dealt && !view.bet.folded[other] && other !== seat).length;
  // Strong hands bet about the pot, more the stronger; all-in when that is most of the stack.
  const value = fraction => {
    const to = view.bet.currentBet + Math.round(fraction * (pot + toCall));
    const allIn = find(moves, "allIn");
    if (allIn && to - view.bet.bets[seat] >= stack * .6) return allIn;
    return sized(moves, to) ?? allIn ?? find(moves, "call") ?? find(moves, "check");
  };
  const strongEnough = .5 + .12 * Math.max(0, opponents - 1);
  if (strength > strongEnough + .25 * (1 - aggression)) return value(strength > .85 ? 1 : .6);
  if (!toCall) {
    if (strength > strongEnough) return value(.5);
    if (opponents === 1 && pick(100) < bluff) return value(.5);
    return find(moves, "check");
  }
  if (strength >= odds + .04 || (toCall <= view.bet.blinds.big && strength > .3)) return find(moves, "call") ?? find(moves, "allIn");
  if (opponents === 1 && pick(100) < bluff / 2) return value(1);
  return find(moves, "fold") ?? find(moves, "call");
}

export const easyPolicy = withSlips(context => {
  const view = asViewOf(context);
  return decide({ ...context, view }, roughStrength(view, context.seat), { bluff: 3, aggression: .3 });
}, 10);

// Equity and pot odds; the time budget leaves the table's pause to show the move.
export const strongPolicy = context => {
  const view = asViewOf(context);
  if (context.moves.includes("deal") || view.phase === "draw") return decide({ ...context, view }, 0, { bluff: 0, aggression: 1 });
  return decide({ ...context, view }, equity(view, context.seat, { budgetMs: 300 }), { bluff: 8, aggression: .8, caution: .15 });
};

// The policy's context carries the game's view; the variant comes with the game.
const asViewOf = ({ view, game, seat }) => Array.isArray(view) ? asView(game.variant, view, seat) : view;

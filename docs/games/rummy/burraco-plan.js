// How a strong player plays its turn at Burraco. It weighs what it can see (its hand,
// both sides' melds, the discards) in points, tries each card or meld it could put down,
// and plays the one that gains most, until none gains; then it chooses the discard.
import { encodeCards, isJoker, rankOf, suitOf } from "../../js/cards/french-deck.js";
import { analyzeMeld, attachToMeld, cardValue, isWildCard, meldPoints, substituteWild } from "../french/melds.js";

// In points. Tuned by self-play.
export const weights = {
  // A meld on its way to a burraco, for each card past the third; a wild card in it.
  growth: 14, dirty: 0.5,
  // What each card left in the hand costs, before the pozzetto, after it, and once the
  // side may close; what taking the pozzetto and closing are worth.
  before: 3, after: 2, closing: 12, pozzetto: 100, close: 100,
  // A wild card kept for later; two cards of the hand that go together.
  wild: 60, link: 4,
  // The discard: a card that goes with others, its points, one the others can use.
  keep: 4, points: 0.5, gift: 40,
  // How much better the whole pile must be than a card from the stock.
  pile: 4,
};

const without = (cards, used) => cards.filter(card => !used.includes(card));
const cleanMeld = meld => !meld.wild.some(Boolean);

function meldWorth(meld, scheme, w) {
  const size = meld.cards.length, clean = cleanMeld(meld);
  const share = clean ? 1 : w.dirty;
  return meldPoints(meld, scheme) + (size >= 7 ? (clean ? 200 : 100) + 2 : w.growth * share * (size - 3) ** 1.5);
}

// Whether two cards of a hand may end in one meld: a rank, or a suit two apart at most.
const linked = (a, b) => rankOf(a) === rankOf(b) || (suitOf(a) === suitOf(b) && a % 54 !== b % 54
  && [Math.abs(rankOf(a) - rankOf(b)), 13 - Math.abs(rankOf(a) - rankOf(b))].some((gap, high) => gap <= 2 && (!high || rankOf(a) === 1 || rankOf(b) === 1)));

function handWorth(hand, state, rules, w) {
  if (!hand.length) return state.pozzetto ? w.close : w.pozzetto;
  const each = !state.pozzetto ? w.before : state.mayClose ? w.closing : w.after;
  let worth = -each * hand.length;
  const natural = [];
  for (const card of hand) {
    worth -= cardValue(card, rules.scheme);
    if (isWildCard(card, rules.meld)) worth += w.wild; else natural.push(card);
  }
  for (let i = 1; i < natural.length; i++) for (let j = 0; j < i; j++) if (linked(natural[i], natural[j])) worth += w.link;
  return worth;
}

// The melds a hand can start: natural runs and sets as long as they go, and the same
// with one wild card filling a gap or an end.
function starts(hand, rules) {
  const wilds = hand.filter(card => isWildCard(card, rules.meld)).sort((a, b) => cardValue(a, rules.scheme) - cardValue(b, rules.scheme));
  const found = [];
  const add = (cards, wild) => {
    if (cards.length + Number(Boolean(wild)) < 3) return;
    const meld = analyzeMeld(wild === undefined ? cards : [...cards, wild], rules.meld);
    if (meld) found.push(meld);
  };
  for (let rank = 1; rank <= 13; rank++) {
    if (rank === 2) continue; // no set of twos
    const cards = hand.filter(card => rankOf(card) === rank);
    if (cards.length >= 2) { add(cards); if (cards.length < 7) add(cards, wilds[0]); }
  }
  for (let suit = 0; suit < 4; suit++) {
    const at = position => hand.find(card => !isJoker(card) && suitOf(card) === suit && rankOf(card) === (position - 1) % 13 + 1);
    for (let start = 1; start <= 13; start++) {
      if (at(start) === undefined || (start > 1 && at(start - 1) !== undefined)) continue;
      const run = [];
      let position = start;
      for (; position <= 14 && at(position) !== undefined && !run.includes(at(position)); position++) run.push(at(position));
      add(run);
      const spare = wilds.find(card => !run.includes(card));
      if (spare === undefined) continue;
      if (run.length < 7) add(run, spare);
      const longer = [...run];
      for (let next = position + 1; next <= 14 && at(next) !== undefined && !longer.includes(at(next)); next++) longer.push(at(next));
      if (longer.length > run.length) add(longer, wilds.find(card => !longer.includes(card)));
    }
  }
  return found;
}

// Each thing the hand can put down, as { move, used, index (of the meld it grows), meld }.
function options(state, rules) {
  const { hand, melds, side } = state;
  const list = starts(hand, rules).map(meld => ({ move: ["m", encodeCards(meld.cards)], used: meld.cards, index: -1, meld }));
  const wilds = hand.filter(card => isWildCard(card, rules.meld));
  for (const [index, meld] of melds.entries()) {
    if (meld.owner !== side) continue;
    const grow = cards => {
      const grown = attachToMeld(meld, cards, rules.meld);
      if (grown) list.push({ move: ["a", index, encodeCards(cards)], used: cards, index, meld: grown });
      return Boolean(grown);
    };
    for (const card of hand) {
      if (grow([card])) continue;
      const swapped = meld.type === "run" && substituteWild(meld, card, rules.meld);
      const moved = swapped && attachToMeld(swapped.meld, [swapped.freed], rules.meld);
      if (moved) list.push({ move: ["a", index, encodeCards([card])], used: [card], index, meld: moved });
      // One step too far, with a wild card between.
      else if (wilds.length && cleanMeld(meld) && meld.type === "run" && suitOf(card) === meld.suit) grow([wilds.find(other => other !== card) ?? wilds[0], card].filter((other, i, all) => all.indexOf(other) === i));
    }
  }
  return list;
}

const mayClose = (state, melds) => state.pozzetto && melds.some(meld => meld.owner === state.side && meld.cards.length >= 7);

// The best thing to put down now, with what it gains, or null when nothing gains.
function bestStep(state, rules, w) {
  const now = handWorth(state.hand, { ...state, mayClose: mayClose(state, state.melds) }, rules, w);
  let best = null;
  for (const option of options(state, rules)) {
    const hand = without(state.hand, option.used);
    const melds = option.index < 0 ? [...state.melds, { ...option.meld, owner: state.side }]
      : state.melds.with(option.index, { ...option.meld, owner: state.side });
    const closes = mayClose(state, melds);
    // With the pozzetto taken a card must stay, and a last one only to close with.
    if (state.pozzetto && (!hand.length || (hand.length === 1 && !closes))) continue;
    // The card just taken cannot be discarded: alone in the hand, it must go on a meld.
    if (hand.length === 1 && hand[0] === state.taken
      && (state.pozzetto || !melds.some(meld => meld.owner === state.side && attachToMeld(meld, hand, rules.meld)))) continue;
    let gain = meldWorth(option.meld, rules.scheme, w) - (option.index < 0 ? 0 : meldWorth(state.melds[option.index], rules.scheme, w))
      + handWorth(hand, { ...state, mayClose: closes }, rules, w) - now;
    if (hand.length === 1 && closes && hand[0] !== state.taken) gain += w.close; // it discards the last card
    if (gain > (best?.gain ?? 0)) best = { ...option, gain, hand, melds };
  }
  return best;
}

// What a hand comes to once everything that gains is down.
function playedOut(state, rules, w) {
  let current = state, total = 0;
  for (let step = bestStep(current, rules, w); step; step = bestStep(current, rules, w)) {
    total += step.gain;
    current = { ...current, hand: step.hand, melds: step.melds };
    if (!current.hand.length) break;
  }
  return total + handWorth(state.hand, { ...state, mayClose: mayClose(state, state.melds) }, rules, w);
}

function chooseDiscard({ hand, melds, side, taken }, rules, w) {
  let best = null;
  for (const card of hand) {
    if (card === taken && hand.length > 1) continue;
    let score = w.points * cardValue(card, rules.scheme);
    if (isWildCard(card, rules.meld)) score -= 1000 + cardValue(card, rules.scheme);
    else {
      score -= w.keep * hand.filter(other => other !== card && !isWildCard(other, rules.meld) && linked(card, other)).length;
      for (const meld of melds) {
        if (meld.owner === side || !attachToMeld(meld, [card], rules.meld)) continue;
        score -= w.gift * (meld.cards.length === 6 ? 2 : 1);
        break;
      }
    }
    if (!best || score > best.score) best = { card, score };
  }
  return best && ["d", encodeCards([best.card])];
}

// The next move. state: { hand, melds, side, pozzetto (the side has taken it), taken,
// pile (the discards), phase }.
export function burracoMove(state, rules, w = weights) {
  if (state.phase === "draw") {
    if (!state.pile.length) return "stock";
    const withPile = playedOut({ ...state, hand: [...state.hand, ...state.pile], taken: state.pile.at(-1) }, rules, w);
    return withPile > playedOut({ ...state, taken: null }, rules, w) + w.pile ? "pile" : "stock";
  }
  return bestStep(state, rules, w)?.move ?? chooseDiscard(state, rules, w);
}

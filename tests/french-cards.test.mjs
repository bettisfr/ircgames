import assert from "node:assert/strict";
import test from "node:test";
import * as deck from "../docs/js/cards/french-deck.js";
import { randomBelow, shuffle } from "../docs/js/cards/shuffle.js";
import { analyzeMeld, attachToMeld, decodeMeld, encodeMeld, handPoints, meldPoints, meldReadings, substituteWild, validMeld, valueSchemes } from "../docs/games/french/melds.js";
import { attachCards, discardCard, drawFromStock, layMelds, startRummy, substituteJoker, takeDiscard } from "../docs/games/french/rummy.js";
import { bestHand, evaluateFive, exchangeCards, FLUSH, FULL_HOUSE, STRAIGHT, STRAIGHT_FLUSH, TWO_PAIR, winners } from "../docs/games/french/poker-hands.js";
import { act, bettingClosed, chipBreakdown, clampBet, distribute, legalActions, nextDealer, nextRound, pots, showdown, startBetting } from "../docs/games/french/betting.js";

const { frenchCard: card, joker, HEARTS: H, DIAMONDS: D, CLUBS: C, SPADES: S } = deck;
const names = cards => cards.map(deck.shortName);

test("French ids: suits, ranks, jokers and the copies of two decks", () => {
  const two = deck.decks(2, 4);
  assert.equal(two.length, 108);
  assert.equal(new Set(two).size, 108);
  assert.equal(two.filter(deck.isJoker).length, 4);
  assert.equal(deck.decks(1).length, 52);
  assert.equal(deck.decks(1, 2).length, 54);
  assert.equal(deck.decks(1, 0, { lowestRank: 7 }).length, 32);
  assert.throws(() => deck.decks(1, 3));
  const queen = card(S, 12, 1);
  assert.deepEqual([deck.suitOf(queen), deck.rankOf(queen), deck.copyOf(queen)], [S, 12, 1]);
  assert.ok(deck.sameFace(queen, card(S, 12)) && queen !== card(S, 12));
  assert.equal(deck.rankOf(joker(false, 1)), null);
  assert.ok(deck.isRed(joker(true)) && !deck.isRed(joker(false)) && deck.isRed(card(D, 3)) && !deck.isRed(card(C, 3)));
  assert.deepEqual(names([card(H, 1), card(D, 10), card(C, 11), joker(true), joker(false)]), ["A♥", "10♦", "J♣", "JK", "jk"]);
});

test("French cards encode compactly for IRC and decode back", () => {
  const all = deck.decks(4, 8);
  assert.deepEqual(deck.decodeCards(deck.encodeCards(all)), all);
  assert.equal(deck.encodeCards([card(H, 1), card(S, 13), card(H, 1, 1), joker(false)]), "Az.A1");
  for (const bad of ["?", ".", "..A", "A.", 5]) assert.equal(deck.decodeCards(bad), null);
  assert.ok(deck.validCards([0, 54], 2) && !deck.validCards([0, 54], 1) && !deck.validCards([3, 3], 2));
  // A 13-card hand from two decks: at most 26 characters.
  assert.ok(deck.encodeCards(all.filter(id => id >= 54).slice(0, 13)).length <= 26);
});

test("the shuffle keeps every card and every value below n is reachable", () => {
  const cards = deck.decks(2, 4);
  const mixed = shuffle(cards);
  const byId = list => [...list].sort((a, b) => a - b);
  assert.deepEqual(byId(mixed), byId(cards));
  assert.notDeepEqual(mixed, cards);
  const seen = new Set(Array.from({ length: 400 }, () => randomBelow(5)));
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4]);
});

test("hands sort by suit or by rank, jokers last", () => {
  const hand = [joker(true), card(S, 2), card(H, 13), card(H, 1), card(D, 2)];
  assert.deepEqual(names(deck.sortCards(hand, "suit")), ["K♥", "A♥", "2♦", "2♠", "JK"]);
  assert.deepEqual(names(deck.sortCards(hand, "rank")), ["2♦", "2♠", "K♥", "A♥", "JK"]);
  assert.deepEqual(names(deck.sortCards(hand, "suit", { aceHigh: false })), ["A♥", "K♥", "2♦", "2♠", "JK"]);
});

test("runs: one suit, consecutive, the ace low or high, a joker in a gap or at an end", () => {
  const gap = analyzeMeld([card(H, 5), joker(), card(H, 7)]);
  assert.equal(gap.type, "run");
  assert.deepEqual(gap.represents[1], { suit: H, rank: 6 });
  assert.deepEqual(analyzeMeld([card(H, 5), card(H, 6), joker()]).represents[2], { suit: H, rank: 7 });
  assert.equal(analyzeMeld([card(H, 12), card(H, 13), card(H, 1)]).start, 12);
  assert.equal(analyzeMeld([card(H, 1), card(H, 2), card(H, 3)]).start, 1);
  assert.equal(analyzeMeld([card(H, 13), card(H, 1), card(H, 2)]), null);
  assert.equal(analyzeMeld([card(H, 13), card(H, 1), card(H, 2)], { wrap: true }).start, 13);
  assert.equal(analyzeMeld([card(H, 12), card(H, 13), card(H, 1)], { aceHigh: false }), null);
  assert.equal(analyzeMeld([card(H, 5), card(D, 6), card(H, 7)]), null);
  // One wild card at most by default; more when the variant allows.
  assert.equal(analyzeMeld([card(H, 5), joker(), joker(false), card(H, 8)]), null);
  assert.equal(analyzeMeld([card(H, 5), joker(), joker(false), card(H, 8)], { maxWild: 2 }).cards.length, 4);
  // In the order given: the joker is the four.
  assert.deepEqual(analyzeMeld([joker(), card(H, 5), card(H, 6)], { ordered: true }).represents[0], { suit: H, rank: 4 });
  assert.equal(analyzeMeld([card(H, 6), card(H, 5), card(H, 7)], { ordered: true }), null);
});

test("sets: one rank, different suits (Scala 40) or any suits (Burraco)", () => {
  const set = analyzeMeld([card(H, 9), card(S, 9), joker()]);
  assert.equal(set.type, "set");
  assert.deepEqual(set.represents[2], { suit: D, rank: 9 });
  assert.equal(analyzeMeld([card(H, 9), card(H, 9, 1), card(S, 9)]), null);
  const burraco = { setDistinctSuits: false, maxSetSize: 9, pinella: true };
  assert.equal(analyzeMeld([card(H, 9), card(H, 9, 1), card(S, 9)], burraco).type, "set");
  assert.equal(analyzeMeld([card(H, 9), card(S, 9), card(C, 9), card(D, 9), joker()]), null);
  assert.equal(analyzeMeld([card(H, 9), card(S, 9)]), null);
});

test("pinella: a two is wild, or natural in its own place in a run of its suit", () => {
  const options = { pinella: true };
  const natural = analyzeMeld([card(H, 2), card(H, 3), card(H, 4)], options);
  assert.deepEqual(natural.wild, [false, false, false]);
  const wild = analyzeMeld([card(H, 5), card(C, 2), card(H, 7)], options);
  assert.deepEqual(wild.wild, [false, true, false]);
  assert.equal(analyzeMeld([card(H, 5), card(C, 2), card(H, 7)]), null);
  assert.equal(analyzeMeld([card(H, 5), card(C, 2), joker()], options), null);
  // Readings: a joker with two nines reads only as a set.
  assert.deepEqual(meldReadings([card(H, 9), card(S, 9), joker()]).map(meld => meld.type), ["set"]);
});

test("attaching keeps a run's wild cards in place; a joker is taken back by its card", () => {
  const run = analyzeMeld([card(H, 5), joker(), card(H, 7)]);
  const grown = attachToMeld(run, [card(H, 8), card(H, 4)]);
  assert.deepEqual(names(grown.cards), ["4♥", "5♥", "JK", "7♥", "8♥"]);
  assert.equal(attachToMeld(run, [card(H, 6)]), null);
  assert.equal(attachToMeld(run, [card(H, 8)], {}, { at: "low" }), null);
  assert.equal(attachToMeld(analyzeMeld([card(H, 12), card(H, 13), card(H, 1)]), [card(H, 2)]), null);
  const { meld, freed } = substituteWild(run, card(H, 6));
  assert.equal(freed, joker());
  assert.deepEqual(meld.wild, [false, false, false]);
  assert.equal(substituteWild(run, card(D, 6)), null);
  const set = analyzeMeld([card(H, 9), card(S, 9), joker()]);
  assert.equal(attachToMeld(set, [card(C, 9)]).cards.length, 4);
  assert.equal(substituteWild(set, card(H, 9, 1)), null);
  assert.equal(substituteWild(set, card(C, 9)).freed, joker());
});

test("meld points: Scala 40 counts a joker as its card and a low ace as one", () => {
  const scheme = valueSchemes.scala40;
  assert.equal(meldPoints(analyzeMeld([card(H, 1), card(H, 2), card(H, 3)]), scheme), 6);
  assert.equal(meldPoints(analyzeMeld([card(H, 12), card(H, 13), card(H, 1)]), scheme), 31);
  assert.equal(meldPoints(analyzeMeld([card(H, 10), joker(), card(H, 12)]), scheme), 30);
  assert.equal(meldPoints(analyzeMeld([card(H, 1), card(S, 1), joker()]), scheme), 33);
  assert.equal(handPoints([joker(), card(H, 1), card(S, 13), card(D, 4)], scheme), 25 + 11 + 10 + 4);
  assert.equal(handPoints([joker(), card(H, 2), card(H, 1), card(S, 8), card(S, 3)], valueSchemes.burraco), 30 + 20 + 15 + 10 + 5);
});

test("melds travel short and are checked again on arrival", () => {
  const run = analyzeMeld([card(H, 5), joker(), card(H, 7)]);
  const set = analyzeMeld([card(H, 9), card(S, 9), joker()]);
  for (const meld of [run, set]) {
    assert.deepEqual(decodeMeld(JSON.parse(JSON.stringify(encodeMeld(meld)))), meld);
    assert.ok(validMeld(meld));
  }
  assert.equal(decodeMeld(["r", H, 6, deck.encodeCards(run.cards)]), null);
  assert.ok(!validMeld({ ...run, wild: [true, false, false] }));
});

test("a rummy turn: draw, open with 40, attach, go out with the last discard", () => {
  const order = [
    card(H, 10), card(C, 2), card(H, 11), card(C, 3), card(H, 12), card(C, 4), card(S, 13), card(C, 5), card(D, 13), card(C, 7), joker(), card(C, 8),
    card(C, 9), card(D, 9), card(D, 4), card(H, 13), card(H, 1), card(S, 3),
  ];
  let state = startRummy({ seats: 2, handSize: 7, dealer: 1, cards: order });
  assert.equal(state.turn, 0);
  assert.equal(state.hands[0].length, 7);
  assert.deepEqual(state.discard, [card(D, 4)]);
  assert.equal(layMelds(state, 0, [[card(H, 10), card(H, 11), card(H, 12)]]), null, "draw first");
  assert.equal(takeDiscard(state, 1), null, "not its turn");
  state = drawFromStock(state, 0);
  assert.equal(state.hands[0].at(-1), card(H, 13));
  // 33 points are not enough to open; with the kings' set they are.
  assert.equal(layMelds(state, 0, [[card(H, 10), card(H, 11), card(H, 12)]]), null);
  state = layMelds(state, 0, [[card(H, 10), card(H, 11), card(H, 12)], [card(S, 13), card(D, 13), joker()]]);
  assert.ok(state.opened[0]);
  assert.equal(state.melds.length, 2);
  state = attachCards(state, 0, 0, [card(H, 13)]);
  assert.deepEqual(names(state.melds[0].cards), ["10♥", "J♥", "Q♥", "K♥"]);
  assert.deepEqual(state.hands[0], [card(C, 9)]);
  // The last card cannot be melded: it goes on the discard pile.
  assert.equal(layMelds(state, 0, [[card(C, 9)]]), null);
  assert.equal(attachCards(state, 0, 1, [card(C, 9)]), null);
  assert.equal(discardCard(state, 0, card(C, 2)), null, "not in the hand");
  state = discardCard(state, 0, card(C, 9));
  assert.ok(state.over);
  assert.equal(state.winner, 0);
  assert.equal(state.turn, null);
  assert.equal(state.penalties[0], 0);
  assert.equal(state.penalties[1], 2 + 3 + 4 + 5 + 7 + 8 + 9);
});

test("rummy rules: the discard taken must be melded, never straight back; Burraco takes the pile", () => {
  const order = [card(H, 5), card(S, 9), card(H, 6), card(S, 10), card(C, 1), card(S, 11)];
  let state = startRummy({ seats: 2, handSize: 3, dealer: 1, cards: [...order, card(H, 7), card(H, 8)] });
  const rules = { openingPoints: 0 };
  // The discard is the seven of hearts.
  state = takeDiscard(state, 0, rules);
  assert.equal(state.taken, card(H, 7));
  assert.equal(discardCard(state, 0, card(H, 7), rules), null);
  assert.equal(discardCard(state, 0, card(C, 1), rules), null, "the seven must be melded first");
  assert.equal(layMelds(state, 0, [[card(H, 5), card(H, 6), card(H, 7), card(C, 1)]], rules), null);
  const melded = layMelds(state, 0, [[card(H, 5), card(H, 6), card(H, 7)]], rules);
  assert.ok(melded);
  assert.ok(discardCard(melded, 0, card(C, 1), rules));
  // Without the rule, any card but the taken one.
  const free = { ...rules, discardMustBeUsed: false };
  assert.ok(discardCard(state, 0, card(C, 1), free));
  assert.equal(discardCard(state, 0, card(H, 7), free), null);
  // Burraco takes the whole pile.
  const all = takeDiscard({ ...startRummy({ seats: 2, handSize: 3, dealer: 1, cards: [...order, card(H, 7), card(H, 8)] }), discard: [card(H, 2), card(H, 3)] }, 0, { takeDiscard: "all" });
  assert.deepEqual(all.hands[0].slice(-2), [card(H, 2), card(H, 3)]);
  assert.deepEqual(all.discard, []);
});

test("rummy: attaching needs an opening, a joker is taken back, an empty stock takes the pile", () => {
  const order = [card(H, 4), card(S, 2), card(H, 6), card(S, 3), card(C, 9), card(S, 4), card(D, 9), card(D, 6)];
  let state = startRummy({ seats: 2, handSize: 3, dealer: 1, cards: [...order, card(H, 8), card(H, 9)] });
  state = { ...state, melds: [{ ...analyzeMeld([card(H, 5), joker(), card(H, 7)]), owner: 1 }] };
  state = drawFromStock(state, 0);
  assert.equal(attachCards(state, 0, 0, [card(H, 4)]), null, "not opened");
  assert.equal(substituteJoker(state, 0, 0, card(H, 6)), null, "not opened");
  const opened = { ...state, opened: [true, false] };
  const attached = attachCards(opened, 0, 0, [card(H, 4)]);
  assert.deepEqual(names(attached.melds[0].cards), ["4♥", "5♥", "JK", "7♥"]);
  assert.equal(attachCards(opened, 0, 0, [card(H, 4)], { attachToOthers: false }), null);
  const swapped = substituteJoker(opened, 0, 0, card(H, 6));
  assert.ok(swapped.hands[0].includes(joker()));
  assert.equal(swapped.melds[0].owner, 1);
  // An empty stock: the pile but its top card is shuffled into a new stock.
  const empty = { ...opened, phase: "draw", stock: [], discard: [card(C, 4), card(C, 5), card(C, 6)] };
  const drawn = drawFromStock(empty, 0);
  assert.deepEqual(drawn.discard, [card(C, 6)]);
  assert.equal(drawn.stock.length, 1);
  assert.equal(drawFromStock(empty, 0, { reshuffleDiscard: false }), null);
});

test("poker hands rank in the standard order and break ties by kickers", () => {
  const hand = (...cards) => evaluateFive(cards);
  const royal = hand(card(S, 10), card(S, 11), card(S, 12), card(S, 13), card(S, 1));
  const wheel = hand(card(S, 1), card(H, 2), card(D, 3), card(C, 4), card(S, 5));
  const six = hand(card(S, 2), card(H, 3), card(D, 4), card(C, 5), card(S, 6));
  const full = hand(card(S, 3), card(H, 3), card(D, 3), card(C, 2), card(S, 2));
  const flush = hand(card(H, 2), card(H, 7), card(H, 9), card(H, 11), card(H, 4));
  assert.equal(royal.category, STRAIGHT_FLUSH);
  assert.equal(wheel.category, STRAIGHT);
  assert.ok(six.key > wheel.key);
  assert.ok(full.key > flush.key);
  assert.equal(full.category, FULL_HOUSE);
  assert.equal(flush.category, FLUSH);
  const twoPairA = hand(card(S, 9), card(H, 9), card(D, 4), card(C, 4), card(S, 13));
  const twoPairB = hand(card(C, 9), card(D, 9), card(H, 4), card(S, 4), card(H, 12));
  assert.equal(twoPairA.category, TWO_PAIR);
  assert.ok(twoPairA.key > twoPairB.key);
  // Italian poker with a deck from the seven: A-7-8-9-10 is a straight, a flush beats a full house.
  const italian = { lowestRank: 7, flushBeatsFull: true };
  assert.equal(evaluateFive([card(S, 1), card(H, 7), card(D, 8), card(C, 9), card(S, 10)], italian).category, STRAIGHT);
  assert.ok(evaluateFive([card(H, 7), card(H, 8), card(H, 10), card(H, 12), card(H, 13)], italian).key
    > evaluateFive([card(S, 7), card(H, 7), card(D, 7), card(C, 8), card(S, 8)], italian).key);
});

test("the best five of seven, split pots on equal hands, and the draw", () => {
  const board = [card(H, 10), card(H, 11), card(H, 12), card(C, 2), card(D, 7)];
  const best = bestHand([card(H, 13), card(H, 1), ...board]);
  assert.equal(best.category, STRAIGHT_FLUSH);
  assert.equal(best.cards.length, 5);
  const playsTheBoard = [card(S, 10), card(D, 11), card(C, 12), card(S, 13), card(D, 1)];
  assert.deepEqual(winners([[card(H, 2), card(C, 3), ...playsTheBoard], [card(S, 2), card(D, 3), ...playsTheBoard], null]), [0, 1]);
  const exchange = exchangeCards([1, 2, 3, 4, 5], [2, 4], [10, 11, 12], { max: 3 });
  assert.deepEqual(exchange, { hand: [1, 3, 5, 10, 11], stock: [12], discarded: [2, 4] });
  assert.equal(exchangeCards([1, 2, 3, 4, 5], [1, 2, 3, 4], [10, 11, 12, 13], { max: 3 }), null);
  assert.equal(exchangeCards([1, 2, 3, 4, 5], [9], [10]), null);
});

test("betting: blinds after the dealer, the big blind's option, minimum raises", () => {
  let state = startBetting([100, 100, 100], 0, { small: 1, big: 2 });
  assert.deepEqual(state.bets, [0, 1, 2]);
  assert.equal(state.toAct, 0);
  assert.deepEqual(legalActions(state).raise, { min: 4, max: 100 });
  assert.equal(act(state, 0, { type: "raise", amount: 3 }), null);
  assert.equal(act(state, 1, { type: "call" }), null, "not its turn");
  state = act(state, 0, { type: "raise", amount: 6 });
  assert.equal(state.minRaise, 4);
  state = act(state, 1, { type: "call" });
  state = act(state, 2, { type: "raise", amount: 14 });
  assert.deepEqual(legalActions(state, 0).raise, { min: 22, max: 100 });
  state = act(state, 0, { type: "call" });
  state = act(state, 1, { type: "fold" });
  assert.equal(state.toAct, null);
  state = nextRound(state);
  assert.equal(state.toAct, 2);
  assert.equal(state.currentBet, 0);
  assert.ok(legalActions(state).check);
  assert.deepEqual(legalActions(state).bet, { min: 2, max: 86 });
  // Everyone calls preflop: the big blind may still raise.
  let limp = startBetting([100, 100, 100], 0, { small: 1, big: 2 });
  limp = act(act(limp, 0, { type: "call" }), 1, { type: "call" });
  assert.equal(limp.toAct, 2);
  assert.ok(legalActions(limp).check && legalActions(limp).raise);
  assert.equal(act(limp, 2, { type: "check" }).toAct, null);
});

test("heads-up: the dealer posts the small blind and acts first; folds end the hand", () => {
  const state = startBetting([50, 50], 1, { small: 1, big: 2 });
  assert.deepEqual(state.bets, [2, 1]);
  assert.equal(state.toAct, 1);
  const folded = act(state, 1, { type: "fold" });
  assert.ok(folded.finished && bettingClosed(folded));
  assert.deepEqual(showdown(folded).stacks, [51, 49]);
  assert.equal(nextDealer([0, 10, 0, 5], 1), 3);
  assert.equal(startBetting([0, 10], 0, { small: 1, big: 2 }), null);
});

test("a short all-in does not reopen the raise for who already acted", () => {
  let state = startBetting([100, 100, 25], 0, { small: 1, big: 2 });
  state = act(state, 0, { type: "raise", amount: 20 });
  state = act(state, 1, { type: "call" });
  // Seat 2 has 25 in all: all-in for 25, 5 more than 20, less than a full raise of 18.
  state = act(state, 2, { type: "allIn" });
  assert.equal(state.currentBet, 25);
  const options = legalActions(state, 0);
  assert.equal(options.call, 5);
  assert.equal(options.raise, null);
  state = act(state, 0, { type: "call" });
  state = act(state, 1, { type: "call" });
  assert.equal(state.toAct, null);
  assert.ok(!bettingClosed(state));
});

test("side pots, uncalled bets back, split pots with the odd chip after the dealer", () => {
  assert.deepEqual(pots([50, 100, 100, 20], [false, false, false, true]),
    [{ amount: 170, eligible: [0, 1, 2] }, { amount: 100, eligible: [1, 2] }]);
  let state = startBetting([30, 100, 100], 0, { small: 5, big: 10 });
  state = act(state, 0, { type: "allIn" });
  state = act(state, 1, { type: "raise", amount: 80 });
  state = act(state, 2, { type: "fold" });
  // Seat 1's 50 beyond seat 0's 30 was called by no one: it goes back.
  assert.deepEqual(state.committed, [30, 30, 10]);
  assert.deepEqual(state.stacks, [0, 70, 90]);
  assert.ok(bettingClosed(state));
  assert.deepEqual(showdown(state, [5, 5, 9]).stacks, [35, 105, 90]);
  assert.deepEqual(showdown(state, [7, 5, 9]).stacks, [70, 70, 90]);
  // Three chips shared by two: the odd one to the first winner after the dealer.
  assert.deepEqual(distribute([{ amount: 3, eligible: [0, 1, 2] }], [4, null, 4], 0), [1, 0, 2]);
  assert.deepEqual(chipBreakdown(631), [{ value: 500, count: 1 }, { value: 100, count: 1 }, { value: 25, count: 1 }, { value: 5, count: 1 }, { value: 1, count: 1 }]);
  assert.equal(clampBet(37, { min: 10, max: 30 }, 5), 30);
  assert.equal(clampBet(12, { min: 10, max: 30 }, 5), 10);
});

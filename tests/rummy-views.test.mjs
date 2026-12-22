import assert from "node:assert/strict";
import test from "node:test";
import { copyOf, encodeCards } from "../docs/js/cards/french-deck.js";
import { analyzeMeld } from "../docs/games/french/melds.js";
import { applyMove, KINDS, mayTakeDiscard, meldOptions, newMatch } from "../docs/games/rummy/rules.js";
import { privateView, readView, validView } from "../docs/games/rummy/views.js";

test("a view shows the backs in sight, by deck, and no more", () => {
  const colors = new Set();
  for (const kind of KINDS) for (const seats of [2, 4]) for (let round = 0; round < 12; round++) {
    const board = newMatch(kind, seats, 0);
    const raw = privateView(board, 1);
    assert.ok(validView(kind, raw, 1, seats));
    const view = readView(kind, raw);
    assert.equal(view.stockRed, copyOf(board.stock[0]) === 1);
    colors.add(view.stockRed);
    if (kind === "burraco") assert.deepEqual(view.pozzetti.red, board.pozzetti.map(cards => copyOf(cards[0]) === 1));
    // The back shown is that of the card drawn next.
    const drawn = applyMove(board, 0, "stock").hands[0].at(-1);
    assert.equal(copyOf(drawn) === 1, view.stockRed);
    for (const backs of [-1, 1.5, "1", kind === "burraco" ? 8 : 2]) assert.ok(!validView(kind, [...raw.slice(0, -1), backs], 1, seats));
    assert.ok(!validView(kind, raw.slice(0, -1), 1, seats));
  }
  assert.equal(colors.size, 2);
});

test("an empty stock and pozzetti taken have no back", () => {
  const board = newMatch("burraco", 2, 0);
  board.hands[1].push(...board.stock.splice(0), ...board.pozzetti.shift());
  board.pozzettoTaken[1] = true;
  const raw = privateView(board, 0);
  assert.ok(validView("burraco", raw, 0, 2));
  const view = readView("burraco", raw);
  assert.equal(view.stockRed, false);
  assert.equal(view.pozzetti.red.length, 1);
});

test("a joker goes to the end of the run its player chose, laid or attached", () => {
  const run = [42, 43, 44, 45, 46]; // four to eight of spades
  const joker = 52;
  for (const kind of KINDS) {
    const board = newMatch(kind, 2, 0);
    const wanted = [...run, joker];
    const rest = [...board.hands.flat(), ...board.stock, ...board.discard, ...(board.pozzetti ?? []).flat()].filter(card => !wanted.includes(card));
    board.hands = [[...wanted, ...rest.splice(0, 8)], rest.splice(0, 13)];
    board.discard = [rest.shift()];
    if (board.pozzetti) board.pozzetti = [rest.splice(0, 11), rest.splice(0, 11)];
    Object.assign(board, { stock: rest, opened: [true, true], phase: "play" });
    for (const cards of [[joker, ...run], [...run, joker]]) {
      const laid = applyMove(board, 0, ["m", encodeCards(cards)]);
      assert.deepEqual(readView(kind, privateView(laid, 1)).melds[0].cards, cards);
      const attached = applyMove(applyMove(board, 0, ["m", encodeCards(run)]), 0, ["a", 0, encodeCards([joker]), cards[0] === joker ? "l" : "h"]);
      assert.deepEqual(readView(kind, privateView(attached, 1)).melds[0].cards, cards);
    }
  }
});

test("Scala 40: the discard is taken only if it can be put down in the same turn", () => {
  // Suits: hearts from 0, diamonds 13, clubs 26, spades 39, by rank; + 54 the second deck.
  const card = (suit, rank, deck = 0) => 54 * deck + 13 * "hdcs".indexOf(suit) + rank - 1;
  const joker = 52;
  const table = (kind, { hand, top, melds = [], opened = false }) => {
    const board = newMatch(kind, 2, 0);
    const used = [...hand, top, ...melds.flat()];
    const rest = [...Array(108).keys()].filter(other => !used.includes(other));
    return Object.assign(board, { hands: [hand, rest.splice(0, 13)], discard: [top], stock: rest, opened: [opened, true],
      melds: melds.map(cards => ({ ...analyzeMeld(cards, meldOptions(kind)), owner: 1 })) });
  };
  const check = (expected, state, kind = "scala-40") => {
    const board = table(kind, state);
    assert.equal(applyMove(board, 0, "pile") !== null, expected, JSON.stringify(state));
    // Its player's page says the same.
    assert.equal(mayTakeDiscard(kind, readView(kind, privateView(board, 0)), 0), expected);
  };
  const aces = [card("h", 1), card("c", 1), card("s", 1)];
  const hand = [card("h", 2), card("c", 2), card("d", 4), card("d", 5), card("c", 5), card("h", 6), card("d", 8), card("h", 10),
    card("s", 10), card("s", 10, 1), card("d", 12), ...aces];
  check(true, { hand, top: card("d", 10) });
  check(true, { hand, top: card("d", 6) });
  check(true, { hand, top: card("d", 3) });
  check(true, { hand, top: joker });
  check(false, { hand, top: card("s", 2) }); // 39 points
  check(false, { hand, top: card("h", 13) });
  check(true, { hand, top: card("h", 13) }, "ramino"); // free to take
  // Opening with others, the discard then goes on a meld of the table.
  const kings = [card("h", 13), card("d", 13), card("c", 13)];
  const run = [card("s", 5), card("s", 6), card("s", 7)];
  check(true, { hand: [...aces, card("d", 2), card("d", 3), card("d", 4), card("h", 9)], top: card("s", 8), melds: [run] });
  check(false, { hand: [...aces, card("d", 2), card("d", 3), card("h", 9)], top: card("s", 8), melds: [run] });
  // Opened: attached alone, with a card between, in a joker's place, with a joker taken back.
  check(true, { hand: [card("h", 9)], top: card("s", 13), melds: [kings], opened: true });
  check(true, { hand: [card("h", 9), card("s", 8)], top: card("s", 9), melds: [run], opened: true });
  check(false, { hand: [card("h", 9), card("c", 8)], top: card("s", 9), melds: [run], opened: true });
  check(false, { hand: [card("s", 8)], top: card("s", 9), melds: [run], opened: true }); // none left to discard
  check(true, { hand: [card("h", 9)], top: card("s", 7), melds: [[card("s", 5), card("s", 6), joker]], opened: true });
  check(true, { hand: [card("s", 7), card("h", 9), card("h", 2)], top: card("d", 9), melds: [[card("s", 5), card("s", 6), joker]], opened: true });
  check(false, { hand: [card("c", 7), card("h", 9), card("h", 2)], top: card("d", 9), melds: [[card("s", 5), card("s", 6), joker]], opened: true });
});

test("Ramino, Burraco: nobody is left with only the discard just taken, which cannot go back", () => {
  for (const kind of ["ramino", "burraco"]) {
    const board = newMatch(kind, 2, 0);
    const hearts = rank => rank - 1; // hearts of the first deck; each suit is 13 further on
    const set = analyzeMeld([hearts(9), 13 + hearts(9), 26 + hearts(9)], meldOptions(kind));
    const [nine, taken] = [39 + hearts(9), hearts(4)];
    Object.assign(board, { turn: 0, phase: "draw", discard: [taken], opened: [true, true], melds: [{ ...set, owner: 0 }] });
    board.hands[0] = [nine];
    const drawn = applyMove(board, 0, "pile");
    assert.deepEqual(drawn.hands[0], [nine, taken]);
    assert.equal(applyMove(drawn, 0, ["a", 0, encodeCards([nine])]), null, kind);
    assert.ok(applyMove(drawn, 0, ["d", encodeCards([nine])]), kind);
    // From the stock the same attach is fine: the card drawn may be discarded.
    assert.ok(applyMove({ ...drawn, taken: null }, 0, ["a", 0, encodeCards([nine])]), kind);
  }
});

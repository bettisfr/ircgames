import assert from "node:assert/strict";
import test from "node:test";
import { briscola, scopa, scopone, tressette } from "../docs/games/cards/index.js";
import { captureOptions, fishing, orderedHand, playableCards } from "../docs/games/cards/rules.js";
import { topicFor } from "../docs/js/transport/wire.js";

const games = { briscola, scopa, scopone, tressette };

test("Scopa requires an exact match before a combination and keeps competing sums", () => {
  assert.deepEqual(captureOptions([0, 3, 14, 24], 34), [[14], [24]]);
  assert.deepEqual(captureOptions([0, 2, 3, 5], 16), [[0, 5], [2, 3]]);
  assert.deepEqual(captureOptions([9], 18), []);
});

test("Tressette requires the led suit, while Briscola lets you play any card", () => {
  assert.deepEqual(playableCards("tressette", [1, 13, 24], [17]), [13]);
  assert.deepEqual(playableCards("tressette", [1, 13, 24], [37]), [1, 13, 24]);
  assert.deepEqual(playableCards("briscola", [1, 13, 24], [17]), [1, 13, 24]);
});

test("Briscola displays trump cards first and both groups from strongest to weakest", () => {
  const hand = [1, 21, 12, 9, 20, 10, 22, 38];
  assert.deepEqual(orderedHand("briscola", hand, 26), [20, 22, 21, 10, 12, 9, 38, 1]);
  assert.deepEqual(hand, [1, 21, 12, 9, 20, 10, 22, 38]);
});

test("Tressette groups cards by suit and displays each suit in trick strength order", () => {
  const hand = [32, 13, 16, 11, 19, 10, 14, 17, 18, 12, 15, 2];
  assert.deepEqual(orderedHand("tressette", hand), [2, 12, 11, 10, 19, 18, 17, 16, 15, 14, 13, 32]);
});

test("A trump wins at Briscola, while a three beats an ace of the led suit at Tressette", () => {
  const trump = { ...briscola.initial({ seats: 2, starter: 0 }), trump: 12, hands: [[0], [11]], stock: [] };
  const trumpTrick = briscola.action(briscola.action(trump, 0, { seat: 0 }), 11, { seat: 1 });
  assert.deepEqual(trumpTrick.won[1], [0, 11]);
  assert.deepEqual(trumpTrick.scores, [0, 11]);

  const lead = { ...tressette.initial({ seats: 2, starter: 0 }), hands: [[20], [22]], stock: [] };
  const ledTrick = tressette.action(tressette.action(lead, 20, { seat: 0 }), 22, { seat: 1 });
  assert.deepEqual(ledTrick.won[1], [20, 22]);
  assert.deepEqual(ledTrick.scores, [0, 2]);
});

test("Scopa counts a sweep during a deal but not on the final card", () => {
  const end = { ...scopa.initial({ seats: 2, starter: 0 }), hands: [[6], []], stock: [], table: [16], sweeps: [2, 0] };
  assert.equal(scopa.action(end, [6, []], { seat: 0 }), null);
  assert.equal(scopa.action(end, [6, [16]], { seat: 0 }).breakdown[0][4], 2);
  const earlier = { ...end, hands: [[6], [36]] };
  assert.equal(scopa.action(earlier, [6, [16]], { seat: 0 }).sweeps[0], 3);
});

test("The host can deal again after changing seats", () => {
  const end = { ...scopone.initial({ seats: 4, starter: 1 }), turn: null, breakdown: [[0], [1]], scores: [0, 1] };
  assert.equal(scopone.action(end, "deal", { seat: 0, starter: 1, hostSeat: 1 }), null);
  assert.equal(scopone.action(end, "deal", { seat: 1, starter: 1, hostSeat: 1 }).turn, 2);
});

for (const [kind, game] of Object.entries(games)) {
  for (const { seats } of Object.values(game.modes)) {
    test(`${game.title} with ${seats} seats deals, plays and scores complete hands`, () => {
      for (let run = 0; run < 40; run++) {
        const opening = run % seats;
        let board = game.initial({ seats: seats, starter: opening });
        assert.equal(board.turn, opening);
        let move = 0;
        while (board.turn !== null) {
          assert(move < 40);
          assert(game.validState(board, seats));
          const seat = board.turn;
          const legal = playableCards(kind, board.hands[seat], board.table);
          const card = legal[(run + move) % legal.length];
          const options = fishing(kind) ? captureOptions(board.table, card) : [];
          const action = fishing(kind) ? [card, options[0] ?? []] : card;
          assert.equal(game.action(board, action, { seat: (seat + 1) % seats }), null);
          board = game.action(board, action, { seat });
          assert(board);
          move++;
        }
        assert.equal(move, kind === "scopa" ? 36 : 40);
        assert.equal(board.won.flat().length, 40);
        const total = board.scores[0] + board.scores[1];
        if (kind === "briscola") assert.equal(total, 120);
        if (kind === "tressette") assert.equal(total, 11);
        if (!game.finished(board)) assert.equal(game.action(board, "deal", { seat: 0 }).turn, (opening + 1) % seats);
      }
    });
  }
}

test("Card snapshots expose one hand and channel topics expose none", () => {
  const board = scopone.initial({ seats: 4, starter: 0 });
  const state = { game: "scopone", board, lastMove: [1, []] };
  assert.deepEqual(JSON.parse(topicFor(state, true)), { game: "scopone", remote: true });
  for (let seat = 0; seat < 4; seat++) {
    const view = scopone.privateView(board, seat);
    assert(scopone.validView(view, seat, 4));
    assert.deepEqual(view[4], board.hands[seat]);
    assert.deepEqual(view[5], []);
    assert.deepEqual(view[3], [10, 10, 10, 10]);
    assert(!scopone.validState(view, 4));
  }
});

test("Only Briscola partners see each other's cards after the last draw", () => {
  let board = briscola.initial({ seats: 4, starter: 0 });
  while (board.stock.length) {
    for (let seat = 0; seat < 4; seat++) assert.deepEqual(briscola.privateView(board, seat)[10], []);
    board = briscola.action(board, board.hands[board.turn][0], { seat: board.turn });
  }
  assert.deepEqual(board.hands.map(hand => hand.length), [3, 3, 3, 3]);
  for (let seat = 0; seat < 4; seat++) {
    const view = briscola.privateView(board, seat);
    const partner = (seat + 2) % 4;
    assert(briscola.validView(view, seat, 4));
    assert.deepEqual(view[10], board.hands[partner]);
    assert(!view[10].some(card => board.hands[(seat + 1) % 4].includes(card)));
    assert(!view[10].some(card => board.hands[(seat + 3) % 4].includes(card)));
  }
  assert.deepEqual(briscola.privateView({ ...briscola.initial({ seats: 2, starter: 0 }), stock: [] }, 0)[10], []);
  assert.deepEqual(tressette.privateView(tressette.initial({ seats: 4, starter: 0 }), 0)[10], []);
});

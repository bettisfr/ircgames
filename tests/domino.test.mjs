import test from "node:test";
import assert from "node:assert/strict";
import { domino as game } from "../docs/games/domino/index.js";
import { action, initial, placements, winner } from "../docs/games/domino/rules.js";

const tile = (a, b) => 7 * a + b;

test("domino matches either end, orients tiles and enforces the draw and pass rules", () => {
  const board = { hands: [[tile(1, 3), tile(1, 5)], [tile(0, 0)]], stock: [tile(2, 6)], chain: [tile(3, 5)], points: null, passes: 0, turn: 0 };
  assert.deepEqual(placements(board.hands[0], board.chain), [[tile(1, 3), "left"], [tile(1, 5), "right"]]);
  assert.equal(action(board, 0, "draw"), null);
  assert.equal(action(board, 0, "pass"), null);
  assert.equal(action(board, 1, [tile(1, 3), "left"]), null);
  assert.equal(action(board, 0, [tile(1, 3), "right"]), null);
  const left = action(board, 0, [tile(1, 3), "left"]);
  const right = action(board, 0, [tile(1, 5), "right"]);
  assert.deepEqual(left.chain, [tile(1, 3), tile(3, 5)]);
  assert.deepEqual(right.chain, [tile(3, 5), tile(5, 1)]);
  assert.equal(action(right, 1, "pass"), null);
  const drawn = action(right, 1, "draw");
  assert.equal(drawn.turn, 1);
  assert.deepEqual(drawn.hands[1], [tile(0, 0), tile(2, 6)]);
  assert.equal(board.stock.length, 1);
  const passed = action(drawn, 1, "pass");
  assert.equal(passed.turn, 0);
  const blocked = action(passed, 0, [tile(1, 3), "right"]);
  assert.deepEqual(blocked.points, [0, 8]);
  assert.equal(winner(game.privateView(blocked, 0)), 0);
  assert.equal(action(blocked, 1, "pass"), null);
  const noMoves = { ...passed, hands: [[tile(4, 4)], [tile(0, 0), tile(2, 6)]] };
  const finished = action(noMoves, 0, "pass");
  assert.deepEqual(finished.points, [8, 8]);
  assert.equal(winner(game.privateView(finished, 0)), "draw");
});

test("domino complete games preserve tile conservation, private hands and IRC view size", () => {
  let seed = 2491;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let run = 0; run < 150; run++) {
    let board = initial(run % 2, random);
    let steps = 0;
    while (true) {
      assert.ok(game.validState(board, 2));
      for (const seat of [0, 1]) {
        const view = game.privateView(board, seat);
        assert.ok(game.validView(view, seat, 2));
        assert.deepEqual(view.hand, board.hands[seat]);
        assert.equal(view.hands, undefined);
        assert.equal(view.stock, board.stock.length);
        assert.ok(JSON.stringify(view).length < 200);
        assert.equal(game.validView({ ...view, size: 2 }, seat, 2), false);
      }
      if (game.finished(board)) break;
      const seat = game.turn(board);
      const view = game.privateView(board, seat);
      const moves = game.botMoves(view);
      const level = run % 15 === 0 ? "strong" : run % 2 === 0 ? "medium" : "easy";
      const move = game.botLevels[level]({ moves, view, seat, pick: count => Math.floor(random() * count) });
      board = game.action(board, move, { seat });
      assert.ok(board);
      assert.ok(++steps < 80);
    }
  }
});

test("domino remembers the values a player had to draw or pass on, and strong deals it none", () => {
  const board = { hands: [[tile(1, 1), tile(2, 6)], [tile(0, 0), tile(4, 4)]], stock: [tile(3, 6), tile(1, 6), tile(0, 2)],
    chain: [tile(3, 5)], points: null, passes: 0, turn: 1, lacks: [0, 1 << 6], drew: 0 };
  // It draws 0-2, which does not fit either and may bring a value ruled out before…
  const one = action(board, 1, "draw");
  assert.deepEqual(one.lacks, [0, 1 << 6 | 1 << 3 | 1 << 5]);
  const two = action(one, 1, "draw");
  assert.deepEqual(two.lacks, [0, 1 << 3 | 1 << 5]);
  // …then 3-6, which it plays: what it kept has neither end.
  const played = action(action(two, 1, "draw"), 1, [tile(3, 6), "left"]);
  assert.deepEqual([played.lacks, played.drew], [[0, 1 << 3 | 1 << 5], 0]);
  assert.deepEqual(game.botMemory(played), { lacks: played.lacks });
  assert.equal(game.validState({ ...initial(0), lacks: [0, 128] }, 2), false);
  const { lacks, drew, ...older } = initial(0);
  assert.ok(game.validState(older, 2));
});

test("domino: over many deals what a seat lacks is true of its hand", () => {
  for (let run = 0; run < 300; run++) {
    let board = initial(run % 2);
    while (!game.finished(board)) {
      const seat = board.turn;
      const moves = game.botMoves(game.privateView(board, seat));
      board = action(board, seat, moves[Math.floor(Math.random() * moves.length)]);
      if (board.drew) continue;
      for (const side of [0, 1]) for (const t of board.hands[side]) assert.ok(![Math.floor(t / 7), t % 7].some(value => board.lacks[side] >> value & 1));
    }
  }
});

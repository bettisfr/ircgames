import test from "node:test";
import assert from "node:assert/strict";
import { defineGame } from "../docs/games/define.js";
import { games } from "../docs/games/index.js";

const minimal = {
  title: "Sample", category: "board", modes: { duel: { label: "1vs1", seats: 2 } },
  initial: () => "start", action: () => null, finished: () => false,
  validState: () => true, turn: () => 0, render: () => [],
};

test("every registered game meets the platform contract and plays a legal opening", () => {
  for (const [id, game] of Object.entries(games)) {
    assert.ok(Object.isFrozen(game), id);
    for (const [mode, { seats }] of Object.entries(game.modes)) {
      for (const starter of [0, 1]) {
        const board = game.initial({ seats, starter });
        assert.ok(game.validState(board, seats), `${id} ${mode}: initial board`);
        assert.equal(game.finished(board), false, `${id} ${mode}`);
        const view = game.privateHands ? game.privateView(board, starter) : game.view(board, starter);
        if (game.privateHands) assert.ok(game.validView(view, starter, seats), `${id} ${mode}: view`);
        const rematch = game.restart(board, { seats, starter: 1 - starter });
        assert.ok(game.validState(rematch, seats), `${id} ${mode}: restart`);
        assert.equal(typeof game.moveAnimationMs(null, board, board), "number", id);
      }
    }
  }
});

test("defineGame fills the optional parts of the contract", () => {
  const game = defineGame(minimal);
  assert.equal(game.privateHands, false);
  assert.equal(game.view("board", 0), "board");
  assert.equal(game.validLastMove("board", 4), true);
  assert.equal(game.moveNotice("a", "b", "notice"), "notice");
  assert.equal(game.restart("old", { seats: 2, starter: 1 }), "start");
  assert.equal(game.moveAnimationMs(), 0);
  assert.equal(defineGame({ ...minimal, moveAnimationMs: 300 }).moveAnimationMs("move"), 300);
});

test("defineGame rejects an incomplete game when it loads", () => {
  const { action, ...withoutAction } = minimal;
  assert.throws(() => defineGame(withoutAction), /action must be a function/);
  assert.throws(() => defineGame({ ...minimal, title: "" }), /title/);
  assert.throws(() => defineGame({ ...minimal, category: "dice" }), /category/);
  assert.throws(() => defineGame({ ...minimal, modes: { trio: { label: "3", seats: 3 } } }), /modes/);
  assert.throws(() => defineGame({ ...minimal, privateHands: true }), /privateView/);
  assert.throws(() => defineGame({ ...minimal, mark: () => null }), /mark and markForSeat/);
});

test("go pauses only when a move captures, so the captured stones can fade", async () => {
  const { go } = await import("../docs/games/go/index.js");
  let board = go.initial({ seats: 2, starter: 0 });
  // Black surrounds a white stone on the edge (index 1) with 0, 2 and 20; White plays away at 100.
  for (const point of [0, 1, 2, 100]) board = go.action(board, point, { seat: board.next, starter: 0 });
  const before = board;
  const capture = go.action(board, 20, { seat: board.next, starter: 0 });
  assert.equal(capture.grid[1], ".");
  assert.equal(go.moveAnimationMs(20, before, capture), 900);
  const quiet = go.action(go.initial({ seats: 2, starter: 0 }), 40, { seat: 0, starter: 0 });
  assert.equal(go.moveAnimationMs(40, go.initial({ seats: 2, starter: 0 }), quiet), 0);
});

test("go area scoring counts stones, territory and komi, and marks who owns each empty point", async () => {
  const { areaDetails, areaScore, komi } = await import("../docs/games/go/rules.js");
  // 9×9: a black wall on column C and a white wall on column G; A–B are Black's, H–J White's, D–F neutral.
  const rows = Array.from({ length: 9 }, () => "..B...W..");
  const grid = rows.join("");
  const details = areaDetails(grid);
  assert.deepEqual(details.stones, { B: 9, W: 9 });
  assert.deepEqual(details.territory, { B: 18, W: 18 });
  assert.equal(details.owner[0], "B");
  assert.equal(details.owner[4], null);
  assert.equal(details.owner[8], "W");
  assert.deepEqual(areaScore(grid), { B: 27, W: 27 + komi });
});

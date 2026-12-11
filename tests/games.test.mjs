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

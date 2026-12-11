import assert from "node:assert/strict";
import test from "node:test";
import * as connectFour from "../docs/games/connect-four/rules.js";

function playColumns(sequence, starter = 0) {
  let board = connectFour.initial();
  for (const column of sequence) {
    assert.equal(connectFour.finished(board), false);
    board = connectFour.action(board, connectFour.turn(board, starter), column, starter);
    assert.ok(board);
    assert.equal(connectFour.validState(board), true);
    assert.equal(connectFour.validLastMove(board, column), true);
  }
  return board;
}

test("Connect Four drops to the lowest free slot and follows the round starter", () => {
  const board = playColumns([3, 3], 1);
  assert.equal(board[38], "R");
  assert.equal(board[31], "Y");
  assert.equal(connectFour.turn(board, 1), 1);
  assert.equal(connectFour.markForSeat(1, 1), 0);
  assert.equal(connectFour.action(board, 0, 3, 1), null);
  for (const column of [-1, 7, 1.5, "3", null]) {
    assert.equal(connectFour.action(board, 1, column, 1), null);
  }
});

test("Connect Four blocks a full column and rejects invalid snapshots", () => {
  const board = playColumns([0, 0, 0, 0, 0, 0]);
  assert.equal(connectFour.action(board, 0, 0, 0), null);
  assert.equal(connectFour.validLastMove(board, 1), false);
  assert.equal(connectFour.validLastMove(board, 7), false);
  assert.equal(connectFour.validLastMove(board, undefined), false);
  assert.equal(connectFour.validState("R" + ".".repeat(41)), false);
  assert.equal(connectFour.validState(".".repeat(41) + "Y"), false);
  assert.equal(connectFour.validState(".".repeat(42) + "\n"), false);
});

const wins = {
  horizontal: [0, 0, 1, 1, 2, 2, 3],
  vertical: [0, 1, 0, 1, 0, 1, 0],
  "down-right diagonal": [2, 2, 1, 0, 1, 3, 0, 1, 0, 0],
  "down-left diagonal": [2, 3, 3, 4, 3, 4, 1, 4, 4, 1, 2],
};

for (const [direction, sequence] of Object.entries(wins)) {
  test(`Connect Four ends on a ${direction} win`, () => {
    const board = playColumns(sequence);
    assert.equal(connectFour.finished(board), true);
    assert.equal(connectFour.action(board, connectFour.turn(board, 0), 6, 0), null);
  });
}

test("Connect Four can fill the board without a winner", () => {
  const board = playColumns([
    5, 5, 5, 0, 0, 3, 1, 2, 2, 3, 3, 2, 5, 6, 6, 5, 0, 6, 1, 6, 1,
    3, 6, 5, 6, 1, 2, 0, 2, 2, 0, 3, 1, 1, 3, 0, 4, 4, 4, 4, 4, 4,
  ]);
  assert.equal(board.includes("."), false);
  assert.equal(connectFour.finished(board), true);
});

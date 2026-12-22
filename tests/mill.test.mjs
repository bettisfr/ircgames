import test from "node:test";
import assert from "node:assert/strict";
import { mill } from "../docs/games/mill/index.js";
import { action, apply, drawLimit, initial, legalMoves, result, validLastMove, validState,
  slideAnimationMs, placementAnimationMs, captureAnimationMs, captureMoveAnimationMs } from "../docs/games/mill/rules.js";

function position(white, black, reserve = [0, 0], quiet = 0) {
  const squares = Array(24).fill(".");
  for (const point of white) squares[point] = "w";
  for (const point of black) squares[point] = "b";
  return { squares: squares.join(""), reserve, color: 0, quiet };
}

test("placement requires taking a piece outside a mill when possible", () => {
  // Use an opposing completed line and a fourth isolated piece.
  const state = position([0, 1, 14, 15], [8, 9, 10, 16], [5, 5]);
  assert.ok(validState(state));
  assert.equal(action(state, 0, [-1, 2], 0), null);
  assert.equal(action(state, 0, [-1, 2, 8], 0), null);
  assert.equal(action(state, 1, [-1, 2, 16], 0), null);
  const next = action(state, 0, [-1, 2, 16], 0);
  assert.equal(next.squares[16], ".");
  assert.deepEqual(next.reserve, [4, 5]);
  assert.ok(validLastMove(next, [-1, 2, 16]));
});

test("when every opposing piece is in a mill, any of them may be removed", () => {
  const state = position([0, 1, 14, 15], [8, 9, 10], [5, 5]);
  const moves = legalMoves(state).filter(move => move[1] === 2);
  assert.deepEqual(moves, [[-1, 2, 8], [-1, 2, 9], [-1, 2, 10]]);
});

test("movement follows lines; three pieces may fly; a capture wins against two remaining pieces", () => {
  const state = position([0, 1, 4, 5], [8, 10, 11]);
  assert.equal(action(state, 0, [4, 2, 8], 0), null);
  const flying = position([0, 1, 4], [8, 10, 11]);
  const next = action(flying, 0, [4, 2, 8], 0);
  assert.equal(result(next), 0);
  assert.equal(mill.turn(next, 0), null);
});

test("placement, sliding and capture reserve their respective animation time", () => {
  assert.equal(mill.moveAnimationMs(null), 0);
  assert.equal(mill.moveAnimationMs([-1, 0]), placementAnimationMs);
  assert.equal(mill.moveAnimationMs([0, 1]), slideAnimationMs);
  assert.equal(mill.moveAnimationMs([4, 2, 8]), captureMoveAnimationMs);
  assert.equal(mill.moveAnimationMs([-1, 2, 8]), captureMoveAnimationMs);
  assert.ok(captureAnimationMs <= captureMoveAnimationMs);
  assert.ok(captureMoveAnimationMs < placementAnimationMs);
});

test("a blocked player loses and quiet movement eventually draws", () => {
  const blocked = position([0, 2, 4, 6], [1, 3, 5, 7]);
  assert.equal(result(blocked), 1);
  const quiet = position([0, 1, 4, 6], [8, 10, 12, 14], [0, 0], drawLimit - 1);
  const next = action(quiet, 0, [0, 7], 0);
  assert.equal(result(next), "draw");
  const capture = position([0, 1, 4], [8, 10, 11, 12], [0, 0], drawLimit - 1);
  assert.equal(action(capture, 0, [4, 2, 8], 0).quiet, 0);
});

test("all bot levels make legal moves and public state remains valid throughout a match", () => {
  const opening = initial();
  const moves = legalMoves(opening);
  for (const policy of Object.values(mill.botLevels)) {
    const move = policy({ view: opening, moves, pick: () => 0 });
    assert.ok(action(opening, 1, move, 1));
  }
  let board = opening;
  for (let step = 0; step < 300 && result(board) === null; step++) {
    const moves = legalMoves(board);
    const move = moves[(step * 13 + 19) % moves.length];
    board = apply(board, move);
    assert.ok(validState(board));
    assert.ok(validLastMove(board, move));
  }
});

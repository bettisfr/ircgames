import assert from "node:assert/strict";
import test from "node:test";
import * as checkers from "../docs/games/checkers/rules.js";
import { checkersMoves } from "../docs/games/checkers/rules.js";

function position(pieces, color = 0) {
  const squares = Array(32).fill(".");
  for (const [square, piece] of Object.entries(pieces)) squares[Number(square) - 1] = piece;
  return { squares: squares.join(""), color };
}

function paths(state) {
  return checkersMoves(state.squares, state.color).map(move => move.path);
}

test("FID orientation, starting position and rematch seat mapping", () => {
  const state = checkers.initial();
  assert.equal(state.squares, "bbbbbbbbbbbb........wwwwwwwwwwww");
  assert.equal(checkers.turn(state, 0), 0);
  assert.equal(checkers.turn(state, 1), 1);
  assert.equal(checkers.action(state, 0, [21, 17], 1), null);
  const moved = checkers.action(state, 1, [21, 17], 1);
  assert.equal(moved.squares[16], "w");
  assert.equal(checkers.turn(moved, 1), 0);
  assert.equal(paths(state).length, 7);
});

test("men may only move and capture forwards and may not capture kings", () => {
  const state = position({ 13: "B", 14: "w", 18: "b" });
  assert.equal(checkers.action(state, 0, [14, 21], 0), null);
  const shelteredKing = position({ 14: "w", 10: "B" });
  assert.equal(checkers.action(shelteredKing, 0, [14, 5], 0), null);
  assert.deepEqual(paths(shelteredKing), [[14, 11]]);
  const king = position({ 14: "W", 18: "B" });
  assert.deepEqual(paths(king), [[14, 21]]);
  assert.equal(checkers.action(position({ 14: "W", 32: "B" }), 0, [14, 23], 0), null);
});

test("a capture is mandatory and chooses the greatest number of victims", () => {
  const state = position({ 18: "B", 22: "W", 27: "B", 28: "b" });
  assert.deepEqual(paths(state), [[22, 31, 24]]);
  assert.equal(checkers.action(state, 0, [22, 13], 0), null);
  assert.equal(checkers.action(state, 0, [22, 17], 0), null);
  assert.equal(checkers.action(state, 0, [22, 31], 0), null);
  const move = checkers.action(state, 0, [22, 31, 24], 0);
  assert.equal(move.squares[23], "W");
  assert.equal(move.squares[26], ".");
  assert.equal(move.squares[27], ".");
  assert.equal(move.squares[17], "B");
  assert.equal(move.color, 1);
});

test("equal-length captures prefer the king, then more kings, then a king earlier", () => {
  const cases = [
    [{ 10: "B", 11: "b", 14: "W", 15: "w" }, [14, 5], [15, 6]],
    [{ 6: "B", 11: "W", 15: "W", 20: "b" }, [11, 2], [15, 24]],
    [{ 10: "B", 11: "b", 15: "W", 19: "B", 27: "b" }, [15, 22, 31], [15, 6, 13]],
  ];
  for (const [pieces, preferred, rejected] of cases) {
    const state = position(pieces);
    assert.deepEqual(paths(state), [preferred]);
    assert.ok(checkers.action(state, 0, preferred, 0));
    assert.equal(checkers.action(state, 0, rejected, 0), null);
  }
});

test("a king can revisit a landing square and fully equal captures remain legal", () => {
  const state = position({ 11: "b", 12: "b", 14: "W", 19: "b", 20: "b" });
  assert.deepEqual(paths(state), [[14, 7, 16, 23, 14], [14, 23, 16, 7, 14]]);
  for (const path of paths(state)) {
    const moved = checkers.action(state, 0, path, 0);
    assert.equal(moved.squares, position({ 14: "W" }).squares);
    assert.equal(checkers.validLastMove(moved, path), true);
    assert.equal(checkers.finished(moved), true);
  }
});

test("promotion after a normal move or complete capture never adds a king jump", () => {
  const stepped = checkers.action(position({ 5: "w", 17: "b" }), 0, [5, 1], 0);
  assert.equal(stepped.squares[0], "W");
  const state = position({ 5: "b", 6: "b", 13: "b", 22: "b", 27: "w" });
  assert.deepEqual(paths(state), [[27, 18, 9, 2]]);
  assert.equal(checkers.action(state, 0, [27, 18, 9, 2, 11], 0), null);
  const promoted = checkers.action(state, 0, [27, 18, 9, 2], 0);
  assert.equal(promoted.squares[1], "W");
  assert.equal(promoted.squares[5], "b");
  assert.equal(promoted.color, 1);
  assert.equal(checkers.validState(promoted), true);
});

test("immobilized or empty sides lose and completed games cannot be moved", () => {
  const blocked = position({ 27: "b", 30: "W", 31: "W" }, 1);
  assert.equal(checkers.finished(blocked), true);
  assert.equal(checkers.action(blocked, 1, [27, 31], 0), null);
  const out = position({ 12: "B" }, 0);
  assert.equal(checkers.finished(out), true);
  assert.equal(checkers.action(out, 0, "resign", 0), null);
});

test("the requested count draws on the requesting player's 40th king move", () => {
  let state = checkers.action(position({ 1: "W", 32: "B" }), 0, "count", 0);
  for (let turn = 0; turn < 79; turn++) {
    const white = turn % 2 === 0;
    const reverse = turn % 4 >= 2;
    const path = white ? [1, 5] : [32, 28];
    state = checkers.action(state, white ? 0 : 1, reverse ? path.reverse() : path, 0);
    assert.ok(state);
    assert.equal(checkers.finished(state), turn === 78);
  }
  assert.equal(state.quiet, 40);
  assert.equal(state.result, "draw");
});

test("a man move or a capture cancels the count and draw offers require agreement", () => {
  let state = checkers.action(position({ 1: "W", 17: "w", 32: "B" }), 0, "count", 0);
  state = checkers.action(state, 0, [17, 13], 0);
  assert.equal(state.counter, undefined);
  const capture = checkers.action(position({ 10: "B", 14: "W", 32: "B" }), 0, "count", 0);
  assert.equal(checkers.action(capture, 0, [14, 5], 0).counter, undefined);

  const offered = checkers.action(checkers.initial(), 0, "offer", 0);
  assert.equal(checkers.finished(offered), false);
  assert.equal(checkers.action(offered, 0, "accept", 0), null);
  const offeredAfterMove = checkers.action(offered, 0, [21, 17], 0);
  assert.equal(checkers.action(offeredAfterMove, 1, "accept", 0).result, "draw");
  const declined = checkers.action(offeredAfterMove, 1, [9, 13], 0);
  assert.equal(declined.offer, undefined);
});

test("deterministic full games keep valid, immutable snapshots and legal turns", () => {
  let seed = 12;
  for (let game = 0; game < 5; game++) {
    let state = checkers.initial();
    Object.freeze(state);
    for (let ply = 0; ply < 200 && !checkers.finished(state); ply++) {
      const options = paths(state);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const chosen = options[(seed >>> 16) % options.length];
      const starter = game % 2;
      const seat = checkers.turn(state, starter);
      const next = checkers.action(state, seat, chosen, starter);
      assert.ok(next, chosen);
      assert.equal(checkers.action(state, 1 - seat, chosen, starter), null);
      assert.equal(checkers.turn(next, starter), 1 - seat);
      assert.equal(checkers.validState(JSON.parse(JSON.stringify(next))), true);
      assert.equal(checkers.validLastMove(next, chosen), true);
      assert.equal(checkers.action(state, seat, [...chosen, 99], starter), null);
      state = Object.freeze(next);
    }
  }
});

import assert from "node:assert/strict";
import test from "node:test";

import * as othello from "../docs/games/othello/rules.js";
import { legalMoves } from "../docs/games/othello/rules.js";

function position(turn, ...rows) {
  return turn + rows.join("");
}

test("WOF opening and sample reply", () => {
  const opening = othello.initial();
  assert.equal(opening.length, 65);
  assert.equal(othello.validState(opening), true);
  assert.equal(othello.turn(opening, 0), 0);
  assert.deepEqual(legalMoves(opening), [19, 26, 37, 44]);
  const c4 = othello.action(opening, 0, 26, 0);
  assert.equal(c4[27], "B");
  assert.equal(c4[28], "B");
  assert.equal(othello.turn(c4, 0), 1);
  assert.deepEqual(legalMoves(c4), [18, 20, 34]);
  const c3 = othello.action(c4, 1, 18, 0);
  assert.equal(c3[28], "W");
  assert.equal(othello.validLastMove(c3, 18), true);
  assert.equal(othello.validLastMove(c3, 0), false);
});

test("rejects noncapturing moves, occupied squares, illegal passes and the wrong player", () => {
  const opening = othello.initial();
  for (const invalid of [-1, 0, 27, 35, 64, 19.5, "19", "pass"]) {
    assert.equal(othello.action(opening, 0, invalid, 0), null);
  }
  assert.equal(othello.action(opening, 1, 19, 0), null);
});

test("black always opens, including when seats reverse for a rematch", () => {
  const opening = othello.initial();
  assert.equal(othello.turn(opening, 1), 1);
  assert.equal(othello.action(opening, 0, 26, 1), null);
  assert.equal(othello.turn(othello.action(opening, 1, 26, 1), 1), 0);
});

test("flips every bracketed direction and respects board edges", () => {
  const board = Array(64).fill(".");
  const covered = [18, 19, 20, 26, 28, 34, 35, 36];
  for (const cell of covered) board[cell] = "W";
  for (const cell of [9, 11, 13, 25, 29, 41, 43, 45]) board[cell] = "B";
  const next = othello.action("B" + board.join(""), 0, 27, 0);
  assert(next);
  assert.equal(next[28], "B");
  for (const cell of covered) assert.equal(next[cell + 1], "B");
  assert.equal(othello.finished(next), true);
  board.fill(".");
  board[7] = "W";
  board[8] = "B";
  assert.equal(othello.action("B" + board.join(""), 0, 6, 0), null);
});

test("automatically passes for the player with no moves", () => {
  const opening = position("B",
    "BW.BBBBB", "BBBBBBBB", "BBBBBBBB", "BBBBBBBB",
    "BBBBBBBB", "BBBBBBBB", "BBBBBBBB", "BW.BBBBB");
  const pass = othello.action(opening, 0, 2, 0);
  assert.equal(othello.validState(pass), true);
  assert.equal(othello.turn(pass, 0), 0);
  assert.deepEqual(legalMoves(pass), [58]);
  assert.equal(othello.action(pass, 1, 58, 0), null);
  const end = othello.action(pass, 0, 58, 0);
  assert.equal(othello.finished(end), true);
  assert.equal(end, "-" + "B".repeat(64));
});

test("ends with empty squares when neither player can move", () => {
  const blackToMove = position("B",
    "BW.BBBBB", "BBBBBBBB", "BBBBBBBB", "BBBBBBBB",
    "BBBBBBBB", "BBBBBBBB", "BBBBBBBB", "BBBBBBB.");
  const end = othello.action(blackToMove, 0, 2, 0);
  assert.equal(othello.finished(end), true);
  assert.equal(end, "-" + "B".repeat(63) + ".");
  assert.equal(othello.validState(end), true);
  assert.deepEqual(legalMoves(end), []);
  assert.equal(othello.action(end, 0, 63, 0), null);
  assert.equal(othello.validState("B" + end.slice(1)), false);
  assert.equal(othello.validState("-" + blackToMove.slice(1)), false);
});

test("keeps the forced-pass notice until the skipped side plays again", () => {
  const before = "WBBBBBBBB.BBBBBBW..BBBBWWB.BBBWWWBBBBWWWWBBBBWWWW...BWWWW..WWWWWW";
  const pass = othello.action(before, 1, 50, 0);
  const notice = othello.moveNotice(before, pass);
  assert.equal(notice, "B");
  assert.equal(othello.turn(pass, 0), 1);
  const resumed = othello.action(pass, 1, 8, 0);
  assert.equal(othello.turn(resumed, 0), 0);
  assert.equal(othello.moveNotice(pass, resumed, notice), "B");
  const moved = othello.action(resumed, 0, 16, 0);
  assert.equal(othello.moveNotice(resumed, moved, notice), undefined);
});

test("opening move tree matches standard Othello perft counts", () => {
  function count(state, depth) {
    if (depth === 0 || othello.finished(state)) return 1;
    return legalMoves(state).reduce((total, cell) => {
      return total + count(othello.action(state, othello.turn(state, 0), cell, 0), depth - 1);
    }, 0);
  }
  assert.deepEqual([1, 2, 3, 4, 5].map(depth => count(othello.initial(), depth)), [4, 12, 56, 244, 1396]);
});

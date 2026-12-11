import test from "node:test";
import assert from "node:assert/strict";
import * as go from "../docs/games/go/rules.js";
import { areaScore, positionKey } from "../docs/games/go/rules.js";

function position(black, white, next = 0) {
  const cells = Array(81).fill(".");
  for (const point of black) cells[point] = "B";
  for (const point of white) cells[point] = "W";
  const grid = cells.join("");
  return { grid, next, passes: 0, history: [positionKey(grid)] };
}

test("Black opens, with reversed seats on a rematch", () => {
  const start = go.initial();
  assert.ok(go.validState(start));
  assert.equal(start.grid.length, 361);
  assert.equal(go.action(start, 0, 360, 1), null);
  const moved = go.action(start, 1, 360, 1);
  assert.equal(moved.grid[360], "B");
  assert.equal(start.grid[360], ".");
  assert.equal(go.turn(moved, 1), 0);
  assert.equal(go.action(moved, 0, 360, 1), null);
  assert.equal(go.action(moved, 0, 361, 1), null);
  assert.equal(go.restart(go.initial(9)).grid.length, 81);
});

test("capture removes a group and creates liberties before the suicide check", () => {
  const group = position([0, 3, 11], [1, 2]);
  const result = go.action(group, 0, 10, 0);
  assert.ok(result);
  assert.equal(result.grid[1], ".");
  assert.equal(result.grid[2], ".");
  const surrounded = position([39, 41, 49], [40, 30, 32, 22]);
  const captured = go.action(surrounded, 0, 31, 0);
  assert.equal(captured.grid[40], ".");
  assert.equal(captured.grid[31], "B");
});

test("rejects suicide and coordinates outside the board", () => {
  const trapped = position([], [31, 39, 41, 49]);
  assert.equal(go.action(trapped, 0, 40, 0), null);
  for (const bad of [81, -1, 0.5, "12", {}, null]) {
    assert.equal(go.action(trapped, 0, bad, 0), null);
  }
});

test("positional superko rejects repeats, but a recapture after a threat can be legal", () => {
  const before = position([39, 41, 49], [40, 30, 32, 22]);
  const captured = go.action(before, 0, 31, 0);
  assert.equal(go.action(captured, 1, 40, 0), null);
  const threat = go.action(captured, 1, 0, 0);
  const answer = go.action(threat, 0, 1, 0);
  const recaptured = go.action(answer, 1, 40, 0);
  assert.equal(recaptured.grid[31], ".");
  assert.equal(recaptured.grid[40], "W");
  const previouslySeen = { ...answer, history: [positionKey(recaptured.grid), ...answer.history] };
  assert.equal(go.action(previouslySeen, 1, 40, 0), null);
});

test("two consecutive passes end the game; a placement resets the pass count", () => {
  const first = go.action(go.initial(), 0, "pass", 0);
  const moved = go.action(first, 1, 40, 0);
  assert.equal(moved.passes, 0);
  const passed = go.action(moved, 0, "pass", 0);
  const finished = go.action(passed, 1, "pass", 0);
  assert.ok(go.finished(finished));
  assert.equal(go.turn(finished, 0), null);
  assert.equal(go.action(finished, 0, 1, 0), null);
});

test("area scoring counts stones, surrounding empty regions and White's komi", () => {
  assert.deepEqual(areaScore(go.initial().grid), { B: 0, W: 7.5 });
  assert.deepEqual(areaScore(position([0], []).grid), { B: 81, W: 7.5 });
  assert.deepEqual(areaScore(position([0], [80]).grid), { B: 1, W: 8.5 });
  const border = Array.from({ length: 9 }, (_, i) => i * 9 + 4);
  assert.deepEqual(areaScore(position(border, [8]).grid), { B: 45, W: 8.5 });
});

test("deterministic playouts only yield valid snapshots and unique positions", () => {
  let board = go.initial(9);
  for (let move = 0; move < 100; move++) {
    const next = Array.from({ length: 81 }, (_, index) => go.action(board, go.turn(board, 0), (index * 17 + move * 23) % 81, 0))
      .find(Boolean);
    if (!next) break;
    board = next;
    assert.ok(go.validState(board));
    assert.equal(new Set(board.history).size, board.history.length);
  }
  assert.ok(board.history.length > 50);
});

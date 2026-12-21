import test from "node:test";
import assert from "node:assert/strict";
import { battleship } from "../docs/games/battleship/index.js";
import { action, initial, placement, empty, randomFleet, privateView, revealedFleet, validState, validView } from "../docs/games/battleship/rules.js";
import { format } from "../docs/js/protocol/messages.js";
import { actionFrom } from "../docs/js/transport/wire.js";

function fleetAt(offset) {
  return [0, 10, 20, 30, 40].reduce((grid, start) => placement(grid, start + offset, false), empty);
}
function startGame(starter) {
  let board = initial(starter);
  for (const seat of [starter, 1 - starter]) {
    board = action(board, seat, ["fleet", fleetAt(seat)]);
    board = action(board, seat, "confirm");
  }
  return board;
}

test("placement rejects overlap, crossing edges, incomplete fleet confirmation and out-of-turn play", () => {
  const board = initial(1);
  assert.equal(action(board, 1, [6, false]), null);
  assert.equal(action(board, 1, [60, true]), null);
  assert.equal(action(board, 0, [0, true]), null);
  assert.equal(action(board, 1, "confirm"), null);
  const next = action(board, 1, [0, true]);
  assert.ok(validState(next, 2));
  assert.equal(action(next, 1, [10, false]), null);
  assert.deepEqual(action(next, 1, "undo"), board);
  assert.equal(action(next, 1, ["fleet", ".".repeat(100)]), null);
});

test("views reveal only shots and sunk ships, remain valid and fit IRC lines", () => {
  let board = startGame(0);
  assert.equal(privateView(board, 0).enemy, empty);
  const enemy = board.fleets[1];
  for (const shot of [1, 2, 3, 4, 5]) {
    board = action(board, 0, shot);
    assert.equal(privateView(board, 0).enemy[shot], shot === 5 ? "A" : "x");
    const view = privateView(board, 0);
    for (let i = 0; i < 100; i++) if (board.shots[0][i] === ".") assert.equal(view.enemy[i], ".");
    assert.equal(JSON.stringify(view).includes(enemy), false);
    assert.ok(validView(view, 0, 2));
    const wire = format.view("#ircgames-0123456789abcdef", Number.MAX_SAFE_INTEGER, view);
    assert.ok(Buffer.byteLength(wire) + 128 < 512);
    board = action(board, 1, shot + 90);
    assert.ok(validState(board, 2));
  }
  assert.equal(action(board, 0, 1), null);
  assert.equal(action(board, 1, 0), null);
});

test("a complete game ends on the last hit, for either starter; views and bot actions stay valid", () => {
  for (const starter of [0, 1]) {
    let board = initial(starter);
    for (let turn = 0; turn < 204 && !battleship.finished(board); turn++) {
      const seat = board.active;
      const view = privateView(board, seat);
      assert.ok(validView(view, seat, 2));
      const moves = battleship.botMoves(view, seat, starter);
      const move = battleship.botLevels.medium({ view, moves, pick: () => 0 });
      assert.notEqual(actionFrom(JSON.stringify(move)), undefined);
      board = action(board, seat, move);
      assert.ok(validState(board, 2));
    }
    assert.ok(battleship.finished(board));
    for (const seat of [0, 1]) assert.ok(validView(privateView(board, seat), seat, 2));
    assert.equal(action(board, 0, 99), null);
  }
  for (let i = 0; i < 20; i++) assert.ok(validState(action(initial(0), 0, ["fleet", randomFleet()]), 2));
});

test("the last ship placed turns around its first cell, and only when it fits", () => {
  const board = initial(1);
  const next = action(board, 1, [0, false]);
  const turned = action(next, 1, "flip");
  assert.deepEqual([...turned.fleets[1]].flatMap((v, i) => v === "A" ? [i] : []), [0, 10, 20, 30, 40]);
  assert.deepEqual(action(turned, 1, "flip"), next);
  assert.ok(validState(turned, 2));
  assert.equal(action(board, 1, "flip"), null);
  const low = action(action(board, 1, [70, false]), 1, "flip");
  assert.deepEqual([...low.fleets[1]].flatMap((v, i) => v === "A" ? [i] : []), [50, 60, 70, 80, 90]);
  const boxed = action(action(board, 1, ["fleet", randomFleet()]), 1, "flip");
  assert.ok(boxed === null || validState(boxed, 2));
});

test("the loser sees the whole enemy fleet at the end, and nobody sees it before", () => {
  let board = startGame(0);
  assert.equal("reveal" in privateView(board, 1), false);
  for (const cell of [...board.fleets[1]].flatMap((v, i) => v === "." ? [] : [i])) {
    if (board.active === 1) board = action(board, 1, [...board.shots[1]].indexOf("."));
    board = action(board, 0, cell);
  }
  assert.equal(board.winner, 0);
  const lost = privateView(board, 1);
  assert.ok(validView(lost, 1, 2));
  assert.equal(revealedFleet(lost), board.fleets[0]);
  assert.ok(validView(privateView(board, 0), 0, 2));
  assert.equal(validView({ ...lost, reveal: "---------------" }, 1, 2), false);
  assert.ok(Buffer.byteLength(format.view("#ircgames-0123456789abcdef", Number.MAX_SAFE_INTEGER, lost)) + 128 < 512);
});

import test from "node:test";
import assert from "node:assert/strict";
import { mill } from "../docs/games/mill/index.js";
import { createEngine, loadTables, tableNames } from "../docs/games/mill/expert.js";
import { LOSS, countMen, positionAt, tableIndex } from "../docs/games/mill/tables.js";
import { action, apply, drawLimit, initial, legalMoves, onBoard, result, validLastMove, validState,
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

test("all bot levels make legal moves and public state remains valid throughout a match", async () => {
  const opening = initial();
  const moves = legalMoves(opening);
  for (const policy of Object.values(mill.botLevels)) {
    const move = await policy({ view: opening, moves, pick: () => 0 });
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

test("the endgame tables agree with the rules, one move ahead", async () => {
  const tables = await loadTables();
  const masks = state => [state.color, 1 - state.color].map(color => onBoard(state, color).reduce((mask, point) => mask | 1 << point, 0));
  const read = state => {
    if (result(state) !== null) return LOSS; // the side to move has lost
    const [me, other] = masks(state), men = [countMen(me), countMen(other)];
    return tables[men.join("")][tableIndex(me, other, ...men)];
  };
  for (const name of tableNames) for (let i = 0; i < 400; i++) {
    const table = tables[name];
    let index = Math.floor(Math.random() * table.length);
    for (let tries = 0; i % 2 && !table[index] && tries < 5000; tries++) index = Math.floor(Math.random() * table.length);
    const [me, other] = positionAt(index, Number(name[0]), Number(name[1]));
    const state = { squares: Array.from({ length: 24 }, (_, p) => me >> p & 1 ? "w" : other >> p & 1 ? "b" : ".").join(""), reserve: [0, 0], color: 0, quiet: 0 };
    let win = Infinity, loss = 0, draw = false;
    if (result(state) === null) for (const move of legalMoves(state)) {
      const value = read(apply(state, move)), plies = move.length === 3 ? 1 : 1 + value % LOSS;
      if (value >= LOSS) win = Math.min(win, plies); else if (value) loss = Math.max(loss, plies); else draw = true;
    }
    assert.equal(table[index], win <= drawLimit ? win : draw || loss > drawLimit ? 0 : LOSS + loss, `${name} ${state.squares}`);
  }
});

test("the expert closes a mill, blocks one, and wins a won ending in time", async () => {
  const engine = createEngine(await loadTables());
  const best = (state, options) => engine.choose(state, legalMoves(state), { timeMs: 150, ...options }).move;
  assert.deepEqual(best({ squares: "ww......bb..............", reserve: [7, 7], color: 0, quiet: 0 }).slice(0, 2), [-1, 2]);
  assert.deepEqual(best({ squares: "w.......bb......w.......", reserve: [6, 7], color: 0, quiet: 0 }, { depth: 6 }).slice(0, 2), [-1, 10]);
  // Three against three, 26 plies from the end at most: the winner wins, whatever the other does.
  const table = (await loadTables())["33"];
  for (let game = 0; game < 10; game++) {
    let index;
    do index = Math.floor(Math.random() * table.length); while (!table[index] || table[index] >= LOSS);
    const [me, other] = positionAt(index, 3, 3);
    let state = { squares: Array.from({ length: 24 }, (_, p) => me >> p & 1 ? "w" : other >> p & 1 ? "b" : ".").join(""), reserve: [0, 0], color: 0, quiet: 0 };
    for (let left = table[index]; left > 0; left--) {
      const moves = legalMoves(state);
      state = apply(state, state.color ? moves[Math.floor(Math.random() * moves.length)] : best(state));
      if (result(state) !== null) break;
    }
    assert.equal(result(state), 0);
  }
});

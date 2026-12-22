import test from "node:test";
import assert from "node:assert/strict";
import { games } from "../docs/games/index.js";
import { searchMove } from "../docs/games/go/mcts.js";
import { useSearch } from "../docs/games/go/bot.js";
import { botDecision, botLevels } from "../docs/js/table/bots.js";

// Node has no Worker: the bots search here.
useSearch(searchMove);
const go = games.go;
const legal = (board, seat = go.turn(board, 0)) => go.botMoves(board).filter(move => go.action(board, move, { seat, starter: 0 }) !== null);
const boardOf = (rows, next = 0) => {
  const grid = rows.join("");
  return { grid, next, passes: 0, history: [go.initial({ options: { size: 9 } }).history[0]] };
};

test("go offers random, easy, medium and strong, once each, and starts on 9×9", () => {
  assert.deepEqual(botLevels(go), ["random", "easy", "medium", "strong"]);
  assert.equal(go.options.find(option => option.id === "size").default, 9);
});

// Black to move: the white stone at the centre has one liberty left, at 31 (row 3,
// column 4): every level but random takes it.
const atari = boardOf([
  ".........",
  ".........",
  ".........",
  ".........",
  "...BWB...",
  "....B....",
  ".........",
  ".........",
  ".........",
]);

// (The searching levels only take it when it matters: here black wins with any move,
// so they may well play elsewhere. The test below has one that matters.)
for (const level of ["easy"]) {
  test(`go, ${level}: it takes a stone left in atari`, async () => {
    const moves = legal(atari);
    // Easy slips one move in five: with pick always 1 it never slips.
    const move = await go.botLevels[level]({ game: go, view: atari, seat: 0, starter: 0, moves, pick: n => Math.min(1, n - 1) });
    assert.equal(move, 31);
  });
}

test("go: a bot passes after the other player when it is ahead, and when behind takes what wins", async () => {
  // Black owns the left side, white the right: black is ahead (komi aside, 45 to 36).
  const rows = Array.from({ length: 9 }, () => "BBBBBWWWW");
  const ahead = { ...boardOf(rows), next: 0, passes: 1 };
  for (const level of ["easy", "medium", "strong"]) {
    const move = await go.botLevels[level]({ game: go, view: ahead, seat: 0, starter: 0, moves: legal(ahead), pick: () => 1 });
    assert.equal(move, "pass", level);
  }
  // White to move, behind even with komi (43.5 to 45), after black passed. Black's
  // stones are one chain whose last liberty is the open point, 38: white does not pass,
  // it takes the lot.
  const open = rows.map((row, index) => index === 4 ? "BB.BBWWWW" : row);
  const behind = { ...boardOf(open), next: 1, passes: 1 };
  for (const level of ["medium", "strong"]) {
    const move = await go.botLevels[level]({ game: go, view: behind, seat: 1, starter: 0, moves: legal(behind, 1), pick: () => 1 });
    assert.equal(move, 38, level);
  }
});

test("go: the random bot passes once the other player has, so the game ends", () => {
  const board = { ...go.initial({ options: { size: 9 } }), passes: 1 };
  assert.equal(go.botLevels.random({ view: board, moves: legal(board), pick: () => 0 }), "pass");
});

test("go: the search answers a point among the candidates, quickly", () => {
  const empty = ".".repeat(81);
  const result = searchMove({ grid: empty, next: 0 }, [30, 40, 50], { timeMs: 100 });
  assert.ok([30, 40, 50].includes(result.move));
  assert.ok(result.playouts > 50);
});

test("go: a searching bot that is ahead on a settled board passes first, and the table lets it", async () => {
  const settled = boardOf(["B.BBBWW.W", ...Array.from({ length: 7 }, () => "BBBBBWWWW"), "B.BBBWW.W"]);
  for (const level of ["medium", "strong"]) {
    const move = await botDecision({ game: go, board: settled, seat: 0, starter: 0, level, policy: go.botLevels[level], pick: n => n - 1,
      accepts: other => go.action(settled, other, { seat: 0, starter: 0 }) !== null });
    assert.equal(move, "pass", level);
  }
  // Easy and random never pass first while they have a point to play.
  const start = go.initial({ options: { size: 9 } });
  for (const level of ["random", "easy"]) {
    assert.notEqual(go.botLevels[level]({ view: start, moves: legal(start), pick: () => 0 }), "pass", level);
  }
});

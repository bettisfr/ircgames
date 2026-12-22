import assert from "node:assert/strict";
import test from "node:test";
import { applyCardMove, finished, playableCards, startDeal } from "../docs/games/cards/rules.js";
import { privateView, validBoard, validView } from "../docs/games/cards/views.js";
import { emptyScores, leader, scoreSides, sideOf, standings } from "../docs/games/cards/scoring.js";

// Plays a deal out, each seat its first playable card.
function playOut(kind, board) {
  let state = board;
  while (state.turn !== null) {
    const seat = state.turn;
    state = applyCardMove(kind, state, seat, playableCards(kind, state.hands[seat], state.table)[0]);
  }
  return state;
}

test("scores go per side in the games so far, per player in traversone", () => {
  assert.equal(scoreSides("tressette", 4), 2);
  assert.equal(scoreSides("briscola", 2), 2);
  assert.equal(scoreSides("traversone", 4), 4);
  assert.deepEqual(emptyScores("traversone", 4), [0, 0, 0, 0]);
  assert.equal(sideOf(3), 1);
  assert.equal(sideOf(3, 4), 3);
  assert.equal(leader([3, 9, 9, 1]), null);
  assert.equal(leader([3, 9, 2, 1]), 1);
  assert.deepEqual(standings([3, 9, 2, 9]), [1, 3, 0, 2]);
});

test("a trick deal scored per player keeps each seat's cards and points", () => {
  const board = playOut("traversone", startDeal("traversone", 4, 0, [0, 0, 0, 0]));
  assert.equal(board.won.length, 4);
  assert.equal(board.breakdown.length, 4);
  assert.equal(board.scores.length, 4);
  assert.equal(board.won.flat().length, 40);
  // Thirds of points: 32 in the cards, rounded down per player, a point for the last
  // trick: at most 11 in all (33 on a cappotto, traversone.js).
  const total = board.scores.reduce((sum, score) => sum + score, 0);
  assert.ok((total >= 8 && total <= 11) || total === 33, String(total));
  assert.ok(validBoard(board, 4, "traversone"));
  for (let seat = 0; seat < 4; seat++) assert.ok(validView("traversone", privateView("traversone", board, seat), seat, 4));
  // The same board is not a valid one for a game scored by teams.
  assert.ok(!validBoard(board, 4, "tressette"));
  const view = privateView("traversone", board, 0);
  assert.ok(!validView("tressette", view, 0, 4));
  // The fewest points win: a tie for the fewest plays on.
  assert.equal(finished("traversone", [21, 3, 21, 3], board.breakdown, 21), false);
  assert.equal(finished("traversone", [22, 5, 21, 3], board.breakdown, 21), true);
  assert.equal(finished("traversone", [20, 5, 19, 3], board.breakdown, 21), false);
});

test("teams keep two scores: tressette for four is unchanged", () => {
  const board = playOut("tressette", startDeal("tressette", 4, 0));
  assert.equal(board.won.length, 2);
  assert.equal(board.scores.length, 2);
  assert.ok(validBoard(board, 4, "tressette"));
  assert.ok(!validBoard({ ...board, scores: [0, 0, 0, 0] }, 4, "tressette"));
  assert.ok(validView("tressette", privateView("tressette", board, 1), 1, 4));
});

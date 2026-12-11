import test from "node:test";
import assert from "node:assert/strict";
import * as chess from "../docs/games/chess/rules.js";
import { initialChessState } from "../docs/games/chess/rules.js";
import { Chess } from "../docs/games/chess/vendor/chess.js/engine.mjs";

function play(state, moves, starter = 0) {
  for (const move of moves) {
    const next = chess.action(state, chess.turn(state, starter), move, starter);
    assert.ok(next, `Rejected legal move ${move} in ${state.fen}`);
    assert.ok(chess.validState(next), `Invalid state after ${move}`);
    state = next;
  }
  return state;
}

test("initial position, legal opening moves, and rematch seat rotation", () => {
  const start = chess.initial();
  assert.ok(chess.validState(start));
  assert.equal(chess.turn(start, 0), 0);
  assert.equal(chess.turn(start, 1), 1);
  assert.equal(chess.action(start, 0, "e2e4", 1), null);
  const position = play(start, ["e2e4", "e7e5"], 1);
  assert.equal(chess.turn(position, 1), 1);
  assert.equal(chess.markForSeat(0, 1), 1);
  assert.equal(new Chess(position.fen).get("e5").color, "b");
  assert.notEqual(start.fen, position.fen);
});

test("rejects malformed, impossible, and wrong-color moves", () => {
  const start = chess.initial();
  for (const move of ["", "e4", "e2e5", "a1a4", "e7e5", "e2e4q", "0000", "claim", "claim:e2e4", {}]) {
    assert.equal(chess.action(start, 0, move, 0), null, String(move));
  }
  assert.equal(chess.action(start, -1, "e2e4", 0), null);
  assert.equal(chess.validState({ fen: "broken", positions: {} }), false);
  assert.equal(chess.validState({ ...start, positions: {} }), false);
});

test("opening move tree agrees with standard perft totals", () => {
  const initial = chess.initial();
  let total = 0;
  let replies = 0;
  const engine = new Chess(initial.fen);
  const legal = engine.moves({ verbose: true });
  assert.equal(legal.length, 20);
  for (const { from, to } of legal) {
    const position = play(initial, [from + to]);
    const opponent = new Chess(position.fen);
    const options = opponent.moves({ verbose: true });
    replies += options.length;
    for (const move of options) {
      const afterReply = play(position, [move.from + move.to]);
      total += new Chess(afterReply.fen).moves().length;
    }
  }
  assert.equal(replies, 400);
  assert.equal(total, 8902);
});

test("castling is legal when available and illegal through check", () => {
  const start = initialChessState("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const after = play(start, ["e1g1", "e8c8"]);
  const board = new Chess(after.fen);
  assert.equal(board.get("g1").type, "k");
  assert.equal(board.get("f1").type, "r");
  assert.equal(board.get("c8").type, "k");
  assert.equal(board.get("d8").type, "r");
  assert.equal(after.fen.split(" ")[2], "-");

  const attacked = initialChessState("r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1");
  assert.equal(chess.action(attacked, 0, "e1g1", 0), null);
});

test("en passant removes the passed pawn and expires after another move", () => {
  const position = play(chess.initial(), ["e2e4", "a7a6", "e4e5", "d7d5"]);
  const captured = new Chess(play(position, ["e5d6"]).fen);
  assert.equal(captured.get("d5"), undefined);
  assert.equal(captured.get("d6").color, "w");

  const declined = play(position, ["g1f3", "a6a5"]);
  assert.equal(chess.action(declined, 0, "e5d6", 0), null);
});

test("all promotion choices are valid and promotion is required", () => {
  const start = initialChessState("7k/P7/8/8/8/8/8/4K3 w - - 0 1");
  assert.equal(chess.action(start, 0, "a7a8", 0), null);
  for (const type of "qrbn") {
    const board = new Chess(play(start, ["a7a8" + type]).fen);
    assert.equal(board.get("a8").type, type);
  }
});

test("checkmate, stalemate, and insufficient material stop play", () => {
  const mate = play(chess.initial(), ["f2f3", "e7e5", "g2g4", "d8h4"]);
  assert.ok(chess.finished(mate));
  assert.equal(chess.action(mate, 0, "a2a3", 0), null);
  assert.ok(chess.finished(initialChessState("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")));
  assert.ok(chess.finished(initialChessState("7k/8/8/8/8/8/8/K7 w - - 0 1")));
});

test("repetition can be claimed before or after a move and fivefold ends automatically", () => {
  const cycle = ["g1f3", "g8f6", "f3g1", "f6g8"];
  const before = play(chess.initial(), [...cycle, ...cycle.slice(0, 3)]);
  const prospective = play(before, ["claim:f6g8"]);
  assert.equal(prospective.fen, before.fen, "Claim does not play the proposed move");
  assert.equal(prospective.claimedDraw, "Threefold repetition");
  assert.ok(chess.finished(prospective));

  const repeated = play(before, ["f6g8"]);
  assert.equal(chess.finished(repeated), false);
  const claimed = play(repeated, ["claim"]);
  assert.ok(chess.finished(claimed));

  const fivefold = play(repeated, [...cycle, ...cycle]);
  assert.ok(chess.finished(fivefold));
  assert.equal(fivefold.claimedDraw, undefined, "Fivefold is automatic");
});

test("fifty-move claims and the automatic seventy-five-move draw", () => {
  const claimable = initialChessState("7k/8/8/8/8/8/8/R3K3 w - - 99 100");
  assert.equal(chess.action(claimable, 0, "claim", 0), null);
  const byMove = play(claimable, ["claim:a1a2"]);
  assert.equal(byMove.claimedDraw, "Fifty-move rule");
  const after = play(claimable, ["a1a2"]);
  assert.equal(chess.finished(after), false);
  assert.ok(chess.finished(play(after, ["claim"])));

  const automatic = initialChessState("7k/8/8/8/8/8/8/R3K3 w - - 149 100");
  assert.ok(chess.finished(play(automatic, ["a1a2"])));
});

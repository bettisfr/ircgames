import test from "node:test";
import assert from "node:assert/strict";
import { games } from "../docs/games/index.js";
import { botDecision, randomPolicy } from "../docs/js/table/bots.js";

// What a policy is shown, so a test can check it never sees what its seat may not.
const recording = seen => args => { seen.push(args); return args.moves[0]; };

test("a card bot's policy sees only its own seat's view and legal moves", () => {
  const game = games.briscola;
  const board = game.initial({ seats: 2, starter: 1 });
  const seen = [];
  const move = botDecision({ game, board, seat: 1, starter: 1, accepts: candidate => game.action(board, candidate, { seat: 1 }) !== null, policy: recording(seen) });
  const [{ view, moves }] = seen;
  assert.deepEqual(view, game.privateView(board, 1));
  // Its own hand is there; the other player's hand is not, anywhere in the view.
  assert.deepEqual(view[4], board.hands[1]);
  assert.ok(!JSON.stringify(view).includes(JSON.stringify(board.hands[0])));
  assert.deepEqual([...moves].sort(), [...board.hands[1]].sort());
  assert.ok(board.hands[1].includes(move));
});

test("a policy chooses only among the moves the rules accept, and the fallback covers none", () => {
  const game = games.go;
  const board = game.initial({ options: { size: 9 } });
  const all = botDecision({ game, board, seat: 0, starter: 0, accepts: () => true, policy: randomPolicy(() => 0) });
  assert.equal(all, 0);
  const none = botDecision({ game, board, seat: 0, starter: 0, accepts: () => false, policy: () => assert.fail("no policy call without moves") });
  assert.equal(none, "pass");
});

test("games may label their options for the heading", () => {
  assert.equal(games.go.optionsLabel({ size: 9 }), "9×9");
  assert.equal(games.tris.optionsLabel, undefined);
});

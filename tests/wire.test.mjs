import test from "node:test";
import assert from "node:assert/strict";
import { actionFrom, decodeSnapshot, encodeSnapshot, SNAPSHOT_CHUNK_SIZE, topicFor } from "../docs/js/transport/wire.js";

test("small boards fit in an IRC topic, large boards keep bounded metadata", () => {
  const state = { v: 1, rev: 9, game: "tris", host: "player", players: ["player", "guest"], board: ".OX......", lastMove: 2 };
  assert.deepEqual(JSON.parse(topicFor(state)), state);
  const longer = { ...state, board: { history: "x".repeat(4000) } };
  const topic = JSON.parse(topicFor(longer));
  assert.equal(topic.remote, true);
  assert.equal(topic.board, undefined);
  assert.equal(topic.lastMove, undefined);
  assert.equal(topic.rev, state.rev);
});

test("snapshots split into IRC-sized chunks and recover Unicode and history losslessly", () => {
  const state = { board: "é●".repeat(2800), moves: Array(200).fill(["pass", 2]) };
  const slices = encodeSnapshot(state);
  assert.ok(slices.length > 20);
  assert.ok(slices.every(part => part.length <= SNAPSHOT_CHUNK_SIZE));
  assert.deepEqual(JSON.parse(decodeSnapshot(slices)), state);
  assert.equal(decodeSnapshot(["#"]), null);
  assert.deepEqual(encodeSnapshot({ board: "x".repeat(200000) }), []);
});

test("actions accept compact strings, numbers, arrays and reject invalid or oversized JSON", () => {
  assert.equal(actionFrom("0"), 0);
  assert.equal(actionFrom('"pass"'), "pass");
  assert.deepEqual(actionFrom("[9, 18, 27]"), [9, 18, 27]);
  assert.equal(actionFrom("not-json"), undefined);
  assert.equal(actionFrom(JSON.stringify("a".repeat(161))), undefined);
});

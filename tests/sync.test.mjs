import test from "node:test";
import assert from "node:assert/strict";
import { publicSync } from "../docs/js/table/sync/public.js";
import { privateSync } from "../docs/js/table/sync/private.js";
import { parse } from "../docs/js/protocol/messages.js";
import { encodeSnapshot } from "../docs/js/transport/wire.js";

const room = "#ircgames-0123456789abcdef";
const players = ["hostess", "visitor"];

test("a card guest waits for its view when the topic announces a newer revision", () => {
  const sync = privateSync();
  const playing = { rev: 5, board: [0], players };
  assert.equal(sync.topicUpdate({ rev: 6, board: [1] }, playing), "ignore", "a topic never carries a board");
  assert.equal(sync.topicUpdate({ rev: 6, remote: true }, playing), "await");
  assert.equal(sync.topicUpdate({ rev: 5, remote: true }, playing), "ignore");
  assert.equal(sync.topicUpdate({ rev: 6, remote: true }, playing, { rev: 6 }), "ignore", "already waiting for it");
  assert.equal(sync.topicUpdate({ rev: 1, board: null }, null), "apply", "the waiting room");
});

test("a card guest accepts only the view the host sent for the awaited revision", () => {
  const sync = privateSync();
  const incoming = { rev: 6, host: "hostess", players, remote: true, board: undefined };
  const readState = json => JSON.parse(json);
  const view = { room, rev: 6, view: [1, 2] };
  const accept = changes => sync.acceptView({ incoming, nick: "visitor", room, sender: "hostess", view, readState, ...changes });
  assert.deepEqual(accept({}).board, [1, 2]);
  assert.equal(accept({}).remote, undefined);
  assert.equal(accept({ sender: "visitor" }), null);
  assert.equal(accept({ view: { ...view, rev: 5 } }), null);
  assert.equal(accept({ view: { ...view, room: "#ircgames-ffffffffffffffff" } }), null);
  assert.equal(accept({ nick: "outsider" }), null);
});

test("a board guest rebuilds a snapshot from chunks in any order and rejects foreign ones", () => {
  const sync = publicSync();
  const state = { host: "hostess", players, rev: 3, board: "x".repeat(2000) };
  const chunks = encodeSnapshot(state);
  const request = { id: "fedcba9876543210", rev: 3, parts: new Map() };
  const part = index => ({ room, request: request.id, rev: 3, index, total: chunks.length, chunk: chunks[index] });
  const collect = changes => sync.collectPart({ request, state, room, sender: "hostess", part: part(0), now: 1, ...changes });
  assert.equal(collect({ sender: "visitor" }), null);
  assert.equal(collect({ part: { ...part(0), request: "0000000000000000" } }), null);
  assert.equal(request.parts.size, 0);
  let complete;
  for (const index of [...chunks.keys()].reverse()) complete = collect({ part: part(index) });
  assert.deepEqual(JSON.parse(complete.json), state);
  assert.equal(complete.rev, 3);
});

test("a board guest replays only the host's step for the next revision", () => {
  const sync = publicSync();
  const state = { host: "hostess", players, rev: 3, board: "...." };
  const moveChanges = (sender, action) => ({ board: `${sender}:${action}`, lastMove: action });
  const replay = changes => sync.replayStep({ state, nick: "visitor", sender: "hostess", step: { rev: 4, sender: "visitor", action: 2 }, moveChanges, ...changes });
  assert.deepEqual(replay({}), { ...state, board: "visitor:2", lastMove: 2, rev: 4 });
  assert.equal(replay({ sender: "visitor" }), null);
  assert.equal(replay({ step: { rev: 5, sender: "visitor", action: 2 } }), null);
  assert.equal(replay({ nick: "hostess" }), null, "the host already applied its own move");
});


test("long private views are sent only to their player and reassembled for the matching revision", () => {
  const sync = privateSync();
  const view = ["x".repeat(900)];
  const sent = [];
  const incoming = { room, rev: 9, host: "hostess", players, remote: true };
  sync.answer({ room, state: { rev: 9, players, board: {} }, game: { privateView: () => view },
    message: (peer, text) => sent.push([peer, text]) }, "visitor");
  assert.ok(sent.length > 1);
  assert.ok(sent.every(([peer, text]) => peer === "visitor" && text.length <= 370));
  const parts = sent.map(([, text]) => parse(text));
  assert.equal(sync.collectViewPart({ incoming, room, sender: "visitor", part: parts[0] }), null);
  assert.equal(sync.collectViewPart({ incoming, room, sender: "hostess", part: { ...parts[0], rev: 8 } }), null);
  let complete;
  for (const part of parts.reverse()) complete = sync.collectViewPart({ incoming, room, sender: "hostess", part });
  assert.deepEqual(complete, { room, rev: 9, view });
});

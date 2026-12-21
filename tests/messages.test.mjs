import test from "node:test";
import assert from "node:assert/strict";
import { format, parse } from "../docs/js/protocol/messages.js";

const room = "#ircgames-0123456789abcdef";
const id = "fedcba9876543210";

test("every message type survives a format and parse round trip", () => {
  const cases = [
    [format.find(id, "chess"), { type: "find", request: id, game: "chess" }],
    [format.table(id, room, { v: 1, rev: 0 }), { type: "table", request: id, room, state: '{"v":1,"rev":0}' }],
    [format.seat(), { type: "seat", team: undefined }],
    [format.seat(1), { type: "seat", team: "1" }],
    [format.move(7, [9, 18]), { type: "move", rev: 7, action: [9, 18] }],
    [format.move(0, "pass"), { type: "move", rev: 0, action: "pass" }],
    [format.privateMove(room, 7, [9, 18]), { type: "privateMove", room, rev: 7, action: [9, 18] }],
    [format.again(3), { type: "again", round: 3 }],
    [format.step(8, "guest", 4), { type: "step", rev: 8, sender: "guest", action: 4 }],
    [format.chat(room, "ciao a tutti"), { type: "chat", room, text: "ciao a tutti" }],
    [format.sync(room, id), { type: "sync", room, request: id }],
    [format.part(room, id, 12, 2, 5, "ab+/="), { type: "part", room, request: id, rev: 12, index: 2, total: 5, chunk: "ab+/=" }],
    [format.view(room, 4, { hand: ["1B"] }), { type: "view", room, rev: 4, view: { hand: ["1B"] } }],
  ];
  for (const [text, expected] of cases) assert.deepEqual(parse(text), expected, text);
});

test("parse rejects other protocols, unknown types and malformed fields", () => {
  for (const text of [
    undefined, "", "hello", "ig2 find " + id + " chess", "ig1 unknown", "ig1 constructor",
    "ig1 find short chess", "ig1 table nothex " + room + " {}",
    "ig1 move 03 4", "ig1 move x 4", "ig1 move 3", "ig1 move 3 not-json", `ig1 move 3 ${JSON.stringify("a".repeat(161))}`,
    "ig1 privateMove invalid 3 4", `ig1 privateMove ${room} 03 4`, `ig1 privateMove ${room} 3 not-json`,
    "ig1 again", "ig1 again x",
    "ig1 step x guest 4", "ig1 step 3 guest", "ig1 step 3 guest {",
    "ig1 chat " + room, "ig1 sync " + room + " short", "ig1 sync " + room + " " + id + " extra",
    `ig1 part ${room} ${id} 1 0 1 !!`, `ig1 view ${room} 1 {`, `ig1 view ${room} x {}`,
  ]) {
    assert.equal(parse(text), null, String(text));
  }
});

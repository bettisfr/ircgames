import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { qrModules } from "../docs/js/ui/qr.js";

const print = rows => createHash("sha256").update(rows.map(row => row.map(Number).join("")).join("\n")).digest("hex").slice(0, 16);

test("the codes are those two readers (zxing-cpp, OpenCV) have checked, one for each version", () => {
  assert.deepEqual([14, 26, 42, 62, 84, 106, 122, 152, 180, 213].map(length => {
    const rows = qrModules("https://x/".padEnd(length, "aB3?=&#-"));
    return [(rows.length - 17) / 4, print(rows)];
  }), [
    [1, "32353d63219168e6"],
    [2, "8ffaf8ab10492795"],
    [3, "a87128ba3e47cd74"],
    [4, "d78bd9cd5967aee8"],
    [5, "3cad8356ee8065be"],
    [6, "58b61ca5d0359564"],
    [7, "ca64f1b664a4e1d3"],
    [8, "6f6a30df98cd9702"],
    [9, "2b95c9882807cc7a"],
    [10, "6e94c66061b9554d"],
  ]);
});

test("a text too long for a code gives none", () => assert.equal(qrModules("x".repeat(214)), null));

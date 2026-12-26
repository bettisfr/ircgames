import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { language, setLanguage, t, testing } from "../docs/js/i18n.js";
import { games } from "../docs/games/index.js";

const { en, it } = testing.dictionaries;

test("English and Italian have the same texts", () => {
  assert.deepEqual(Object.keys(it).sort(), Object.keys(en).sort());
});

test("every key used in the interface exists, and every game has a title", () => {
  const files = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== "vendor") walk(path);
      else if (/\.(js|html)$/.test(entry.name)) files.push(path);
    }
  };
  walk("docs");
  const used = new Set();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const [, key] of source.matchAll(/\bt\(\s*"([\w.-]+)"/g)) used.add(key);
    for (const [, key] of source.matchAll(/data-i18n(?:-placeholder|-label)?="([\w.-]+)"/g)) used.add(key);
  }
  assert.ok(used.size > 100, `found ${used.size} keys`);
  for (const key of used) assert.ok(Object.hasOwn(en, key), key);
  for (const id of Object.keys(games)) assert.ok(Object.hasOwn(en, `game.${id}`), id);
});

test("texts fill in parameters, plurals and agreement", () => {
  const previous = language();
  setLanguage("it", { store: false });
  assert.equal(t("play.theirTurn", { name: "anna", mark: t("color.white") }), "Tocca ad anna\n(Bianco)");
  assert.equal(t("table.seatsOpen", { count: 1 }), "1 posto libero");
  assert.equal(t("cards.card", { rank: t("cards.rank", { rank: 1 }), suit: "Denari" }), "Asso di denari");
  assert.equal(t("chess.square", { square: "d1", white: true, piece: t("chess.piece.q"), type: "q" }), "d1, donna bianca");
  setLanguage("en", { store: false });
  assert.equal(t("table.seatsOpen", { count: 2 }), "2 seats open");
  assert.equal(t("chess.square", { square: "d1", color: t("color.white"), piece: t("chess.piece.q") }), "d1, white queen");
  assert.equal(t("missing.key"), "missing.key");
  setLanguage(previous, { store: false });
});

test("suggested nicknames are readable and always valid", async () => {
  const { readableName, testing: names } = await import("../docs/js/names.js");
  const { nicknamePattern } = await import("../docs/js/protocol/messages.js");
  const valid = new RegExp(`^${nicknamePattern}$`);
  // The longest words with the largest number still fit.
  for (const lang of ["it", "en"]) {
    for (let index = 0; index < 400; index++) {
      const name = readableName(Math.random, lang);
      assert.match(name, valid, name);
    }
  }
  const longest = list => Math.max(...list.map(word => (Array.isArray(word) ? word[0] : word).length));
  assert.ok(longest(names.italian.animals) + Math.max(...names.italian.adjectives.flat().map(word => word.length)) + 3 <= 16);
  assert.ok(longest(names.english.animals) + longest(names.english.adjectives) + 3 <= 16);
  assert.equal(readableName(() => 0, "it"), "volpe-astuta10");
  assert.equal(readableName(() => 0, "en"), "clever-fox10");
});

test("the end of a game is told to a player in the second person, by name to who watches", async () => {
  const { winText } = await import("../docs/js/ui/result.js");
  assert.equal(winText(1, 1, "Ann wins"), t("play.youWin"));
  assert.equal(winText(0, 1, "Ann wins"), t("play.youLose"));
  assert.equal(winText(-1, 1, "Ann wins"), "Ann wins");
});

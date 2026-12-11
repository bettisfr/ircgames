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
  assert.equal(t("play.theirTurn", { name: "anna", mark: t("color.white") }), "Tocca a anna (Bianco)");
  assert.equal(t("table.seatsOpen", { count: 1 }), "1 posto libero");
  assert.equal(t("cards.card", { rank: t("cards.rank", { rank: 1 }), suit: "Denari" }), "Asso di denari");
  assert.equal(t("chess.square", { square: "d1", white: true, piece: t("chess.piece.q"), type: "q" }), "d1, donna bianca");
  setLanguage("en", { store: false });
  assert.equal(t("table.seatsOpen", { count: 2 }), "2 seats open");
  assert.equal(t("chess.square", { square: "d1", color: t("color.white"), piece: t("chess.piece.q") }), "d1, white queen");
  assert.equal(t("missing.key"), "missing.key");
  setLanguage(previous, { store: false });
});

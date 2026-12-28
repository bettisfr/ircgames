import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const files = readdirSync("docs/games", { recursive: true }).map(String);
const saved = [.../^const botFiles = \[([\s\S]*?)\]/m.exec(readFileSync("docs/sw.js", "utf8"))[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);

test("the installed app saves every file the bots load beyond the pages' scripts", () => {
  const data = files.filter(file => /\.(json|bin|wasm)$/.test(file) || /-worker\.js$/.test(file));
  assert.deepEqual(data.filter(file => !saved.includes(file)), []);
  for (const file of saved) assert.ok(existsSync(join("docs/games", file)), file);
});

test("a worker's own modules are either in the pages or saved", () => {
  const page = readFileSync("docs/play.html", "utf8");
  const seen = new Set();
  const walk = file => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, path] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"?]+\.m?js)/g)) walk(normalize(join(dirname(file), path)));
  };
  files.filter(file => file.endsWith("-worker.js")).forEach(file => walk(join("docs/games", file)));
  assert.ok(seen.size > 4);
  for (const file of seen) assert.ok(saved.includes(file.replace("docs/games/", "")) || page.includes(`"${file.replace("docs", ".")}?v=`), file);
});

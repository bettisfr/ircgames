// Gives every local module and stylesheet of the site the same ?v= token, so a new
// release reaches browsers past GitHub Pages' ten-minute cache, and every module
// still has a single URL (a module imported under two URLs would load twice).
//
//   node scripts/version.mjs            uses the current date and time
//   node scripts/version.mjs <token>    uses the given token
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const docs = new URL("../docs/", import.meta.url).pathname;
const token = process.argv[2] ?? new Date().toISOString().slice(0, 16).replace(/\D/g, "");
if (!/^[\w-]+$/.test(token)) throw new Error(`Bad token: ${token}`);

const imports = /((?:from|import)\s*\(?\s*")(\.{1,2}\/[^"?]+\.js)(?:\?v=[\w-]+)?(")/g;
const tags = /((?:src|href)=")((?!https?:|\/\/)[^"?#]+\.(?:js|css))(?:\?v=[\w-]+)?(")/g;

async function* files(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && entry.name !== "vendor") yield* files(path);
    else if (entry.isFile() && /\.(js|html)$/.test(entry.name)) yield path;
  }
}

let changed = 0;
for await (const path of files(docs)) {
  const before = await readFile(path, "utf8");
  let after = before.replace(imports, (_, start, url, end) => `${start}${url}?v=${token}${end}`);
  if (path.endsWith(".html")) after = after.replace(tags, (_, start, url, end) => `${start}${url}?v=${token}${end}`);
  if (after !== before) {
    await writeFile(path, after);
    changed++;
  }
}
console.log(`?v=${token} in ${changed} files`);

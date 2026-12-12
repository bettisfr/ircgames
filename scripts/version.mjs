// Gives the site a new version so that a release reaches browsers past GitHub Pages'
// ten-minute cache, without version strings in the code.
//
// Modules import each other by plain paths ("./i18n.js"). Each page carries an import
// map, written here, that sends every module it can reach to "path?v=<token>": a new
// token makes the browser fetch them all again, and each module keeps a single URL
// (a module imported under two URLs would load twice). The pages' own scripts and
// stylesheets carry the token directly.
//
//   node scripts/version.mjs            uses the current date and time
//   node scripts/version.mjs <token>    uses the given token
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

const docs = new URL("../docs/", import.meta.url).pathname;
const token = process.argv[2] ?? new Date().toISOString().slice(0, 16).replace(/\D/g, "");
if (!/^[\w-]+$/.test(token)) throw new Error(`Bad token: ${token}`);

const importPattern = /((?:from|import)\s*\(?\s*")(\.{1,2}\/[^"?]+\.m?js)(?:\?v=[\w-]+)?(")/g;
const specifiers = source => [...source.matchAll(importPattern)].map(match => match[2]);

async function* files(directory, pattern) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && entry.name !== "vendor") yield* files(path, pattern);
    else if (entry.isFile() && pattern.test(entry.name)) yield path;
  }
}

// Plain imports in every module.
let changed = 0;
for await (const path of files(docs, /\.js$/)) {
  const before = await readFile(path, "utf8");
  const after = before.replace(importPattern, (_, start, url, end) => `${start}${url}${end}`);
  if (after !== before) {
    await writeFile(path, after);
    changed++;
  }
}

// Every module a page reaches from its entry points, as paths inside docs.
async function reachable(entries) {
  const seen = new Set();
  const visit = async path => {
    if (seen.has(path)) return;
    seen.add(path);
    const source = await readFile(join(docs, path), "utf8");
    for (const specifier of specifiers(source)) await visit(relative(docs, resolve(docs, dirname(path), specifier)));
  };
  for (const entry of entries) await visit(entry);
  return [...seen].sort();
}

for await (const page of files(docs, /\.html$/)) {
  let html = await readFile(page, "utf8");
  const base = dirname(relative(docs, page));
  const local = url => `./${relative(base, url)}`;
  // Entry scripts become imports, so that the import map versions them too.
  html = html.replace(/<script type="module" src="(\.[^"?]+\.js)(?:\?v=[\w-]+)?"><\/script>/g,
    (_, url) => `<script type="module">import "${url}";</script>`);
  html = html.replace(/(<link rel="stylesheet" href="\.[^"?]+\.css)(?:\?v=[\w-]+)?(">)/g, `$1?v=${token}$2`);
  const entries = [...html.matchAll(/<script type="module">import "(\.[^"]+\.js)";<\/script>/g)]
    .map(match => relative(docs, resolve(docs, base, match[1])));
  if (!entries.length) continue;
  const modules = await reachable(entries);
  const imports = Object.fromEntries(modules.map(path => [local(path), `${local(path)}?v=${token}`]));
  const map = `<script type="importmap">\n${JSON.stringify({ imports }, null, 2).replace(/^/gm, "  ")}\n  </script>`;
  html = html.replace(/\n {2}<script type="importmap">[\s\S]*?<\/script>/, "");
  html = html.replace(/(\n {2}<script type="module">)/, `\n  ${map}$1`);
  await writeFile(page, html);
  changed++;
  console.log(`${relative(docs, page)}: ${modules.length} modules`);
}
console.log(`?v=${token} in ${changed} files`);

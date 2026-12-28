// Keeps a copy of the site on the device, so the installed app opens without a network.
//
// The network always comes first: the copy is used only when it cannot be reached, so
// nobody online stays on an old version. The two pages and all the scripts and styles
// they name (with their ?v= token, see scripts/version.mjs) are saved together, the
// pages last, so a copy never mixes two versions. Larger files, such as the engines and
// the bots' nets, are saved the first time a game asks for them, or all together once
// the site is installed.
const cacheName = "ircgames";
const pages = ["./", "./play.html"].map(path => new URL(path, self.registration.scope).href);

// What the bots load beyond the pages' own scripts (tests/pwa.test.mjs keeps the list whole).
const botFiles = [
  "cards/briscola-net.json",
  "cards/nets/briscola4.json",
  "cards/nets/scopa.json",
  "cards/nets/scopone-pairs.json",
  "cards/nets/traversone.json",
  "cards/nets/tressette-pairs.json",
  "cards/nets/tressette2.json",
  "cards/search-worker.js",
  "chess/vendor/stockfish/stockfish-19-lite-single.js",
  "chess/vendor/stockfish/stockfish-19-lite-single.wasm",
  "connect-four/connect-four-book.json",
  "connect-four/vendor/connect-four-ai/connect_four_ai_wasm.js",
  "connect-four/vendor/connect-four-ai/connect_four_ai_wasm_bg.wasm",
  "go/bot-worker.js",
  "go/mcts.js",
  "mill/endings.bin",
].map(path => new URL(`./games/${path}`, self.registration.scope).href);

// The address a request is kept under: a page's has no query and no index.html.
function keyOf(request) {
  const url = new URL(request.url);
  url.hash = "";
  if (request.mode === "navigate") {
    url.search = "";
    url.pathname = url.pathname.replace(/\/index\.html$/, "/");
  }
  return url.href;
}

const assetsOf = html => [...html.matchAll(/"(\.\/[^"\s]+\?v=[\w-]+)"/g)]
  .map(match => new URL(match[1], self.registration.scope).href);

async function saveSite() {
  const cache = await caches.open(cacheName);
  const fresh = await Promise.all(pages.map(async page => {
    const response = await fetch(page, { cache: "no-cache" });
    if (!response.ok) throw new Error(`${page}: ${response.status}`);
    return { page, response, html: await response.clone().text() };
  }));
  const wanted = new Set(fresh.flatMap(({ html }) => assetsOf(html)));
  const kept = new Set((await cache.keys()).map(request => request.url));
  await cache.addAll([...wanted].filter(url => !kept.has(url)));
  await Promise.all(fresh.map(({ page, response }) => cache.put(page, response)));
  // Earlier versions of the files just saved.
  const paths = new Set([...wanted].map(url => new URL(url).pathname));
  await Promise.all([...kept]
    .filter(url => !wanted.has(url) && paths.has(new URL(url).pathname) && !pages.includes(url))
    .map(url => cache.delete(url)));
  // The files without a token (nets, engines, pictures) may have changed too.
  await Promise.allSettled([...kept]
    .filter(url => !paths.has(new URL(url).pathname) && !pages.includes(url))
    .map(url => cache.add(new Request(url, { cache: "no-cache" }))));
}

async function saveBots() {
  const cache = await caches.open(cacheName);
  await Promise.allSettled(botFiles.map(async url => {
    if (!await cache.match(url)) await cache.add(url);
  }));
}

// A page came from the network: when it is not the one kept, save the site again.
async function refresh(page, response) {
  const kept = await (await caches.open(cacheName)).match(page);
  if (!kept || await kept.text() !== await response.text()) await saveSite();
}

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(saveSite());
});
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("message", event => {
  if (event.data === "save-bots") event.waitUntil(saveBots());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  const key = keyOf(request);
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.status === 200) {
        const copy = response.clone();
        const saving = pages.includes(key)
          ? refresh(key, copy)
          : caches.open(cacheName).then(cache => cache.put(key, copy));
        // Without room on the device the site goes on, only without its copy.
        event.waitUntil(saving.catch(() => {}));
      }
      return response;
    } catch (error) {
      // A worker's modules are asked for without the token the pages give them.
      const cache = await caches.open(cacheName);
      const kept = await cache.match(key) ?? await cache.match(key, { ignoreSearch: true });
      if (kept) return kept;
      throw error;
    }
  })());
});

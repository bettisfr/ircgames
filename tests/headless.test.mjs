import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The rules and the table workflow stay apart from the page: loading them pulls in no
// renderer, no translation and no DOM helper, so they run on their own (as in Node).
test("the game registry and the table workflow load without any web renderer", async () => {
  const loaded = [];
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const result = next(specifier, context);
      loaded.push(result.url);
      return result;
    },
  });
  try {
    const { games } = await import("../docs/games/index.js?headless");
    await import("../docs/js/table/core.js?headless");
    assert.ok(Object.keys(games).length >= 10);
    for (const game of Object.values(games)) assert.equal(game.render, undefined);
  } finally {
    hooks.deregister();
  }
  assert.ok(loaded.some(url => url.includes("/games/tris/rules.js")), "the hook saw the imports");
  const pageModules = loaded.filter(url => /\/(?:ui\.js|ui\/|i18n\.js|game-art\.js|games\/web\.js)(?:\?|$)/.test(url));
  assert.deepEqual(pageModules, []);
});

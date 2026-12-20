// Plays every game in real Chromium pages against a local IRC server (ircd.mjs):
// create a table, seat the guests, play, reload a guest mid-match and play on.
// Reports how far each table got and any page error.
//
//   npm install && npx playwright-core install chromium-headless-shell
//   npm run test:e2e -- [game ...]
//
// IRCGAMES_CHROMIUM selects another Chromium executable.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { startIrc } from "./ircd.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../docs");
const only = process.argv.slice(2);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const http = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)).replace(/^\/+/, "") || "index.html";
  try {
    const body = await readFile(join(root, path));
    response.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => http.listen(0, "127.0.0.1", resolve));
const irc = await startIrc(0);
const browser = await chromium.launch({ executablePath: process.env.IRCGAMES_CHROMIUM || undefined });
const base = `http://127.0.0.1:${http.address().port}`;
const ircUrl = `ws://127.0.0.1:${irc.port}/`;
const errors = [];
const results = [];

async function openPlayer(game, label, url = `${base}/play.html?irc=${encodeURIComponent(ircUrl)}#${game}`) {
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(`${game}/${label}: ${error.message}`));
  page.on("console", message => { if (message.type() === "error") errors.push(`${game}/${label} console: ${message.text()}`); });
  await page.goto(url);
  await page.getByText("Connected", { exact: true }).waitFor();
  return page;
}

const boardButtons = page => page.locator(["cell", "checkers-square", "chess-square", "chess-promotion-piece", "connect-four-column", "go-point", "othello-cell", "card-action"]
  .map(name => `#screen button.${name}:enabled, dialog[open] button.${name}:enabled`).join(", "));

async function playMove(pages) {
  for (let attempt = 0; attempt < 40; attempt++) {
    for (const page of pages) {
      if (!await boardButtons(page).count()) continue;
      // Scopa: with a choice of captures, the hand card stays selected and the
      // table cards are tapped until they make one; a chosen card is never retapped.
      const fresh = page.locator("#screen .card-surface button.card-action:enabled:not([aria-pressed=\"true\"])");
      for (let click = 0; click < 6 && await boardButtons(page).count(); click++) {
        await (await fresh.count() ? fresh : boardButtons(page)).first().click();
        await page.waitForTimeout(150);
      }
      return true;
    }
    await pages[0].waitForTimeout(250);
  }
  return false;
}

async function run(game, mode, seats) {
  const label = `${game} ${seats}p`;
  const pages = [await openPlayer(game, "host")];
  // The mode is a choice among the rules; one button creates.
  if (mode) await pages[0].locator(".table-pick .table-option-choice", { hasText: mode }).click();
  await pages[0].getByRole("button", { name: mode ? `Create ${mode}` : "Create", exact: true }).click();
  for (let seat = 1; seat < seats; seat++) {
    const guest = await openPlayer(game, `guest${seat}`);
    pages.push(guest);
    // The rules chosen on a game's page pick the open tables it lists.
    if (mode) await guest.locator(".table-pick .table-option-choice", { hasText: mode }).click();
    if (seats === 4) await guest.getByRole("button", { name: `Join Team ${seat % 2 ? "B" : "A"}`, exact: false }).first().click({ timeout: 15000 });
    else await guest.getByRole("button", { name: /^Enter table/ }).click({ timeout: 15000 });
  }
  await pages[0].getByText(`${seats}/${seats} players`).waitFor({ timeout: 15000 });
  await pages[0].getByRole("button", { name: "Start" }).click();
  let moves = 0;
  for (let i = 0; i < 4; i++) if (await playMove(pages)) moves++;
  // A guest reloads during the match and must recover the board.
  const guest = pages[1];
  await guest.reload();
  await guest.getByText("Connected", { exact: true }).waitFor();
  await guest.getByText("Recovering the game…").waitFor({ state: "detached", timeout: 20000 });
  await guest.locator("#screen .game-status, #screen .card-hand, #screen .card-match-heading").first().waitFor({ timeout: 20000 });
  for (let i = 0; i < 2; i++) if (await playMove(pages)) moves++;
  const rev = await pages[0].evaluate(() => JSON.parse(JSON.parse(sessionStorage.room).state).rev);
  results.push(`${label}: ${moves} turns played, host at rev ${rev}, guest recovered`);
  await Promise.all(pages.map(page => page.context().close()));
}

// The host copies the invitation link; whoever opens it sits straight at the table,
// and the tab title tells the opening player that it is their move.
async function invite() {
  const host = await openPlayer("chess", "invite-host");
  await host.getByRole("button", { name: "Create", exact: true }).click();
  await host.getByRole("button", { name: "Copy invite link" }).click();
  const field = host.locator(".table-invite-link");
  const link = await field.count() ? await field.inputValue() : await host.evaluate(() => navigator.clipboard.readText());
  const guest = await openPlayer("chess", "invite-guest", link);
  await host.getByText("2/2 players").waitFor({ timeout: 15000 });
  await host.getByRole("button", { name: "Start" }).click();
  // The opening seat is drawn: either player may be the first to move.
  await host.waitForFunction(() => JSON.parse(JSON.parse(sessionStorage.room).state).board !== null);
  const starter = await host.evaluate(() => JSON.parse(JSON.parse(sessionStorage.room).state).starter);
  const first = starter === 0 ? host : guest;
  await first.waitForFunction(() => document.title.startsWith("● Your turn"), null, { timeout: 10000 });
  const guestTitle = await guest.title();
  results.push(`invite: guest seated from the link, host title "${await host.title()}", guest title "${guestTitle}"`);
  await Promise.all([host, guest].map(page => page.context().close()));
}

const plan = [
  ["tris"], ["connect-four"], ["othello"], ["checkers"], ["chess"], ["go"],
  ["briscola", "1vs1", 2], ["briscola", "2vs2", 4], ["tressette", "1vs1", 2], ["tressette", "2vs2", 4],
  ["scopa", null, 2], ["scopone", null, 4],
].filter(([game]) => !only.length || only.includes(game));

for (const [game, mode = null, seats = 2] of plan) {
  try {
    await run(game, mode, seats);
  } catch (error) {
    results.push(`${game} ${seats}p: FAILED ${error.message.split("\n")[0]}`);
  }
}

if (!only.length || only.includes("invite")) {
  try {
    await invite();
  } catch (error) {
    results.push(`invite: FAILED ${error.message.split("\n")[0]}`);
  }
}

if (!only.length) {
  const page = await browser.newPage();
  page.on("pageerror", error => errors.push(`artwork: ${error.message}`));
  await page.goto(`${base}/artwork.html`);
  await page.waitForTimeout(1000);
  results.push(`artwork: ${await page.locator(".board-sample").count()} board samples`);
  await page.goto(`${base}/`);
  await page.waitForTimeout(1000);
  results.push(`catalog: ${await page.locator(".game-art").count()} previews`);
  await page.close();
}

console.log(results.join("\n"));
console.log(errors.length ? `ERRORS:\n${errors.join("\n")}` : "no page errors");
await browser.close();
await irc.close();
http.close();
process.exitCode = errors.length || results.some(line => line.includes("FAILED")) ? 1 : 0;

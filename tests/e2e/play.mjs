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
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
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

async function openPlayer(game, label) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(`${game}/${label}: ${error.message}`));
  page.on("console", message => { if (message.type() === "error") errors.push(`${game}/${label} console: ${message.text()}`); });
  await page.goto(`${base}/play.html?irc=${encodeURIComponent(ircUrl)}#${game}`);
  await page.getByText("Connected", { exact: true }).waitFor();
  return page;
}

const boardButtons = page => page.locator(["cell", "checkers-square", "chess-square", "chess-promotion-piece", "connect-four-column", "go-point", "othello-cell", "card-action"]
  .map(name => `#screen button.${name}:enabled, dialog[open] button.${name}:enabled`).join(", "));

async function playMove(pages) {
  for (let attempt = 0; attempt < 40; attempt++) {
    for (const page of pages) {
      if (!await boardButtons(page).count()) continue;
      for (let click = 0; click < 4 && await boardButtons(page).count(); click++) {
        await boardButtons(page).first().click();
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
  const create = pages[0].getByRole("button", { name: mode ? `Create ${mode}` : "Create", exact: true });
  await create.click();
  for (let seat = 1; seat < seats; seat++) {
    const guest = await openPlayer(game, `guest${seat}`);
    pages.push(guest);
    await guest.getByRole("button", { name: "Join", exact: true }).click();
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

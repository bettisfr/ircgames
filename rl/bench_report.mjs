// The data of docs/bots.html: node rl/bench_report.mjs results.jsonl [more.jsonl…]
// gathers what rl/bench_all.mjs measured, with the card-game matches measured before it
// (16–19 December 2026), and writes docs/js/bot-results.js.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// [game, seats, level, level below, score %, games, margin when the games were paired]
const earlier = [
  ["briscola", 2, "easy", "random", 78.3, 2000], ["briscola", 2, "medium", "easy", 69.6, 2000],
  ["briscola", 2, "strong", "medium", 67.8, 2000], ["briscola", 2, "expert", "strong", 57.7, 1008],
  ["briscola", 4, "easy", "random", 68.1, 2000], ["briscola", 4, "medium", "easy", 60.4, 2000],
  ["briscola", 4, "strong", "medium", 74.3, 2000], ["briscola", 4, "expert", "strong", 56.0, 1920],
  ["tressette", 2, "easy", "random", 72.7, 2000], ["tressette", 2, "medium", "easy", 59.2, 2000],
  ["tressette", 2, "strong", "medium", 87.4, 1000], ["tressette", 2, "expert", "strong", 79.2, 2000],
  ["tressette", 4, "easy", "random", 73.2, 2000], ["tressette", 4, "medium", "easy", 60.8, 4000, 1.5],
  ["tressette", 4, "strong", "medium", 72.3, 1000, 2.8], ["tressette", 4, "expert", "strong", 50.3, 1600, 2.5],
  ["scopa", 2, "easy", "random", 65.7, 2000], ["scopa", 2, "medium", "easy", 57.5, 2000],
  ["scopa", 2, "strong", "medium", 64.2, 2000], ["scopa", 2, "expert", "strong", 52.5, 2000],
  ["scopone", 4, "easy", "random", 89.5, 2000], ["scopone", 4, "medium", "easy", 72.6, 2000],
  ["scopone", 4, "strong", "medium", 66.8, 2000], ["scopone", 4, "expert", "strong", 54.9, 2000],
];
const round = value => Math.round(value * 10) / 10;
const results = earlier.map(([game, seats, a, b, score, games, margin]) => ({
  game, seats, a, b, score, games, earlier: true,
  margin: margin ?? round(196 * Math.sqrt(score * (100 - score) / 1e4 / games)),
}));

const matches = new Map();
for (const path of process.argv.slice(2).filter(existsSync)) {
  for (const line of readFileSync(path, "utf8").trim().split("\n").filter(Boolean).map(text => JSON.parse(text))) {
    const key = [line.game, line.seats, line.a, line.b].join(" ");
    const match = matches.get(key) ?? { ...line, pairs: [], cut: 0, stats: {} };
    match.pairs.push(...line.pairs);
    match.cut += line.cut;
    for (const [level, stat] of Object.entries(line.stats)) {
      const total = match.stats[level] ??= { moves: 0, ms: 0, max: 0 };
      total.moves += stat.moves;
      total.ms += stat.ms;
      total.max = Math.max(total.max, stat.max);
    }
    matches.set(key, match);
  }
}
// Levels measured and then taken off the site.
const gone = ({ game, a }) => a === "expert" && ["rubamazzo", "asso-pigliatutto", "traversone"].includes(game);
for (const { game, seats, a, b, pairs, cut, stats } of [...matches.values()].filter(match => !gone(match))) {
  const n = pairs.length, mean = pairs.reduce((x, y) => x + y, 0) / n;
  const deviation = Math.sqrt(pairs.reduce((x, y) => x + (y - mean) ** 2, 0) / Math.max(1, n - 1) / n);
  // With every pair alike the spread says nothing: three over n is the usual bound.
  const margin = deviation ? 196 * deviation : Math.min(50, 300 / n);
  results.push({ game, seats, a, b, score: round(100 * mean), games: 2 * n, margin: round(margin), ...(cut ? { cut } : {}),
    ms: Math.round(stats[a].ms / stats[a].moves), max: Math.round(stats[a].max) });
}
const updated = new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
writeFileSync(new URL("../docs/js/bot-results.js", import.meta.url),
  `// Written by rl/bench_report.mjs: each level's score, in %, against the level below.\nexport const updated = "${updated}";\nexport const results = [\n${results.map(row => `  ${JSON.stringify(row)},`).join("\n")}\n];\n`);
console.log(`${results.length} matches`);

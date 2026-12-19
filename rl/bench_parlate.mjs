// Tressette in pairs: two pairs of bots, each speaking (parlate.js) or mute, the
// same deals played twice with the pairs swapped. A pair that speaks reads every call;
// a mute pair hears none.
//   node rl/bench_parlate.mjs <level>[:mute] <level>[:mute] [deals] [seed]
// level:old answers a partner's request at once (the strong bot before cashing first).
// A level may also be net=<weights.json>: a network not yet on the site (packed or
// as trained), speaking as the strong bot does.
// e.g. medium against medium:mute. Prints the deals won and the mean points a deal.
// No declarations (accusi), so the deals differ only in play.
import { tressette as game } from "../docs/games/cards/index.js";
import { cardRules, startDeal } from "../docs/games/cards/rules.js";
import { netMove } from "../docs/games/cards/card-net.js";
import { unpack } from "../docs/games/cards/briscola-net.js";
import { readFile } from "node:fs/promises";
import { thumbOptions } from "../docs/games/cards/tressette-bot.js";

const [, , first, second, count = "100", seedArg = "1"] = process.argv;
let seed = Number(seedArg) * 2654435761 >>> 0;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let value = seed;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
};
Math.random = random;
const pick = n => Math.floor(random() * n);
// level:mute neither speaks nor hears: a pair that plays without calls at all.
const side = async spec => {
  const [level, mute] = spec.split(":");
  if (mute === "old") return { level, talks: true, old: true, policy: game.botLevels[level] };
  if (!level.startsWith("net=")) return { level, talks: mute !== "mute", policy: game.botLevels[level] };
  const net = unpack(JSON.parse(await readFile(level.slice(4), "utf8")));
  return { level: "strong", talks: mute !== "mute", policy: ({ view, memory, seat, moves }) => netMove("tressette", net, view, memory, seat, moves) };
};
const deaf = view => {
  const extra = view[11];
  return extra?.calls ? [...view.slice(0, 11), { ...extra, calls: [] }, ...view.slice(12)] : view;
};
const sides = [await side(first), await side(second)];
const rules = cardRules("tressette", { target: 21, accusi: "none", parlate: true });
let wins = 0, ties = 0, losses = 0, points = 0;
for (let index = 0; index < Number(count); index++) {
  const opening = index % 4;
  const dealt = startDeal("tressette", 4, opening, [0, 0], 1, rules);
  for (const team of [0, 1]) {
    let board = structuredClone(dealt);
    while (!board.breakdown) {
      const seat = board.turn;
      const player = sides[seat % 2 === team ? 0 : 1];
      const view = player.talks ? game.view(board, seat) : deaf(game.view(board, seat));
      const moves = game.botMoves(view);
      const memory = game.botMemory(board, seat);
      thumbOptions.cashFirst = !player.old;
      let move = await player.policy({ game, view, seat, starter: opening, moves, pick, memory });
      if (player.talks) move = game.botSpeech(view, move, { level: player.level, pick });
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    const difference = board.breakdown[team][0] - board.breakdown[1 - team][0];
    points += difference;
    if (difference > 0) wins++; else if (difference < 0) losses++; else ties++;
  }
}
const deals = wins + ties + losses;
console.log(JSON.stringify({ first, second, wins, ties, losses, points, deals }));

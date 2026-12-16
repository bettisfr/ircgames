// Builds the perfect Connect Four bot's book (docs/games/connect-four/connect-four-book.json):
// the moves it makes just past the solver's own book of eight moves, where solving
// takes seconds. It walks the games the bot can meet: the bot playing its move, the
// other side every move. With the bot first, its moves at 8 and 10 discs; second, at 9.
//
//   node scripts/connect-four-book.mjs part SHARD SHARDS > part-SHARD.txt   (one share)
//   node scripts/connect-four-book.mjs pack part-*.txt > docs/games/connect-four/connect-four-book.json
import { readFile } from "node:fs/promises";
import { boardKey } from "../docs/games/connect-four/perfect.js";
import { dropCell, start } from "../docs/games/connect-four/rules.js";

const vendor = new URL("../docs/games/connect-four/vendor/connect-four-ai/", import.meta.url);
const FIRST = 8;
const LAST = 10;
const [, , command, ...args] = process.argv;

if (command === "part") {
  const solver = await import(new URL("connect_four_ai_wasm.js", vendor).href);
  solver.initSync({ module: await readFile(new URL("connect_four_ai_wasm_bg.wasm", vendor)) });
  const player = new solver.AIPlayer(solver.Difficulty.IMPOSSIBLE);
  const position = moves => solver.Position.fromMoves(moves.map(column => column + 1).join(""));
  const move = here => player.getMove(here);
  // The board after moves (columns from 0), R first, as the site keeps it; its key in our book.
  const key = moves => {
    const board = [...start];
    moves.forEach((column, index) => { board[dropCell(board.join(""), column)] = "RY"[index % 2]; });
    return boardKey(board.join(""), "RY"[moves.length % 2]);
  };
  // The positions with the bot to move and FIRST discs or more, reached from moves.
  const frontier = new Map();
  function walk(moves, botToMove) {
    const here = position(moves);
    try {
      if (here.getMoves() >= 42) return;
      if (botToMove) {
        if (here.getMoves() >= FIRST) {
          frontier.set(key(moves), moves);
          return;
        }
        const column = move(here);
        if (!here.isWinningMove(column)) walk([...moves, column], false);
      } else {
        for (let column = 0; column < 7; column++) {
          if (here.isPlayable(column) && !here.isWinningMove(column)) walk([...moves, column], true);
        }
      }
    } finally {
      here.free();
    }
  }
  walk([], true);
  for (let column = 0; column < 7; column++) walk([column], true);
  const [shard, shards] = args.map(Number);
  // This share of the frontier, and on from it to LAST discs.
  function solve(moves) {
    const here = position(moves);
    try {
      const column = move(here);
      console.log(`${key(moves)} ${column}`);
      if (here.isWinningMove(column) || here.getMoves() + 2 > LAST) return;
      here.play(column);
      for (let reply = 0; reply < 7; reply++) {
        if (here.isPlayable(reply) && !here.isWinningMove(reply)) solve([...moves, column, reply]);
      }
    } finally {
      here.free();
    }
  }
  [...frontier.values()].forEach((moves, index) => { if (index % shards === shard) solve(moves); });
} else if (command === "pack") {
  const entries = new Map();
  for (const path of args) {
    for (const line of (await readFile(path, "utf8")).split("\n")) {
      const [key, column] = line.split(" ");
      if (column !== undefined) entries.set(key, column);
    }
  }
  const keys = [...entries.keys()].sort();
  console.log(JSON.stringify({ keys, moves: keys.map(key => entries.get(key)).join("") }));
}

import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chessLevels, stockfish } from "../docs/games/chess/bot.js";
import { games } from "../docs/games/index.js";
import { botDecision } from "../docs/js/table/bots.js";

// The vendored Stockfish, run by Node in a child process instead of a Web Worker.
const enginePath = fileURLToPath(new URL("../docs/games/chess/vendor/stockfish/stockfish-19-lite-single.js", import.meta.url));
const children = [];
function nodeEngine() {
  const child = spawn(process.execPath, [enginePath], { stdio: ["pipe", "pipe", "ignore"] });
  children.push(child);
  let buffer = "";
  return {
    post: line => child.stdin.write(`${line}\n`),
    listen: callback => child.stdout.on("data", data => {
      buffer += data;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) callback(line.trim());
    }),
  };
}
test.after(() => { for (const child of children) child.kill(); });

const chess = games.chess;
const legal = state => chess.botMoves(state);

test("every chess level answers a legal move, and the strong one mates in one", async () => {
  const levels = chessLevels(nodeEngine);
  const start = chess.initial();
  for (const level of ["easy", "medium", "strong", "expert"]) {
    const move = await levels[level]({ view: start, moves: legal(start) });
    assert.ok(legal(start).includes(move), `${level}: ${move}`);
  }
  // White to move: Qh5xf7 is mate (the scholar's mate).
  const scholar = { ...start, fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4" };
  assert.equal(await levels.strong({ view: scholar, moves: legal(scholar) }), "h5f7");
});

test("a failing engine leaves the table a random legal move", async () => {
  const broken = () => ({ post() {}, listen: callback => setTimeout(() => callback("error")) });
  const levels = chessLevels(broken);
  const state = chess.initial();
  const move = await botDecision({ game: chess, board: state, seat: 0, starter: 0, accepts: () => true,
    policy: levels.strong, pick: () => 0 });
  assert.ok(legal(state).includes(move));
});

test("the engine takes one request at a time, in order", async () => {
  const bestMove = stockfish(nodeEngine);
  const start = chess.initial();
  const answers = await Promise.all([bestMove(start.fen, { skill: 20, depth: 4 }), bestMove(start.fen, { skill: 20, depth: 5 })]);
  for (const move of answers) assert.ok(legal(start).includes(move));
});

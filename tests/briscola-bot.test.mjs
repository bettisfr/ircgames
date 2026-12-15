import test from "node:test";
import assert from "node:assert/strict";
import { games } from "../docs/games/index.js";
import { botLevels } from "../docs/js/table/bots.js";

const game = games.briscola;
const pick = n => Math.floor(Math.random() * n);
const decide = (level, board, seat) => {
  const view = game.view(board, seat);
  return game.botLevels[level]({ game, view, seat, starter: 0, moves: game.botMoves(view), pick, memory: game.botMemory(board, seat) });
};
// Cards: suit * 10 + rank - 1, suits coins, cups, clubs, swords.
const card = (rank, cardSuit) => cardSuit * 10 + rank - 1;

test("briscola offers random, easy, medium, strong and expert", () => {
  assert.deepEqual(botLevels(game), ["random", "easy", "medium", "strong", "expert"]);
});

test("briscola bots remember the cards played, not the hidden hands", () => {
  const board = game.initial({ seats: 2, starter: 0, options: { bestOf: 1 } });
  const memory = game.botMemory(board, 0);
  assert.deepEqual(memory.won, [[], []]);
  assert.equal(JSON.stringify(memory).includes("hands"), false);
  assert.equal(game.botMemory(game.view(board, 0), 0), null);
});

// Seat 1 plays last: seat 0 led the ace of cups (11 points). Trumps are swords; seat 1
// holds the two of swords, a four of coins and a five of clubs. Medium and strong take
// the ace with the little trump.
for (const level of ["medium", "strong"]) {
  test(`briscola, ${level}: it takes a led ace with a small trump`, () => {
    const board = game.initial({ seats: 2, starter: 0, options: { bestOf: 1 } });
    const hand = [card(2, 3), card(4, 0), card(5, 2)];
    const used = new Set([...hand, card(1, 1), card(7, 3)]);
    const rest = Array.from({ length: 40 }, (_, c) => c).filter(c => !used.has(c));
    Object.assign(board, {
      hands: [rest.splice(0, 2), hand], table: [card(1, 1)], turn: 1, trump: card(7, 3),
      stock: [...rest, card(7, 3)], won: [[], []],
    });
    assert.equal(decide(level, board, 1), card(2, 3));
  });
}

test("briscola bots play whole deals legally, two players and two pairs", async () => {
  for (const seats of [2, 4]) {
    for (const level of ["easy", "medium", "strong"]) {
      let board = game.initial({ seats, starter: 0, options: { bestOf: 1 } });
      while (!board.breakdown) {
        const seat = board.turn;
        const move = await decide(seat % 2 ? "medium" : level, board, seat);
        const next = game.action(board, move, { seat, hostSeat: 0 });
        assert.ok(next, `${level} played ${move} legally`);
        board = next;
      }
    }
  }
});

test("briscola, medium beats random", async () => {
  let wins = 0;
  for (let index = 0; index < 40; index++) {
    let board = game.initial({ seats: 2, starter: index % 2, options: { bestOf: 1 } });
    while (!board.breakdown) {
      const seat = board.turn;
      const view = game.view(board, seat);
      const moves = game.botMoves(view);
      const move = seat === 0 ? await decide("medium", board, seat) : moves[pick(moves.length)];
      board = game.action(board, move, { seat, hostSeat: 0 });
    }
    if (board.breakdown[0][0] > board.breakdown[1][0]) wins++;
  }
  assert.ok(wins >= 28, `medium won ${wins} of 40`);
});

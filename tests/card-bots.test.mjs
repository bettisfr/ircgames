import test from "node:test";
import assert from "node:assert/strict";
import { games } from "../docs/games/index.js";
import { botLevels } from "../docs/js/table/bots.js";
import { expertPolicy as scopaExpert } from "../docs/games/cards/scopa-expert.js";

const pick = n => Math.floor(Math.random() * n);
// Scopa's expert thinks for a second a move; here a few milliseconds will do.
const quickExperts = { scopa: scopaExpert("scopa", 5) };
const decide = (game, level, board, seat) => {
  const view = game.view(board, seat);
  const quick = level === "expert" && Object.entries(games).find(([, other]) => other === game)?.[0];
  const policy = quickExperts[quick] ?? game.botLevels[level];
  return policy({ game, view, seat, starter: 0, moves: game.botMoves(view), pick, memory: game.botMemory(board, seat) });
};
const card = (rank, cardSuit) => cardSuit * 10 + rank - 1;

test("tressette offers random, easy, medium, strong and expert", () => {
  assert.deepEqual(botLevels(games.tressette), ["random", "easy", "medium", "strong", "expert"]);
});
for (const id of ["scopa", "scopone"]) {
  test(`${id} offers random, easy, medium, strong and expert`, () => {
    assert.deepEqual(botLevels(games[id]), ["random", "easy", "medium", "strong", "expert"]);
  });
}

for (const [id, seatsList] of [["tressette", [2, 4]], ["scopa", [2]], ["scopone", [4]]]) {
  test(`${id} bots play whole deals legally`, async () => {
    const game = games[id];
    for (const seats of seatsList) {
      for (const level of ["easy", "medium", "strong", "expert"]) {
        let board = game.initial({ seats, starter: 0 });
        while (!board.breakdown) {
          const seat = board.turn;
          const move = await decide(game, seat % 2 ? "medium" : level, board, seat);
          const next = game.action(board, move, { seat, hostSeat: 0 });
          assert.ok(next, `${level} at ${seats}: ${JSON.stringify(move)} is legal`);
          board = next;
        }
      }
    }
  });
}

// The networks of the games in pairs see who played each card, whatever the table's rules;
// a board saved before the site kept those cards still gets a legal move.
for (const [id, options] of [["tressette", { accusi: "none", parlate: false }], ["tressette", { accusi: "always", parlate: false }], ["scopone", { reBello: false }]]) {
  test(`${id}, ${JSON.stringify(options)}: the expert plays a whole deal`, async () => {
    const game = games[id];
    for (let deal = 0; deal < 40; deal++) {
      let board = game.initial({ seats: 4, starter: deal % 4, options });
      while (!board.breakdown) {
        const { plays, ...old } = board, seat = board.turn;
        assert.equal(plays.flat().length + board.hands.flat().length, 40);
        assert.ok(game.action(old, await decide(game, "expert", old, seat), { seat, hostSeat: 0 }));
        const move = await decide(game, "expert", board, seat);
        // As the site checks it: one of the moves offered, to the letter.
        assert.ok(game.botMoves(game.view(board, seat)).some(other => JSON.stringify(other) === JSON.stringify(move)));
        board = game.action(board, move, { seat, hostSeat: 0 });
        assert.ok(game.validState(board, 4));
      }
    }
  });
}

test("tressette remembers who did not follow suit, and the cards drawn face up", () => {
  const game = games.tressette;
  let board = game.initial({ seats: 2, starter: 0 });
  const lead = board.hands[0][0];
  board = structuredClone(board);
  // Seat 1 holds no card of the suit led.
  const other = board.hands[1].find(c => Math.floor(c / 10) !== Math.floor(lead / 10))
    ?? board.stock.find(c => Math.floor(c / 10) !== Math.floor(lead / 10));
  const offSuit = Array.from({ length: 40 }, (_, c) => c).filter(c => Math.floor(c / 10) !== Math.floor(lead / 10) && c !== other);
  const pool = [...board.hands[1], ...board.stock].filter(c => c !== other && Math.floor(c / 10) !== Math.floor(lead / 10));
  const sameSuit = [...board.hands[1], ...board.stock].filter(c => Math.floor(c / 10) === Math.floor(lead / 10));
  board.hands[1] = [other, ...pool.slice(0, 9)];
  board.stock = [...pool.slice(9), ...sameSuit];
  assert.ok(offSuit.length);
  board = game.action(board, lead, { seat: 0, hostSeat: 0 });
  board = game.action(board, other, { seat: 1, hostSeat: 0 });
  const memory = game.botMemory(board, 0);
  assert.equal(memory.voids[1] & (1 << Math.floor(lead / 10)), 1 << Math.floor(lead / 10));
  assert.equal(memory.drawn[0].length + memory.drawn[1].length, 2);
});

// Scopa: the table holds the settebello and a four; the bot holds a seven and a four.
// Medium and strong take the settebello (and the strong one, a sweep's worth of care).
for (const level of ["medium", "strong"]) {
  test(`scopa, ${level}: it takes the settebello`, () => {
    const game = games.scopa;
    const board = structuredClone(game.initial({ seats: 2, starter: 0 }));
    const hand = [card(7, 1), card(4, 2), card(2, 3)];
    const table = [card(7, 0), card(5, 3)];
    const used = new Set([...hand, ...table]);
    const rest = Array.from({ length: 40 }, (_, c) => c).filter(c => !used.has(c));
    // Two cards already taken, so the stock deals out evenly (30 cards, five rounds of six).
    Object.assign(board, { hands: [hand, rest.splice(0, 3)], table, won: [rest.splice(0, 2), []], stock: rest, turn: 0 });
    const move = decide(game, level, board, 0);
    assert.deepEqual(move, [card(7, 1), [card(7, 0)]]);
  });
}

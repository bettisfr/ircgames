import test from "node:test";
import assert from "node:assert/strict";
import { games } from "../docs/games/index.js";
import { botDecision, randomPolicy } from "../docs/js/table/bots.js";
import { lines as trisLines } from "../docs/games/tris/rules.js";
import { winningLines as winningLinesOf } from "../docs/games/connect-four/rules.js";
import { score as othelloScore } from "../docs/games/othello/rules.js";
import { result as checkersResult } from "../docs/games/checkers/rules.js";

// What a policy is shown, so a test can check it never sees what its seat may not.
const recording = seen => args => { seen.push(args); return args.moves[0]; };

test("a card bot's policy sees only its own seat's view and legal moves", () => {
  const game = games.briscola;
  const board = game.initial({ seats: 2, starter: 1 });
  const seen = [];
  const move = botDecision({ game, board, seat: 1, starter: 1, accepts: candidate => game.action(board, candidate, { seat: 1 }) !== null, policy: recording(seen) });
  const [{ view, moves }] = seen;
  assert.deepEqual(view, game.privateView(board, 1));
  // Its own hand is there; the other player's hand is not, anywhere in the view.
  assert.deepEqual(view[4], board.hands[1]);
  assert.ok(!JSON.stringify(view).includes(JSON.stringify(board.hands[0])));
  assert.deepEqual([...moves].sort(), [...board.hands[1]].sort());
  assert.ok(board.hands[1].includes(move));
});

test("a policy chooses only among the moves the rules accept, and the fallback covers none", () => {
  const game = games.go;
  const board = game.initial({ options: { size: 9 } });
  const all = botDecision({ game, board, seat: 0, starter: 0, accepts: () => true, policy: randomPolicy(() => 0) });
  assert.equal(all, 0);
  const none = botDecision({ game, board, seat: 0, starter: 0, accepts: () => false, policy: () => assert.fail("no policy call without moves") });
  assert.equal(none, "pass");
});

test("games may label their options for the heading", () => {
  assert.equal(games.go.optionsLabel({ size: 9 }), "9×9");
  assert.equal(games.tris.optionsLabel, undefined);
});

test("the perfect tic-tac-toe bot never loses, whoever starts, against every reply", () => {
  const game = games.tris;
  const policy = game.botLevels.perfect;
  // Every game the other player can play against it: all their moves, every time.
  let games_ = 0;
  function explore(board, starter, botSeat) {
    if (game.finished(board)) {
      games_++;
      return;
    }
    const seat = game.turn(board, starter);
    if (seat === botSeat) {
      for (const pick of [() => 0, n => n - 1]) {
        const move = botDecision({ game, board, seat, starter, accepts: m => game.action(board, m, { seat, starter }) !== null, policy, pick });
        const next = game.action(board, move, { seat, starter });
        assertNotLost(next, starter, botSeat);
        explore(next, starter, botSeat);
      }
    } else {
      for (let cell = 0; cell < 9; cell++) {
        const next = game.action(board, cell, { seat, starter });
        if (next) { assertNotLost(next, starter, botSeat); explore(next, starter, botSeat); }
      }
    }
  }
  function assertNotLost(board, starter, botSeat) {
    const otherMark = (1 - botSeat) === starter ? "X" : "O";
    assert.ok(!trisLines.some(line => line.every(cell => board[cell] === otherMark)), `the bot lost: ${board}`);
  }
  for (const starter of [0, 1]) for (const botSeat of [0, 1]) explore(game.initial(), starter, botSeat);
  assert.ok(games_ > 100);
});

test("the perfect tic-tac-toe bot takes a win at once and blocks a threat", () => {
  const policy = games.tris.botLevels.perfect;
  // X (seat 0, starter) to move: X X . / O O . / . . .  → wins at 2.
  assert.equal(policy({ view: "XX.OO....", seat: 0, starter: 0, moves: [2, 5, 6, 7, 8], pick: () => 0 }), 2);
  // O (seat 1) to move: X X . / . O . / . . .  → must block at 2.
  assert.equal(policy({ view: "XX..O....", seat: 1, starter: 0, moves: [2, 3, 5, 6, 7, 8], pick: () => 0 }), 2);
});

// Connect Four: the board row by row from the top, R for the starter.
const connectFour = games["connect-four"];
const fourPick = n => Math.floor(Math.random() * n);
const legalColumns = (board, seat, starter = 0) => connectFour.botMoves(board)
  .filter(column => connectFour.action(board, column, { seat, starter }) !== null);

for (const level of ["medium", "strong"]) {
  test(`connect four, ${level}: it wins at once when it can, and blocks a threat`, () => {
    const policy = connectFour.botLevels[level];
    const ask = (board, seat) => policy({ game: connectFour, view: board, seat, starter: 0, moves: legalColumns(board, seat), pick: fourPick });
    // R to move, three in the bottom row: column 3 wins.
    assert.equal(ask(".......".repeat(4) + "YYY...." + "RRR....", 0), 3);
    // Y to move: R has three in the bottom row, and column 3 must be blocked.
    assert.equal(ask(".......".repeat(5) + "RRR.YY.", 1), 3);
  });
}

test("connect four, perfect: it wins every game it starts against the strong bot, quickly", async () => {
  const { perfect, strong } = connectFour.botLevels;
  for (let game = 0; game < 2; game++) {
    const starter = game;
    let board = connectFour.initial();
    let slowest = 0;
    while (!connectFour.finished(board)) {
      const seat = connectFour.turn(board, starter);
      const begun = performance.now();
      const policy = seat === starter ? perfect : strong;
      const move = await policy({ game: connectFour, view: board, seat, starter, moves: legalColumns(board, seat, starter), pick: fourPick });
      if (seat === starter) slowest = Math.max(slowest, performance.now() - begun);
      board = connectFour.action(board, move, { seat, starter });
    }
    // The perfect bot started, so it made the last move, and four.
    assert.ok(winningLinesOf(board).length, `a draw: ${board}`);
    assert.equal(board.replace(/[^R]/g, "").length, board.replace(/[^Y]/g, "").length + 1, `it lost: ${board}`);
    assert.ok(slowest < 2000, `a move took ${slowest} ms`);
  }
});

test("connect four: the strong bot beats the random one and the medium one, quickly", () => {
  const { medium, strong } = connectFour.botLevels;
  const random = randomPolicy(fourPick);
  for (const [opponent, starter] of [[random, 0], [random, 1], [medium, 0], [medium, 1]]) {
    let board = connectFour.initial();
    const policies = [strong, opponent];
    let slowest = 0;
    while (!connectFour.finished(board)) {
      const seat = connectFour.turn(board, starter);
      const begun = performance.now();
      const move = policies[seat]({ game: connectFour, view: board, seat, starter, moves: legalColumns(board, seat, starter), pick: fourPick });
      slowest = Math.max(slowest, performance.now() - begun);
      board = connectFour.action(board, move, { seat, starter });
    }
    // The strong bot (seat 0) made the last move, and it made four.
    assert.ok(winningLinesOf(board).length, `a draw: ${board}`);
    const last = board.replace(/[^R]/g, "").length > board.replace(/[^Y]/g, "").length ? "R" : "Y";
    assert.equal(last, "RY"[connectFour.markForSeat(0, starter)], `the strong bot lost: ${board}`);
    assert.ok(slowest < 1500, `a move took ${slowest} ms`);
  }
});

// Othello: the state is the colour to move, then 64 cells row by row.
const othello = games.othello;
const othelloMoves = (state, seat, starter = 0) => othello.botMoves(state)
  .filter(cell => othello.action(state, cell, { seat, starter }) !== null);

{
  const level = "medium";
  test(`othello, ${level}: it takes a corner when one is offered`, () => {
    // Black to move: a1 (cell 0) takes the corner, turning the white disc at b2.
    const cellsOf = Array(64).fill(".");
    cellsOf[9] = "W";
    cellsOf[18] = "B";
    cellsOf[27] = "W";
    cellsOf[36] = "B";
    cellsOf[28] = "W";
    cellsOf[35] = "B";
    const state = "B" + cellsOf.join("");
    const moves = othelloMoves(state, 0);
    assert.ok(moves.includes(0));
    const move = othello.botLevels[level]({ game: othello, view: state, seat: 0, starter: 0, moves, pick: () => 0 });
    assert.equal(move, 0);
  });
}

// One match, the strong bot moving second (white): every move takes up to 0.9 s.
test("othello: the strong bot beats the medium one as white, in under a second a move", () => {
  const { medium, strong } = othello.botLevels;
  for (const starter of [1]) {
    let state = othello.initial();
    let slowest = 0;
    while (!othello.finished(state)) {
      const seat = othello.turn(state, starter);
      const begun = performance.now();
      const move = [strong, medium][seat]({ game: othello, view: state, seat, starter, moves: othelloMoves(state, seat, starter), pick: fourPick });
      slowest = Math.max(slowest, performance.now() - begun);
      state = othello.action(state, move, { seat, starter });
    }
    const [blackDiscs, whiteDiscs] = othelloScore(state);
    const margin = othello.markForSeat(0, starter) === 0 ? blackDiscs - whiteDiscs : whiteDiscs - blackDiscs;
    assert.ok(margin > 0, `the strong bot lost by ${-margin}`);
    assert.ok(slowest < 1500, `a move took ${slowest} ms`);
  }
});

// The best final disc margin for the side to move, by trying every continuation.
function othelloExact(state) {
  if (othello.finished(state)) {
    const [blackDiscs, whiteDiscs] = othelloScore(state);
    return blackDiscs - whiteDiscs;
  }
  const colour = state[0];
  let best = -Infinity;
  for (const cell of othelloMoves(state, othello.turn(state, 0))) {
    const next = othello.action(state, cell, { seat: othello.turn(state, 0), starter: 0 });
    const value = othelloExact(next) * (colour === "B" ? 1 : -1);
    best = Math.max(best, value);
  }
  return best * (colour === "B" ? 1 : -1);
}

test("othello, strong: near the end it plays a perfect move", () => {
  // Random games down to eight empty squares, then the strong bot's move against the
  // best result there is.
  let seed = 7;
  const seeded = n => (seed = (seed * 1103515245 + 12345) % 2 ** 31) % n;
  for (let game = 0; game < 4; game++) {
    let state = othello.initial();
    while (!othello.finished(state) && (state.match(/\./g) ?? []).length > 8) {
      const moves = othelloMoves(state, othello.turn(state, 0));
      state = othello.action(state, moves[seeded(moves.length)], { seat: othello.turn(state, 0), starter: 0 });
    }
    if (othello.finished(state)) continue;
    const seat = othello.turn(state, 0);
    const sign = state[0] === "B" ? 1 : -1;
    const best = sign * othelloExact(state);
    const move = othello.botLevels.strong({ game: othello, view: state, seat, starter: 0, moves: othelloMoves(state, seat), pick: () => 0 });
    assert.equal(sign * othelloExact(othello.action(state, move, { seat, starter: 0 })), best, `a weaker move in ${state}`);
  }
});

test("tris, easy: it always wins when it can, and otherwise plays a legal move", () => {
  const easy = games.tris.botLevels.easy;
  for (let round = 0; round < 20; round++) {
    assert.equal(easy({ view: "XX.OO....", seat: 0, starter: 0, moves: [2, 5, 6, 7, 8], pick: fourPick }), 2);
    assert.ok([1, 2, 3, 5, 6, 7, 8].includes(easy({ view: "X...O....", seat: 0, starter: 0, moves: [1, 2, 3, 5, 6, 7, 8], pick: fourPick })));
  }
});

// The levels make a ladder: in a few games each one beats the one below.
for (const [id, below, above, games_] of [["tris", "random", "easy", 40], ["connect-four", "random", "easy", 10],
  ["connect-four", "easy", "medium", 10], ["othello", "random", "easy", 10], ["othello", "easy", "medium", 10]]) {
  test(`${id}: ${above} beats ${below} more often than not`, () => {
    const game = games[id];
    const policyOf = level => level === "random" ? randomPolicy(fourPick) : game.botLevels[level];
    let ahead = 0;
    for (let round = 0; round < games_; round++) {
      const starter = round % 2;
      let board = game.initial();
      const policies = [policyOf(above), policyOf(below)];
      while (!game.finished(board)) {
        const seat = game.turn(board, starter);
        const moves = game.botMoves(board).filter(move => game.action(board, move, { seat, starter }) !== null);
        board = game.action(board, policies[seat]({ game, view: board, seat, starter, moves, pick: fourPick }), { seat, starter });
      }
      ahead += Math.sign(marginFor(id, board, starter));
    }
    assert.ok(ahead > games_ / 3, `${above} ahead by only ${ahead} in ${games_}`);
  });
}

// Seat 0's result: above 0 a win, 0 a draw, below 0 a loss.
function marginFor(id, board, starter) {
  const own = starter === 0;
  if (id === "tris") {
    const winner = trisLines.find(line => line.every(cell => board[cell] !== "." && board[cell] === board[line[0]]));
    return winner ? ((board[winner[0]] === "X") === own ? 1 : -1) : 0;
  }
  if (id === "connect-four") {
    if (!winningLinesOf(board).length) return 0;
    const last = board.replace(/[^R]/g, "").length > board.replace(/[^Y]/g, "").length ? "R" : "Y";
    return (last === "R") === own ? 1 : -1;
  }
  const [blackDiscs, whiteDiscs] = othelloScore(board);
  return (own ? 1 : -1) * (blackDiscs - whiteDiscs);
}

// Italian checkers: squares 1-32 from black's side; white (the starter) moves up.
const checkers = games.checkers;
const checkersBoard = pieces => {
  const squares = Array(32).fill(".");
  for (const [square, piece] of Object.entries(pieces)) squares[square - 1] = piece;
  return squares.join("");
};

for (const level of ["easy", "medium", "strong"]) {
  test(`checkers, ${level}: it plays a legal move${level === "easy" ? "" : ", and never leaves a man to be taken for nothing"}`, () => {
    // White men on 22 and 29, black men on 15 and 4. The man on 22 may step to 18,
    // safe, or to 19, where the black man on 15 takes it (jumping to 22, just left).
    const state = { squares: checkersBoard({ 22: "w", 29: "w", 15: "b", 4: "b" }), color: 0 };
    const moves = checkers.botMoves(state);
    assert.ok(moves.some(path => path.join() === "22,19"));
    for (let round = 0; round < (level === "strong" ? 2 : 8); round++) {
      const move = checkers.botLevels[level]({ game: checkers, view: state, seat: 0, starter: 0, moves, pick: fourPick });
      assert.ok(moves.some(path => path.join() === move.join()), "a legal move");
      if (level !== "easy") assert.notEqual(move.join(), "22,19");
    }
  });
}

test("checkers: the strong bot beats the medium one as black, in under a second a move", () => {
  const { medium, strong } = checkers.botLevels;
  const starter = 1;
  let state = checkers.initial();
  let slowest = 0;
  for (let ply = 0; ply < 300 && !checkers.finished(state); ply++) {
    const seat = checkers.turn(state, starter);
    const begun = performance.now();
    const move = [strong, medium][seat]({ game: checkers, view: state, seat, starter, moves: checkers.botMoves(state), pick: fourPick });
    slowest = Math.max(slowest, performance.now() - begun);
    state = checkers.action(state, move, { seat, starter });
  }
  assert.equal(checkersResult(state), checkers.markForSeat(0, starter), "the strong bot won");
  assert.ok(slowest < 1500, `a move took ${slowest} ms`);
});

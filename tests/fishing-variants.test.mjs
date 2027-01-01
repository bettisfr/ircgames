import assert from "node:assert/strict";
import test from "node:test";
import { games } from "../docs/games/index.js";
import { assoCaptures } from "../docs/games/cards/asso.js";
import { rubamazzoOptions } from "../docs/games/cards/rubamazzo.js";
import { botLevels } from "../docs/js/table/bots.js";

const rubamazzo = games.rubamazzo;
const asso = games["asso-pigliatutto"];
const scopaDassi = games["scopa-dassi"];
const card = (rank, suit) => suit * 10 + rank - 1;
const all = Array.from({ length: 40 }, (_, c) => c);
// A board with these hands, table and piles; the other cards in the stock.
function arrange(game, { seats = 2, hands, table = [], won = [[], []], stock, turn = 0, options }) {
  const board = structuredClone(game.initial({ seats, starter: 0, options }));
  const used = new Set([...hands.flat(), ...table, ...won.flat()]);
  Object.assign(board, { hands, table, won, turn, stock: stock ?? all.filter(c => !used.has(c)) });
  return board;
}
const play = (game, board, move, seat = board.turn) => game.action(board, move, { seat, hostSeat: 0 });

test("Rubamazzo takes one card of equal value, never a sum, and puts the card played on top", () => {
  assert.deepEqual(rubamazzoOptions([card(3, 0), card(4, 1)], [null, null], 0, card(7, 2)), []);
  const board = arrange(rubamazzo, { hands: [[card(5, 0), card(1, 0)], [card(9, 3)]], table: [card(5, 2), card(2, 1), card(3, 1)] });
  assert.equal(play(rubamazzo, board, [card(5, 0), []]), null, "taking is compulsory");
  assert.equal(play(rubamazzo, board, [card(1, 0), [card(2, 1)]]), null);
  const next = play(rubamazzo, board, [card(5, 0), [card(5, 2)]]);
  assert.deepEqual(next.won[0], [card(5, 2), card(5, 0)]);
  assert.deepEqual(next.table, [card(2, 1), card(3, 1)]);
  assert.deepEqual(next.last, [0, card(5, 0), card(5, 2)]);
  const view = rubamazzo.privateView(next, 1);
  assert.ok(rubamazzo.validView(view, 1, 2));
  assert.deepEqual(view[11].tops, [card(5, 0), null]);
  assert.deepEqual(view[11].captured, [2, 0]);
  assert.deepEqual(view[4], next.hands[1], "a view holds only its own hand");
  assert.ok(rubamazzo.validState(next, 2));
});

test("Rubamazzo steals the whole pile when its top matches, or takes from the table: the player chooses", () => {
  const pile = [card(2, 0), card(2, 1), card(6, 2), card(6, 3)];
  const board = arrange(rubamazzo, { hands: [[card(6, 0), card(8, 0)], [card(9, 3), card(10, 3)]], table: [card(6, 1)], won: [[], pile] });
  assert.deepEqual(rubamazzoOptions(board.table, [null, card(6, 3)], 0, card(6, 0)), ["steal", [card(6, 1)]]);
  assert.ok(play(rubamazzo, board, [card(6, 0), [card(6, 1)]]));
  const stolen = play(rubamazzo, board, [card(6, 0), "steal"]);
  assert.deepEqual(stolen.won, [[...pile, card(6, 0)], []]);
  assert.deepEqual(stolen.table, [card(6, 1)]);
  assert.deepEqual(stolen.last, [0, card(6, 0), card(6, 3)]);
  assert.equal(stolen.stolen, 4);
  assert.deepEqual(rubamazzo.privateView(stolen, 1)[11].tops, [card(6, 0), null]);
  assert.equal(rubamazzo.privateView(stolen, 1)[11].stolen, 4);
  // No steal without a matching top, and never from an empty pile.
  assert.equal(play(rubamazzo, board, [card(8, 0), "steal"]), null);
  assert.equal(play(rubamazzo, { ...board, won: [[], []] }, [card(6, 0), "steal"]), null);
  // The next move clears the steal.
  assert.equal(play(rubamazzo, stolen, [card(9, 3), []]).stolen, 0);
});

test("Rubamazzo in pairs: partners share a pile, and a side cannot steal its own", () => {
  const hands = [[card(4, 0)], [card(9, 0)], [card(4, 1)], [card(9, 1)]];
  let board = arrange(rubamazzo, { seats: 4, hands, table: [card(4, 2), card(7, 3)] });
  board = play(rubamazzo, board, [card(4, 0), [card(4, 2)]]);
  board = play(rubamazzo, board, [card(9, 0), []]);
  assert.deepEqual(rubamazzoOptions(board.table, board.won.map(p => p.at(-1) ?? null), 0, card(4, 1)), []);
  assert.equal(play(rubamazzo, board, [card(4, 1), "steal"]), null);
  board = play(rubamazzo, board, [card(4, 1), []]);
  assert.deepEqual(board.won[0], [card(4, 2), card(4, 0)]);
  board = play(rubamazzo, board, [card(9, 1), [card(9, 0)]]);
  assert.deepEqual(board.won[1], [card(9, 0), card(9, 1)]);
  for (let seat = 0; seat < 4; seat++) assert.ok(rubamazzo.validView(rubamazzo.privateView(board, seat), seat, 4));
});

test("Rubamazzo ends with the table to the last taker; more cards win the deal, a tie counts for nobody", () => {
  const rest = all.filter(c => ![card(3, 0), card(3, 1), card(8, 2), card(9, 3)].includes(c));
  const board = arrange(rubamazzo, { hands: [[card(3, 0)], [card(9, 3)]], table: [card(3, 1), card(8, 2)],
    won: [rest.slice(0, 17), rest.slice(17)], stock: [] });
  let next = play(rubamazzo, board, [card(3, 0), [card(3, 1)]]);
  next = play(rubamazzo, next, [card(9, 3), []]);
  assert.equal(next.turn, null);
  assert.deepEqual(next.table, []);
  assert.equal(next.won[0].length, 21);
  assert.deepEqual(next.breakdown, [[1], [0]]);
  assert.deepEqual(next.scores, [1, 0]);
  assert.deepEqual(next.tally, [[21, 0, 0], [19, 0, 0]]);
  assert.ok(rubamazzo.validState(next, 2));
  assert.ok(rubamazzo.validView(rubamazzo.privateView(next, 0), 0, 2));
  // Best of three by default: deal on.
  assert.deepEqual(next.rules, { bestOf: 3 });
  assert.ok(!rubamazzo.finished(next));
  const second = rubamazzo.action(next, "deal", { seat: 0, hostSeat: 0 });
  assert.equal(second.number, 2);
  assert.equal(second.opening, 1);
  assert.deepEqual(second.scores, [1, 0]);
  assert.equal(rubamazzo.action(next, "deal", { seat: 1, hostSeat: 0 }), null);
  assert.ok(rubamazzo.finished({ ...next, scores: [2, 0] }));
  assert.ok(!rubamazzo.finished({ ...next, scores: [1, 1], breakdown: [[0], [0]] }));
  const single = rubamazzo.initial({ seats: 2, starter: 0, options: { bestOf: 1 } });
  assert.ok(rubamazzo.finished({ ...single, scores: [0, 0], breakdown: [[0], [0]], turn: null }));
  assert.deepEqual(rubamazzo.chooseOptions({ target: 11 }), { bestOf: 3 });
});

test("Rubamazzo rejects views and boards that do not add up", () => {
  const board = rubamazzo.initial({ seats: 2, starter: 0 });
  const view = rubamazzo.privateView(board, 0);
  assert.equal(board.table.length, 4);
  assert.deepEqual(board.hands.map(hand => hand.length), [3, 3]);
  assert.ok(rubamazzo.validView(view, 0, 2));
  assert.ok(!rubamazzo.validView([...view.slice(0, 11), { ...view[11], tops: [40, null] }], 0, 2));
  assert.ok(!rubamazzo.validView([...view.slice(0, 11), { ...view[11], tops: [null] }], 0, 2));
  assert.ok(!rubamazzo.validView([...view.slice(0, 11), { ...view[11], bestOf: 2 }], 0, 2));
  assert.ok(!rubamazzo.validState({ ...board, rules: { target: 11, reBello: true } }, 2));
  assert.ok(!rubamazzo.validState({ ...board, table: board.table.slice(1) }, 2));
  assert.equal(play(rubamazzo, board, board.hands[0][0], 0), null);
  assert.equal(play(rubamazzo, board, [board.hands[1][0], []], 1), null, "not its turn");
});

test("Asso pigliatutto: an ace takes the whole table, without a scopa", () => {
  assert.deepEqual(assoCaptures([card(5, 0), card(7, 1)], card(1, 2)), [[card(5, 0), card(7, 1)]]);
  // With an ace on the table, an ace takes only an ace.
  assert.deepEqual(assoCaptures([card(1, 0), card(1, 3), card(7, 1)], card(1, 2)), [[card(1, 0)], [card(1, 3)]]);
  assert.deepEqual(assoCaptures([], card(1, 2)), []);
  // Other cards as in scopa: equal value first, then sums (an ace counts one).
  assert.deepEqual(assoCaptures([card(1, 0), card(2, 1), card(3, 2)], card(3, 3)), [[card(3, 2)]]);
  assert.deepEqual(assoCaptures([card(1, 0), card(2, 1)], card(3, 3)), [[card(1, 0), card(2, 1)]]);

  const board = arrange(asso, { hands: [[card(1, 2), card(9, 2)], [card(4, 3), card(1, 3)]], table: [card(5, 0), card(7, 0)] });
  assert.equal(play(asso, board, [card(1, 2), []]), null);
  assert.equal(play(asso, board, [card(1, 2), [card(5, 0)]]), null);
  const sweep = play(asso, board, [card(1, 2), [card(5, 0), card(7, 0)]]);
  assert.deepEqual(sweep.table, []);
  assert.deepEqual(sweep.sweeps, [0, 0]);
  assert.deepEqual(sweep.won[0], [card(1, 2), card(5, 0), card(7, 0)]);
  // An ace on an empty table stays there; the next ace takes it, and that is a scopa.
  const laid = play(asso, sweep, [card(1, 3), []]);
  assert.deepEqual(laid.table, [card(1, 3)]);
  const lone = arrange(asso, { hands: [[card(1, 2), card(9, 2)], [card(4, 3)]], table: [card(1, 3)] });
  const scopa = play(asso, lone, [card(1, 2), [card(1, 3)]]);
  assert.deepEqual(scopa.sweeps, [1, 0]);
  assert.ok(asso.validState(scopa, 2));
  assert.ok(asso.validView(asso.privateView(scopa, 1), 1, 2));
  assert.deepEqual(asso.privateView(scopa, 1)[11].sweeps, [1, 0]);
});

test("Asso pigliatutto can restrict captures to equal values or allow sums", () => {
  const seven = card(7, 2);
  const table = [card(3, 0), card(4, 1)];
  for (const sumCaptures of [false, true]) {
    const board = arrange(asso, { hands: [[seven], [card(9, 3)]], table, options: { sumCaptures } });
    const view = asso.privateView(board, 0);
    assert.equal(view[11].sumCaptures, sumCaptures);
    assert.ok(asso.validState(board, 2));
    assert.ok(asso.validView(view, 0, 2));
    const move = [seven, sumCaptures ? table : []];
    assert.deepEqual(asso.botMoves(view, 0), [move]);
    assert.ok(play(asso, board, move));
    assert.equal(play(asso, board, [seven, sumCaptures ? [] : table]), null);
  }
  assert.deepEqual(assoCaptures([...table, card(7, 0)], seven, true), [[card(7, 0)]]);
  assert.deepEqual(assoCaptures(table, card(1, 2), false), [table]);
});

test("Asso pigliatutto deals no ace to the table, scores as scopa and plays to its target", () => {
  for (let index = 0; index < 200; index++) {
    const board = asso.initial({ seats: index % 2 ? 4 : 2, starter: 0 });
    assert.ok(board.table.every(c => c % 10 !== 0));
    assert.equal(board.table.length, 4);
  }
  assert.deepEqual(asso.chooseOptions({ target: 21 }), { target: 21, reBello: true, sumCaptures: false });
  const rest = all.filter(c => ![card(7, 0), card(7, 1), card(3, 2)].includes(c));
  const board = arrange(asso, { hands: [[card(7, 1)], [card(3, 2)]], table: [card(7, 0)],
    won: [rest.slice(0, 20), rest.slice(20)], stock: [] });
  let next = play(asso, board, [card(7, 1), [card(7, 0)]]);
  next = play(asso, next, [card(3, 2), []]);
  assert.equal(next.breakdown.length, 2);
  assert.equal(next.breakdown[0].length, 6);
  assert.deepEqual(next.won[0].slice(-1), [card(3, 2)], "the table goes to the last taker");
  assert.equal(next.breakdown[0][2], 1, "the settebello");
  assert.ok(asso.validState(next, 2));
  assert.ok(!asso.finished(next));
  const again = asso.action(next, "deal", { seat: 0, hostSeat: 0 });
  assert.equal(again.number, 2);
  assert.ok(again.table.every(c => c % 10 !== 0));
});

for (const [id, game] of [["rubamazzo", rubamazzo], ["asso-pigliatutto", asso]]) {
  test(`${id} offers random, easy, medium and strong bots that play whole deals legally`, async () => {
    assert.deepEqual(botLevels(game), ["random", "easy", "medium", "strong"]);
    const pick = n => Math.floor(Math.random() * n);
    const variants = id === "asso-pigliatutto" ? [false, true] : [undefined];
    for (const sumCaptures of variants) for (const seats of [2, 4]) {
      for (const level of ["easy", "medium", "strong"]) {
        let board = game.initial({ seats, starter: 0, options: { sumCaptures } });
        const policy = game.botLevels[level];
        while (!board.breakdown) {
          const seat = board.turn;
          const view = game.view(board, seat);
          const moves = game.botMoves(view, seat).filter(move => game.action(board, move, { seat, hostSeat: 0 }));
          assert.ok(moves.length);
          const move = await (seat % 2 ? game.botLevels.medium : policy)({ game, view, seat, starter: 0, moves, pick, memory: game.botMemory(board, seat) });
          const next = game.action(board, move, { seat, hostSeat: 0 });
          assert.ok(next, `${level} at ${seats}: ${JSON.stringify(move)} is legal`);
          board = next;
        }
      }
    }
  });
}

test("Scopa d'assi: a card takes one of equal value (no sums), an ace takes the whole table", () => {
  // No ace: equal value only, never a sum.
  assert.deepEqual(assoCaptures([card(1, 0), card(2, 1), card(3, 2)], card(3, 3), false), [[card(3, 2)]]);
  // An ace takes the whole table; with an ace on the table, it takes only an ace.
  assert.deepEqual(assoCaptures([card(5, 0), card(7, 1)], card(1, 2), false), [[card(5, 0), card(7, 1)]]);
  assert.deepEqual(assoCaptures([card(1, 0), card(1, 3), card(7, 1)], card(1, 2), false), [[card(1, 0)], [card(1, 3)]]);
  assert.deepEqual(assoCaptures([], card(1, 2), false), []);

  const board = arrange(scopaDassi, { hands: [[card(1, 2), card(9, 2)], [card(4, 3), card(1, 3)]], table: [card(5, 0), card(7, 0)] });
  assert.equal(play(scopaDassi, board, [card(1, 2), []]), null);
  assert.equal(play(scopaDassi, board, [card(1, 2), [card(5, 0)]]), null);
  const sweep = play(scopaDassi, board, [card(1, 2), [card(5, 0), card(7, 0)]]);
  assert.deepEqual(sweep.table, []);
  assert.deepEqual(sweep.sweeps, [0, 0], "no scope in scopa d'assi");
  assert.deepEqual(sweep.won[0], [card(1, 2), card(5, 0), card(7, 0)]);
  // A card of equal value can take, but cannot lay down when it can take (compulsory).
  assert.equal(play(scopaDassi, board, [card(9, 2), [card(7, 0)]]), null, "no sums");
  // An ace on an empty table stays there; the next ace takes it.
  const laid = play(scopaDassi, sweep, [card(1, 3), []]);
  assert.deepEqual(laid.table, [card(1, 3)]);
});

test("Scopa d'assi deals no ace to the table, more cards win the deal, best of three", () => {
  for (let index = 0; index < 200; index++) {
    const board = scopaDassi.initial({ seats: index % 2 ? 4 : 2, starter: 0 });
    assert.ok(board.table.every(c => c % 10 !== 0));
    assert.equal(board.table.length, 4);
  }
  assert.deepEqual(scopaDassi.chooseOptions({}), { bestOf: 3 });
  const rest = all.filter(c => ![card(3, 0), card(3, 1), card(8, 2), card(9, 3)].includes(c));
  const board = arrange(scopaDassi, { hands: [[card(3, 0)], [card(9, 3)]], table: [card(3, 1), card(8, 2)],
    won: [rest.slice(0, 17), rest.slice(17)], stock: [] });
  let next = play(scopaDassi, board, [card(3, 0), [card(3, 1)]]);
  next = play(scopaDassi, next, [card(9, 3), []]);
  assert.equal(next.turn, null);
  assert.deepEqual(next.table, []);
  assert.equal(next.won[0].length, 21);
  assert.deepEqual(next.breakdown, [[1], [0]]);
  assert.deepEqual(next.scores, [1, 0]);
  assert.deepEqual(next.tally, [[21, 0, 0], [19, 0, 0]]);
  assert.ok(scopaDassi.validState(next, 2));
  assert.ok(scopaDassi.validView(scopaDassi.privateView(next, 0), 0, 2));
  assert.deepEqual(next.rules, { bestOf: 3 });
  assert.ok(!scopaDassi.finished(next));
  const second = scopaDassi.action(next, "deal", { seat: 0, hostSeat: 0 });
  assert.equal(second.number, 2);
  assert.equal(second.opening, 1);
  assert.deepEqual(second.scores, [1, 0]);
  assert.equal(scopaDassi.action(next, "deal", { seat: 1, hostSeat: 0 }), null);
  assert.ok(scopaDassi.finished({ ...next, scores: [2, 0] }));
  assert.ok(!scopaDassi.finished({ ...next, scores: [1, 1], breakdown: [[0], [0]] }));
  const single = scopaDassi.initial({ seats: 2, starter: 0, options: { bestOf: 1 } });
  assert.ok(scopaDassi.finished({ ...single, scores: [0, 0], breakdown: [[0], [0]], turn: null }));
});

for (const [id, game] of [["rubamazzo", rubamazzo], ["asso-pigliatutto", asso], ["scopa-dassi", scopaDassi]]) {
  test(`${id} offers random, easy, medium and strong bots that play whole deals legally`, async () => {
    assert.deepEqual(botLevels(game), ["random", "easy", "medium", "strong"]);
    const pick = n => Math.floor(Math.random() * n);
    const variants = id === "asso-pigliatutto" ? [false, true] : [undefined];
    for (const sumCaptures of variants) for (const seats of [2, 4]) {
      for (const level of ["easy", "medium", "strong"]) {
        let board = game.initial({ seats, starter: 0, options: { sumCaptures } });
        const policy = game.botLevels[level];
        while (!board.breakdown) {
          const seat = board.turn;
          const view = game.view(board, seat);
          const moves = game.botMoves(view, seat).filter(move => game.action(board, move, { seat, hostSeat: 0 }));
          assert.ok(moves.length);
          const move = await (seat % 2 ? game.botLevels.medium : policy)({ game, view, seat, starter: 0, moves, pick, memory: game.botMemory(board, seat) });
          const next = game.action(board, move, { seat, hostSeat: 0 });
          assert.ok(next, `${level} at ${seats}: ${JSON.stringify(move)} is legal`);
          board = next;
        }
      }
    }
  });
}

test("Rubamazzo bots steal a big pile, and asso bots take the settebello with an ace", () => {
  const pick = () => 0;
  const pile = [card(2, 0), card(5, 1), card(6, 2), card(10, 1), card(8, 3), card(4, 3)];
  const board = arrange(rubamazzo, { hands: [[card(4, 0), card(7, 0), card(9, 2)], [card(2, 2), card(3, 2), card(5, 3)]],
    table: [card(7, 1), card(4, 1)], won: [[], pile] });
  // (Strong weighs the whole deal: early on, a steal or a capture may come out even.)
  for (const level of ["medium"]) {
    const view = rubamazzo.view(board, 0);
    const moves = rubamazzo.botMoves(view, 0);
    const move = rubamazzo.botLevels[level]({ game: rubamazzo, view, seat: 0, starter: 0, moves, pick, memory: rubamazzo.botMemory(board, 0) });
    assert.deepEqual(move, [card(4, 0), "steal"], level);
  }
  // Two cards already taken, so the stock deals out evenly (30 cards, five rounds of six).
  const ace = arrange(asso, { hands: [[card(1, 2), card(9, 1), card(10, 2)], [card(2, 3), card(3, 3), card(5, 3)]],
    table: [card(7, 0), card(4, 2)], won: [[], [card(9, 0), card(9, 3)]] });
  for (const level of ["medium", "strong"]) {
    const view = asso.view(ace, 0);
    const moves = asso.botMoves(view, 0);
    const move = asso.botLevels[level]({ game: asso, view, seat: 0, starter: 0, moves, pick, memory: asso.botMemory(ace, 0) });
    assert.deepEqual(move, [card(1, 2), [card(7, 0), card(4, 2)]], level);
  }
});

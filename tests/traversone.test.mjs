import assert from "node:assert/strict";
import test from "node:test";
import { games } from "../docs/games/index.js";
import { applyCardMove, cardRules, finished, playableCards, startDeal } from "../docs/games/cards/rules.js";
import { privateView, readView, validBoard, validView } from "../docs/games/cards/views.js";
import { cappottoBreakdown, dealRows, lowest, matchOver } from "../docs/games/cards/traversone.js";
import { botLevels } from "../docs/js/table/bots.js";
import * as bots from "../docs/games/cards/traversone-bot.js";
import { expertPolicy } from "../docs/games/cards/traversone-net.js";
import { createWorld, seat } from "./support/world.mjs";

const game = games.traversone;
const card = (rank, cardSuit) => cardSuit * 10 + rank - 1;
const pick = n => Math.floor(Math.random() * n);
const deck = Array.from({ length: 40 }, (_, value) => value);

// A board at its last trick: each seat holds one card, the other cards already taken.
function lastTrick(hands, won, opening = 0) {
  const board = structuredClone(game.initial({ seats: 4, starter: opening }));
  return Object.assign(board, { hands: hands.map(value => [value]), won, table: [], turn: opening, lastCapture: opening });
}

test("traversone is one mode of four players, each for themselves, with a target", () => {
  assert.deepEqual(Object.values(game.modes).map(mode => [mode.seats, mode.teams]), [[4, false]]);
  assert.deepEqual(game.options.map(option => [option.id, option.choices, option.default]), [["target", [0, 21, 31, 41], 21]]);
  assert.deepEqual(cardRules("traversone", { target: 31 }), { target: 31 });
  assert.deepEqual(cardRules("traversone", { target: 99, accusi: "always" }), { target: 21 });
  assert.deepEqual(botLevels(game), ["random", "easy", "medium", "strong", "expert"]);
});

test("ten cards each, no stock, no trump and no declarations", () => {
  const board = game.initial({ seats: 4, starter: 2, options: { target: 31 } });
  assert.deepEqual(board.hands.map(hand => hand.length), [10, 10, 10, 10]);
  assert.deepEqual(board.stock, []);
  assert.equal(board.trump, null);
  assert.equal(board.accusi, undefined);
  assert.equal(board.turn, 2);
  assert.deepEqual(board.scores, [0, 0, 0, 0]);
  assert.deepEqual(new Set(board.hands.flat()).size, 40);
  assert.ok(validBoard(board, 4, "traversone"));
});

test("a player must follow the suit led, and the highest card of it takes the trick", () => {
  assert.deepEqual(playableCards("traversone", [card(1, 0), card(5, 1), card(3, 1)], [card(7, 1)]), [card(5, 1), card(3, 1)]);
  assert.deepEqual(playableCards("traversone", [card(1, 0), card(5, 2)], [card(7, 1)]), [card(1, 0), card(5, 2)]);
  const board = structuredClone(game.initial({ seats: 4, starter: 0 }));
  board.hands = [[card(7, 1)], [card(1, 1), card(1, 0)], [card(4, 1)], deck.slice(30, 40)];
  const missing = deck.filter(value => !board.hands.flat().includes(value));
  for (const hand of board.hands) while (hand.length < 10) hand.push(missing.shift());
  assert.ok(validBoard(board, 4, "traversone"));
  let next = applyCardMove("traversone", board, 0, card(7, 1));
  assert.ok(next);
  // Seat 1 holds a cup: the coin is refused.
  assert.equal(applyCardMove("traversone", next, 1, card(1, 0)), null);
  next = applyCardMove("traversone", next, 1, card(1, 1));
  next = applyCardMove("traversone", next, 2, card(4, 1));
  // Seat 3 has no cups: any card.
  const offSuit = next.hands[3].find(value => Math.floor(value / 10) !== 1);
  next = applyCardMove("traversone", next, 3, offSuit);
  assert.equal(next.turn, 1, "the ace takes the trick");
  assert.ok(next.won[1].includes(card(1, 1)));
  assert.equal(next.voids[3] & 2, 2, "everyone saw seat 3 had no cups");
});

test("each player scores their own thirds, rounded down, and the last trick", () => {
  // Seat 0 leads the three of coins and takes the last trick with four cards of no
  // worth; before it seat 1 took 3 aces (9 thirds) and a two, seat 2 the rest.
  const last = [card(3, 0), card(4, 0), card(5, 0), card(6, 0)];
  const one = [card(1, 1), card(1, 2), card(1, 3), card(2, 1)];
  const others = deck.filter(value => !last.includes(value) && !one.includes(value));
  let board = lastTrick(last, [[], one, others, []]);
  for (let seat = 0; seat < 4; seat++) board = applyCardMove("traversone", board, seat, last[seat]);
  // Seat 0: the three (1 third) and the last trick; seat 1: 10 thirds; seat 2: 21 thirds.
  assert.deepEqual(board.tally.map(([, thirds, lastTrick]) => [thirds, lastTrick]), [[1, 1], [10, 0], [21, 0], [0, 0]]);
  assert.deepEqual(board.breakdown, [[1], [3], [7], [0]]);
  assert.deepEqual(board.scores, [1, 3, 7, 0]);
  assert.ok(validBoard(board, 4, "traversone"));
  for (let seat = 0; seat < 4; seat++) assert.ok(validView("traversone", privateView("traversone", board, seat), seat, 4));
  // The deal's table: cards, last trick, no cappotto row.
  assert.deepEqual(dealRows(board.breakdown, board.tally).map(row => row.item), ["cards", "lastTrick"]);
});

test("cappotto: who takes every point scores 0, the others 11 each", () => {
  const last = [card(3, 0), card(4, 0), card(5, 0), card(6, 0)];
  const rest = deck.filter(value => !last.includes(value));
  let board = lastTrick(last, [rest, [], [], []]);
  for (let seat = 0; seat < 4; seat++) board = applyCardMove("traversone", board, seat, last[seat]);
  assert.deepEqual(board.tally[0].slice(1), [32, 1]);
  assert.deepEqual(board.breakdown, [[0], [11], [11], [11]]);
  assert.deepEqual(board.scores, [0, 11, 11, 11]);
  const rows = dealRows(board.breakdown, board.tally);
  assert.deepEqual(rows.at(-1), { item: "cappotto", cells: [["", "-11"], ["", "+11"], ["", "+11"], ["", "+11"]] });
  // All the points but the last trick: no cappotto.
  board = lastTrick([card(4, 0), card(3, 0), card(5, 0), card(6, 0)], [rest, [], [], []]);
  for (let seat = 0; seat < 4; seat++) board = applyCardMove("traversone", board, seat, board.hands[seat][0]);
  assert.deepEqual(board.breakdown, [[10], [1], [0], [0]]);
  assert.deepEqual(cappottoBreakdown([[5], [6], [0], [0]], [[20, 16, 0], [20, 16, 1], [0, 0, 0], [0, 0, 0]]), [[5], [6], [0], [0]]);
});

test("the match ends when someone reaches the target, and the fewest points win", () => {
  assert.equal(lowest([12, 3, 22, 9]), 1);
  assert.equal(lowest([12, 3, 22, 3]), null);
  assert.equal(matchOver([12, 3, 20, 9], 21), false);
  assert.equal(matchOver([12, 3, 22, 9], 21), true);
  assert.equal(matchOver([12, 3, 22, 3], 21), false, "a tie for the fewest plays another deal");
  assert.equal(matchOver([4, 4, 2, 1], 0), true, "a single deal");
  const breakdown = [[0], [0], [0], [0]];
  assert.equal(finished("traversone", [12, 3, 22, 9], breakdown, 21), true);
  assert.equal(finished("traversone", [12, 3, 22, 9], null, 21), false);
  // A next deal: the host deals while the match is on, the opener moves one seat.
  const last = [card(3, 0), card(4, 0), card(5, 0), card(6, 0)];
  let board = lastTrick(last, [[], [], deck.filter(value => !last.includes(value)), []]);
  for (let seat = 0; seat < 4; seat++) board = applyCardMove("traversone", board, seat, last[seat]);
  const dealt = game.action(board, "deal", { seat: 0, hostSeat: 0 });
  assert.equal(dealt.number, 2);
  assert.equal(dealt.turn, 1);
  assert.deepEqual(dealt.scores, board.scores);
  assert.equal(game.action(board, "deal", { seat: 1, hostSeat: 0 }), null);
});

test("views keep the other hands private and the checks refuse what traversone does not have", () => {
  const board = game.initial({ seats: 4, starter: 0, options: { target: 41 } });
  for (let seat = 0; seat < 4; seat++) {
    const view = privateView("traversone", board, seat);
    assert.ok(validView("traversone", view, seat, 4));
    const { hand, sizes, extra, totals } = readView(view);
    assert.deepEqual(hand, board.hands[seat]);
    assert.deepEqual(sizes, [10, 10, 10, 10]);
    assert.equal(extra.target, 41);
    assert.equal(totals.length, 4);
    assert.ok(!JSON.stringify(view).includes(JSON.stringify(board.hands[(seat + 1) % 4])));
  }
  const view = privateView("traversone", board, 0);
  const tamper = (index, value) => view.map((item, at) => at === index ? value : item);
  assert.ok(!validView("traversone", tamper(1, [0, 0]), 0, 4), "two scores");
  assert.ok(!validView("traversone", tamper(10, [board.hands[1][0]]), 0, 4), "a revealed card");
  assert.ok(!validView("traversone", tamper(11, { target: 41, accusi: "always" }), 0, 4), "tressette's rules");
  assert.ok(!validView("traversone", tamper(11, { target: 50 }), 0, 4), "an unknown target");
  assert.ok(!validBoard({ ...board, rules: { target: 21, accusi: "none" } }, 4, "traversone"));
  assert.ok(!validBoard({ ...board, scores: [0, 0] }, 4, "traversone"));
  assert.ok(!validBoard(board, 2, "traversone"));
});

test("medium ducks under the trick and throws its points when it cannot follow", () => {
  const board = structuredClone(game.initial({ seats: 4, starter: 0 }));
  // Seat 0 leads the ace of coins; seat 1 holds the three and the four of coins.
  const one = [card(3, 0), card(4, 0), card(5, 2), card(6, 2), card(7, 2), card(4, 3), card(5, 3), card(6, 3), card(7, 3), card(8, 3)];
  const zero = [card(1, 0), ...deck.filter(value => !one.includes(value) && value !== card(1, 0)).slice(0, 9)];
  const rest = deck.filter(value => !one.includes(value) && !zero.includes(value));
  Object.assign(board, { hands: [zero, one, rest.slice(0, 10), rest.slice(10)] });
  const played = applyCardMove("traversone", board, 0, card(1, 0));
  const decide = (state, seat) => bots.mediumPolicy({ view: game.view(state, seat), seat, moves: game.botMoves(game.view(state, seat)), memory: game.botMemory(state, seat), pick });
  assert.equal(decide(played, 1), card(4, 0));
  // Seat 1 without coins, with the ace of cups: it gives the ace away.
  const void1 = [card(1, 1), card(4, 1), card(5, 2), card(6, 2), card(7, 2), card(4, 3), card(5, 3), card(6, 3), card(7, 3), card(8, 3)];
  const zero2 = [card(7, 0), ...deck.filter(value => !void1.includes(value) && value !== card(7, 0) && Math.floor(value / 10) !== 0).slice(0, 9)];
  const rest2 = deck.filter(value => !void1.includes(value) && !zero2.includes(value));
  const board2 = Object.assign(structuredClone(board), { hands: [zero2, void1, rest2.slice(0, 10), rest2.slice(10)] });
  assert.equal(decide(applyCardMove("traversone", board2, 0, card(7, 0)), 1), card(1, 1));
});

test("every bot plays whole deals legally", async () => {
  const policies = { easy: bots.easyPolicy, medium: bots.mediumPolicy, strong: bots.strongPolicy, expert: expertPolicy };
  for (const level of Object.keys(policies)) {
    let board = game.initial({ seats: 4, starter: 0 });
    while (!board.breakdown) {
      const seat = board.turn;
      const view = game.view(board, seat);
      const started = performance.now();
      const move = await policies[seat % 2 ? "medium" : level]({ game, view, seat, starter: 0, moves: game.botMoves(view), pick, memory: game.botMemory(board, seat) });
      assert.ok(performance.now() - started < 1500);
      const next = game.action(board, move, { seat, hostSeat: 0 });
      assert.ok(next, `${level}: ${move} is legal`);
      board = next;
    }
    assert.equal(board.won.flat().length, 40);
  }
});

test("a traversone table seats four players without teams", () => {
  const world = createWorld();
  const players = ["hostess", "anna", "bruno", "carla"].map(name => world.player(name, { game: "traversone" }));
  seat(world, players);
  const [host] = players;
  assert.equal(host.state.teamChoice, undefined);
  assert.equal(host.state.mode, "solo");
  assert.deepEqual(host.state.players, ["hostess", "anna", "bruno", "carla"]);
  host.table.commands.start();
  world.run(100);
  for (const [index, player] of players.entries()) {
    const view = readView(player.state.board.length ? player.state.board : privateView("traversone", player.state.board, index));
    assert.equal(view.hand.length, 10);
    assert.equal(view.totals.length, 4);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { briscola, scopa, scopone, tressette } from "../docs/games/cards/index.js";
import { captureOptions, declarations, fishing, laterDeclarations, orderedHand, playableCards } from "../docs/games/cards/rules.js";
import { topicFor } from "../docs/js/transport/wire.js";
import { botCall, callsFor, lengthTold, piecesTold } from "../docs/games/cards/parlate.js";
import { botDecision } from "../docs/js/table/bots.js";

const games = { briscola, scopa, scopone, tressette };

test("Scopa requires an exact match before a combination and keeps competing sums", () => {
  assert.deepEqual(captureOptions([0, 3, 14, 24], 34), [[14], [24]]);
  assert.deepEqual(captureOptions([0, 2, 3, 5], 16), [[0, 5], [2, 3]]);
  assert.deepEqual(captureOptions([9], 18), []);
});

test("Tressette requires the led suit, while Briscola lets you play any card", () => {
  assert.deepEqual(playableCards("tressette", [1, 13, 24], [17]), [13]);
  assert.deepEqual(playableCards("tressette", [1, 13, 24], [37]), [1, 13, 24]);
  assert.deepEqual(playableCards("briscola", [1, 13, 24], [17]), [1, 13, 24]);
});

test("Briscola displays trump cards first and both groups from strongest to weakest", () => {
  const hand = [1, 21, 12, 9, 20, 10, 22, 38];
  assert.deepEqual(orderedHand("briscola", hand, 26), [20, 22, 21, 10, 12, 9, 38, 1]);
  assert.deepEqual(hand, [1, 21, 12, 9, 20, 10, 22, 38]);
});

test("Tressette groups cards by suit and displays each suit in trick strength order", () => {
  const hand = [32, 13, 16, 11, 19, 10, 14, 17, 18, 12, 15, 2];
  assert.deepEqual(orderedHand("tressette", hand), [2, 12, 11, 10, 19, 18, 17, 16, 15, 14, 13, 32]);
});

test("A trump wins at Briscola, while a three beats an ace of the led suit at Tressette", () => {
  const trump = { ...briscola.initial({ seats: 2, starter: 0 }), trump: 12, hands: [[0], [11]], stock: [] };
  const trumpTrick = briscola.action(briscola.action(trump, 0, { seat: 0 }), 11, { seat: 1 });
  assert.deepEqual(trumpTrick.won[1], [0, 11]);
  assert.deepEqual(trumpTrick.breakdown, [[0], [11]]);
  assert.deepEqual(trumpTrick.scores, [0, 1]);

  const lead = { ...tressette.initial({ seats: 2, starter: 0 }), hands: [[20], [22]], stock: [] };
  const ledTrick = tressette.action(tressette.action(lead, 20, { seat: 0 }), 22, { seat: 1 });
  assert.deepEqual(ledTrick.won[1], [20, 22]);
  assert.deepEqual(ledTrick.scores, [0, 2]);
});

test("Scopa counts a sweep during a deal but not on the final card", () => {
  const end = { ...scopa.initial({ seats: 2, starter: 0 }), hands: [[6], []], stock: [], table: [16], sweeps: [2, 0] };
  assert.equal(scopa.action(end, [6, []], { seat: 0 }), null);
  assert.equal(scopa.action(end, [6, [16]], { seat: 0 }).breakdown[0][4], 2);
  const earlier = { ...end, hands: [[6], [36]] };
  assert.equal(scopa.action(earlier, [6, [16]], { seat: 0 }).sweeps[0], 3);
});

test("Scopa and Scopone pause on the final discard before showing results", () => {
  for (const [game, seats] of [[scopa, 2], [scopone, 4]]) {
    const hands = Array.from({ length: seats }, (_, seat) => seat === 0 ? [0] : []);
    const board = { ...game.initial({ seats, starter: 0 }), hands, stock: [], table: [5], lastCapture: 1,
      won: [[], Array.from({ length: 40 }, (_, card) => card).filter(card => card !== 0 && card !== 5)] };
    const next = game.action(board, [0, []], { seat: 0 });
    assert.ok(next.breakdown);
    assert.equal(game.moveAnimationMs([0, []], board, next), 2500);
    assert.equal(game.moveAnimationMs([0, []], game.privateView(board, 0), game.privateView(next, 0)), 2500);
    const earlier = { ...board, hands: hands.map((hand, seat) => seat === 1 ? [10] : hand) };
    const continued = game.action(earlier, [0, []], { seat: 0 });
    assert.equal(game.moveAnimationMs([0, []], earlier, continued), 0);
  }
});

test("The host can deal again after changing seats", () => {
  const end = { ...scopone.initial({ seats: 4, starter: 1 }), turn: null, breakdown: [[0], [1]], scores: [0, 1] };
  assert.equal(scopone.action(end, "deal", { seat: 0, starter: 1, hostSeat: 1 }), null);
  assert.equal(scopone.action(end, "deal", { seat: 1, starter: 1, hostSeat: 1 }).turn, 2);
});

for (const [kind, game] of Object.entries(games)) {
  for (const { seats } of Object.values(game.modes)) {
    test(`${game.title} with ${seats} seats deals, plays and scores complete hands`, () => {
      for (let run = 0; run < 40; run++) {
        const opening = run % seats;
        let board = game.initial({ seats: seats, starter: opening });
        assert.equal(board.turn, opening);
        let move = 0;
        while (board.turn !== null) {
          assert(move < 40);
          assert(game.validState(board, seats));
          const seat = board.turn;
          const legal = playableCards(kind, board.hands[seat], board.table);
          const card = legal[(run + move) % legal.length];
          const options = fishing(kind) ? captureOptions(board.table, card) : [];
          const action = fishing(kind) ? [card, options[0] ?? []] : card;
          assert.equal(game.action(board, action, { seat: (seat + 1) % seats }), null);
          board = game.action(board, action, { seat });
          assert(board);
          move++;
        }
        assert.equal(move, kind === "scopa" ? 36 : 40);
        assert.equal(board.won.flat().length, 40);
        const total = board.scores[0] + board.scores[1];
        // Briscola: 120 points in the deal, and the deal won by whoever has more.
        if (kind === "briscola") {
          const [left, right] = board.breakdown.map(([points]) => points);
          assert.equal(left + right, 120);
          assert.deepEqual(board.scores, [Number(left > right), Number(right > left)]);
        }
        // Tressette: 11 points in the cards, plus whatever was declared.
        if (kind === "tressette") assert.equal(total - board.breakdown.reduce((sum, line) => sum + line[1], 0), 11);
        // Scopa and scopone: the re bello (king of coins) goes to whoever took it.
        if (fishing(kind)) {
          assert.deepEqual(board.breakdown.map(line => line[5]), board.won.map(cards => Number(cards.includes(9))));
          assert.ok(board.breakdown.every(line => line.length === 6));
          // The counts behind the points: all 40 cards and 10 coins, and who wins each.
          const [left, right] = board.tally;
          assert.equal(left[0] + right[0], 40);
          assert.equal(left[1] + right[1], 10);
          assert.deepEqual(board.breakdown.map(line => line[0]), [Number(left[0] > right[0]), Number(right[0] > left[0])]);
          assert.deepEqual(board.breakdown.map(line => line[3]), [Number(left[2] > right[2]), Number(right[2] > left[2])]);
        }
        if (!game.finished(board)) assert.equal(game.action(board, "deal", { seat: 0 }).turn, (opening + 1) % seats);
      }
    });
  }
}

test("Card snapshots expose one hand and channel topics expose none", () => {
  const board = scopone.initial({ seats: 4, starter: 0 });
  const state = { game: "scopone", board, lastMove: [1, []] };
  assert.deepEqual(JSON.parse(topicFor(state, true)), { game: "scopone", remote: true });
  for (let seat = 0; seat < 4; seat++) {
    const view = scopone.privateView(board, seat);
    assert(scopone.validView(view, seat, 4));
    assert.deepEqual(view[4], board.hands[seat]);
    assert.deepEqual(view[5], []);
    assert.deepEqual(view[3], [10, 10, 10, 10]);
    assert(!scopone.validState(view, 4));
  }
});

test("Only Briscola partners see each other's cards after the last draw", () => {
  let board = briscola.initial({ seats: 4, starter: 0 });
  while (board.stock.length) {
    for (let seat = 0; seat < 4; seat++) assert.deepEqual(briscola.privateView(board, seat)[10], []);
    board = briscola.action(board, board.hands[board.turn][0], { seat: board.turn });
  }
  assert.deepEqual(board.hands.map(hand => hand.length), [3, 3, 3, 3]);
  for (let seat = 0; seat < 4; seat++) {
    const view = briscola.privateView(board, seat);
    const partner = (seat + 2) % 4;
    assert(briscola.validView(view, seat, 4));
    assert.deepEqual(view[10], board.hands[partner]);
    assert(!view[10].some(card => board.hands[(seat + 1) % 4].includes(card)));
    assert(!view[10].some(card => board.hands[(seat + 3) % 4].includes(card)));
  }
  assert.deepEqual(briscola.privateView({ ...briscola.initial({ seats: 2, starter: 0 }), stock: [] }, 0)[10], []);
  assert.deepEqual(tressette.privateView(tressette.initial({ seats: 4, starter: 0 }), 0)[10], []);
});

test("Tressette finds the declarations in a hand", () => {
  // Ace, two and three of coins (0, 1, 2) and all four aces (0, 10, 20, 30).
  assert.deepEqual(declarations([0, 1, 2, 10, 20, 30, 5, 6, 7, 8]), [[0, 0, 3], [1, 1, 4]]);
  // Three threes lacking swords (3): the declaration names the suit.
  assert.deepEqual(declarations([2, 12, 22, 4, 5]), [[1, 3, 3, 3]]);
  assert.deepEqual(declarations([0, 1, 12, 13]), []);
});

test("Tressette declares with the first card and scores declarations at the end of the deal", () => {
  const deal = { ...tressette.initial({ seats: 2, starter: 0 }), hands: [[0, 1, 2], [3, 4, 5]], stock: [] };
  const first = tressette.action(deal, 0, { seat: 0 });
  assert.deepEqual(first.accusi, [[[0, 0, 3]], null]);
  const view = tressette.privateView(first, 1);
  assert.deepEqual(view[11], { target: 21, accusi: "always", declared: [[[0, 0, 3]], null], captured: [0, 0] });
  assert.ok(tressette.validView(view, 1, 2));
  assert.ok(!tressette.validView([...view.slice(0, 11), { ...view[11], declared: [[[0, 0, 9]], null] }], 1, 2));
  assert.ok(!tressette.validView([...view.slice(0, 11), { ...view[11], target: 22 }], 1, 2));
  let board = first;
  for (const [seat, card] of [[1, 3], [0, 1], [1, 4], [0, 2], [1, 5]]) board = tressette.action(board, card, { seat });
  assert.deepEqual(board.accusi, [[[0, 0, 3]], []]);
  // Ace, two and three taken: 5 thirds make 1 point, plus 1 for the last trick, plus 3 declared.
  assert.deepEqual(board.breakdown, [[2, 3], [0, 0]]);
  // Behind those points: six cards worth five thirds, and the last trick.
  assert.deepEqual(board.tally, [[6, 5, 1], [0, 0, 0]]);
  assert.deepEqual(tressette.privateView(board, 1)[11].tally, board.tally);
  assert.ok(tressette.validView(tressette.privateView(board, 1), 1, 2));
  assert.deepEqual(board.scores, [5, 0]);
});

test("Tressette adds later declarations in full without repeating an unchanged combination", () => {
  const tris = [[1, 1, 3, 3]];
  const seven = [...tris, [1, 1, 4]];
  assert.deepEqual(laterDeclarations(tris, [0, 10, 20, 30], 30), seven);
  assert.deepEqual(laterDeclarations(seven, [0, 10, 20, 30, 5], 5), seven);
  assert.deepEqual(laterDeclarations(seven, [0, 10, 20, 30], 30), seven);
  // One of the original aces was played: the new trio is a separate three points.
  assert.deepEqual(laterDeclarations(tris, [0, 10, 30], 30), [...tris, [1, 1, 3, 2]]);
  // A new draw may complete a napoletana too.
  assert.deepEqual(laterDeclarations([[1, 1, 4]], [0, 10, 20, 30, 1, 2], 2), [[1, 1, 4], [0, 0, 3]]);
});

test("Tressette declares after drawing and keeps seven bonus points through scoring", () => {
  for (const [accusi, expected] of [["always", 7], ["initial", 3]]) {
    const hands = [[0, 10, 20, 5, 6], [3, 8, 9, 15, 16]];
    const stock = [30, ...Array.from({ length: 40 }, (_, card) => card).filter(card => card !== 30 && !hands.flat().includes(card))];
    let board = { ...tressette.initial({ seats: 2, starter: 0, options: { accusi } }), hands, stock };
    board = tressette.action(board, 5, { seat: 0 });
    board = tressette.action(board, 3, { seat: 1 });
    assert.equal(board.accusi[0].reduce((sum, item) => sum + item[2], 0), expected);
    assert.ok(tressette.validState(board, 2));
    assert.ok(tressette.validView(tressette.privateView(board, 1), 1, 2));
    // Complete the deal without creating additional combinations for seat zero.
    while (!board.breakdown) {
      const moves = tressette.botMoves(tressette.privateView(board, board.turn));
      board = tressette.action(board, moves[0], { seat: board.turn });
      assert.ok(tressette.validView(tressette.privateView(board, 1), 1, 2));
    }
    assert.equal(board.breakdown[0][1], board.accusi[0].reduce((sum, item) => sum + item[2], 0));
    assert.ok(board.breakdown[0][1] >= expected);
  }
});

test("Boards saved before declarations existed are still valid", () => {
  const { accusi, rules, ...older } = tressette.initial({ seats: 2, starter: 0 });
  assert.ok(Array.isArray(accusi));
  assert.deepEqual(rules, { target: 21, accusi: "always", parlate: true });
  assert.ok(tressette.validState(older, 2));
  assert.equal(tressette.privateView(older, 0).length, 11);
});

test("A tressette table plays to the chosen target, with or without declarations", () => {
  const none = tressette.initial({ seats: 2, starter: 0, options: { target: 31, accusi: "none" } });
  assert.deepEqual(none.rules, { target: 31, accusi: "none", parlate: true });
  assert.equal(none.accusi, undefined);
  const played = tressette.action({ ...none, hands: [[0, 1, 2], [3, 4, 5]], stock: [] }, 0, { seat: 0 });
  assert.equal(played.accusi, undefined);
  // 25 points end a match to 21 but not one to 31.
  const end = { ...none, breakdown: [[1], [0]], scores: [25, 3], turn: null };
  assert.ok(!tressette.finished(end));
  assert.ok(tressette.finished({ ...end, scores: [31, 3] }));
  assert.ok(tressette.action(end, "deal", { seat: 0, hostSeat: 0 }).rules.target === 31);
  assert.ok(!tressette.validState({ ...none, rules: { target: 30, accusi: "none" } }, 2));
});

test("Declarations come only from the hand as dealt, with each player's first card", () => {
  // Seat 0 holds three aces (0, 10, 20), wins the first trick with the six of coins (5)
  // over the four (3) and draws the fourth ace (30): it adds nothing to the declaration.
  const board = { ...tressette.initial({ seats: 2, starter: 0, options: { accusi: "initial" } }),
    hands: [[0, 10, 20, 5, 6], [3, 8, 9, 15, 16]], stock: [30, 35] };
  const first = tressette.action(board, 5, { seat: 0 });
  assert.deepEqual(first.accusi[0], [[1, 1, 3, 3]]);
  const second = tressette.action(first, 3, { seat: 1 });
  assert.ok(second.hands[0].includes(30));
  const later = tressette.action(second, 6, { seat: 0 });
  assert.deepEqual(later.accusi[0], [[1, 1, 3, 3]]);
});

test("Single-deal games finish after one deal, including a tie", () => {
  for (const game of [tressette, scopa, scopone]) {
    const board = game.initial({ seats: game === scopone ? 4 : 2, starter: 0, options: { target: 0 } });
    assert.equal(board.rules.target, 0);
    assert.ok(!game.finished(board));
    assert.ok(game.validView(game.privateView(board, 0), 0, board.hands.length));
    assert.ok(game.finished({ ...board, scores: [3, 2], breakdown: [[3], [2]], turn: null }));
    assert.ok(game.finished({ ...board, scores: [3, 3], breakdown: [[3], [3]], turn: null }));
  }
});

test("Table options are checked and default when missing", () => {
  assert.deepEqual(tressette.chooseOptions({ target: 41 }), { target: 41, accusi: "always", parlate: true });
  assert.deepEqual(tressette.chooseOptions({ target: 99, accusi: "x" }), { target: 21, accusi: "always", parlate: true });
  assert.ok(tressette.validOptions(undefined));
  assert.ok(tressette.validOptions({ target: 31, accusi: "none", parlate: false }));
  assert.ok(tressette.validOptions({ target: 31, accusi: "always", parlate: true }));
  assert.ok(!tressette.validOptions({ target: 31, accusi: "sometimes" }));
  assert.ok(!tressette.validOptions({ target: 31 }));
  assert.ok(!briscola.validOptions({ target: 31, accusi: "always" }));
  assert.deepEqual(briscola.chooseOptions({ target: 31 }), { bestOf: 3 });
  assert.ok(briscola.validOptions({ bestOf: 3 }));
  assert.ok(!briscola.validOptions({ bestOf: 2 }));
  // Scopa and scopone: 11, 21 or 31 points.
  assert.deepEqual(scopa.chooseOptions({ bestOf: 3 }), { target: 11, reBello: true });
  assert.deepEqual(scopa.chooseOptions({ target: 21, reBello: false }), { target: 21, reBello: false });
  assert.ok(!scopa.validOptions({ target: 41, reBello: true }));
  const toTwentyOne = scopa.initial({ seats: 2, starter: 0, options: { target: 21, reBello: true } });
  assert.deepEqual(toTwentyOne.rules, { target: 21, reBello: true });
  assert.ok(scopa.validState(toTwentyOne, 2));
  assert.ok(!scopa.finished({ ...toTwentyOne, scores: [12, 3], breakdown: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], turn: null }));
});

test("A full waiting room travels whole in the topic, even with long names and options", () => {
  const nick = "x".repeat(16);
  const waiting = {
    v: 1, game: "tressette", mode: "teams", host: nick, name: "é".repeat(16) + "x".repeat(16), options: { target: 41, accusi: "initial" },
    created: 1765000000, players: [nick, `${nick.slice(1)}a`, `${nick.slice(1)}b`, `${nick.slice(1)}c`],
    rev: 9999, round: 9, starter: 3, rematch: 7, board: null, teamChoice: true, teamMove: true,
  };
  assert.equal(topicFor(waiting, true), JSON.stringify(waiting));
  assert.ok(new TextEncoder().encode(topicFor(waiting, true)).length <= 370);
  // During the game only the metadata travels, without the lobby's decorations.
  const playing = JSON.parse(topicFor({ ...waiting, board: { hands: [] }, lastMove: [1, 2] }, true));
  assert.equal(playing.remote, true);
  assert.equal(playing.name, undefined);
  assert.equal(playing.options, undefined);
  assert.equal(playing.board, undefined);
  // A room that cannot fit keeps its seats and loses its name.
  const crowded = JSON.parse(topicFor({ ...waiting, name: "y".repeat(200) }, true));
  assert.deepEqual(crowded.players, waiting.players);
  assert.equal(crowded.board, null);
  assert.equal(crowded.name, undefined);
});

test("Briscola best of 3 deals on until a side wins two deals, and a tied deal counts for nobody", () => {
  const match = briscola.initial({ seats: 2, starter: 0, options: { bestOf: 3 } });
  assert.deepEqual(match.rules, { bestOf: 3 });
  const ended = (scores, breakdown) => ({ ...match, scores, breakdown, turn: null });
  assert.ok(!briscola.finished(ended([1, 0], [[70], [50]])));
  assert.ok(!briscola.finished(ended([1, 1], [[60], [60]])));
  assert.ok(briscola.finished(ended([2, 1], [[70], [50]])));
  const next = briscola.action(ended([1, 0], [[70], [50]]), "deal", { seat: 0, hostSeat: 0 });
  assert.deepEqual(next.scores, [1, 0]);
  assert.deepEqual(next.rules, { bestOf: 3 });
  assert.equal(next.number, 2);
  // A single deal ends the match whatever the score, a tie included.
  const single = briscola.initial({ seats: 2, starter: 0, options: { bestOf: 1 } });
  assert.ok(briscola.finished({ ...single, scores: [0, 0], breakdown: [[60], [60]], turn: null }));
  // Players see the match length in their view.
  assert.deepEqual(briscola.privateView(match, 1)[11], { bestOf: 3, captured: [0, 0] });
  assert.ok(briscola.validView(briscola.privateView(match, 1), 1, 2));
  assert.ok(!briscola.validView([...briscola.privateView(match, 1).slice(0, 11), { bestOf: 4 }], 1, 2));
});

test("Parlate: the leader is offered only what is true of the suit it leads", () => {
  // Coins (suit 0): the ace is 0, the two 1, the three 2, the four 3, the king 9.
  assert.deepEqual(callsFor([2, 3, 4, 5], 0), ["busso", "pezzi:3:4"]);
  assert.deepEqual(callsFor([3, 4, 15], 0), ["liscio"]);
  assert.deepEqual(callsFor([3, 4, 15], 1), ["volo"]);
  assert.deepEqual(callsFor([1, 0, 9], 0), ["chiedo:3", "pezzi:2A:3"]);
  // A two third with the king: "ho il due", or "ribusso".
  assert.deepEqual(callsFor([1, 9, 3], 0), ["due", "ribusso"]);
  assert.deepEqual(callsFor([3, 4, 5, 6, 7], 0), ["lisce:5"]);
});

test("Parlate: the leader declares with its card, the call stays for the trick and then goes to the last", () => {
  const start = tressette.initial({ seats: 4, starter: 0 });
  const board = { ...start, hands: [[2, 3, 4, 5], [6, 7, 8, 10], [11, 12, 13, 14], [16, 17, 18, 19]], stock: [] };
  assert.equal(tressette.action(board, [2, "tre"], { seat: 0 }), null);
  const led = tressette.action(board, [2, "busso"], { seat: 0 });
  assert.deepEqual(led.call, [0, "busso"]);
  // Everyone sees it (the board here holds only some cards, so it is no whole board).
  const view = tressette.privateView(led, 1);
  assert.deepEqual(view[11].call, [0, "busso"]);
  assert.ok(tressette.validView(view, 1, 4));
  // Only the leader speaks.
  assert.equal(tressette.action(led, [6, "liscio"], { seat: 1 }), null);
  const done = [[6, 1], [11, 2], [16, 3]].reduce((state, [card, seat]) => tressette.action(state, card, { seat }), led);
  assert.equal(done.call, null);
  assert.deepEqual(done.lastCall, [0, "busso"]);
  // The deal keeps every call, for all to see.
  assert.deepEqual(done.calls, [[0, 2, "busso"]]);
  assert.deepEqual(tressette.privateView(done, 3)[11].calls, [[0, 2, "busso"]]);
  // Two players do not speak.
  const duel = tressette.initial({ seats: 2, starter: 0 });
  assert.equal(duel.call, undefined);
  assert.equal(tressette.action({ ...duel, hands: [[2, 3, 4, 5], [6, 7]], stock: [] }, [2, "busso"], { seat: 0 }), null);
});

test("Parlate: bots that lead say a true call, the random one sometimes none", () => {
  const hand = [2, 3, 4, 5, 9, 11, 13, 21, 25, 35];
  assert.equal(botCall(hand, 2, "strong", () => 0), "bussoLungo");
  assert.equal(botCall(hand, 35, "medium", () => 0), "volo");
  assert.equal(botCall(hand, 2, "easy", () => 1), null);
  assert.equal(botCall(hand, 2, "random", n => n - 1), null);
  const start = tressette.initial({ seats: 4, starter: 0 });
  const board = { ...start, hands: [hand, [6, 7, 8, 10, 12, 14, 15, 16, 17, 18], [19, 20, 22, 23, 24, 26, 27, 28, 29, 30], [31, 32, 33, 34, 36, 37, 38, 39, 0, 1]], stock: [] };
  const accepts = move => tressette.action(board, move, { seat: 0 }) !== null;
  const move = botDecision({ game: tressette, board, seat: 0, starter: 0, accepts, pick: () => 0, level: "strong",
    policy: () => 2 });
  assert.deepEqual(move, [2, "bussoLungo"]);
  assert.ok(accepts(move));
  // Following, or in a duel, a bot says nothing.
  const led = tressette.action(board, move, { seat: 0 });
  assert.equal(botDecision({ game: tressette, board: led, seat: 1, starter: 0, accepts: () => true, pick: () => 0,
    level: "strong", policy: ({ moves }) => moves[0] }), 6);
});

test("Parlate: what a call tells of the pieces and the length, for the bots that listen", () => {
  assert.equal(piecesTold("busso"), "3");
  assert.equal(piecesTold("chiedo:3"), "2A");
  assert.equal(piecesTold("lisce:4"), "");
  assert.equal(piecesTold("volo"), null);
  assert.deepEqual(lengthTold("bussoLungo"), [false, 5]);
  assert.deepEqual(lengthTold("pezzi:3A:4"), [true, 4]);
  assert.equal(lengthTold("chiedo:2"), null);
});

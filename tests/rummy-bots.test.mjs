import assert from "node:assert/strict";
import test from "node:test";
import { encodeCards, frenchCard as card, joker, HEARTS as H, DIAMONDS as D, CLUBS as C, SPADES as S } from "../docs/js/cards/french-deck.js";
import { games } from "../docs/games/index.js";
import { analyzeMeld } from "../docs/games/french/melds.js";
import { applyMove, kindRules, newMatch } from "../docs/games/rummy/rules.js";
import { burracoMove } from "../docs/games/rummy/burraco-plan.js";
import { nextMove, planTurn } from "../docs/games/rummy/plan.js";
import { botDecision, botLevels } from "../docs/js/table/bots.js";

const game = games["scala-40"];
const rules = kindRules["scala-40"].turn;
const pick = n => Math.floor(Math.random() * n);
const decide = (board, level, game) => {
  const seat = board.turn;
  return botDecision({ game, board, seat, starter: 0, level, pick, policy: game.botLevels[level],
    accepts: move => game.action(board, move, { seat, hostSeat: 0 }) !== null });
};

test("scala 40 offers random, easy, medium and strong", () => {
  assert.deepEqual(botLevels(game), ["random", "easy", "medium", "strong"]);
});

test("scala 40, strong: the melds that open at 40, a joker in the best place", () => {
  // 9-10-J of hearts (29) with a joker as the queen (39) is not enough; as an eight
  // with the two eights (24), it is.
  const hand = [card(H, 9), card(H, 10), card(H, 11), card(C, 8), card(D, 8), joker(), card(S, 2), card(D, 4)];
  const plan = planTurn({ hand, melds: [], opened: false }, rules);
  assert.equal(plan.melds.length, 2);
  assert.ok(plan.melds.some(meld => meld.includes(joker()) && meld.includes(card(C, 8))));
  // Below 40 it lays nothing, and keeps what goes on.
  const low = planTurn({ hand: [card(H, 2), card(H, 3), card(H, 4), card(S, 13)], melds: [], opened: false }, rules);
  assert.deepEqual([low.melds, low.discard], [[], card(S, 13)]);
});

test("scala 40, strong: the discard taken is used, even with its twin in the hand", () => {
  const board = newMatch("scala-40", 2, 0);
  const run = analyzeMeld([card(S, 8), joker(), card(S, 10)]);
  Object.assign(board, { turn: 0, melds: [{ ...run, owner: 1 }], opened: [true, true], discard: [card(S, 9, 1)] });
  board.hands[0] = [card(H, 2), card(S, 9), card(D, 5), card(C, 13)];
  const strong = game.botLevels.strong;
  const memory = game.botMemory(board);
  assert.equal(strong({ view: game.view(board, 0), seat: 0, moves: ["stock"], memory }), "pile");
  const taken = applyMove(board, 0, "pile");
  assert.deepEqual(nextMove({ hand: taken.hands[0], melds: taken.melds, opened: true, taken: taken.taken }, rules), ["w", 0, encodeCards([card(S, 9, 1)])]);
  // One it can do nothing with stays there.
  board.discard = [card(D, 12)];
  assert.equal(strong({ view: game.view(board, 0), seat: 0, moves: ["stock"], memory: game.botMemory(board) }), "stock");
});

test("ramino, strong: any meld opens; a useful discard is taken, and never goes straight back", () => {
  const ramino = games.ramino;
  assert.deepEqual(botLevels(ramino), ["random", "easy", "medium", "strong"]);
  const { turn } = kindRules.ramino;
  assert.equal(planTurn({ hand: [card(H, 2), card(H, 3), card(H, 4), card(S, 13)], melds: [], opened: false }, turn).melds.length, 1);
  // Nothing made: nothing goes on the table's melds before opening.
  const table = [analyzeMeld([card(C, 5), card(C, 6), card(C, 7)])];
  assert.deepEqual(planTurn({ hand: [card(C, 8), card(D, 12), card(S, 2)], melds: table, opened: false }, turn).placed, []);
  const board = newMatch("ramino", 2, 0);
  const ask = () => ramino.botLevels.strong({ view: ramino.view(board, 0), seat: 0, moves: ["stock", "pile"], memory: ramino.botMemory(board) });
  Object.assign(board, { turn: 0, discard: [card(H, 4)] });
  board.hands[0] = [card(H, 2), card(H, 3), card(S, 13), card(D, 9)];
  assert.equal(ask(), "pile");
  board.discard = [card(C, 12)];
  assert.equal(ask(), "stock");
  // Left with the card taken and another, it discards the other.
  const held = nextMove({ hand: [card(S, 13), card(D, 2)], melds: [], opened: true, taken: card(S, 13) }, turn);
  assert.deepEqual(held, ["d", encodeCards([card(D, 2)])]);
});

test("burraco, strong: a clean burraco, a useful pile, and no gifts to the others", () => {
  const burraco = games.burraco;
  assert.deepEqual(botLevels(burraco), ["random", "easy", "medium", "strong"]);
  const { turn } = kindRules.burraco;
  const run = (owner, ...cards) => ({ ...analyzeMeld(cards, turn.meld), owner });
  const mine = run(0, ...[4, 5, 6, 7, 8, 9].map(rank => card(H, rank)));
  const state = { side: 0, pozzetto: false, taken: null, pile: [], phase: "play", melds: [mine] };
  // The natural seventh card, not the joker.
  assert.deepEqual(burracoMove({ ...state, hand: [joker(), card(H, 10), card(S, 13), card(D, 6)] }, turn), ["a", 0, encodeCards([card(H, 10)])]);
  assert.equal(burracoMove({ ...state, phase: "draw", hand: [card(S, 13), card(D, 6)], pile: [card(H, 10)] }, turn), "pile");
  // The nine of clubs would go on the others' run.
  const theirs = run(1, card(C, 6), card(C, 7), card(C, 8));
  assert.deepEqual(burracoMove({ ...state, melds: [theirs], hand: [card(C, 9), card(S, 6), card(D, 13)] }, turn), ["d", encodeCards([card(D, 13)])]);
});

for (const [id, game] of ["scala-40", "ramino", "burraco"].map(id => [id, games[id]])) {
  test(`${id}: every level plays whole hands, strong without a refused move`, () => {
    for (const seats of [2, 4]) for (const level of ["easy", "medium", "strong", "strong", "strong"]) {
      let board = newMatch(id, seats, 0);
      for (let step = 0; !board.over && step < 4000; step++) {
        const seat = board.turn;
        if (level === "strong") {
          const move = game.botLevels.strong({ view: game.view(board, seat), seat, moves: [], memory: game.botMemory(board) });
          assert.ok(applyMove(board, seat, move), JSON.stringify(move));
        }
        board = applyMove(board, seat, decide(board, level, game));
        assert.ok(board);
      }
    }
  });
}

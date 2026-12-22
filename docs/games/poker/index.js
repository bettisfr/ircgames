// Texas hold'em and five-card draw (poker classico): one tournament engine (engine.js),
// two games. Guests only ever hold a view (an array); the host holds the whole board.
import { defineGame } from "../define.js";
import { DRAW, HOLDEM, applyMove, asView, everyChoices, isView, newTournament, privateView, stackChoices,
  validBoard, validView } from "./engine.js";
import { botMoves, easyPolicy, strongPolicy } from "./bots.js";

// The pause on a hand's result before the next can be dealt (a bot deals after it).
export const resultPauseMs = 2400;
const phaseOf = (variant, board) => asView(variant, board).phase;

function pokerGame(variant, title, options) {
  return defineGame({
    variant, title, category: "card", privateHands: true,
    // Moves go to the host alone: a draw's discards are nobody else's business.
    privateActions: true,
    modes: { duel: { label: "1vs1", seats: 2 }, table: { label: "4 players", seats: 4, teams: false } },
    options,
    initial: ({ seats, starter, options: chosen }) => newTournament(variant, seats, starter, chosen),
    action: (board, move, { seat }) => isView(board) ? null : applyMove(board, seat, move),
    validState: (board, seats) => validBoard(variant, board, seats),
    validView: (view, seat, seats) => validView(variant, view, seat, seats),
    privateView,
    view: (board, seat) => isView(board) ? board : privateView(board, seat),
    turn: board => asView(variant, board).turn,
    finished: board => {
      const view = asView(variant, board);
      return view.phase === "over" && view.bet.stacks.filter(stack => stack > 0).length <= 1;
    },
    // A hand just over: its result stays in sight a moment.
    moveAnimationMs: (move, before, after) => before && after && phaseOf(variant, after) === "over"
      && phaseOf(variant, before) !== "over" ? resultPauseMs : 0,
    botMoves: (view, seat) => botMoves(variant, view, seat),
    botLevels: { easy: easyPolicy, strong: strongPolicy },
    // A random bot never folds when it may check (botMoves leaves fold out then).
  });
}

const stack = { id: "stack", choices: stackChoices, default: 1000 };
export const texasHoldem = pokerGame(HOLDEM, "Texas Hold’em", [
  stack, { id: "blindsEvery", choices: everyChoices, default: 10 },
]);
export const poker = pokerGame(DRAW, "Poker", [
  stack, { id: "antesEvery", choices: everyChoices, default: 10 },
]);

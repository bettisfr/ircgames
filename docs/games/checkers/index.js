import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, strongPolicy } from "./bot.js";

export const checkers = defineGame({
  title: "Italian checkers",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "white",
  initial: () => rules.initial(),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  botMoves: state => rules.checkersMoves(state.squares, state.color).map(move => move.path),
  botLevels: { easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy },
  moveAnimationMs: rules.moveAnimationMs,
});

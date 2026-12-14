import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, strongPolicy } from "./bot.js";

export const othello = defineGame({
  title: "Othello",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "black",
  initial: () => rules.initial(),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  moveNotice: rules.moveNotice,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  botMoves: state => rules.legalMoves(state),
  botLevels: { easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy },
  moveAnimationMs: rules.moveAnimationMs,
});

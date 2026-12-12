import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { mark, moveAnimationMs, render } from "./ui.js";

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
  botMoves: () => [...Array(rules.size * rules.size).keys()],
  mark,
  moveAnimationMs,
  render,
});

import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { mark, moveAnimationMs, render } from "./ui.js?v=language";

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
  mark,
  moveAnimationMs,
  render,
});

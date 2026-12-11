import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { mark, moveAnimationMs, render } from "./ui.js";

export const chess = defineGame({
  title: "Chess",
  category: "board",
  firstMark: "White",
  modes: { duel: { label: "1vs1", seats: 2 } },
  initial: () => rules.initial(),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  mark,
  moveAnimationMs,
  render,
});

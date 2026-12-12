import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { mark, moveAnimationMs, preview, render } from "./ui.js";

export const go = defineGame({
  title: "Go",
  category: "board",
  firstMark: "black",
  modes: { duel: { label: "1vs1", seats: 2 } },
  // The goban: the full 19×19 or the quick 9×9.
  options: [{ id: "size", choices: [9, 19], default: 19 }],
  initial: ({ options } = {}) => rules.initial(options?.size),
  restart: (board, { options } = {}) => rules.initial(options?.size ?? Math.sqrt(board.grid.length)),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  mark,
  moveAnimationMs,
  preview,
  render,
});

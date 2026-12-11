import { defineGame } from "../define.js?v=i18n-cache";
import * as rules from "./rules.js?v=i18n-cache";
import { mark, moveAnimationMs, preview, render } from "./ui.js?v=i18n-cache";

export const go = defineGame({
  title: "Go",
  category: "board",
  firstMark: "black",
  modes: { duel: { label: "1vs1 · 19×19", seats: 2 } },
  initial: () => rules.initial(),
  restart: board => rules.restart(board),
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

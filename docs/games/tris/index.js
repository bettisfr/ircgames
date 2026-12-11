import { defineGame } from "../define.js?v=i18n-cache";
import * as rules from "./rules.js?v=i18n-cache";
import { mark, preview, render } from "./ui.js?v=i18n-cache";

export const tris = defineGame({
  title: "Tic-tac-toe",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  initial: () => rules.initial(),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  mark,
  preview,
  render,
});

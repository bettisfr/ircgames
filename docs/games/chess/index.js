import { defineGame } from "../define.js?v=i18n-cache";
import * as rules from "./rules.js?v=i18n-cache";
import { mark, moveAnimationMs, render } from "./ui.js?v=i18n-cache";

export const chess = defineGame({
  title: "Chess",
  category: "board",
  firstMark: "white",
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

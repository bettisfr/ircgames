import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { t } from "../../js/i18n.js";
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
  seatCounter: (state, seat, { starter }) => {
    const count = rules.score(state)[rules.markForSeat(seat, starter)];
    return { value: count, label: t("othello.discs", { count }) };
  },
  botMoves: () => [...Array(rules.size * rules.size).keys()],
  mark,
  moveAnimationMs,
  render,
});

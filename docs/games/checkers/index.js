import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { t } from "../../js/i18n.js";
import { mark, moveAnimationMs, render } from "./ui.js";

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
  seatCounter: (state, seat, { starter, board }) => {
    const color = rules.markForSeat(seat, starter);
    const opponent = rules.pieceColors[1 - color];
    const count = rules.start.split(opponent).length - (board ?? state).squares.toLowerCase().split(opponent).length;
    return { value: count, label: t("checkers.taken", { count }) };
  },
  botMoves: state => rules.checkersMoves(state.squares, state.color).map(move => move.path),
  mark,
  moveAnimationMs,
  render,
});

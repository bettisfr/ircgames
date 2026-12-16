import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, strongPolicy } from "./bot.js";
import { perfectPolicy } from "./perfect.js";

export const connectFour = defineGame({
  title: "Connect Four",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "red",
  initial: () => rules.initial(),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  botMoves: () => [...Array(rules.columns).keys()],
  botLevels: { easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy, perfect: perfectPolicy },
  moveAnimationMs: rules.moveAnimationMs,
});

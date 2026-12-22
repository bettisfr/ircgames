import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, strongPolicy } from "./bot.js";
import { expertPolicy } from "./expert.js";

export const mill = defineGame({
  title: "Nine Men’s Morris",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "white",
  initial: rules.initial,
  action: (state, move, { seat, starter }) => rules.action(state, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  moveAnimationMs: rules.moveAnimationMs,
  botMoves: rules.legalMoves,
  botLevels: { easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy, expert: expertPolicy },
});

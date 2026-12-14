import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, perfectPolicy } from "./bot.js";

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
  botMoves: () => [...Array(9).keys()],
  botLevels: { easy: easyPolicy, perfect: perfectPolicy },
});

import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { Chess } from "./vendor/chess.js/engine.mjs";
import { chessLevels } from "./bot.js";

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
  botMoves: state => new Chess(state.fen).moves({ verbose: true }).map(move => move.from + move.to + (move.promotion ?? "")),
  botLevels: chessLevels(),
  moveAnimationMs: rules.moveAnimationMs,
});

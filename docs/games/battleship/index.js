import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, strongPolicy } from "./bot.js";
import { expertPolicy } from "./expert.js";

export const battleship = defineGame({
  title: "Battleship", category: "board", privateHands: true, privateActions: true,
  modes: { duel: { label: "1vs1", seats: 2 } },
  initial: ({ starter }) => rules.initial(starter),
  action: (board, move, { seat }) => rules.action(board, seat, move),
  finished: rules.finished,
  turn: rules.turn,
  validState: rules.validState,
  validView: rules.validView,
  privateView: rules.privateView,
  view: (board, seat) => board.fleets ? rules.privateView(board, seat) : board,
  botMoves: rules.botMoves,
  botLevels: { easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy, expert: expertPolicy },
  botFreeMoves: true, // the expert places a fleet of its own
});

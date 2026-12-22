import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, strongPolicy } from "./bot.js";

export const domino = defineGame({
  title: "Domino", category: "board", privateHands: true, privateActions: true,
  modes: { duel: { label: "1vs1", seats: 2 } },
  initial: ({ starter }) => rules.initial(starter),
  action: (board, move, { seat }) => rules.action(board, seat, move),
  finished: board => board.points !== null,
  validState: rules.validState, validView: rules.validView,
  privateView: rules.privateView,
  view: (board, seat) => board.hands ? rules.privateView(board, seat) : board,
  turn: board => board.turn,
  botMoves: rules.movesFor,
  // The values each seat has shown it lacks, by drawing or passing (rules.js).
  botMemory: board => board.hands ? { lacks: [...(board.lacks ?? [0, 0])] } : null,
  botLevels: { easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy },
});

import { defineGame } from "../define.js";
import { applyMove, isBurraco, newMatch } from "./rules.js";
import { asView, isView, privateView, validBoard, validView } from "./views.js";
import { botMoves, mediumPolicy } from "./bots.js";

function rummyGame(kind, title) {
  return defineGame({
    title, category: "card", privateHands: true, privateActions: true,
    modes: { duel: { label: "1vs1", seats: 2 }, table: {
      label: isBurraco(kind) ? "2vs2" : "4 players", seats: 4, teams: isBurraco(kind),
    } },
    initial: ({ seats, starter }) => newMatch(kind, seats, starter),
    action: (board, move, { seat, hostSeat }) => isView(board) ? null : applyMove(board, seat, move, hostSeat),
    validState: (board, seats) => validBoard(kind, board, seats),
    validView: (view, seat, seats) => validView(kind, view, seat, seats),
    privateView,
    view: (board, seat) => isView(board) ? board : privateView(board, seat),
    turn: board => asView(kind, board, 0).turn,
    finished: board => asView(kind, board, 0).champion !== null,
    botMoves: (view, seat) => botMoves(kind, view, seat),
    botLevels: { medium: mediumPolicy },
  });
}

export const scala40 = rummyGame("scala-40", "Scala 40");
export const ramino = rummyGame("ramino", "Ramino");
export const burraco = rummyGame("burraco", "Burraco");

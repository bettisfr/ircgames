import { defineGame } from "../define.js?v=i18n-cache";
import { applyCardMove, finished, startDeal } from "./rules.js?v=i18n-cache";
import { moveAnimationMs, renderTable } from "./ui.js?v=i18n-cache";
import { privateView, validBoard, validView } from "./views.js?v=i18n-cache";

const duel = { label: "1vs1", seats: 2 };
const teams = { label: "2vs2", seats: 4 };

// Guests only ever hold a view (an array); the host holds the whole board.
function cardGame(kind, title, modes) {
  return defineGame({
    title, category: "card", modes, privateHands: true,
    moveAnimationMs: moveAnimationMs(kind),
    initial: ({ seats, starter }) => startDeal(kind, seats, starter),
    restart: (board, { starter }) => startDeal(kind, board.hands.length, starter),
    action: (board, move, { seat, hostSeat }) => applyCardMove(kind, board, seat, move, hostSeat),
    validState: validBoard,
    validView: (view, seat, seats) => validView(kind, view, seat, seats),
    privateView: (board, seat) => privateView(kind, board, seat),
    finished: board => Array.isArray(board) ? finished(kind, board[1], board[2]) : finished(kind, board.scores, board.breakdown),
    view: (board, seat) => Array.isArray(board) ? board : privateView(kind, board, seat),
    turn: board => Array.isArray(board) ? board[0] : board.turn,
    render: (view, options, play, element) => renderTable(kind, view, options, play, element),
  });
}

export const briscola = cardGame("briscola", "Briscola", { duel, teams });
export const tressette = cardGame("tressette", "Tressette", { duel, teams });
export const scopa = cardGame("scopa", "Scopa", { duel });
export const scopone = cardGame("scopone", "Scopone scientifico", { teams });

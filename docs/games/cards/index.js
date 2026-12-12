import { defineGame } from "../define.js";
import { accusiModes, applyCardMove, briscolaMatches, captureOptions, cardRules, finished, matchTarget, playableCards, scopaTargets, startDeal, tressetteTargets } from "./rules.js";
import { moveAnimationMs, renderTable } from "./ui.js";
import { privateView, validBoard, validView } from "./views.js";

const duel = { label: "1vs1", seats: 2 };
const teams = { label: "2vs2", seats: 4 };

// Guests only ever hold a view (an array); the host holds the whole board.
function cardGame(kind, title, modes, options) {
  return defineGame({
    title, category: "card", modes, privateHands: true, options,
    moveAnimationMs: moveAnimationMs(kind),
    initial: ({ seats, starter, options: chosen }) => startDeal(kind, seats, starter, [0, 0], 1, cardRules(kind, chosen)),
    restart: (board, { starter, options: chosen }) => startDeal(kind, board.hands.length, starter, [0, 0], 1, cardRules(kind, chosen)),
    action: (board, move, { seat, hostSeat }) => applyCardMove(kind, board, seat, move, hostSeat),
    validState: (board, count) => validBoard(board, count, kind),
    validView: (view, seat, seats) => validView(kind, view, seat, seats),
    privateView: (board, seat) => privateView(kind, board, seat),
    finished: board => Array.isArray(board)
      ? finished(kind, board[1], board[2], matchTarget(kind, board[11]))
      : finished(kind, board.scores, board.breakdown, matchTarget(kind, board.rules)),
    view: (board, seat) => Array.isArray(board) ? board : privateView(kind, board, seat),
    turn: board => Array.isArray(board) ? board[0] : board.turn,
    // A card the rules let this seat play; in scopa, with each capture it could make.
    botMoves: (board, seat) => board.breakdown ? [] : playableCards(kind, board.hands[seat], board.table).flatMap(card => {
      if (kind !== "scopa" && kind !== "scopone") return [card];
      const options = captureOptions(board.table, card);
      return options.length ? options.map(option => [card, option]) : [[card, []]];
    }),
    render: (view, options, play, element) => renderTable(kind, view, options, play, element),
  });
}

export const briscola = cardGame("briscola", "Briscola", { duel, teams }, [
  { id: "bestOf", choices: briscolaMatches, default: 1 },
]);
// Choices the host makes when opening a tressette table.
const tressetteOptions = [
  { id: "target", choices: tressetteTargets, default: 21 },
  { id: "accusi", choices: accusiModes, default: "initial" },
];
export const tressette = cardGame("tressette", "Tressette", { duel, teams }, tressetteOptions);
// Scopa and scopone: the points to reach, and whether the king of coins scores.
const scopaOptions = [
  { id: "target", choices: scopaTargets, default: 11 },
  { id: "reBello", choices: [true, false], default: true },
];
export const scopa = cardGame("scopa", "Scopa", { duel }, scopaOptions);
export const scopone = cardGame("scopone", "Scopone scientifico", { teams }, scopaOptions);

import { colorResult } from "../js/ui/result.js";

const lines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function winningLine(board) {
  return lines.find(([a, b, c]) => board[a] === board[b] &&
    board[a] === board[c] && board[a] !== ".");
}

function result(board) {
  const winner = winningLine(board);
  if (winner) return board[winner[0]] === "X" ? 0 : 1;
  return board.includes(".") ? null : "draw";
}

function mark(seat) {
  const shape = document.createElement("span");
  shape.className = `mark mark-${seat === 0 ? "x" : "o"}`;
  shape.setAttribute("aria-hidden", "true");
  return shape;
}

function markForSeat(seat, starter) {
  return seat === starter ? 0 : 1;
}

function turn(board, starter) {
  return (starter + board.replaceAll(".", "").length) % 2;
}

export const tris = {
  title: "Tic-tac-toe",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  mark,
  markForSeat,
  turn,
  preview() {
    const preview = document.createElement("div");
    preview.className = "game-art preview-tris";
    preview.setAttribute("aria-hidden", "true");
    const board = document.createElement("div");
    board.className = "mini-board";
    for (const value of ["X", "", "O", "", "X", "", "O", "", ""]) {
      const square = document.createElement("span");
      square.className = "mini-square";
      if (value) square.append(mark(value === "X" ? 0 : 1));
      board.append(square);
    }
    preview.append(board);
    return preview;
  },
  initial: () => ".........",
  finished: board => result(board) !== null,
  validState: board => typeof board === "string" && /^[XO.]{9}$/.test(board),
  validLastMove: (board, cell) => typeof board === "string" && Number.isInteger(cell)
    && cell >= 0 && cell < board.length && board[cell] !== ".",
  view: board => board,
  action(board, seat, cell, starter) {
    if (result(board) !== null || seat !== turn(board, starter) || !Number.isInteger(cell)
        || board[cell] !== ".") return null;
    return board.slice(0, cell) + "XO"[markForSeat(seat, starter)] + board.slice(cell + 1);
  },
  render(board, { seat, starter, canPlay, players, lastMove }, play, element) {
    const outcome = result(board);
    const active = turn(board, starter);
    const symbol = "XO"[markForSeat(active, starter)];
    const opening = !/[XO]/.test(board);
    const waiting = outcome === null && active !== seat;
    let message;
    if (outcome !== null) message = outcome === "draw" ? "Draw" : `${"XO"[outcome]} wins`;
    else if (active === seat) message = opening ? "You start (X)" : `Your turn (${symbol})`;
    else message = opening ? `${players[active]} starts (X)` : `${players[active]}’s turn (${symbol})`;
    const status = element("p", message, `game-status${waiting ? " waiting-turn" : outcome === null ? " your-turn" : ""}`);
    colorResult(status, seat, typeof outcome === "number" ? (starter + outcome) % 2 : null);
    status.setAttribute("role", "status");
    if (waiting) {
      const hourglass = element("span", "", "hourglass");
      hourglass.setAttribute("aria-hidden", "true");
      status.prepend(hourglass);
    }
    const grid = element("div", "", "board");
    grid.setAttribute("aria-label", "Tic-tac-toe board");
    [...board].forEach((value, index) => {
      const cell = element("button", "", "cell");
      if (value !== ".") cell.append(mark(value === "X" ? 0 : 1));
      cell.setAttribute("aria-label", `Square ${index + 1}${value === "." ? "" : `, ${value}`}`);
      if (index === lastMove) {
        cell.classList.add("last-move");
        cell.setAttribute("aria-current", "true");
        cell.title = "Last move";
      }
      cell.disabled = !canPlay || outcome !== null || active !== seat || value !== ".";
      cell.onclick = () => play(index);
      grid.append(cell);
    });
    const winner = winningLine(board);
    if (winner) {
      const [start, , end] = winner;
      const dx = (end % 3) - (start % 3);
      const dy = Math.floor(end / 3) - Math.floor(start / 3);
      const stroke = element("span", "", "winning-line");
      stroke.setAttribute("aria-hidden", "true");
      stroke.style.left = `${((start % 3) + 0.5) * 100 / 3}%`;
      stroke.style.top = `${(Math.floor(start / 3) + 0.5) * 100 / 3}%`;
      stroke.style.width = `${Math.hypot(dx, dy) * 100 / 3}%`;
      stroke.style.setProperty("--angle", `${Math.atan2(dy, dx)}rad`);
      grid.append(stroke);
    }
    return [status, grid];
  },
};

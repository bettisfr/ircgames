import { connectFourDisc } from "./piece.js";
import { colorResult } from "../../js/ui/result.js";

const columns = 7;
const rows = 6;
const marks = "RY";
const colorNames = ["Red", "Yellow"];
const moveAnimationMs = 500;
const initial = ".".repeat(rows * columns);
const lines = [];
for (let row = 0; row < rows; row++) {
  for (let column = 0; column < columns; column++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const endRow = row + 3 * dr;
      const endColumn = column + 3 * dc;
      if (endRow >= rows || endColumn < 0 || endColumn >= columns) continue;
      lines.push(Array.from({ length: 4 }, (_, step) => (row + step * dr) * columns + column + step * dc));
    }
  }
}

function winningLines(board) {
  return lines.filter(([first, ...rest]) => board[first] !== "." && rest.every(cell => board[cell] === board[first]));
}

function validColumn(column) {
  return Number.isInteger(column) && column >= 0 && column < columns;
}

function dropCell(board, column) {
  for (let cell = (rows - 1) * columns + column; cell >= 0; cell -= columns) {
    if (board[cell] === ".") return cell;
  }
  return -1;
}

function topDisc(board, column) {
  if (!validColumn(column)) return -1;
  for (let cell = column; cell < board.length; cell += columns) {
    if (board[cell] !== ".") return cell;
  }
  return -1;
}

function turn(board, starter) {
  return (starter + board.replaceAll(".", "").length) % 2;
}

function markForSeat(seat, starter) {
  return seat === starter ? 0 : 1;
}

function mark(color) {
  return connectFourDisc(color === 1);
}

function validState(board) {
  if (typeof board !== "string" || board.length !== initial.length || /[^RY.]/.test(board)) return false;
  for (let cell = 0; cell < columns * (rows - 1); cell++) {
    if (board[cell] !== "." && board[cell + columns] === ".") return false;
  }
  const red = board.replace(/[^R]/g, "").length;
  const yellow = board.replace(/[^Y]/g, "").length;
  if (red !== yellow && red !== yellow + 1) return false;
  const wins = winningLines(board);
  const last = red > yellow ? "R" : "Y";
  if (!wins.every(([cell]) => board[cell] === last)) return false;
  return !wins.length || wins[0].some(cell => topDisc(board, cell % columns) === cell
    && wins.every(line => line.includes(cell)));
}

export const connectFour = {
  title: "Connect Four",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "Red",
  moveAnimationMs,
  initial: () => initial,
  finished: board => !board.includes(".") || winningLines(board).length > 0,
  validState,
  validLastMove(board, column) {
    if (typeof board !== "string") return false;
    const cell = topDisc(board, column);
    if (cell < 0 || board[cell] !== marks[1 - turn(board, 0)]) return false;
    return winningLines(board).every(line => line.includes(cell));
  },
  view: board => board,
  turn,
  mark,
  markForSeat,
  action(board, seat, column, starter) {
    if (!validColumn(column) || seat !== turn(board, starter) || connectFour.finished(board)) return null;
    const cell = dropCell(board, column);
    if (cell < 0) return null;
    return board.slice(0, cell) + marks[markForSeat(seat, starter)] + board.slice(cell + 1);
  },
  render(board, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
    const won = winningLines(board);
    const winner = won.length ? (starter + marks.indexOf(board[won[0][0]])) % 2 : null;
    const finished = winner !== null || !board.includes(".");
    const active = turn(board, starter);
    const waiting = !finished && active !== seat;
    const color = colorNames[markForSeat(active, starter)];
    let message;
    if (winner !== null) message = `${players[winner]} wins (${colorNames[markForSeat(winner, starter)]})`;
    else if (finished) message = "Draw";
    else if (board === initial) message = waiting ? `${players[active]} starts (Red)` : "You start (Red)";
    else message = waiting ? `${players[active]}’s turn (${color})` : `Your turn (${color})`;
    const status = element("p", message, `game-status${waiting ? " waiting-turn" : finished ? "" : " your-turn"}`);
    colorResult(status, seat, winner);
    status.setAttribute("role", "status");
    if (waiting) {
      const hourglass = element("span", "", "hourglass");
      hourglass.setAttribute("aria-hidden", "true");
      status.prepend(hourglass);
    }

    const grid = element("div", "", "connect-four-board");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Connect Four board");
    const latest = topDisc(board, lastMove);
    const winningCells = new Set(won.flat());
    const elapsed = transition ? performance.now() - transition.started : moveAnimationMs;
    for (let column = 0; column < columns; column++) {
      const control = element("button", "", "connect-four-column");
      control.type = "button";
      control.disabled = !canPlay || finished || active !== seat || board[column] !== ".";
      control.setAttribute("aria-label", `Drop in column ${column + 1}`);
      control.onclick = () => play(column);
      const contents = [];
      const landing = control.disabled ? -1 : dropCell(board, column);
      for (let row = 0; row < rows; row++) {
        const index = row * columns + column;
        const cell = element("span", "", "connect-four-slot");
        if (index === landing) cell.classList.add("connect-four-landing");
        cell.setAttribute("aria-hidden", "true");
        const discColor = marks.indexOf(board[index]);
        contents.push(colorNames[discColor] ?? "Empty");
        if (discColor >= 0) {
          const disc = mark(discColor);
          cell.append(disc);
          if (index === latest && elapsed < moveAnimationMs) {
            const drop = disc.animate([{ translate: `0 ${-130 * (row + 1)}%` }, { translate: "0 0" }], {
              duration: moveAnimationMs, easing: "cubic-bezier(.5, 0, .9, .7)",
            });
            drop.currentTime = elapsed;
          }
        }
        if (index === latest) cell.classList.add("connect-four-last-move");
        if (winningCells.has(index)) cell.classList.add("connect-four-winning");
        control.append(cell);
      }
      control.setAttribute("aria-description", `Top to bottom: ${contents.join(", ")}`);
      grid.append(control);
    }
    return [status, grid];
  },
};

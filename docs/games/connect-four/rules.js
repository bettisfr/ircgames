// Connect Four rules: the board is a 42-character string of R, Y and dots, row by row from the top.
export const columns = 7;
export const rows = 6;
export const marks = "RY";
export const start = ".".repeat(rows * columns);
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

export function winningLines(board) {
  return lines.filter(([first, ...rest]) => board[first] !== "." && rest.every(cell => board[cell] === board[first]));
}

function validColumn(column) {
  return Number.isInteger(column) && column >= 0 && column < columns;
}

export function dropCell(board, column) {
  for (let cell = (rows - 1) * columns + column; cell >= 0; cell -= columns) {
    if (board[cell] === ".") return cell;
  }
  return -1;
}

export function topDisc(board, column) {
  if (!validColumn(column)) return -1;
  for (let cell = column; cell < board.length; cell += columns) {
    if (board[cell] !== ".") return cell;
  }
  return -1;
}

export function turn(board, starter) {
  return (starter + board.replaceAll(".", "").length) % 2;
}

export function markForSeat(seat, starter) {
  return seat === starter ? 0 : 1;
}

export function validState(board) {
  if (typeof board !== "string" || board.length !== start.length || /[^RY.]/.test(board)) return false;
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

export const initial = () => start;

export function finished(board) {
  return !board.includes(".") || winningLines(board).length > 0;
}

export function validLastMove(board, column) {
  if (typeof board !== "string") return false;
  const cell = topDisc(board, column);
  if (cell < 0 || board[cell] !== marks[1 - turn(board, 0)]) return false;
  return winningLines(board).every(line => line.includes(cell));
}

export function action(board, seat, column, starter) {
  if (!validColumn(column) || seat !== turn(board, starter) || finished(board)) return null;
  const cell = dropCell(board, column);
  if (cell < 0) return null;
  return board.slice(0, cell) + marks[markForSeat(seat, starter)] + board.slice(cell + 1);
}

export const moveAnimationMs = 500;

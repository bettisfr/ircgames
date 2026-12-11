// Tic-tac-toe rules: the board is a nine-character string of X, O and dots.
export const lines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function winningLine(board) {
  return lines.find(([a, b, c]) => board[a] === board[b] &&
    board[a] === board[c] && board[a] !== ".");
}

export function result(board) {
  const winner = winningLine(board);
  if (winner) return board[winner[0]] === "X" ? 0 : 1;
  return board.includes(".") ? null : "draw";
}

export function markForSeat(seat, starter) {
  return seat === starter ? 0 : 1;
}

export function turn(board, starter) {
  return (starter + board.replaceAll(".", "").length) % 2;
}

export const initial = () => ".........";
export const finished = board => result(board) !== null;
export const validState = board => typeof board === "string" && /^[XO.]{9}$/.test(board);
export const validLastMove = (board, cell) => typeof board === "string" && Number.isInteger(cell)
  && cell >= 0 && cell < board.length && board[cell] !== ".";

export function action(board, seat, cell, starter) {
  if (result(board) !== null || seat !== turn(board, starter) || !Number.isInteger(cell)
      || board[cell] !== ".") return null;
  return board.slice(0, cell) + "XO"[markForSeat(seat, starter)] + board.slice(cell + 1);
}

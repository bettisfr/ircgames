// Othello rules: the state is the colour to move (B, W, or - when the game is over)
// followed by 64 cells of B, W and dots.
export const size = 8;
export const black = "B";
export const white = "W";
export const empty = ".";
export const over = "-";
export const colors = { [black]: "Black", [white]: "White" };
const directions = [
  [-1, -1], [0, -1], [1, -1], [-1, 0],
  [1, 0], [-1, 1], [0, 1], [1, 1],
];

export function opponent(color) {
  return color === black ? white : black;
}

function captures(board, color, cell) {
  if (!Number.isInteger(cell) || board[cell] !== empty) return [];
  const captured = [];
  const other = opponent(color);
  const x = cell % size;
  const y = Math.floor(cell / size);
  for (const [dx, dy] of directions) {
    const row = [];
    let col = x + dx;
    let rank = y + dy;
    while (col >= 0 && col < size && rank >= 0 && rank < size) {
      const index = rank * size + col;
      if (board[index] === color && row.length) captured.push(...row);
      if (board[index] !== other) break;
      row.push(index);
      col += dx;
      rank += dy;
    }
  }
  return captured;
}

function hasMove(board, color) {
  for (let cell = 0; cell < board.length; cell += 1) {
    if (captures(board, color, cell).length) return true;
  }
  return false;
}

export function legalMoves(state) {
  if (state[0] === over) return [];
  const board = state.slice(1);
  const moves = [];
  for (let cell = 0; cell < board.length; cell += 1) {
    if (captures(board, state[0], cell).length) moves.push(cell);
  }
  return moves;
}

export function score(state) {
  let blackDiscs = 0;
  let whiteDiscs = 0;
  for (const cell of state.slice(1)) {
    if (cell === black) blackDiscs += 1;
    if (cell === white) whiteDiscs += 1;
  }
  return [blackDiscs, whiteDiscs];
}

export function initial() {
  const board = Array(size * size).fill(empty);
  board[27] = board[36] = white;
  board[28] = board[35] = black;
  return black + board.join("");
}

export function turn(state, starter) {
  if (state[0] === over) return null;
  return state[0] === black ? starter : 1 - starter;
}

export function action(state, seat, cell, starter) {
  const color = state[0];
  if (color === over || seat !== turn(state, starter)) return null;
  const board = [...state.slice(1)];
  const flipped = captures(board, color, cell);
  if (!flipped.length) return null;

  board[cell] = color;
  for (const index of flipped) board[index] = color;
  const other = opponent(color);
  const nextColor = hasMove(board, other) ? other : hasMove(board, color) ? color : over;
  return nextColor + board.join("");
}

export function validState(state) {
  if (typeof state !== "string" || !/^[BW-][BW.]{64}$/.test(state)) return false;
  const board = state.slice(1);
  return state[0] === over
    ? !hasMove(board, black) && !hasMove(board, white)
    : hasMove(board, state[0]);
}

export function finished(state) {
  return state[0] === over;
}

export function markForSeat(seat, starter) {
  return seat === starter ? 0 : 1;
}

export function validLastMove(state, cell) {
  return typeof state === "string" && Number.isInteger(cell)
    && cell >= 0 && cell < size * size && (state[cell + 1] === black || state[cell + 1] === white);
}

// The notice names a colour that had to pass, until that colour moves again.
export function moveNotice(previous, next, prior) {
  if (next[0] === over) return undefined;
  if (previous[0] === next[0]) return opponent(previous[0]);
  return prior === previous[0] ? undefined : prior;
}

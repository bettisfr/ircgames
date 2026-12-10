const size = 8;
const black = "B";
const white = "W";
const empty = ".";
const over = "-";
const colors = { [black]: "Black", [white]: "White" };
const directions = [
  [-1, -1], [0, -1], [1, -1], [-1, 0],
  [1, 0], [-1, 1], [0, 1], [1, 1],
];

function opponent(color) {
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

function score(state) {
  let blackDiscs = 0;
  let whiteDiscs = 0;
  for (const cell of state.slice(1)) {
    if (cell === black) blackDiscs += 1;
    if (cell === white) whiteDiscs += 1;
  }
  return [blackDiscs, whiteDiscs];
}

function initial() {
  const board = Array(size * size).fill(empty);
  board[27] = board[36] = white;
  board[28] = board[35] = black;
  return black + board.join("");
}

function turn(state, starter) {
  if (state[0] === over) return null;
  return state[0] === black ? starter : 1 - starter;
}

function action(state, seat, cell, starter) {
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

function validState(state) {
  if (typeof state !== "string" || !/^[BW-][BW.]{64}$/.test(state)) return false;
  const board = state.slice(1);
  return state[0] === over
    ? !hasMove(board, black) && !hasMove(board, white)
    : hasMove(board, state[0]);
}

function mark(index) {
  const disc = document.createElement("span");
  disc.className = `othello-disc ${index === 0 ? "othello-black" : "othello-white"}`;
  disc.setAttribute("aria-hidden", "true");
  return disc;
}

function render(state, { seat, starter, canPlay, players, lastMove }, play, element) {
  const active = turn(state, starter);
  const finished = active === null;
  const [blackCount, whiteCount] = score(state);
  const color = colors[state[0]];
  const opening = blackCount + whiteCount === 4;
  const waiting = !finished && active !== seat;
  let message;
  if (finished) {
    if (blackCount === whiteCount) message = "Draw";
    else {
      const winner = blackCount > whiteCount ? starter : 1 - starter;
      message = `${players[winner]} wins (${winner === starter ? "Black" : "White"})`;
    }
  } else if (active === seat) {
    message = opening ? "You start (Black)" : `Your turn (${color})`;
  } else {
    message = opening ? `${players[active]} starts (Black)` : `${players[active]}’s turn (${color})`;
  }
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : finished ? "" : " your-turn"}`);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const scorecard = element("div", "", "othello-score");
  scorecard.setAttribute("role", "group");
  scorecard.setAttribute("aria-label", "Current score");
  [blackCount, whiteCount].forEach((count, index) => {
    const side = element("div", "", "othello-score-side");
    const label = element("span", index === 0 ? "Black" : "White");
    side.append(mark(index), label, element("strong", String(count), "othello-score-count"));
    scorecard.append(side);
  });
  const details = [scorecard];
  if (!finished && lastMove != null && state[lastMove + 1] === state[0]) {
    const skipped = colors[opponent(state[0])];
    details.push(element("p", `${skipped} has no legal move and passes.`, "othello-passed muted"));
  }

  const grid = element("div", "", "othello-board");
  grid.setAttribute("aria-label", "Othello board");
  const legal = new Set(legalMoves(state));
  [...state.slice(1)].forEach((value, cell) => {
    const button = element("button", "", "othello-cell");
    const coordinate = `${"ABCDEFGH"[cell % size]}${Math.floor(cell / size) + 1}`;
    button.setAttribute("aria-label", `Square ${coordinate}${value === empty ? "" : `, ${colors[value]}`}`);
    if (value !== empty) button.append(mark(value === black ? 0 : 1));
    button.disabled = !canPlay || active !== seat || !legal.has(cell);
    if (!button.disabled) button.classList.add("othello-legal");
    if (cell === lastMove) {
      button.classList.add("othello-last");
      button.setAttribute("aria-current", "true");
      button.title = "Last move";
    }
    button.onclick = () => play(cell);
    grid.append(button);
  });
  return [status, ...details, grid];
}

export const othello = {
  title: "Othello",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "Black",
  mark,
  markForSeat: (seat, starter) => seat === starter ? 0 : 1,
  turn,
  initial,
  finished: state => state[0] === over,
  validState,
  validLastMove: (state, cell) => typeof state === "string" && Number.isInteger(cell)
    && cell >= 0 && cell < size * size && (state[cell + 1] === black || state[cell + 1] === white),
  view: state => state,
  action,
  render,
};

// Italian checkers rules (FID): 32 playable squares numbered from Black's side,
// compulsory capture with capture priority, draw offers and the king-move count.
export const start = "b".repeat(12) + ".".repeat(8) + "w".repeat(12);
export const pieceColors = ["w", "b"];
const diagonalColumns = [-1, 1];

export function squareAt(row, column) {
  if (row < 0 || row > 7 || column < 0 || column > 7 || (row + column) % 2 !== 0) return 0;
  return row * 4 + Math.floor(column / 2) + 1;
}

export function position(square) {
  const row = Math.floor((square - 1) / 4);
  return [row, ((square - 1) % 4) * 2 + row % 2];
}

export function colorOf(piece) {
  return pieceColors.indexOf(piece.toLowerCase());
}

export function king(piece) {
  return piece === "W" || piece === "B";
}

function stepsFor(piece) {
  if (king(piece)) return [-1, 1];
  return colorOf(piece) === 0 ? [-1] : [1];
}

function crownRow(piece) {
  return colorOf(piece) === 0 ? 0 : 7;
}

// Already captured pieces stay in place until the entire jump sequence ends.
function captures(squares, piece, at, path, taken, found) {
  const [row, column] = position(at);
  let extended = false;
  for (const step of stepsFor(piece)) {
    for (const across of diagonalColumns) {
      const victim = squareAt(row + step, column + across);
      const landing = squareAt(row + 2 * step, column + 2 * across);
      if (!victim || !landing || squares[landing - 1] !== "." || taken.includes(victim)) continue;
      const opposing = squares[victim - 1];
      if (colorOf(opposing) !== 1 - colorOf(piece) || (!king(piece) && king(opposing))) continue;
      extended = true;
      const nextPath = [...path, landing];
      const nextTaken = [...taken, victim];
      if (!king(piece) && position(landing)[0] === crownRow(piece)) {
        found.push({ path: nextPath, taken: nextTaken });
      } else {
        captures(squares, piece, landing, nextPath, nextTaken, found);
      }
    }
  }
  if (!extended && taken.length) found.push({ path, taken });
}

function priority(capture, board) {
  const victims = capture.taken.map(square => Number(king(board[square - 1])));
  return [
    victims.length,
    Number(king(board[capture.path[0] - 1])),
    victims.reduce((sum, value) => sum + value, 0),
    ...victims,
  ];
}

function compare(left, right) {
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

export function checkersMoves(board, color) {
  const jumps = [];
  const steps = [];
  for (let from = 1; from <= 32; from++) {
    const piece = board[from - 1];
    if (colorOf(piece) !== color) continue;
    const squares = [...board];
    squares[from - 1] = ".";
    captures(squares, piece, from, [from], [], jumps);
    const [row, column] = position(from);
    for (const step of stepsFor(piece)) {
      for (const across of diagonalColumns) {
        const to = squareAt(row + step, column + across);
        if (to && board[to - 1] === ".") steps.push({ path: [from, to], taken: [] });
      }
    }
  }
  if (!jumps.length) return steps;
  let best = [];
  let matches = [];
  for (const jump of jumps) {
    const rank = priority(jump, board);
    const order = best.length ? compare(rank, best) : 1;
    if (order > 0) {
      best = rank;
      matches = [jump];
    } else if (order === 0) {
      matches.push(jump);
    }
  }
  return matches;
}

export function seatForColor(color, starter) {
  return color === 0 ? starter : 1 - starter;
}

export function result(state) {
  if (state.result !== undefined) return state.result;
  return checkersMoves(state.squares, state.color).length ? null : 1 - state.color;
}

export function canRequestCount(state) {
  return state.counter === undefined && state.squares.includes("W") && state.squares.includes("B");
}

export function samePath(path, target) {
  return path.length === target.length && path.every((square, index) => square === target[index]);
}

export function movePiece(state, action) {
  const move = checkersMoves(state.squares, state.color).find(candidate => samePath(candidate.path, action));
  if (!move) return null;
  const [from] = move.path;
  const to = move.path.at(-1);
  const piece = state.squares[from - 1];
  const squares = [...state.squares];
  squares[from - 1] = ".";
  for (const captured of move.taken) squares[captured - 1] = ".";
  squares[to - 1] = position(to)[0] === crownRow(piece) ? piece.toUpperCase() : piece;
  const next = { squares: squares.join(""), color: 1 - state.color };
  if (state.offer === state.color) next.offer = state.offer;
  if (state.counter !== undefined && king(piece) && move.taken.length === 0) {
    next.counter = state.counter;
    next.quiet = state.quiet + Number(state.counter === state.color);
    if (next.quiet >= 40 && checkersMoves(next.squares, next.color).length) next.result = "draw";
  }
  return next;
}

export const initial = () => ({ squares: start, color: 0 });
export const finished = state => result(state) !== null;
export const turn = (state, starter) => seatForColor(state.color, starter);
export const markForSeat = (seat, starter) => seat === starter ? 0 : 1;

export function validState(state) {
  return state !== null && typeof state === "object"
    && typeof state.squares === "string" && /^[bwBW.]{32}$/.test(state.squares)
    && !/[w]/.test(state.squares.slice(0, 4)) && !/[b]/.test(state.squares.slice(28))
    && (state.color === 0 || state.color === 1)
    && (state.offer === undefined || state.offer === 0 || state.offer === 1)
    && (state.result === undefined || state.result === "draw" || state.result === 0 || state.result === 1)
    && (state.counter === undefined
      ? state.quiet === undefined
      : (state.counter === 0 || state.counter === 1)
        && Number.isInteger(state.quiet) && state.quiet >= 0 && state.quiet <= 40);
}

export function validLastMove(state, move) {
  if (typeof move === "string") return ["count", "offer", "accept", "resign"].includes(move);
  return Array.isArray(move) && move.length >= 2 && move.length <= 13
    && move.every(square => Number.isInteger(square) && square >= 1 && square <= 32)
    && colorOf(state.squares[move.at(-1) - 1]) === 1 - state.color;
}

export function action(state, seat, action, starter) {
  if (seat !== seatForColor(state.color, starter) || result(state) !== null) return null;
  if (action === "resign") return { ...state, result: 1 - state.color };
  if (action === "count" && canRequestCount(state)) return { ...state, counter: state.color, quiet: 0 };
  if (action === "offer" && state.offer === undefined) return { ...state, offer: state.color };
  if (action === "accept" && state.offer === 1 - state.color) return { ...state, result: "draw" };
  return Array.isArray(action) && action.length >= 2 && action.length <= 13 ? movePiece(state, action) : null;
}

export const hopAnimationMs = 1000;
export const moveAnimationMs = move => Array.isArray(move) ? hopAnimationMs * (move.length - 1) : 0;

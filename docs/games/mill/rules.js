// The points around each of the three rings are numbered clockwise from the top left.
export const colors = ["w", "b"];
export const points = Array.from({ length: 24 }, (_, i) => i);
export const mills = [0, 8, 16].flatMap(base => [0, 2, 4, 6].map(i =>
  [base + i, base + i + 1, base + (i + 2) % 8])).concat([1, 3, 5, 7].map(i => [i, i + 8, i + 16]));
export const neighbors = points.map(i => {
  const base = i - i % 8;
  const adjacent = [base + (i + 7) % 8, base + (i + 1) % 8];
  if (i % 2) adjacent.push(...[i - 8, i + 8].filter(point => point >= 0 && point < 24));
  return adjacent;
});
export const drawLimit = 50;
export const slideAnimationMs = 650;
export const placementAnimationMs = 300;
export const captureAnimationMs = 220;
export const captureMoveAnimationMs = 240;
export function moveAnimationMs(move) {
  if (!Array.isArray(move)) return 0;
  if (move.length === 3) return captureMoveAnimationMs;
  return move[0] === -1 ? placementAnimationMs : slideAnimationMs;
}
const initialSquares = ".".repeat(24);
export const initial = () => ({ squares: initialSquares, reserve: [9, 9], color: 0, quiet: 0 });
export const onBoard = (state, color) => points.filter(point => state.squares[point] === colors[color]);
export const count = (state, color) => onBoard(state, color).length + state.reserve[color];
export const inMill = (squares, point) => squares[point] !== "." && mills.some(line => line.includes(point)
  && line.every(i => squares[i] === squares[point]));
export const markForSeat = (seat, starter) => seat === starter ? 0 : 1;
export const seatForColor = (color, starter) => color === 0 ? starter : 1 - starter;
export const sameMove = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

// A turn is atomic: [from, to, optional capture]; -1 means placement from the reserve.
export function destinationMoves(state, color = state.color) {
  const empty = points.filter(point => state.squares[point] === ".");
  if (state.reserve[color] > 0) return empty.map(to => [-1, to]);
  const occupied = onBoard(state, color);
  if (occupied.length < 3) return [];
  return occupied.flatMap(from => (occupied.length === 3 ? empty : neighbors[from].filter(to => state.squares[to] === "."))
    .map(to => [from, to]));
}

export function relocate(state, [from, to]) {
  const squares = [...state.squares];
  if (from !== -1) squares[from] = ".";
  squares[to] = colors[state.color];
  return squares.join("");
}

export function legalMoves(state) {
  const opponent = onBoard(state, 1 - state.color);
  const outsideMills = opponent.filter(point => !inMill(state.squares, point));
  const capturable = outsideMills.length ? outsideMills : opponent;
  return destinationMoves(state).flatMap(move => inMill(relocate(state, move), move[1]) && capturable.length
    ? capturable.map(point => [...move, point]) : [move]);
}

export function result(state) {
  if (count(state, state.color) < 3 || !destinationMoves(state).length) return 1 - state.color;
  if (state.quiet >= drawLimit) return "draw";
  return null;
}
export const finished = state => result(state) !== null;
export const turn = (state, starter) => finished(state) ? null : seatForColor(state.color, starter);

export function apply(state, move) {
  const [from, , capture] = move;
  const reserve = [...state.reserve];
  if (from === -1) reserve[state.color]--;
  const squares = [...relocate(state, move)];
  if (capture !== undefined) squares[capture] = ".";
  return { squares: squares.join(""), reserve, color: 1 - state.color,
    quiet: from === -1 || capture !== undefined ? 0 : state.quiet + 1 };
}

export function action(state, seat, move, starter) {
  if (finished(state) || seat !== seatForColor(state.color, starter) || !Array.isArray(move) || !legalMoves(state).some(candidate => sameMove(candidate, move))) return null;
  return apply(state, move);
}

export function validState(state) {
  return state !== null && typeof state === "object" && typeof state.squares === "string" && /^[wb.]{24}$/.test(state.squares)
    && Array.isArray(state.reserve) && state.reserve.length === 2
    && state.reserve.every((value, color) => Number.isInteger(value) && value >= 0 && value <= 9 && count(state, color) <= 9)
    && (state.color === 0 || state.color === 1)
    && (!state.reserve.some(Boolean) || state.reserve[1] - state.reserve[0] === state.color)
    && Number.isInteger(state.quiet) && state.quiet >= 0 && state.quiet <= drawLimit
    && (state.reserve.some(Boolean) ? state.quiet === 0 : true);
}

export function validLastMove(state, move) {
  return Array.isArray(move) && (move.length === 2 || move.length === 3)
    && (move[0] === -1 || points.includes(move[0]) && state.squares[move[0]] === ".")
    && points.includes(move[1]) && state.squares[move[1]] === colors[1 - state.color]
    && (move.length === 2 || points.includes(move[2]) && move[2] !== move[0] && state.squares[move[2]] === ".");
}

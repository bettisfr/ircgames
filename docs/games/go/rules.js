// Go rules: { grid, next, passes, history } on a 9×9 or 19×19 board, with positional
// superko, area scoring and 7.5 komi.
export const standardSize = 19;
export const komi = 7.5;
const boardSizes = [9, standardSize];
const adjacency = Object.fromEntries(boardSizes.map(size => [size, Array.from({ length: size * size }, (_, point) => {
  const x = point % size;
  const y = Math.floor(point / size);
  return [
    x > 0 ? point - 1 : -1,
    x + 1 < size ? point + 1 : -1,
    y > 0 ? point - size : -1,
    y + 1 < size ? point + size : -1,
  ].filter(index => index >= 0);
})]));

function region(grid, point, neighbors) {
  const color = grid[point];
  const cells = new Set([point]);
  const border = new Set();
  for (const cell of cells) {
    for (const neighbor of neighbors[cell]) {
      if (grid[neighbor] === color) cells.add(neighbor);
      else border.add(grid[neighbor]);
    }
  }
  return { cells, border };
}

// A position's fingerprint for the superko check: two 32-bit FNV-1a hashes of the
// grid (14 characters, where the grid itself would take 146 on 19×19). The history
// keeps one per move and travels in every snapshot, so its size sets how long a
// reconnecting guest waits; with a few hundred positions a collision is out of reach.
export function positionKey(grid) {
  let first = 0x811c9dc5;
  let second = 0x01000193;
  for (let i = 0; i < grid.length; i++) {
    const cell = ".BW".indexOf(grid[i]) + 1;
    first = Math.imul(first ^ cell, 0x01000193) >>> 0;
    second = Math.imul(second ^ (cell + i), 0x5bd1e995) >>> 0;
    second = (second ^ (second >>> 15)) >>> 0;
  }
  return first.toString(36).padStart(7, "0") + second.toString(36).padStart(7, "0");
}

// Area scoring in detail: each side's stones, the empty points that only its stones
// surround (its territory), and who owns each empty point ("B", "W" or null).
export function areaDetails(grid) {
  const stones = { B: 0, W: 0 };
  const territory = { B: 0, W: 0 };
  const owner = Array(grid.length).fill(null);
  const counted = new Set();
  const neighbors = adjacency[Math.sqrt(grid.length)];
  for (let point = 0; point < grid.length; point++) {
    if (grid[point] !== ".") stones[grid[point]]++;
    else if (!counted.has(point)) {
      const { cells, border } = region(grid, point, neighbors);
      for (const cell of cells) counted.add(cell);
      if (border.size !== 1) continue;
      const side = [...border][0];
      territory[side] += cells.size;
      for (const cell of cells) owner[cell] = side;
    }
  }
  return { stones, territory, owner };
}

export function areaScore(grid) {
  const { stones, territory } = areaDetails(grid);
  return { B: stones.B + territory.B, W: stones.W + territory.W + komi };
}

export function placement(board, point, positions) {
  if (!Number.isInteger(point) || point < 0 || point >= board.grid.length || board.grid[point] !== ".") return null;
  const grid = [...board.grid];
  const neighbors = adjacency[Math.sqrt(grid.length)];
  const stone = "BW"[board.next];
  const opponent = "BW"[1 - board.next];
  grid[point] = stone;
  for (const neighbor of neighbors[point]) {
    if (grid[neighbor] !== opponent) continue;
    const group = region(grid, neighbor, neighbors);
    if (!group.border.has(".")) {
      for (const captured of group.cells) grid[captured] = ".";
    }
  }
  if (!region(grid, point, neighbors).border.has(".")) return null;
  const key = positionKey(grid);
  if (positions.has(key)) return null;
  return { grid: grid.join(""), key };
}

export function initial(size = standardSize) {
  const grid = ".".repeat(size * size);
  return { grid, next: 0, passes: 0, history: [positionKey(grid)] };
}

export const restart = board => initial(Math.sqrt(board.grid.length));
export const finished = board => board.passes >= 2;

export function validState(board) {
  if (typeof board?.grid !== "string" || !boardSizes.includes(Math.sqrt(board.grid.length))
      || !/^[.BW]+$/.test(board.grid)) return false;
  const key = positionKey(board.grid);
  return (board.next === 0 || board.next === 1)
    && Number.isInteger(board.passes) && board.passes >= 0 && board.passes <= 2
    && Array.isArray(board.history) && board.history.length > 0
    && board.history.every(entry => typeof entry === "string" && entry.length === key.length && /^[0-9a-z]+$/.test(entry))
    && board.history.at(-1) === key;
}

export const validLastMove = (board, move) => move === "pass" || (Number.isInteger(move) && /^[BW]$/.test(board?.grid[move]));
export const turn = (board, starter) => board.passes >= 2 ? null : (board.next + starter) % 2;
export const markForSeat = (seat, starter) => (seat + starter) % 2;

export function action(board, seat, move, starter) {
  if (board.passes >= 2 || seat !== turn(board, starter)) return null;
  if (move === "pass") return { ...board, next: 1 - board.next, passes: board.passes + 1 };
  const result = placement(board, move, new Set(board.history));
  if (!result) return null;
  return { grid: result.grid, next: 1 - board.next, passes: 0, history: [...board.history, result.key] };
}

export const captureFadeMs = 900;
// Captured stones fade away before the board settles; other moves need no pause.
export function moveAnimationMs(_move, before, after) {
  for (let point = 0; point < after.grid.length; point++) {
    if (before.grid[point] !== "." && after.grid[point] === ".") return captureFadeMs;
  }
  return 0;
}

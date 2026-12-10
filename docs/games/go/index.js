import { button, element } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";

const standardSize = 19;
const coordinates = "ABCDEFGHJKLMNOPQRST";
const komi = 7.5;
const colors = ["Black", "White"];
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

export function positionKey(grid) {
  let key = "";
  for (let i = 0; i < grid.length; i += 5) {
    let value = 0;
    for (const cell of grid.slice(i, i + 5)) value = value * 3 + ".BW".indexOf(cell);
    key += value.toString(36).padStart(2, "0");
  }
  return key;
}

export function areaScore(grid) {
  const score = { B: 0, W: komi };
  const counted = new Set();
  const neighbors = adjacency[Math.sqrt(grid.length)];
  for (let point = 0; point < grid.length; point++) {
    if (grid[point] !== ".") score[grid[point]]++;
    else if (!counted.has(point)) {
      const { cells, border } = region(grid, point, neighbors);
      for (const cell of cells) counted.add(cell);
      if (border.size === 1) score[[...border][0]] += cells.size;
    }
  }
  return score;
}

function placement(board, point, positions) {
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

function mark(index) {
  const stone = document.createElement("span");
  stone.className = `go-stone go-${index === 0 ? "black" : "white"}`;
  stone.setAttribute("aria-hidden", "true");
  return stone;
}

function goban(size) {
  const board = element("div", "", "go-board");
  const grid = element("div", "", "go-intersections");
  grid.style.setProperty("--go-size", size);
  const lines = element("div", "", "go-lines");
  lines.setAttribute("aria-hidden", "true");
  const coordinate = index => `${100 * index / (size - 1)}%`;
  for (let index = 0; index < size; index++) {
    const row = element("span", "", "go-grid-row");
    const column = element("span", "", "go-grid-column");
    row.style.top = column.style.left = coordinate(index);
    lines.append(row, column);
  }
  const stars = size === 9 ? [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]]
    : [3, 9, 15].flatMap(row => [3, 9, 15].map(column => [column, row]));
  for (const [column, row] of stars) {
    const star = element("span", "", "go-star");
    star.style.left = coordinate(column);
    star.style.top = coordinate(row);
    lines.append(star);
  }
  grid.append(lines);
  board.append(grid);
  return { board, grid };
}

export const go = {
  title: "Go",
  category: "board",
  firstMark: "Black",
  modes: { duel: { label: "1vs1 · 19×19", seats: 2 } },
  initial(size = standardSize) {
    const grid = ".".repeat(size * size);
    return { grid, next: 0, passes: 0, history: [positionKey(grid)] };
  },
  restart: board => go.initial(Math.sqrt(board.grid.length)),
  finished: board => board.passes >= 2,
  validState(board) {
    if (typeof board?.grid !== "string" || !boardSizes.includes(Math.sqrt(board.grid.length))
        || !/^[.BW]+$/.test(board.grid)) return false;
    const key = positionKey(board.grid);
    return (board.next === 0 || board.next === 1)
      && Number.isInteger(board.passes) && board.passes >= 0 && board.passes <= 2
      && Array.isArray(board.history) && board.history.length > 0
      && board.history.every(entry => typeof entry === "string" && entry.length === key.length && /^[0-9a-z]+$/.test(entry))
      && board.history.at(-1) === key;
  },
  validLastMove: (board, move) => move === "pass" || (Number.isInteger(move) && /^[BW]$/.test(board?.grid[move])),
  view: board => board,
  turn: (board, starter) => board.passes >= 2 ? null : (board.next + starter) % 2,
  markForSeat: (seat, starter) => (seat + starter) % 2,
  mark,
  preview() {
    const preview = element("div", "", "game-art preview-go");
    preview.setAttribute("aria-hidden", "true");
    const { board, grid } = goban(standardSize);
    const opening = [
      [3, 3], [15, 3], [15, 15], [3, 15],
      [4, 10], [14, 14], [14, 16], [13, 15],
      [15, 13], [14, 13], [5, 15], [4, 16],
      [6, 14], [5, 16], [15, 9], [9, 3],
    ];
    opening.forEach(([column, row], turn) => {
      const stone = mark(turn % 2);
      stone.style.gridColumn = column + 1;
      stone.style.gridRow = row + 1;
      grid.append(stone);
    });
    preview.append(board);
    return preview;
  },
  action(board, seat, move, starter) {
    if (board.passes >= 2 || seat !== go.turn(board, starter)) return null;
    if (move === "pass") return { ...board, next: 1 - board.next, passes: board.passes + 1 };
    const result = placement(board, move, new Set(board.history));
    if (!result) return null;
    return { grid: result.grid, next: 1 - board.next, passes: 0, history: [...board.history, result.key] };
  },
  render(board, { seat, starter, canPlay, players, lastMove }, play, element) {
    const active = go.turn(board, starter);
    const waiting = active !== null && active !== seat;
    const color = colors[board.next];
    let winnerSeat = null;
    let message;
    if (active === null) {
      const score = areaScore(board.grid);
      const winner = score.B > score.W ? "Black" : "White";
      winnerSeat = winner === "Black" ? starter : 1 - starter;
      message = `${winner} wins · Black ${score.B} – White ${score.W}`;
    } else if (board.history.length === 1 && board.passes === 0) {
      message = waiting ? `${players[active]} starts (Black)` : "You start (Black)";
    } else {
      message = waiting ? `${players[active]}’s turn (${color})` : `Your turn (${color})`;
    }
    const status = element("p", message, `game-status${waiting ? " waiting-turn" : active !== null ? " your-turn" : ""}`);
    colorResult(status, seat, winnerSeat);
    status.setAttribute("role", "status");
    if (waiting) {
      const hourglass = element("span", "", "hourglass");
      hourglass.setAttribute("aria-hidden", "true");
      status.prepend(hourglass);
    }

    const size = Math.sqrt(board.grid.length);
    const surface = goban(size);
    surface.board.setAttribute("aria-label", `Go board, ${size} by ${size}`);
    const enabled = canPlay && active === seat;
    const priorPositions = new Set(board.history);
    for (let index = 0; index < board.grid.length; index++) {
      const cell = element("button", "", "go-point");
      const x = index % size;
      const y = Math.floor(index / size);
      const stone = board.grid[index];
      const coordinate = `${coordinates[x]}${size - y}`;
      cell.setAttribute("aria-label", `Point ${coordinate}${stone === "." ? "" : `, ${stone === "B" ? "Black" : "White"}`}`);
      if (stone !== ".") cell.append(mark(stone === "B" ? 0 : 1));
      if (lastMove === index) {
        cell.classList.add("go-last");
        cell.setAttribute("aria-current", "true");
        cell.title = "Last move";
      }
      cell.disabled = !enabled || !placement(board, index, priorPositions);
      cell.onclick = () => play(index);
      surface.grid.append(cell);
    }
    const controls = element("div", "", "actions");
    controls.append(button("Pass", "pass", () => play("pass"), { disabled: !enabled }));
    if (lastMove === "pass" && active !== null) controls.append(element("p", "One pass. Another pass ends the game.", "muted"));
    return [status, surface.board, controls];
  },
};

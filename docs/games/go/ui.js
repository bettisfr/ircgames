// Go interface: goban, stones and catalog preview.
import { button, element } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";
import { areaScore, placement, standardSize, turn } from "./rules.js";

const coordinates = "ABCDEFGHJKLMNOPQRST";
const colors = ["Black", "White"];

export function mark(index) {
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

export function preview() {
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
}

export function render(board, { seat, starter, canPlay, players, lastMove }, play, element) {
  const active = turn(board, starter);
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
}

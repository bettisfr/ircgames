// Go interface: goban, stones and catalog preview.
import { button, element } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";
import { areaDetails, areaScore, komi, placement, standardSize, turn } from "./rules.js";
import { language, t } from "../../js/i18n.js";

const number = value => value.toLocaleString(language());

const coordinates = "ABCDEFGHJKLMNOPQRST";
const captureFadeMs = 900;

// Captured stones fade away before the board settles; other moves need no pause.
export function moveAnimationMs(_move, before, after) {
  for (let point = 0; point < after.grid.length; point++) {
    if (before.grid[point] !== "." && after.grid[point] === ".") return captureFadeMs;
  }
  return 0;
}
const colorName = index => t(index === 0 ? "color.black" : "color.white");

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

export function render(board, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
  const active = turn(board, starter);
  const waiting = active !== null && active !== seat;
  const color = colorName(board.next);
  let winnerSeat = null;
  let message;
  // Once the game is over, the board shows whose territory each empty point is.
  const details = active === null ? areaDetails(board.grid) : null;
  if (active === null) {
    const score = areaScore(board.grid);
    const winner = score.B > score.W ? 0 : 1;
    winnerSeat = winner === 0 ? starter : 1 - starter;
    message = t("go.result", { winner: colorName(winner), name: players[winnerSeat], black: number(score.B), white: number(score.W) });
  } else if (board.history.length === 1 && board.passes === 0) {
    message = waiting ? t("play.theyStart", { name: players[active], mark: colorName(0) }) : t("play.youStart", { mark: colorName(0) });
  } else if (board.passes === 1) {
    // A pass is news: the other player may end the game by passing too.
    const passer = 1 - active;
    message = passer === seat ? t("go.youPassed") : t("go.theyPassed", { name: players[passer], mark: colorName(1 - board.next) });
  } else {
    message = waiting ? t("play.theirTurn", { name: players[active], mark: color }) : t("play.yourTurn", { mark: color });
  }
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : active !== null ? " your-turn" : ""}${board.passes === 1 && active !== null ? " game-status-event" : ""}`);
  colorResult(status, seat, winnerSeat);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const size = Math.sqrt(board.grid.length);
  const surface = goban(size);
  surface.board.setAttribute("aria-label", t("go.board", { size }));
  const enabled = canPlay && active === seat;
  const priorPositions = new Set(board.history);
  for (let index = 0; index < board.grid.length; index++) {
    const cell = element("button", "", "go-point");
    const x = index % size;
    const y = Math.floor(index / size);
    const stone = board.grid[index];
    const coordinate = `${coordinates[x]}${size - y}`;
    const owner = details?.owner[index];
    const contents = stone !== "." ? `, ${colorName(stone === "B" ? 0 : 1)}`
      : owner ? `, ${t("go.territoryOf", { color: colorName(owner === "B" ? 0 : 1) })}` : "";
    cell.setAttribute("aria-label", `${t("go.point", { point: coordinate })}${contents}`);
    if (stone !== ".") cell.append(mark(stone === "B" ? 0 : 1));
    if (owner) {
      const area = element("span", "", `go-territory go-territory-${owner === "B" ? "black" : "white"}`);
      area.setAttribute("aria-hidden", "true");
      cell.append(area);
    }
    const before = transition?.board.grid[index];
    const elapsed = transition ? performance.now() - transition.started : captureFadeMs;
    if (stone === "." && before && before !== "." && elapsed < captureFadeMs) {
      const captured = mark(before === "B" ? 0 : 1);
      captured.classList.add("go-captured");
      captured.style.animationDuration = `${captureFadeMs}ms`;
      captured.style.animationDelay = `-${elapsed}ms`;
      cell.append(captured);
    }
    if (lastMove === index) {
      cell.classList.add("go-last");
      cell.setAttribute("aria-current", "true");
      cell.title = t("play.lastMove");
    }
    cell.disabled = !enabled || !placement(board, index, priorPositions);
    cell.onclick = () => play(index);
    surface.grid.append(cell);
  }
  if (details) {
    const breakdown = element("ul", "", "go-breakdown");
    for (const [side, index] of [["B", 0], ["W", 1]]) {
      const extra = side === "W" ? komi : 0;
      breakdown.append(element("li", t("go.breakdown", {
        color: colorName(index), stones: number(details.stones[side]), territory: number(details.territory[side]),
        komi: extra ? number(extra) : "", total: number(details.stones[side] + details.territory[side] + extra),
      })));
    }
    return [status, surface.board, breakdown];
  }
  const controls = element("div", "", "actions");
  controls.append(button(t("go.pass"), "pass", () => play("pass"), { disabled: !enabled }));
  if (lastMove === "pass" && active !== null) controls.append(element("p", t("go.onePass"), "muted"));
  return [status, surface.board, controls];
}

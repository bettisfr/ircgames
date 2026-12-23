// Go interface: goban, stones and catalog preview.
import { button, element } from "../../js/ui/controls.js";
import { svgElement as svg } from "../../js/ui/svg.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { captureFadeMs, areaDetails, areaScore, komi, placement, standardSize, turn } from "./rules.js";
import { language, t } from "../../js/i18n.js";

const number = value => value.toLocaleString(language());

const coordinates = "ABCDEFGHJKLMNOPQRST";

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
  // One SVG keeps the fine grid in vector geometry, including the board rotation.
  const board = svg("svg", { viewBox: "0 0 226 226", class: "go-cover", "aria-hidden": "true" });
  const surface = svg("g", { transform: "rotate(-6 113 113)" }, board);
  svg("rect", { x: 13, y: 13, width: 200, height: 200, rx: 12, fill: "#e4c69f", stroke: "#ac8f6e" }, surface);
  const coordinate = index => 23 + index * 10;
  const start = coordinate(0), end = coordinate(standardSize - 1);
  const lines = Array.from({ length: standardSize }, (_, index) => {
    const value = coordinate(index);
    return `M${start} ${value}H${end} M${value} ${start}V${end}`;
  }).join(" ");
  svg("path", { d: lines, fill: "none", stroke: "#624933", "stroke-width": 1.15 }, surface);
  for (const row of [3, 9, 15]) for (const column of [3, 9, 15]) {
    svg("circle", { cx: coordinate(column), cy: coordinate(row), r: 1.7, fill: "#624933" }, surface);
  }
  const opening = [
    [3, 3], [15, 3], [15, 15], [3, 15],
    [4, 10], [14, 14], [14, 16], [13, 15],
    [15, 13], [14, 13], [5, 15], [4, 16],
    [6, 14], [5, 16], [15, 9], [9, 3],
  ];
  opening.forEach(([column, row], turn) => {
    svg("circle", { cx: coordinate(column), cy: coordinate(row), r: 4.4,
      fill: turn % 2 ? "#fff8f1" : "#292733", stroke: "#63565b", "stroke-width": .75 }, surface);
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
    message = `${winText(seat, winnerSeat, t("play.wins", { mark: colorName(winner), name: players[winnerSeat] }))} · ${t("go.result", { black: number(score.B), white: number(score.W) })}`;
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

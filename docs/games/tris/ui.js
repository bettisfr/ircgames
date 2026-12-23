// Tic-tac-toe interface: marks, catalog preview and the board.
import { colorResult, winText } from "../../js/ui/result.js";
import { t } from "../../js/i18n.js";
import { markForSeat, result, turn, winningLine } from "./rules.js";

export function mark(seat) {
  const shape = document.createElement("span");
  shape.className = `mark mark-${seat === 0 ? "x" : "o"}`;
  shape.setAttribute("aria-hidden", "true");
  return shape;
}

export function preview() {
  const preview = document.createElement("div");
  preview.className = "game-art preview-tris";
  preview.setAttribute("aria-hidden", "true");
  const board = document.createElement("div");
  board.className = "mini-board";
  for (const value of ["X", "", "O", "", "X", "", "O", "", ""]) {
    const square = document.createElement("span");
    square.className = "mini-square";
    if (value) square.append(mark(value === "X" ? 0 : 1));
    board.append(square);
  }
  preview.append(board);
  return preview;
}

export function render(board, { seat, starter, canPlay, players, lastMove }, play, element) {
  const outcome = result(board);
  const active = turn(board, starter);
  const symbol = "XO"[markForSeat(active, starter)];
  const opening = !/[XO]/.test(board);
  const waiting = outcome === null && active !== seat;
  let message;
  if (outcome !== null) message = outcome === "draw" ? t("play.tie") : winText(seat, (starter + outcome) % 2, t("play.wins", { mark: "XO"[outcome], name: players[(starter + outcome) % 2] }));
  else if (active === seat) message = t(opening ? "play.youStart" : "play.yourTurn", { mark: symbol });
  else message = t(opening ? "play.theyStart" : "play.theirTurn", { name: players[active], mark: symbol });
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : outcome === null ? " your-turn" : ""}`);
  colorResult(status, seat, typeof outcome === "number" ? (starter + outcome) % 2 : null);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }
  const grid = element("div", "", "board");
  grid.setAttribute("aria-label", t("tris.board"));
  [...board].forEach((value, index) => {
    const cell = element("button", "", "cell");
    if (value !== ".") cell.append(mark(value === "X" ? 0 : 1));
    cell.setAttribute("aria-label", `${t("play.square", { square: index + 1 })}${value === "." ? "" : `, ${value}`}`);
    if (index === lastMove) {
      cell.classList.add("last-move");
      cell.setAttribute("aria-current", "true");
      cell.title = t("play.lastMove");
    }
    cell.disabled = !canPlay || outcome !== null || active !== seat || value !== ".";
    cell.onclick = () => play(index);
    grid.append(cell);
  });
  const winner = winningLine(board);
  if (winner) {
    const [start, , end] = winner;
    const dx = (end % 3) - (start % 3);
    const dy = Math.floor(end / 3) - Math.floor(start / 3);
    const stroke = element("span", "", "winning-line");
    stroke.setAttribute("aria-hidden", "true");
    stroke.style.left = `${((start % 3) + 0.5) * 100 / 3}%`;
    stroke.style.top = `${(Math.floor(start / 3) + 0.5) * 100 / 3}%`;
    stroke.style.width = `${Math.hypot(dx, dy) * 100 / 3}%`;
    stroke.style.setProperty("--angle", `${Math.atan2(dy, dx)}rad`);
    grid.append(stroke);
  }
  return [status, grid];
}

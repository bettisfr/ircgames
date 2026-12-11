// Connect Four interface: discs, columns and the drop animation.
import { connectFourDisc } from "./piece.js?v=i18n-cache";
import { colorResult } from "../../js/ui/result.js?v=i18n-cache";
import { t } from "../../js/i18n.js?v=i18n-cache";
import { columns, dropCell, marks, markForSeat, rows, start, topDisc, turn, winningLines } from "./rules.js?v=i18n-cache";

const colorName = index => t(["color.red", "color.yellow"][index]);
export const moveAnimationMs = 500;

export function mark(color) {
  return connectFourDisc(color === 1);
}

export function render(board, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
  const won = winningLines(board);
  const winner = won.length ? (starter + marks.indexOf(board[won[0][0]])) % 2 : null;
  const finished = winner !== null || !board.includes(".");
  const active = turn(board, starter);
  const waiting = !finished && active !== seat;
  const color = colorName(markForSeat(active, starter));
  let message;
  if (winner !== null) message = t("play.wins", { name: players[winner], mark: colorName(markForSeat(winner, starter)) });
  else if (finished) message = t("play.tie");
  else if (board === start) message = waiting ? t("play.theyStart", { name: players[active], mark: colorName(0) }) : t("play.youStart", { mark: colorName(0) });
  else message = waiting ? t("play.theirTurn", { name: players[active], mark: color }) : t("play.yourTurn", { mark: color });
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : finished ? "" : " your-turn"}`);
  colorResult(status, seat, winner);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const grid = element("div", "", "connect-four-board");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", t("connectFour.board"));
  const latest = topDisc(board, lastMove);
  const winningCells = new Set(won.flat());
  const elapsed = transition ? performance.now() - transition.started : moveAnimationMs;
  const slots = new Map();
  for (let column = 0; column < columns; column++) {
    const control = element("button", "", "connect-four-column");
    control.type = "button";
    control.disabled = !canPlay || finished || active !== seat || board[column] !== ".";
    control.setAttribute("aria-label", t("connectFour.drop", { column: column + 1 }));
    control.onclick = () => play(column);
    const contents = [];
    const landing = control.disabled ? -1 : dropCell(board, column);
    for (let row = 0; row < rows; row++) {
      const index = row * columns + column;
      const cell = element("span", "", "connect-four-slot");
      if (index === landing) cell.classList.add("connect-four-landing");
      cell.setAttribute("aria-hidden", "true");
      slots.set(index, cell);
      const discColor = marks.indexOf(board[index]);
      contents.push(discColor >= 0 ? colorName(discColor) : t("connectFour.empty"));
      if (discColor >= 0) {
        const disc = mark(discColor);
        cell.append(disc);
        if (index === latest && elapsed < moveAnimationMs) {
          const drop = disc.animate([{ translate: `0 ${-130 * (row + 1)}%` }, { translate: "0 0" }], {
            duration: moveAnimationMs, easing: "cubic-bezier(.5, 0, .9, .7)",
          });
          drop.currentTime = elapsed;
        }
      }
      if (index === latest) cell.classList.add("connect-four-last-move");
      if (winningCells.has(index)) cell.classList.add("connect-four-winning");
      control.append(cell);
    }
    control.setAttribute("aria-description", t("connectFour.column", { cells: contents.join(", ") }));
    grid.append(control);
  }
  for (const line of won) grid.append(winningStroke(grid, line.map(index => slots.get(index)),
    Math.max(0, moveAnimationMs - elapsed), element));
  return [status, grid];
}

// The stroke across four winning discs, as in tic-tac-toe. Its ends are measured once
// the board is on screen and kept in percentages, so it follows the board's size.
// It is drawn once the last disc has landed.
function winningStroke(grid, cells, delay, element) {
  const stroke = element("span", "", "winning-line connect-four-stroke");
  stroke.setAttribute("aria-hidden", "true");
  stroke.style.animationDelay = `${delay}ms`;
  requestAnimationFrame(() => {
    if (!grid.isConnected) return;
    const box = grid.getBoundingClientRect();
    const centres = cells.map(cell => {
      const rect = cell.getBoundingClientRect();
      return { x: rect.x + rect.width / 2 - box.x - grid.clientLeft, y: rect.y + rect.height / 2 - box.y - grid.clientTop };
    });
    // The two discs furthest apart are the ends of the line.
    let [start, end] = [centres[0], centres[1]];
    for (const a of centres) for (const b of centres) {
      if (Math.hypot(b.x - a.x, b.y - a.y) > Math.hypot(end.x - start.x, end.y - start.y)) [start, end] = [a, b];
    }
    const width = grid.clientWidth, height = grid.clientHeight;
    const dx = end.x - start.x, dy = end.y - start.y;
    stroke.style.left = `${start.x / width * 100}%`;
    stroke.style.top = `${start.y / height * 100}%`;
    stroke.style.width = `${Math.hypot(dx, dy) / width * 100}%`;
    stroke.style.setProperty("--angle", `${Math.atan2(dy, dx)}rad`);
  });
  return stroke;
}

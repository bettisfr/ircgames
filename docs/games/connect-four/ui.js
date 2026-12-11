// Connect Four interface: discs, columns and the drop animation.
import { connectFourDisc } from "./piece.js";
import { colorResult } from "../../js/ui/result.js";
import { t } from "../../js/i18n.js";
import { columns, dropCell, marks, markForSeat, rows, start, topDisc, turn, winningLines } from "./rules.js";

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
  return [status, grid];
}

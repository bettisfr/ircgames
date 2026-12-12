// Othello interface: discs, the board and flip animation.
import { colorResult } from "../../js/ui/result.js";
import { black, empty, legalMoves, opponent, score, size, turn, white } from "./rules.js";
import { t } from "../../js/i18n.js";

const colorName = value => t(value === black ? "color.black" : "color.white");

export const moveAnimationMs = 1000;
const flipDuration = moveAnimationMs;

export function mark(index) {
  const disc = document.createElement("span");
  disc.className = `othello-disc ${index === 0 ? "othello-black" : "othello-white"}`;
  disc.setAttribute("aria-hidden", "true");
  return disc;
}

export function render(state, { seat, starter, canPlay, players, lastMove, notice, transition }, play, element) {
  const active = turn(state, starter);
  const finished = active === null;
  const [blackCount, whiteCount] = score(state);
  const color = colorName(state[0]);
  const opening = blackCount + whiteCount === 4;
  const waiting = !finished && active !== seat;
  const winner = finished && blackCount !== whiteCount
    ? (blackCount > whiteCount ? starter : 1 - starter) : null;
  let message;
  if (finished) {
    message = winner === null ? t("play.tie") : t("play.wins", { name: players[winner], mark: colorName(winner === starter ? black : white) });
  } else if (active === seat) {
    message = opening ? t("play.youStart", { mark: colorName(black) }) : t("play.yourTurn", { mark: color });
  } else {
    message = t(opening ? "play.theyStart" : "play.theirTurn", { name: players[active], mark: opening ? colorName(black) : color });
  }
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : finished ? "" : " your-turn"}`);
  colorResult(status, seat, winner);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const scorecard = element("div", "", "othello-score");
  scorecard.setAttribute("role", "group");
  scorecard.setAttribute("aria-label", t("othello.score"));
  [blackCount, whiteCount].forEach((count, index) => {
    const side = element("div", "", "othello-score-side");
    const label = element("span", colorName(index === 0 ? black : white));
    side.append(mark(index), label, element("strong", String(count), "othello-score-count"));
    scorecard.append(side);
  });
  const details = [];
  const skipped = notice === black || notice === white ? notice
    : lastMove != null && state[lastMove + 1] === state[0] ? opponent(state[0]) : null;
  if (!finished && skipped) {
    const skippedSeat = skipped === black ? starter : 1 - starter;
    const text = skippedSeat === seat ? t("othello.youPassed")
      : t("othello.theyPassed", { name: players[skippedSeat], mark: colorName(skipped) });
    const pass = element("p", text, "othello-passed");
    pass.setAttribute("role", "status");
    details.push(pass);
  } else if (finished && blackCount + whiteCount < size * size) {
    details.push(element("p", t("othello.noMoves"), "othello-passed"));
  }
  details.push(scorecard);

  const grid = element("div", "", "othello-board");
  grid.setAttribute("aria-label", t("othello.board"));
  const legal = new Set(legalMoves(state));
  const elapsed = transition ? performance.now() - transition.started : flipDuration;
  [...state.slice(1)].forEach((value, cell) => {
    const button = element("button", "", "othello-cell");
    const coordinate = `${"ABCDEFGH"[cell % size]}${Math.floor(cell / size) + 1}`;
    button.setAttribute("aria-label", `${t("play.square", { square: coordinate })}${value === empty ? "" : `, ${colorName(value)}`}`);
    if (value !== empty) {
      const currentDisc = mark(value === black ? 0 : 1);
      const previous = transition?.board[cell + 1];
      if (elapsed < flipDuration && previous === opponent(value)) {
        const flip = element("span", "", "othello-flip");
        flip.style.setProperty("--flip-duration", `${flipDuration}ms`);
        flip.style.animationDelay = `-${elapsed}ms`;
        flip.append(mark(previous === black ? 0 : 1), currentDisc);
        button.append(flip);
      } else button.append(currentDisc);
    }
    button.disabled = !canPlay || active !== seat || !legal.has(cell);
    // A hint in the color of the disc that would be placed there.
    if (!button.disabled) button.classList.add("othello-legal", state[0] === black ? "othello-legal-black" : "othello-legal-white");
    if (cell === lastMove) {
      button.classList.add("othello-last");
      button.setAttribute("aria-current", "true");
      button.title = t("play.lastMove");
    }
    button.onclick = () => play(cell);
    grid.append(button);
  });
  return [status, ...details, grid];
}

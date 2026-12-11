// Othello interface: discs, the board and flip animation.
import { colorResult } from "../../js/ui/result.js";
import { black, colors, empty, legalMoves, opponent, score, size, turn, white } from "./rules.js";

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
  const color = colors[state[0]];
  const opening = blackCount + whiteCount === 4;
  const waiting = !finished && active !== seat;
  const winner = finished && blackCount !== whiteCount
    ? (blackCount > whiteCount ? starter : 1 - starter) : null;
  let message;
  if (finished) {
    message = winner === null ? "Draw" : `${players[winner]} wins (${winner === starter ? "Black" : "White"})`;
  } else if (active === seat) {
    message = opening ? "You start (Black)" : `Your turn (${color})`;
  } else {
    message = opening ? `${players[active]} starts (Black)` : `${players[active]}’s turn (${color})`;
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
  scorecard.setAttribute("aria-label", "Current score");
  [blackCount, whiteCount].forEach((count, index) => {
    const side = element("div", "", "othello-score-side");
    const label = element("span", index === 0 ? "Black" : "White");
    side.append(mark(index), label, element("strong", String(count), "othello-score-count"));
    scorecard.append(side);
  });
  const details = [];
  const skipped = notice === black || notice === white ? notice
    : lastMove != null && state[lastMove + 1] === state[0] ? opponent(state[0]) : null;
  if (!finished && skipped) {
    const skippedSeat = skipped === black ? starter : 1 - starter;
    const text = skippedSeat === seat ? "You had no legal moves. Your turn was skipped."
      : `${players[skippedSeat]} (${colors[skipped]}) had no legal moves and had to pass.`;
    const pass = element("p", text, "othello-passed");
    pass.setAttribute("role", "status");
    details.push(pass);
  } else if (finished && blackCount + whiteCount < size * size) {
    details.push(element("p", "Neither player has a legal move.", "othello-passed"));
  }
  details.push(scorecard);

  const grid = element("div", "", "othello-board");
  grid.setAttribute("aria-label", "Othello board");
  const legal = new Set(legalMoves(state));
  const elapsed = transition ? performance.now() - transition.started : flipDuration;
  [...state.slice(1)].forEach((value, cell) => {
    const button = element("button", "", "othello-cell");
    const coordinate = `${"ABCDEFGH"[cell % size]}${Math.floor(cell / size) + 1}`;
    button.setAttribute("aria-label", `Square ${coordinate}${value === empty ? "" : `, ${colors[value]}`}`);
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
    if (!button.disabled) button.classList.add("othello-legal");
    if (cell === lastMove) {
      button.classList.add("othello-last");
      button.setAttribute("aria-current", "true");
      button.title = "Last move";
    }
    button.onclick = () => play(cell);
    grid.append(button);
  });
  return [status, ...details, grid];
}

// Italian checkers interface: board, pieces, captures, draw controls and hop animation.
import { button as controlButton } from "../../js/ui/controls.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { t } from "../../js/i18n.js";
import { markForSeat, hopAnimationMs, canRequestCount, checkersMoves, colorOf, king, pieceColors, position,
  finished, result, samePath, seatForColor, squareAt, start, turn } from "./rules.js";

const colorKeys = ["white", "black"];
const colorName = color => t(`color.${colorKeys[color]}`);


function pieceNode(piece) {
  const element = document.createElement("span");
  element.className = `checkers-piece checkers-piece-${colorKeys[colorOf(piece)]}`;
  if (king(piece)) element.classList.add("checkers-king");
  element.setAttribute("aria-hidden", "true");
  return element;
}

function animateMove(board, buttons, lastMove, transition, flipped) {
  const previous = transition?.board;
  if (!previous || !Array.isArray(lastMove)) return;
  const move = checkersMoves(previous.squares, previous.color).find(({ path }) => samePath(path, lastMove));
  if (!move) return;

  const { path, taken } = move;
  const duration = hopAnimationMs * (path.length - 1);
  const elapsed = performance.now() - transition.started;
  if (elapsed >= duration) return;
  const coordinates = square => {
    const [row, column] = position(square);
    return { top: `${(flipped ? 7 - row : row) * 12.5}%`, left: `${(flipped ? 7 - column : column) * 12.5}%` };
  };
  const overlay = square => {
    const layer = document.createElement("span");
    layer.className = "checkers-motion";
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, coordinates(square));
    layer.append(pieceNode(previous.squares[square - 1]));
    board.append(layer);
    return layer;
  };
  for (const [index, square] of taken.entries()) {
    const fade = overlay(square).animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: hopAnimationMs * (index + .5),
      duration: hopAnimationMs / 2,
      fill: "both",
    });
    fade.currentTime = elapsed;
  }
  buttons.get(path.at(-1)).classList.add("checkers-motion-destination");
  const glide = overlay(path[0]).animate(path.map(coordinates), { duration, fill: "both" });
  glide.currentTime = elapsed;
}

function statusNode(state, seat, starter, players, element) {
  const winner = result(state);
  const active = seatForColor(state.color, starter);
  const waiting = winner === null && active !== seat;
  const opening = state.squares === start && state.color === 0;
  let message;
  if (winner === "draw") message = t("play.draw");
  else if (winner !== null) message = winText(seat, seatForColor(winner, starter), t("play.wins", { name: players[seatForColor(winner, starter)], mark: colorName(winner) }));
  else if (active === seat) message = t(opening ? "play.youStart" : "play.yourTurn", { mark: colorName(state.color) });
  else message = t(opening ? "play.theyStart" : "play.theirTurn", { name: players[active], mark: colorName(state.color) });
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : winner === null ? " your-turn" : ""}`);
  colorResult(status, seat, typeof winner === "number" ? seatForColor(winner, starter) : null);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }
  return status;
}

function actionButton(title, icon, action, play) {
  return controlButton(title, icon, () => play(action));
}

export const mark = color => pieceNode(pieceColors[color]);

export function render(state, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
  const status = statusNode(state, seat, starter, players, element);
  const board = element("div", "", "checkers-board");
  board.setAttribute("aria-label", t("checkers.board"));
  const enabled = canPlay && turn(state, starter) === seat && !finished(state);
  const moves = enabled ? checkersMoves(state.squares, state.color).map(move => move.path) : [];
  const buttons = new Map();
  const lastPath = Array.isArray(lastMove) ? lastMove : [];
  const rules = element("p", "", "checkers-instructions");
  rules.setAttribute("aria-live", "polite");
  let path = [];

  function refresh() {
    const matches = moves.filter(move => path.every((square, index) => move[index] === square));
    const origin = path[0];
    const current = path.at(-1);
    const options = new Map(path.length ? matches.map(move => {
      const target = move[path.length];
      const capture = Math.abs(position(target)[0] - position(current)[0]) > 1;
      return [target, capture];
    }) : []);
    const selectingCapture = path.length > 1;
    for (const [square, button] of buttons) {
      const selected = current === square;
      const isOption = options.has(square);
      const chooseAnother = !selectingCapture && moves.some(move => move[0] === square);
      let piece = state.squares[square - 1];
      if (selectingCapture && square === origin) piece = ".";
      if (selectingCapture && selected) piece = state.squares[origin - 1];
      button.replaceChildren();
      if (piece !== ".") button.append(pieceNode(piece));
      button.disabled = !isOption && !chooseAnother && square !== current;
      button.classList.toggle("checkers-source", chooseAnother && !selected);
      button.classList.toggle("checkers-option", isOption);
      button.classList.toggle("checkers-option-capture", options.get(square) === true);
      button.classList.toggle("checkers-selected", selected);
      const name = piece === "." ? "" : `, ${t("checkers.piece", { color: colorName(colorOf(piece)), white: colorOf(piece) === 0, king: king(piece) })}`;
      button.setAttribute("aria-label", `${t("play.square", { square })}${name}`);
      if (isOption) button.setAttribute("aria-description", t(options.get(square) ? "play.legalCapture" : "play.legalDestination"));
      else button.removeAttribute("aria-description");
    }
    if (!enabled) rules.textContent = "";
    else if (selectingCapture) rules.textContent = t("checkers.continue");
    else if (path.length) rules.textContent = t("checkers.destination");
    else rules.textContent = moves.some(move => Math.abs(position(move[1])[0] - position(move[0])[0]) > 1)
      ? t("checkers.captureRequired")
      : "";
  }

  const blackAtBottom = seat === 1 - starter;
  for (let index = 0; index < 64; index++) {
    const offset = blackAtBottom ? 63 - index : index;
    const square = squareAt(Math.floor(offset / 8), offset % 8);
    if (!square) {
      board.append(element("span", "", "checkers-light"));
      continue;
    }
    const button = element("button", "", "checkers-square checkers-dark");
    button.type = "button";
    if (square === lastPath[0]) button.classList.add("checkers-last-from");
    if (square === lastPath.at(-1)) {
      button.classList.add("checkers-last-to");
      button.setAttribute("aria-current", "true");
      button.title = t("play.lastMove");
    }
    button.onclick = () => {
      if (path.at(-1) === square) path = [];
      else {
        const candidate = [...path, square];
        const complete = moves.find(move => samePath(move, candidate));
        if (complete) {
          play(complete);
          return;
        }
        path = moves.some(move => candidate.every((value, i) => move[i] === value)) ? candidate : [square];
      }
      refresh();
    };
    buttons.set(square, button);
    board.append(button);
  }
  refresh();
  animateMove(board, buttons, lastMove, transition, blackAtBottom);

  const controls = element("div", "", "checkers-controls");
  if (state.counter !== undefined) controls.append(element("p", t("checkers.moveCount", { count: state.quiet }), "muted"));
  // The player who offered a draw sees that it stands until the opponent answers or moves.
  if (seat >= 0 && !finished(state) && state.offer === markForSeat(seat, starter)) {
    controls.append(element("p", t("checkers.drawOffered"), "muted checkers-draw-offered"));
  }
  if (enabled) {
    if (canRequestCount(state)) controls.append(actionButton(t("checkers.requestCount"), "wait", "count", play));
    if (state.offer === undefined) controls.append(actionButton(t("checkers.offerDraw"), "draw", "offer", play));
    else if (state.offer !== state.color) {
      const accept = actionButton(t("checkers.acceptDraw"), "save", "accept", play);
      accept.classList.add("primary");
      controls.append(accept);
    }
  }
  // The line for the instructions is kept while playing only.
  return finished(state) ? [status, board, controls] : [status, board, rules, controls];
}

export function seatCounter(state, seat, { starter, board }) {
  const color = markForSeat(seat, starter);
  const opponent = pieceColors[1 - color];
  const count = start.split(opponent).length - (board ?? state).squares.toLowerCase().split(opponent).length;
  return { value: count, label: t("checkers.taken", { count }) };
}

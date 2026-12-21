import { t } from "../../js/i18n.js";
import { colorResult } from "../../js/ui/result.js";
import { millBoard, millPiece, millPoints } from "./piece.js";
import { count, colors, finished, legalMoves, markForSeat, relocate, result, seatForColor, sameMove, turn,
  drawLimit, slideAnimationMs, placementAnimationMs, captureAnimationMs, moveAnimationMs } from "./rules.js";

const colorName = color => t(color === 0 ? "color.white" : "color.black");
export function mark(color) {
  const piece = millPiece(color === 0);
  piece.removeAttribute("role");
  piece.removeAttribute("aria-label");
  piece.setAttribute("aria-hidden", "true");
  return piece;
}

function coordinates(point) {
  const [x, y] = millPoints[point];
  return { left: `${x / 3.2}%`, top: `${y / 3.2}%` };
}

function animateMove(board, buttons, move, transition, element) {
  const previous = transition?.board;
  if (!previous || !Array.isArray(move)) return;
  const elapsed = performance.now() - transition.started;
  if (elapsed >= moveAnimationMs(move)) return;
  const [from, to, captured] = move;
  const placing = from === -1;
  const duration = placing ? placementAnimationMs : slideAnimationMs;
  const overlay = (point, color) => {
    const layer = element("span", "", "mill-motion");
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, coordinates(point));
    layer.append(mark(color));
    board.append(layer);
    return layer;
  };
  if (captured !== undefined) {
    const fading = overlay(captured, colors.indexOf(previous.squares[captured])).animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: duration, duration: captureAnimationMs, fill: "both",
    });
    fading.currentTime = elapsed;
  }
  buttons.get(to).classList.add("mill-motion-destination");
  const moving = overlay(placing ? to : from, previous.color);
  const frames = placing ? [{ opacity: 0 }, { opacity: 1 }] : [coordinates(from), coordinates(to)];
  const animation = moving.animate(frames, { duration, easing: "ease-in-out", fill: "both" });
  animation.currentTime = elapsed;
}

export function render(state, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
  const active = turn(state, starter);
  const winner = result(state);
  const waiting = active !== null && active !== seat;
  const opening = state.reserve.every(value => value === 9);
  let message;
  if (winner === "draw") message = t("play.draw");
  else if (winner !== null) message = t("play.wins", { name: players[seatForColor(winner, starter)], mark: colorName(winner) });
  else if (active === seat) message = t(opening ? "play.youStart" : "play.yourTurn", { mark: colorName(state.color) });
  else message = t(opening ? "play.theyStart" : "play.theirTurn", { name: players[active], mark: colorName(state.color) });
  const status = element("p", message, `game-status${waiting ? " waiting-turn" : active !== null ? " your-turn" : ""}`);
  colorResult(status, seat, typeof winner === "number" ? seatForColor(winner, starter) : null);
  status.setAttribute("role", "status");
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }
  const board = element("div", "", "mill-game-board");
  board.setAttribute("aria-label", t("mill.board"));
  const background = millBoard();
  background.setAttribute("aria-hidden", "true");
  board.append(background);
  const enabled = canPlay && active === seat && !finished(state);
  const moves = enabled ? legalMoves(state) : [];
  const placing = state.reserve[state.color] > 0;
  const buttons = new Map();
  const instructions = element("p", "", "mill-instructions");
  instructions.setAttribute("aria-live", "polite");
  let path = placing ? [-1] : [];

  function refresh() {
    const matches = moves.filter(move => path.every((value, i) => value === move[i]));
    const capturing = path.length === 2;
    const preview = capturing ? relocate(state, path) : state.squares;
    for (const [point, button] of buttons) {
      const option = matches.some(move => move[path.length] === point);
      const formsMill = path.length === 1 && matches.some(move => move[1] === point && move.length === 3);
      const origin = !placing && !capturing && moves.some(move => move[0] === point);
      const selected = path.at(-1) === point;
      const piece = preview[point];
      button.replaceChildren();
      if (piece !== ".") button.append(mark(colors.indexOf(piece)));
      button.disabled = !enabled || !(option || origin || selected);
      button.classList.toggle("mill-option", option);
      button.classList.toggle("mill-forming", formsMill);
      button.classList.toggle("mill-capture", option && capturing);
      button.classList.toggle("mill-source", origin);
      button.classList.toggle("mill-selected", selected);
      button.setAttribute("aria-label", `${t("play.square", { square: point + 1 })}${piece === "." ? "" : `, ${colorName(colors.indexOf(piece))}`}`);
      if (option) button.setAttribute("aria-description", t(capturing ? "play.legalCapture" : formsMill ? "mill.formsMill" : "play.legalDestination"));
      else button.removeAttribute("aria-description");
      button.setAttribute("aria-pressed", String(selected));
    }
    instructions.textContent = !enabled ? "" : capturing ? t("mill.capture") : placing ? t("mill.place")
      : path.length ? t("mill.destination") : t("mill.select");
    if (enabled && path.length === 1 && matches.some(move => move.length === 3)) instructions.append(` ${t("mill.captureHint")}`);
    instructions.classList.toggle("mill-capture-instructions", enabled && capturing);
  }

  millPoints.forEach((_, point) => {
    const button = element("button", "", "mill-cell");
    button.type = "button";
    Object.assign(button.style, coordinates(point));
    if (Array.isArray(lastMove) && lastMove.includes(point)) button.classList.add("mill-last");
    if (lastMove?.[1] === point) {
      button.setAttribute("aria-current", "true");
      button.title = t("play.lastMove");
    }
    button.onclick = () => {
      if (path.at(-1) === point) path = placing ? [-1] : [];
      else {
        const candidate = [...path, point];
        const complete = moves.find(move => sameMove(move, candidate));
        if (complete) return play(complete);
        path = moves.some(move => candidate.every((value, i) => move[i] === value)) ? candidate : [point];
      }
      refresh();
    };
    buttons.set(point, button);
    board.append(button);
  });
  refresh();
  animateMove(board, buttons, lastMove, transition, element);
  const reserve = element("div", "", "mill-game-reserve");
  if (state.reserve.some(Boolean)) {
    for (const color of [0, 1]) {
      const item = element("span", "", "mill-reserve-item");
      item.append(mark(color), element("span", t("mill.reserve", { count: state.reserve[color] })));
      reserve.append(item);
    }
  } else {
    const quiet = element("span", t("mill.quiet", { count: state.quiet, limit: drawLimit }), "mill-quiet");
    if (drawLimit - state.quiet <= 10) quiet.classList.add("mill-quiet-near");
    reserve.append(quiet);
  }
  return [status, board, reserve, instructions];
}

export function seatCounter(state, seat, { starter }) {
  const remaining = count(state, markForSeat(seat, starter));
  return { value: remaining, label: t("mill.pieces", { count: remaining }) };
}

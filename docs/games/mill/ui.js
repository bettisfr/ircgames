import { t } from "../../js/i18n.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { svgElement as svg } from "../../js/ui/svg.js";
import { millBoard, millPiece, millPoints } from "./piece.js";
import { count, colors, finished, legalMoves, markForSeat, mills, relocate, result, seatForColor, sameMove, turn,
  drawLimit, slideAnimationMs, placementAnimationMs, captureAnimationMs, captureMoveAnimationMs, moveAnimationMs } from "./rules.js";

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

function animateMove(board, buttons, move, transition, ownMove, element) {
  const previous = transition?.board;
  if (!previous || !Array.isArray(move)) return;
  const elapsed = performance.now() - transition.started;
  if (elapsed >= moveAnimationMs(move)) return;
  const [from, to, captured] = move;
  const placing = from === -1;
  const capture = captured !== undefined;
  const duration = capture ? captureMoveAnimationMs : placing ? placementAnimationMs : slideAnimationMs;
  const overlay = (point, color) => {
    const layer = element("span", "", "mill-motion");
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, coordinates(point));
    layer.append(mark(color));
    board.append(layer);
    return layer;
  };
  if (capture) {
    const removed = overlay(captured, colors.indexOf(previous.squares[captured]));
    removed.classList.add("mill-capture-motion");
    const fading = removed.animate([
      { opacity: 1, scale: 1 },
      { opacity: .9, scale: 1.1, offset: .2 },
      { opacity: 0, scale: .35 },
    ], { duration: captureAnimationMs, easing: "ease-out", fill: "both" });
    fading.currentTime = elapsed;
    // The capturing player has already seen the piece at its destination in the preview.
    if (ownMove) return;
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
  else if (winner !== null) message = winText(seat, seatForColor(winner, starter), t("play.wins", { name: players[seatForColor(winner, starter)], mark: colorName(winner) }));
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
  const closed = svg("g", { class: "mill-closed" });
  background.querySelector(".mill-lines").after(closed);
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
    // The mill just closed: while its player chooses the capture, then until the next move.
    const closing = capturing ? path[1] : lastMove?.[2] !== undefined ? lastMove[1] : null;
    closed.replaceChildren();
    for (const line of mills.filter(line => line.includes(closing) && line.every(i => preview[i] === preview[closing]))) {
      const d = `M${line.map(i => millPoints[i].join(" ")).join("L")}`;
      svg("path", { d, class: "mill-closed-glow" }, closed);
      svg("path", { d }, closed);
    }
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
    if (lastMove?.[2] === point) button.classList.add("mill-last-capture");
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
  animateMove(board, buttons, lastMove, transition, seat >= 0 && transition?.board?.color === markForSeat(seat, starter), element);
  const reserve = element("div", "", "mill-game-reserve");
  if (state.reserve.some(Boolean)) {
    for (const color of [0, 1]) {
      const item = element("span", "", "mill-reserve-item");
      item.append(mark(color), element("span", t("mill.reserve", { count: state.reserve[color] })));
      reserve.append(item);
    }
  } else {
    const quiet = element("div", "", "mill-quiet");
    quiet.title = t("mill.quiet", { count: state.quiet, limit: drawLimit });
    quiet.setAttribute("role", "progressbar");
    quiet.setAttribute("aria-label", t("mill.quietLabel"));
    quiet.setAttribute("aria-valuemin", "0");
    quiet.setAttribute("aria-valuemax", String(drawLimit));
    quiet.setAttribute("aria-valuenow", String(state.quiet));
    quiet.setAttribute("aria-valuetext", quiet.title);
    const track = element("span", "", "mill-quiet-track");
    const fill = element("span", "", "mill-quiet-fill");
    fill.style.width = `${100 * state.quiet / drawLimit}%`;
    track.append(fill);
    quiet.append(element("span", t("mill.quietLabel")), element("strong", `${state.quiet}/${drawLimit}`), track);
    if (drawLimit - state.quiet <= 10) quiet.classList.add("mill-quiet-near");
    reserve.append(quiet);
  }
  const controls = element("div", "", "mill-controls");
  controls.append(instructions, reserve);
  // Nothing left to choose nor to count once the match is over.
  return winner === null ? [status, board, controls] : [status, board];
}

export function seatCounter(state, seat, { starter }) {
  const remaining = count(state, markForSeat(seat, starter));
  return { value: remaining, label: t("mill.pieces", { count: remaining }) };
}

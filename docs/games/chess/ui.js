// Chess interface: board, promotion dialog, draw claims and move animation.
import { Chess, DEFAULT_POSITION } from "./vendor/chess.js/engine.mjs";
import { chessPiece } from "./piece.js";
import { button as controlButton, labelWithIcon } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";
import { claimPrefix, claimReason, colorNames, halfMoves, movePattern, nextState, notation, outcome,
  seatColor, startingColors, turn } from "./rules.js";

const animationMs = 1000;
const pieceNames = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };

export const moveAnimationMs = move => typeof move === "string" && movePattern.test(move) ? animationMs : 0;

export function mark(index) {
  return chessPiece("k", startingColors[index]);
}

function animateMove(grid, squares, files, ranks, recent, transition, element) {
  if (!recent || !transition?.board) return;
  const elapsed = performance.now() - transition.started;
  if (elapsed >= animationMs) return;
  const [, from, to, promotion] = recent;
  const previous = new Chess(transition.board.fen);
  const move = previous.moves({ square: from, verbose: true })
    .find(candidate => candidate.to === to && candidate.promotion === promotion);
  if (move) animatePieces(grid, squares, files, ranks, previous, move, element, elapsed);
}

function animatePieces(grid, squares, files, ranks, previous, move, element, elapsed = 0) {
  const { from, to } = move;
  const layers = [];
  const destinations = [];
  const coordinates = square => ({
    top: `${ranks.indexOf(square[1]) * 12.5}%`,
    left: `${files.indexOf(square[0]) * 12.5}%`,
  });
  const overlay = square => {
    const piece = previous.get(square);
    const layer = element("span", "", "chess-motion");
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, coordinates(square));
    layer.append(chessPiece(piece.type, piece.color));
    grid.append(layer);
    layers.push(layer);
    return layer;
  };
  const slide = (origin, destination) => {
    const target = squares.get(destination);
    target.classList.add("chess-motion-destination");
    destinations.push(target);
    const animation = overlay(origin).animate([coordinates(origin), coordinates(destination)], {
      duration: animationMs, fill: "both",
    });
    animation.currentTime = elapsed;
    return animation;
  };
  if (move.captured) {
    const captured = move.isEnPassant() ? to[0] + from[1] : to;
    const fade = overlay(captured).animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: animationMs / 2, duration: animationMs / 2, fill: "both",
    });
    fade.currentTime = elapsed;
  }
  if (move.isKingsideCastle()) slide("h" + from[1], "f" + from[1]);
  if (move.isQueensideCastle()) slide("a" + from[1], "d" + from[1]);
  return {
    animation: slide(from, to),
    cleanup() {
      for (const layer of layers) layer.remove();
      for (const target of destinations) target.classList.remove("chess-motion-destination");
    },
  };
}

export function render(state, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
  const engine = new Chess(state.fen);
  const active = turn(state, starter);
  const result = outcome(state, engine);
  const watching = result === null && active !== seat;
  const color = colorNames[engine.turn()];
  const inCheck = engine.isCheck();
  const check = inCheck ? " · Check" : "";
  const opening = state.fen === DEFAULT_POSITION;
  const turnText = opening
    ? (watching ? `${players[active]} starts as White` : "You start as White")
    : (watching ? `${players[active]}’s turn (${color})` : `Your turn (${color})`);
  const status = element("p", result || (turnText + check), "game-status");
  colorResult(status, seat, result !== null && engine.isCheckmate() ? 1 - active : null);
  status.classList.toggle("waiting-turn", watching);
  status.classList.toggle("your-turn", !watching && result === null);
  status.setAttribute("role", "status");
  if (watching) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const grid = element("div", "", "chess-board");
  grid.setAttribute("aria-label", "Chessboard");
  const controls = element("div", "", "chess-controls");
  const notice = element("p", "", "muted");
  notice.setAttribute("role", "status");
  notice.hidden = true;
  controls.append(notice);
  const interact = !result && canPlay && active === seat;
  const legal = interact ? engine.moves({ verbose: true }) : [];
  const canClaimWithMove = halfMoves(state.fen) >= 99 || Object.values(state.positions).some(count => count >= 2);
  const claims = canClaimWithMove ? legal.filter(move => claimReason(nextState(state, move))) : [];
  const immediateClaim = claimReason(state);
  const choice = element("dialog", "", "chess-promotion");
  choice.setAttribute("aria-label", "Pawn promotion");
  const squares = new Map();
  let selected = null;
  let claiming = false;
  let choosing = false;

  if (legal.length && (immediateClaim || claims.length)) {
    const claim = controlButton(immediateClaim ? "Claim draw" : "Claim draw with a move", "draw", () => {
      if (choosing) return;
      if (immediateClaim) {
        play("claim");
        return;
      }
      claiming = !claiming;
      selected = null;
      labelWithIcon(claim, claiming ? "Cancel draw claim" : "Claim draw with a move", claiming ? "cancel" : "draw");
      notice.textContent = "Choose a highlighted move to claim the draw.";
      notice.hidden = !claiming;
      chooseMoves();
    });
    controls.append(claim);
  }

  function chooseMoves() {
    const available = claiming ? claims : legal;
    const sources = new Set(available.map(move => move.from));
    const targets = new Map(choosing ? [] : available.filter(move => move.from === selected).map(move => [move.to, move]));
    for (const [square, button] of squares) {
      const target = targets.get(square);
      button.disabled = !interact || choosing || (!sources.has(square) && !targets.has(square));
      button.classList.toggle("chess-selected", !choosing && square === selected);
      button.classList.toggle("chess-target", Boolean(target));
      button.classList.toggle("chess-target-capture", Boolean(target?.captured));
      if (target) button.setAttribute("aria-description", target.captured ? "Legal capture" : "Legal destination");
      else button.removeAttribute("aria-description");
      button.setAttribute("aria-pressed", String(square === selected));
    }
  }

  function submit(move, previewed = false) {
    const command = notation(move);
    play(claiming ? claimPrefix + command : command, previewed && !claiming);
  }

  function selectSquare(square) {
    const available = claiming ? claims : legal;
    const matches = available.filter(move => move.from === selected && move.to === square);
    if (matches.length && matches[0].promotion) {
      choosing = true;
      const source = squares.get(selected);
      const destination = squares.get(square);
      const pawn = source.querySelector(".chess-piece");
      const captured = destination.querySelector(".chess-piece");
      captured?.remove();
      destination.append(pawn);
      destination.classList.add("chess-promotion-preview");
      const cancelPromotion = () => {
        choice.close();
        choosing = false;
        source.append(pawn);
        if (captured) destination.append(captured);
        destination.classList.remove("chess-promotion-preview");
        chooseMoves();
        source.focus();
      };
      choice.oncancel = event => {
        event.preventDefault();
        cancelPromotion();
      };
      const pieces = element("div", "", "chess-promotion-options");
      for (const move of [...matches].reverse()) {
        const button = element("button", "", "chess-promotion-piece");
        button.type = "button";
        button.setAttribute("aria-label", `Promote to ${pieceNames[move.promotion]}`);
        button.title = pieceNames[move.promotion];
        button.append(chessPiece(move.promotion, engine.turn()));
        button.onclick = () => {
          choice.close();
          submit(move, true);
        };
        pieces.append(button);
      }
      choice.replaceChildren(element("h2", "Promote pawn"), pieces,
        controlButton("Cancel", "cancel", cancelPromotion));
      chooseMoves();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        choice.showModal();
      } else {
        const { animation, cleanup } = animatePieces(grid, squares, files, ranks, engine, matches[0], element);
        animation.onfinish = () => {
          cleanup();
          if (choice.isConnected) choice.showModal();
        };
      }
    } else if (matches.length === 1) submit(matches[0]);
    else {
      selected = selected === square ? null : square;
      chooseMoves();
    }
  }

  const recent = typeof lastMove === "string" ? movePattern.exec(lastMove) : null;
  const reversed = seat >= 0 && seatColor(seat, starter) === "b";
  const files = reversed ? "hgfedcba" : "abcdefgh";
  const ranks = reversed ? "12345678" : "87654321";
  for (const [row, rank] of [...ranks].entries()) {
    for (const [column, file] of [...files].entries()) {
      const square = file + rank;
      const piece = engine.get(square);
      const button = element("button", "", `chess-square ${(row + column) % 2 ? "chess-dark" : "chess-light"}`);
      const label = piece ? `${square}, ${colorNames[piece.color].toLowerCase()} ${pieceNames[piece.type]}` : square;
      button.dataset.square = square;
      button.setAttribute("aria-label", label);
      if (piece) button.append(chessPiece(piece.type, piece.color));
      if (recent?.[1] === square) button.classList.add("chess-last-from");
      if (recent?.[2] === square) {
        button.classList.add("chess-last-to");
        button.setAttribute("aria-current", "true");
        button.title = "Last move";
      }
      if (inCheck && piece?.type === "k" && piece.color === engine.turn()) button.classList.add("chess-in-check");
      button.onclick = () => selectSquare(square);
      grid.append(button);
      squares.set(square, button);
    }
  }
  chooseMoves();
  animateMove(grid, squares, files, ranks, recent, transition, element);
  return [status, grid, controls, choice];
}

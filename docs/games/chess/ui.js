// Chess interface: board, promotion dialog, draw claims and move animation.
import { Chess, DEFAULT_POSITION } from "./vendor/chess.js/engine.mjs";
import { chessPiece } from "./piece.js";
import { button as controlButton, labelWithIcon } from "../../js/ui/controls.js";
import { t } from "../../js/i18n.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { animationMs, claimPrefix, claimReason, halfMoves, movePattern, nextState, notation, outcome,
  seatColor, startingColors, turn } from "./rules.js";

const pieceName = type => t(`chess.piece.${type}`);
const startingSet = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const pieceValues = { q: 9, r: 5, b: 3, n: 3, p: 1, k: 0 };

// What each side has taken, read from the position: the pieces missing from the
// opponent's starting set (a promoted pawn counts as its new piece), and the
// material lead.
function captures(engine, element) {
  const counts = { w: {}, b: {} };
  const material = { w: 0, b: 0 };
  for (const piece of engine.board().flat()) {
    if (!piece) continue;
    counts[piece.color][piece.type] = (counts[piece.color][piece.type] ?? 0) + 1;
    material[piece.color] += pieceValues[piece.type];
  }
  const panel = element("section", "", "chess-captures");
  panel.setAttribute("aria-label", t("chess.capturesTitle"));
  panel.append(element("h2", t("chess.capturesTitle"), "chess-captures-title"));
  for (const color of ["w", "b"]) {
    const opponent = color === "w" ? "b" : "w";
    const row = element("div", "", `chess-captures-row chess-captures-row-${color}`);
    const pieces = element("span", "", "chess-captures-pieces");
    for (const [type, start] of Object.entries(startingSet)) {
      for (let index = counts[opponent][type] ?? 0; index < start; index++) pieces.append(chessPiece(type, opponent));
    }
    const lead = material[color] - material[opponent];
    const name = element("span", "", "chess-captures-side");
    const king = chessPiece("k", color);
    king.setAttribute("aria-hidden", "true");
    name.append(king, element("span", colorName(color)));
    const count = pieces.children.length;
    if (!count) pieces.classList.add("chess-captures-empty");
    const summary = element("span", "", "chess-captures-summary");
    summary.append(element("span", String(count), "chess-captures-count"));
    if (lead > 0) summary.append(element("strong", `+${lead}`, "chess-captures-lead"));
    row.append(name, pieces, summary);
    row.setAttribute("aria-label", `${t("chess.captures", { color: colorName(color) })}: ${count}${lead > 0 ? `, +${lead}` : ""}`);
    // Both rows from the first move, even empty, so the board does not move when a piece is first taken.
    panel.append(row);
  }
  return panel;
}
const colorName = color => t(color === "w" ? "color.white" : "color.black");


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
  const reason = outcome(state, engine);
  // The side not to move has won (by checkmate; the other outcomes are draws).
  const winnerColor = engine.turn() === "w" ? "b" : "w";
  const winnerSeat = winnerColor === "w" ? starter : 1 - starter;
  const result = reason && (reason === "checkmate"
    ? `${winText(seat, winnerSeat, t("play.wins", { mark: colorName(winnerColor), name: players[winnerSeat] }))} ${t("chess.outcome.checkmate")}`
    : t(`chess.outcome.${reason}`));
  const watching = result === null && active !== seat;
  const color = colorName(engine.turn());
  const inCheck = engine.isCheck();
  const check = inCheck ? ` · ${t("chess.check")}` : "";
  const opening = state.fen === DEFAULT_POSITION;
  const turnText = opening
    ? (watching ? t("chess.theyStart", { name: players[active] }) : t("chess.youStart"))
    : (watching ? t("play.theirTurn", { name: players[active], mark: color }) : t("play.yourTurn", { mark: color }));
  const status = element("p", result || (turnText + check), "game-status");
  colorResult(status, seat, result !== null && engine.isCheckmate() ? 1 - active : null);
  status.classList.toggle("waiting-turn", watching);
  status.classList.toggle("your-turn", !watching && result === null);
  status.classList.toggle("game-status-event", inCheck);
  status.setAttribute("role", "status");
  if (watching) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const grid = element("div", "", "chess-board");
  grid.setAttribute("aria-label", t("chess.board"));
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
  choice.setAttribute("aria-label", t("chess.promotion"));
  const squares = new Map();
  let selected = null;
  let claiming = false;
  let choosing = false;

  if (legal.length && (immediateClaim || claims.length)) {
    const claim = controlButton(t(immediateClaim ? "chess.claimDraw" : "chess.claimWithMove"), "draw", () => {
      if (choosing) return;
      if (immediateClaim) {
        play("claim");
        return;
      }
      claiming = !claiming;
      selected = null;
      labelWithIcon(claim, t(claiming ? "chess.cancelClaim" : "chess.claimWithMove"), claiming ? "cancel" : "draw");
      notice.textContent = t("chess.chooseClaimMove");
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
      if (target) button.setAttribute("aria-description", t(target.captured ? "play.legalCapture" : "play.legalDestination"));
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
        button.setAttribute("aria-label", t("chess.promoteTo", { piece: pieceName(move.promotion) }));
        button.title = pieceName(move.promotion);
        button.append(chessPiece(move.promotion, engine.turn()));
        button.onclick = () => {
          choice.close();
          submit(move, true);
        };
        pieces.append(button);
      }
      choice.replaceChildren(element("h2", t("chess.promote")), pieces,
        controlButton(t("chess.cancel"), "cancel", cancelPromotion));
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

  const coordinate = (text, kind) => {
    const label = element("span", text, `chess-coord ${kind}`);
    label.setAttribute("aria-hidden", "true");
    return label;
  };
  const recent = typeof lastMove === "string" ? movePattern.exec(lastMove) : null;
  const reversed = seat >= 0 && seatColor(seat, starter) === "b";
  const files = reversed ? "hgfedcba" : "abcdefgh";
  const ranks = reversed ? "12345678" : "87654321";
  for (const [row, rank] of [...ranks].entries()) {
    for (const [column, file] of [...files].entries()) {
      const square = file + rank;
      const piece = engine.get(square);
      const button = element("button", "", `chess-square ${(row + column) % 2 ? "chess-dark" : "chess-light"}`);
      const label = piece ? t("chess.square", { square, color: colorName(piece.color), white: piece.color === "w", piece: pieceName(piece.type), type: piece.type }) : square;
      button.dataset.square = square;
      button.setAttribute("aria-label", label);
      if (piece) button.append(chessPiece(piece.type, piece.color));
      if (column === 0) button.append(coordinate(rank, "chess-coord-rank"));
      if (row === 7) button.append(coordinate(file, "chess-coord-file"));
      if (recent?.[1] === square) button.classList.add("chess-last-from");
      if (recent?.[2] === square) {
        button.classList.add("chess-last-to");
        button.setAttribute("aria-current", "true");
        button.title = t("play.lastMove");
      }
      if (inCheck && piece?.type === "k" && piece.color === engine.turn()) button.classList.add("chess-in-check");
      button.onclick = () => selectSquare(square);
      grid.append(button);
      squares.set(square, button);
    }
  }
  chooseMoves();
  animateMove(grid, squares, files, ranks, recent, transition, element);
  const layout = element("div", "", "chess-layout");
  layout.append(grid, captures(engine, element));
  return [status, layout, controls, choice];
}

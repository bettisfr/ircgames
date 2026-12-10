import { button as controlButton } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";

const start = "b".repeat(12) + ".".repeat(8) + "w".repeat(12);
const pieceColors = ["w", "b"];
const colorNames = ["White", "Black"];
const diagonalColumns = [-1, 1];
const hopAnimationMs = 1000;

export function squareAt(row, column) {
  if (row < 0 || row > 7 || column < 0 || column > 7 || (row + column) % 2 !== 0) return 0;
  return row * 4 + Math.floor(column / 2) + 1;
}

function position(square) {
  const row = Math.floor((square - 1) / 4);
  return [row, ((square - 1) % 4) * 2 + row % 2];
}

function colorOf(piece) {
  return pieceColors.indexOf(piece.toLowerCase());
}

function king(piece) {
  return piece === "W" || piece === "B";
}

function stepsFor(piece) {
  if (king(piece)) return [-1, 1];
  return colorOf(piece) === 0 ? [-1] : [1];
}

function crownRow(piece) {
  return colorOf(piece) === 0 ? 0 : 7;
}

// Already captured pieces stay in place until the entire jump sequence ends.
function captures(squares, piece, at, path, taken, found) {
  const [row, column] = position(at);
  let extended = false;
  for (const step of stepsFor(piece)) {
    for (const across of diagonalColumns) {
      const victim = squareAt(row + step, column + across);
      const landing = squareAt(row + 2 * step, column + 2 * across);
      if (!victim || !landing || squares[landing - 1] !== "." || taken.includes(victim)) continue;
      const opposing = squares[victim - 1];
      if (colorOf(opposing) !== 1 - colorOf(piece) || (!king(piece) && king(opposing))) continue;
      extended = true;
      const nextPath = [...path, landing];
      const nextTaken = [...taken, victim];
      if (!king(piece) && position(landing)[0] === crownRow(piece)) {
        found.push({ path: nextPath, taken: nextTaken });
      } else {
        captures(squares, piece, landing, nextPath, nextTaken, found);
      }
    }
  }
  if (!extended && taken.length) found.push({ path, taken });
}

function priority(capture, board) {
  const victims = capture.taken.map(square => Number(king(board[square - 1])));
  return [
    victims.length,
    Number(king(board[capture.path[0] - 1])),
    victims.reduce((sum, value) => sum + value, 0),
    ...victims,
  ];
}

function compare(left, right) {
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

export function checkersMoves(board, color) {
  const jumps = [];
  const steps = [];
  for (let from = 1; from <= 32; from++) {
    const piece = board[from - 1];
    if (colorOf(piece) !== color) continue;
    const squares = [...board];
    squares[from - 1] = ".";
    captures(squares, piece, from, [from], [], jumps);
    const [row, column] = position(from);
    for (const step of stepsFor(piece)) {
      for (const across of diagonalColumns) {
        const to = squareAt(row + step, column + across);
        if (to && board[to - 1] === ".") steps.push({ path: [from, to], taken: [] });
      }
    }
  }
  if (!jumps.length) return steps;
  let best = [];
  let matches = [];
  for (const jump of jumps) {
    const rank = priority(jump, board);
    const order = best.length ? compare(rank, best) : 1;
    if (order > 0) {
      best = rank;
      matches = [jump];
    } else if (order === 0) {
      matches.push(jump);
    }
  }
  return matches;
}

function seatForColor(color, starter) {
  return color === 0 ? starter : 1 - starter;
}

function result(state) {
  if (state.result !== undefined) return state.result;
  return checkersMoves(state.squares, state.color).length ? null : 1 - state.color;
}

function canRequestCount(state) {
  return state.counter === undefined && state.squares.includes("W") && state.squares.includes("B");
}

function samePath(path, target) {
  return path.length === target.length && path.every((square, index) => square === target[index]);
}

function movePiece(state, action) {
  const move = checkersMoves(state.squares, state.color).find(candidate => samePath(candidate.path, action));
  if (!move) return null;
  const [from] = move.path;
  const to = move.path.at(-1);
  const piece = state.squares[from - 1];
  const squares = [...state.squares];
  squares[from - 1] = ".";
  for (const captured of move.taken) squares[captured - 1] = ".";
  squares[to - 1] = position(to)[0] === crownRow(piece) ? piece.toUpperCase() : piece;
  const next = { squares: squares.join(""), color: 1 - state.color };
  if (state.offer === state.color) next.offer = state.offer;
  if (state.counter !== undefined && king(piece) && move.taken.length === 0) {
    next.counter = state.counter;
    next.quiet = state.quiet + Number(state.counter === state.color);
    if (next.quiet >= 40 && checkersMoves(next.squares, next.color).length) next.result = "draw";
  }
  return next;
}

function pieceNode(piece) {
  const element = document.createElement("span");
  element.className = `checkers-piece checkers-piece-${colorNames[colorOf(piece)].toLowerCase()}`;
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
  if (winner === "draw") message = "Draw";
  else if (winner !== null) message = `${players[seatForColor(winner, starter)]} wins (${colorNames[winner]})`;
  else if (active === seat) message = opening ? "You start (White)" : `Your turn (${colorNames[state.color]})`;
  else message = opening ? `${players[active]} starts (White)` : `${players[active]}’s turn (${colorNames[state.color]})`;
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

export const checkers = {
  title: "Italian checkers",
  category: "board",
  modes: { duel: { label: "1vs1", seats: 2 } },
  firstMark: "White",
  moveAnimationMs: move => Array.isArray(move) ? hopAnimationMs * (move.length - 1) : 0,
  initial: () => ({ squares: start, color: 0 }),
  finished: state => result(state) !== null,
  turn: (state, starter) => seatForColor(state.color, starter),
  markForSeat: (seat, starter) => seat === starter ? 0 : 1,
  mark: color => pieceNode(pieceColors[color]),
  validState(state) {
    return state !== null && typeof state === "object"
      && typeof state.squares === "string" && /^[bwBW.]{32}$/.test(state.squares)
      && !/[w]/.test(state.squares.slice(0, 4)) && !/[b]/.test(state.squares.slice(28))
      && (state.color === 0 || state.color === 1)
      && (state.offer === undefined || state.offer === 0 || state.offer === 1)
      && (state.result === undefined || state.result === "draw" || state.result === 0 || state.result === 1)
      && (state.counter === undefined
        ? state.quiet === undefined
        : (state.counter === 0 || state.counter === 1)
          && Number.isInteger(state.quiet) && state.quiet >= 0 && state.quiet <= 40);
  },
  validLastMove(state, move) {
    if (typeof move === "string") return ["count", "offer", "accept", "resign"].includes(move);
    return Array.isArray(move) && move.length >= 2 && move.length <= 13
      && move.every(square => Number.isInteger(square) && square >= 1 && square <= 32)
      && colorOf(state.squares[move.at(-1) - 1]) === 1 - state.color;
  },
  view: state => state,
  action(state, seat, action, starter) {
    if (seat !== seatForColor(state.color, starter) || result(state) !== null) return null;
    if (action === "resign") return { ...state, result: 1 - state.color };
    if (action === "count" && canRequestCount(state)) return { ...state, counter: state.color, quiet: 0 };
    if (action === "offer" && state.offer === undefined) return { ...state, offer: state.color };
    if (action === "accept" && state.offer === 1 - state.color) return { ...state, result: "draw" };
    return Array.isArray(action) && action.length >= 2 && action.length <= 13 ? movePiece(state, action) : null;
  },
  render(state, { seat, starter, canPlay, players, lastMove, transition }, play, element) {
    const status = statusNode(state, seat, starter, players, element);
    const captures = element("ul", "", "checkers-captures");
    captures.setAttribute("aria-label", "Captured pieces");
    colorNames.forEach((name, color) => {
      const opponent = pieceColors[1 - color];
      const initialCount = start.split(opponent).length - 1;
      const visibleBoard = transition?.board ?? state;
      const remaining = visibleBoard.squares.toLowerCase().split(opponent).length - 1;
      const item = element("li");
      item.append(pieceNode(pieceColors[color]), element("span", `${name} captured`),
        element("strong", String(initialCount - remaining)));
      captures.append(item);
    });
    const board = element("div", "", "checkers-board");
    board.setAttribute("aria-label", "Italian checkers board");
    const enabled = canPlay && this.turn(state, starter) === seat && !this.finished(state);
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
        const name = piece === "." ? "" : `, ${colorNames[colorOf(piece)]} ${king(piece) ? "king" : "man"}`;
        button.setAttribute("aria-label", `Square ${square}${name}`);
        if (isOption) button.setAttribute("aria-description", options.get(square) ? "Legal capture" : "Legal destination");
        else button.removeAttribute("aria-description");
      }
      if (!enabled) rules.textContent = "";
      else if (selectingCapture) rules.textContent = "Continue the capture.";
      else if (path.length) rules.textContent = "Choose a destination.";
      else rules.textContent = moves.some(move => Math.abs(position(move[1])[0] - position(move[0])[0]) > 1)
        ? "Capture required."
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
        button.title = "Last move";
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
    if (state.counter !== undefined) controls.append(element("p", `Move count: ${state.quiet}/40`, "muted"));
    if (enabled) {
      if (canRequestCount(state)) controls.append(actionButton("Request move count", "wait", "count", play));
      if (state.offer === undefined) controls.append(actionButton("Offer draw", "draw", "offer", play));
      else if (state.offer !== state.color) controls.append(actionButton("Accept draw", "save", "accept", play));
    }
    return [status, captures, board, rules, controls];
  },
};

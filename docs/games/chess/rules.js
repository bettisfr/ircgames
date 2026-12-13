// Chess rules: pure functions over { fen, positions, claimedDraw? }, no DOM.
import { Chess } from "./vendor/chess.js/engine.mjs";

export const movePattern = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;
export const startingColors = ["w", "b"];
export const claimPrefix = "claim:";
const positionKey = fen => fen.split(" ").slice(0, 4).join(" ");
export const halfMoves = fen => Number(fen.split(" ")[4]);

export function initialChessState(fen) {
  const position = new Chess(fen).fen();
  return { fen: position, positions: { [positionKey(position)]: 1 } };
}

export function validState(state) {
  if (!state || typeof state.fen !== "string" || state.fen.length > 110
      || !state.positions || typeof state.positions !== "object" || Array.isArray(state.positions)) return false;
  try {
    const engine = new Chess(state.fen);
    if (engine.fen() !== state.fen || !Object.hasOwn(state.positions, positionKey(state.fen))) return false;
    const entries = Object.entries(state.positions);
    let total = 0;
    for (const [key, count] of entries) {
      if (key.length > 100 || !/^[prnbqkPRNBQK1-8/]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36])$/.test(key)
          || !Number.isInteger(count) || count < 1 || count > 5) return false;
      total += count;
      if (total > halfMoves(state.fen) + 1 || total > 151) return false;
    }
    return state.claimedDraw === undefined || state.claimedDraw === "Threefold repetition"
      || state.claimedDraw === "Fifty-move rule";
  } catch {
    return false;
  }
}

export function seatColor(seat, starter) {
  return startingColors[markForSeat(seat, starter)];
}

export function markForSeat(seat, starter) {
  return seat === starter ? 0 : 1;
}

export function turn(state, starter) {
  return state.fen.split(" ")[1] === "w" ? starter : 1 - starter;
}

// The reason the game is over, or null: checkmate (the side not to move wins),
// stalemate, insufficient, threefold, fifty, fivefold or seventyFive.
export function outcome(state, engine) {
  if (engine.isCheckmate()) return "checkmate";
  if (engine.isStalemate()) return "stalemate";
  if (engine.isInsufficientMaterial()) return "insufficient";
  if (state.claimedDraw) return state.claimedDraw === "Threefold repetition" ? "threefold" : "fifty";
  if (state.positions[positionKey(state.fen)] >= 5) return "fivefold";
  if (halfMoves(state.fen) >= 150) return "seventyFive";
  return null;
}

export function claimReason(state) {
  if (state.positions[positionKey(state.fen)] >= 3) return "Threefold repetition";
  if (halfMoves(state.fen) >= 100) return "Fifty-move rule";
  return null;
}

export function nextState(state, move) {
  const fen = move.after;
  const key = positionKey(fen);
  // A capture, pawn move, or lost castling right makes older positions unreachable.
  const reversible = halfMoves(fen) > 0 && fen.split(" ")[2] === state.fen.split(" ")[2];
  const positions = reversible ? { ...state.positions } : {};
  positions[key] = (positions[key] ?? 0) + 1;
  return { fen, positions };
}

export function notation({ from, to, promotion }) {
  return from + to + (promotion ?? "");
}

export function action(state, seat, input, starter) {
  if (seat !== turn(state, starter) || typeof input !== "string") return null;
  const engine = new Chess(state.fen);
  if (outcome(state, engine)) return null;
  if (input === "claim") {
    const reason = claimReason(state);
    return reason ? { ...state, claimedDraw: reason } : null;
  }

  const claim = input.startsWith(claimPrefix);
  const match = movePattern.exec(claim ? input.slice(claimPrefix.length) : input);
  if (!match) return null;
  const [, from, to, promotion] = match;
  try {
    const move = engine.move({ from, to, promotion });
    if (promotion !== move.promotion) return null;
    const next = nextState(state, move);
    if (!claim) return next;
    const reason = claimReason(next);
    return reason ? { ...state, claimedDraw: reason } : null;
  } catch {
    return null;
  }
}

export const initial = initialChessState;

export function finished(state) {
  return outcome(state, new Chess(state.fen)) !== null;
}

export const animationMs = 1000;
export const moveAnimationMs = move => typeof move === "string" && movePattern.test(move) ? animationMs : 0;

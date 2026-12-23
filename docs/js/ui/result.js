import { t } from "../i18n.js";

export function colorResult(status, seat, winner) {
  if (seat >= 0 && winner !== null) {
    status.classList.add(seat === winner ? "game-won" : "game-lost");
  }
}

// How the game ended, said to who reads it: "You win" or "You lose" to a player,
// the winner's name to who watches. seat and winner are players, or sides.
export const winText = (seat, winner, watching) => seat < 0 ? watching : t(seat === winner ? "play.youWin" : "play.youLose");

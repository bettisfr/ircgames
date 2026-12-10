export function colorResult(status, seat, winner) {
  if (seat >= 0 && winner !== null) {
    status.classList.add(seat === winner ? "game-won" : "game-lost");
  }
}

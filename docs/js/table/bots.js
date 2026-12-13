// Bots: a seat the host's browser plays. A bot sees only what a player in its seat
// would see (its own hand, never the others'), and picks one of the moves its game
// proposes that the rules accept now. How it picks is its policy, so a smarter one
// (a search, or a model trained by reinforcement learning) can take the random
// one's place without touching the table.
//
//   policy({ game, view, seat, starter, moves }) → one of moves

// The baseline: any legal move, at random.
export const randomPolicy = pick => ({ moves }) => moves[pick(moves.length)];

// What a bot in this seat decides: the move to make, or undefined when there is none.
// accepts(move) says whether the rules take it on the real board.
export function botDecision({ game, board, seat, starter, accepts, policy }) {
  const view = game.view(board, seat);
  const moves = (game.botMoves?.(view, seat, starter) ?? []).filter(accepts);
  // No move the rules accept (at Go, every free point a suicide or a repeat): the
  // game's fallback, such as a pass.
  if (!moves.length) return game.botFallback;
  return policy({ game, view, seat, starter, moves });
}

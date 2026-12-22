// Bots: a seat the host's browser plays. A bot sees only what a player in its seat
// would see (its own hand, never the others'), and picks one of the moves its game
// proposes that the rules accept now. How it picks is its policy, so a smarter one
// (a search, or a model trained by reinforcement learning) can take the random
// one's place without touching the table.
//
//   policy({ game, view, seat, starter, moves, pick, memory }) → one of moves, or a promise of one
//
// memory is what the seat has seen played and may remember (game.botMemory), such as
// the cards already gone in a card game; the view alone shows only the table now.
//
// A policy may think elsewhere (an engine in a worker) and answer later; a move it
// gives that is not one of moves (or, with game.botFreeMoves, that the rules refuse), or a failure, falls back to a random move.
//
// pick(n) is a random index below n, for a policy to break ties. A game offers its
// own stronger policies as game.botLevels; "random" is always there.

// The baseline: any legal move, at random.
export const randomPolicy = pick => ({ moves }) => moves[pick(moves.length)];

// What a bot in this seat decides: the move to make, or undefined when there is none.
// accepts(move) says whether the rules take it on the real board.
// A game may give its own random bot (game.botLevels.random), such as one that knows
// when to pass; it stays the first, plain "random" level.
export const botLevels = game => ["random", ...Object.keys(game.botLevels ?? {}).filter(id => id !== "random")];
export const validBotLevel = (game, level) => level !== "random" && Object.hasOwn(game.botLevels ?? {}, level);

// level is the bot's level ("random" when none), for a game whose bots speak as they
// play (game.botSpeech): it adds that to the move chosen.
export function botDecision({ game, board, seat, starter, accepts, policy, pick, level = "random" }) {
  const view = game.view(board, seat);
  const speak = move => {
    if (move === undefined || !game.botSpeech) return move;
    try {
      return game.botSpeech(view, move, { level, pick });
    } catch {
      return move;
    }
  };
  const moves = (game.botMoves?.(view, seat, starter) ?? []).filter(accepts);
  // No move the rules accept (at Go, every free point a suicide or a repeat): the
  // game's fallback, such as a pass.
  if (!moves.length) return game.botFallback;
  const fallback = () => speak(moves[pick(moves.length)]);
  const key = JSON.stringify;
  // game.botFreeMoves: its proposals are not all the moves there are (the melds of a
  // hand), and a policy may give any the rules accept.
  const free = move => Boolean(game.botFreeMoves) && move !== undefined && accepts(move);
  const checked = move => moves.some(candidate => key(candidate) === key(move)) || free(move) ? speak(move) : fallback();
  let chosen;
  try {
    const memory = game.botMemory?.(board, seat);
    chosen = policy({ game, view, seat, starter, moves, pick, memory });
  } catch {
    return fallback();
  }
  return typeof chosen?.then === "function" ? chosen.then(checked, fallback) : checked(chosen);
}

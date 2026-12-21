// Who scores: in the Italian games played so far, two sides (seat % 2: two players, or
// two pairs); a game where four play each for themselves (traversone) scores per
// player, one score for each seat. The engine (rules.js) and the views (views.js) take
// the number of sides from the length of the scores, so the existing games, with two,
// are unchanged.

// Games scored per player.
export const perPlayerKinds = new Set(["traversone"]);

// How many scores a deal of this game keeps: one per seat, or one per side.
export const scoreSides = (kind, seats) => perPlayerKinds.has(kind) ? seats : 2;
// The side a seat scores for, with this many sides.
export const sideOf = (seat, sides = 2) => seat % sides;
export const emptyScores = (kind, seats) => Array(scoreSides(kind, seats)).fill(0);

// The side with the most points, or null if two or more share them.
export function leader(scores) {
  const top = Math.max(...scores);
  return scores.filter(score => score === top).length === 1 ? scores.indexOf(top) : null;
}

// Sides ranked by points, the most first (ties keep the seat order).
export const standings = scores => [...scores.keys()].sort((a, b) => scores[b] - scores[a] || a - b);

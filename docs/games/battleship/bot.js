// Follow a hit by trying adjacent cells. Otherwise hunt on a checkerboard,
// which intersects every ship of length two or more.
export function mediumPolicy({ view, moves, pick }) {
  if (view.phase !== "fire") return moves[0];
  const candidates = moves.filter(i => {
    const x = i % 10, y = Math.floor(i / 10);
    return (x > 0 && view.enemy[i - 1] === "x") || (x < 9 && view.enemy[i + 1] === "x") ||
      (y > 0 && view.enemy[i - 10] === "x") || (y < 9 && view.enemy[i + 10] === "x");
  });
  const hunt = moves.filter(i => (i % 10 + Math.floor(i / 10)) % 2 === 0);
  const pool = candidates.length ? candidates : hunt.length ? hunt : moves;
  return pool[pick(pool.length)];
}

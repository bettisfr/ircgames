// Traversone: Tressette's cards and tricks, played to take as little as possible.
//
// The rules played here (the common Italian variant):
// - 40 Piacentine cards, four players, each for themselves; ten cards each, no stock.
// - The player after the dealer leads the first trick; the opener moves one seat each
//   deal. Tressette's order (three, two, ace, king, horse, jack, seven … four), no
//   trump, no declarations (accusi) and no calls; a player must follow the suit led
//   when able. The highest card of the suit led takes the trick and leads the next.
// - Points as in Tressette: an ace is a point, a three, two, king, horse or jack a
//   third of one, the last trick a point. Each player's thirds are rounded down on
//   their own, so a deal hands out 11 points at most (10⅔ in the cards and the last
//   trick), often fewer.
// - Cappotto: a player who takes every card that counts (all 32 thirds) and the last
//   trick scores 0 for the deal, and every other player 11.
// - The match ends after the deal in which someone reaches the target (21, 31 or 41;
//   or a single deal); the lowest score wins. A tie for the lowest goes on with
//   another deal (a single deal may end in a tie).
//
// The engine (rules.js) plays the tricks; this file holds what is Traversone's own.

export const traversoneTargets = [0, 21, 31, 41];
// The thirds in the deck: four aces of three, twenty threes, twos and figures of one.
export const deckThirds = 32;
// What a deal is worth to the one who takes it all, and to each other player then.
export const fullDeal = 11;

// A deal's points per player, [[points], …], from the tally ([cards, thirds, last
// trick] per player): on a cappotto, 0 for its taker and fullDeal for the others.
export function cappottoBreakdown(breakdown, tally) {
  const taker = tally.findIndex(([, thirds, last]) => thirds === deckThirds && last === 1);
  if (taker < 0) return breakdown;
  return breakdown.map((_, seat) => [seat === taker ? 0 : fullDeal]);
}

// Whose deal was a cappotto, from the tally, or -1.
export const cappottoTaker = tally => (tally ?? []).findIndex(([, thirds, last]) => thirds === deckThirds && last === 1);

// The player with the fewest points, or null if two or more share them.
export function lowest(scores) {
  const bottom = Math.min(...scores);
  return scores.filter(score => score === bottom).length === 1 ? scores.indexOf(bottom) : null;
}

// Whether the match is over after a deal: someone reached the target and one player
// alone has the fewest points; a single deal (target 0) always ends it.
export function matchOver(scores, target) {
  if (target === 0) return true;
  return Math.max(...scores) >= target && lowest(scores) !== null;
}

// The rows of a deal's table, per player: the cards (thirds, and the whole points
// they make), the last trick, the cappotto when there was one (what it took away or
// added), and the total. Each cell is [count shown beside it, points].
export function dealRows(breakdown, tally) {
  const thirds = value => `${Math.floor(value / 3) || ""}${["", "⅓", "⅔"][value % 3]}` || "0";
  if (!tally) return [{ item: "points", cells: breakdown.map(([points]) => ["", points]) }];
  const earned = tally.map(([, value, last]) => Math.floor(value / 3) + last);
  const rows = [
    { item: "cards", cells: tally.map(([, value]) => [thirds(value), Math.floor(value / 3)]) },
    { item: "lastTrick", cells: tally.map(([, , last]) => ["", last]) },
  ];
  if (cappottoTaker(tally) >= 0) {
    rows.push({ item: "cappotto", cells: breakdown.map(([points], seat) => {
      const change = points - earned[seat];
      return ["", change > 0 ? `+${change}` : String(change)];
    }) });
  }
  return rows;
}

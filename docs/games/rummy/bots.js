import { decodeCards, encodeCards, rankOf, suitOf } from "../../js/cards/french-deck.js";
import { analyzeMeld, attachToMeld, cardValue, meldPoints, substituteWild } from "../french/melds.js";
import { isBurraco, kindRules } from "./rules.js";
import { withSlips } from "../bot-kit.js";
import { burracoMove } from "./burraco-plan.js";
import { nextMove, wantsDiscard, weights } from "./plan.js";
import { asView } from "./views.js";

// Enumerate three-card seeds, then grow valid groups with the remaining hand.
function combinations(hand, rules) {
  const groups = new Map();
  const add = cards => {
    const meld = analyzeMeld(cards, rules.meld);
    if (!meld) return;
    const key = [...cards].sort((a, b) => a - b).join(",");
    groups.set(key, meld);
  };
  // Very large Burraco hands can result from collecting the entire discard pile.
  // Prefer cards with several potential neighbours when limiting the seed search.
  const support = card => hand.filter(other => other !== card && (rankOf(other) === rankOf(card)
    || (suitOf(other) === suitOf(card) && Math.abs(rankOf(other) - rankOf(card)) <= 2))).length;
  const seeds = hand.length <= 24 ? hand : [...hand].sort((a, b) => support(b) - support(a)).slice(0, 24);
  for (let a = 0; a < seeds.length - 2; a++) {
    for (let b = a + 1; b < seeds.length - 1; b++) {
      for (let c = b + 1; c < seeds.length; c++) add([seeds[a], seeds[b], seeds[c]]);
    }
  }
  for (const seed of [...groups.values()]) {
    let meld = seed;
    for (const card of hand) {
      if (meld.cards.includes(card)) continue;
      const grown = attachToMeld(meld, [card], rules.meld);
      if (grown) meld = grown;
    }
    add(meld.cards);
  }
  return [...groups.values()].sort((a, b) => b.cards.length - a.cards.length || meldPoints(b, rules.scheme) - meldPoints(a, rules.scheme)).slice(0, 32);
}

export function botMoves(kind, board, seat) {
  const view = asView(kind, board, seat);
  if (view.turn !== seat) return [];
  const rules = kindRules[kind].turn;
  if (view.phase === "draw") {
    const pile = view.discard.at(-1);
    if (pile === undefined || kind === "scala-40") return ["stock"];
    return ["stock", "pile"];
  }
  const groups = combinations(view.hand, rules);
  const moves = [];
  for (const group of groups) {
    if (view.opened[seat] || meldPoints(group, rules.scheme) >= rules.openingPoints) moves.push(["m", encodeCards(group.cards)]);
  }
  if (!view.opened[seat] && rules.openingPoints) {
    for (const first of groups) {
      const used = new Set(first.cards);
      const chosen = [first];
      let points = meldPoints(first, rules.scheme);
      for (const group of groups) {
        if (group.cards.some(card => used.has(card))) continue;
        chosen.push(group);
        group.cards.forEach(card => used.add(card));
        points += meldPoints(group, rules.scheme);
        if (points >= rules.openingPoints) break;
      }
      if (points >= rules.openingPoints && chosen.length > 1) moves.push(["m", ...chosen.map(group => encodeCards(group.cards))]);
    }
  }
  if (view.opened[seat] || rules.attachBeforeOpening) {
    view.melds.forEach((meld, index) => {
      if (isBurraco(kind) && meld.owner !== seat % 2) return;
      for (const card of view.hand) {
        // (Burraco: also in the place of a run's wild card, which moves to an end.)
        if (attachToMeld(meld, [card], rules.meld) || (isBurraco(kind) && meld.type === "run" && substituteWild(meld, card, rules.meld))) {
          moves.push(["a", index, encodeCards([card])]);
        }
        if (rules.substitute && substituteWild(meld, card, rules.meld)) moves.push(["w", index, encodeCards([card])]);
      }
    });
  }
  if (view.taken !== null && kind === "scala-40") moves.push("back");
  for (const card of view.hand) moves.push(["d", encodeCards([card])]);
  return moves;
}

export function mediumPolicy({ moves, view, pick }) {
  const chosen = moves.filter(move => Array.isArray(move) && ["m", "a"].includes(move[0]));
  if (chosen.length) return chosen.reduce((best, move) => move.slice(move[0] === "m" ? 1 : 2).join("").length > best.slice(best[0] === "m" ? 1 : 2).join("").length ? move : best);
  const discards = moves.filter(move => Array.isArray(move) && move[0] === "d");
  if (discards.length) return discards.reduce((best, move) => cardValue(decodeCards(move[1])[0]) > cardValue(decodeCards(best[1])[0]) ? move : best);
  return moves[pick(moves.length)];
}

export const easyPolicy = withSlips(mediumPolicy, 3);

// Strong (Scala 40 and Ramino): it plans the whole turn (plan.js), with the discards everyone saw.
// Its melds may be others than those botMoves lists (game.botFreeMoves).
export const strongPolicy = (kind, tuned = weights[kind]) => ({ view: seen, seat, moves, memory }) => {
  const view = asView(kind, seen, seat);
  const rules = kindRules[kind].turn;
  const table = { hand: view.hand, melds: view.melds, opened: view.opened[seat], taken: view.taken,
    seen: memory?.discards ?? view.discard, others: view.opened.some((open, other) => open && other !== seat) };
  if (view.phase === "draw") {
    const card = view.discard.at(-1);
    // (A discard put back is not taken again.)
    return card !== undefined && view.last?.[1] !== "b" && wantsDiscard({ ...table, card }, rules, tuned) ? "pile" : "stock";
  }
  return nextMove(table, rules, tuned) ?? (moves.includes("back") ? "back" : moves[0]);
};

// Strong at Burraco: it weighs everything in points (burraco-plan.js).
export const strongBurraco = tuned => ({ view: seen, seat, moves }) => {
  const view = asView("burraco", seen, seat);
  return burracoMove({ hand: view.hand, melds: view.melds, side: seat % 2, pozzetto: view.pozzetti.taken[seat % 2],
    taken: view.taken, pile: view.discard, phase: view.phase }, kindRules.burraco.turn, tuned) ?? moves[0];
};

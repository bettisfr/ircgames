import { svgElement as svg, svgText as text } from "../ui/svg.js";
import { isJoker, isRed, rankOf, suitIds, suitOf } from "./french-deck.js";

export const frenchSuits = [
  { id: "hearts", name: "Cuori", red: true },
  { id: "diamonds", name: "Quadri", red: true },
  { id: "clubs", name: "Fiori", red: false },
  { id: "spades", name: "Picche", red: false },
];

const suitPaths = {
  hearts: "M16 29C12 24 1 17 1 9 1-1 13-3 16 6 19-3 31-1 31 9 31 17 20 24 16 29Z",
  diamonds: "M16 0 30 16 16 32 2 16Z",
  clubs: "M13 21C4 28-4 16 4 11 7 9 10 10 11 11 5-2 27-2 21 11 22 10 25 9 28 11 36 16 28 28 19 21L22 31H10Z",
  spades: "M16 1C12 7 1 13 1 21 1 29 12 30 14 23L11 31H21L18 23C20 30 31 29 31 21 31 13 20 7 16 1Z",
};
const rankLabels = { 1: "Asso", 11: "Fante", 12: "Regina", 13: "Re" };
const rankIndex = rank => ({ 1: "A", 11: "J", 12: "Q", 13: "K" })[rank] ?? String(rank);
const pair = ys => ys.flatMap(y => [[25, y], [51, y]]);
const pipLayouts = {
  2: [[38, 27], [38, 79]],
  3: [[38, 27], [38, 53], [38, 79]],
  4: pair([27, 79]),
  5: [...pair([27, 79]), [38, 53]],
  6: pair([24, 53, 82]),
  7: [...pair([24, 53, 82]), [38, 38]],
  8: [...pair([24, 53, 82]), [38, 38], [38, 68]],
  9: [...pair([22, 43, 63, 84]), [38, 53]],
  10: [...pair([22, 43, 63, 84]), [38, 32], [38, 74]],
};

function pip(parent, suit, x, y, size, flipped = false) {
  const group = svg("g", { transform: `translate(${x} ${y})${flipped ? " rotate(180)" : ""} scale(${size / 32}) translate(-16 -16)` }, parent);
  svg("path", { d: suitPaths[suit], fill: "currentColor" }, group);
}

function cardRoot(label, className = "") {
  return svg("svg", { viewBox: "0 0 76 106", class: `french-card ${className}`.trim(), role: "img", "aria-label": label });
}

function corner(parent, suit, rank, reversed = false) {
  const group = svg("g", reversed ? { transform: "rotate(180 38 53)" } : {}, parent);
  text(rankIndex(rank), { x: 8, y: 15, class: "french-index", "text-anchor": "middle" }, group);
  pip(group, suit, 8, 23, 9);
}

// Original double-ended court figures, with a different hat and emblem per rank.
function court(parent, suit, rank) {
  svg("rect", { x: 21, y: 23, width: 34, height: 60, rx: 2, class: "french-court-frame" }, parent);
  for (const reverse of [false, true]) {
    const half = svg("g", reverse ? { transform: "rotate(180 38 53)" } : {}, parent);
    svg("path", { d: "M23 53 25 43 33 39H43L51 43 53 53Z", class: "french-court-coat" }, half);
    svg("path", { d: "M29 41 38 48 47 41 45 53H31Z", class: "french-court-gold" }, half);
    svg("path", { d: "M35 37H41V42L38 45 35 42Z", class: "french-court-skin" }, half);
    svg("path", { d: "M32 29Q38 25 44 29V34L41 39H35L32 34Z", class: "french-court-skin" }, half);
    if (rank === 13) {
      svg("path", { d: "M31 30 29 23 34 25 38 20 42 25 47 23 45 30Z", class: "french-court-gold" }, half);
      svg("path", { d: "M34 35 38 37 42 35 41 40H35Z", class: "french-court-hair" }, half);
    } else if (rank === 12) {
      svg("path", { d: "M31 28Q38 21 45 28L46 39 42 37V29H34V37L30 39Z", class: "french-court-hair" }, half);
      svg("path", { d: "M31 28 32 22 36 25 38 21 40 25 44 22 45 28Z", class: "french-court-gold" }, half);
    } else {
      svg("path", { d: "M30 29Q30 22 38 23L45 27 47 30Z", class: "french-court-coat" }, half);
      svg("path", { d: "M39 24Q42 18 47 20L42 26Z", class: "french-court-gold" }, half);
    }
    svg("path", { d: "M35 32h1m4 0h1m-4 4h3M27 47l3 6m19-6-3 6", class: "french-court-detail" }, half);
    pip(half, suit, 38, 50, 5);
    svg("path", { d: rank === 12 ? "M49 50V35m-3 3h6m-3-6v8" : "M49 50V33m-2 3 2-4 2 4", class: "french-court-sceptre" }, half);
  }
  svg("path", { d: "M23 53h30", class: "french-court-detail" }, parent);
}

export function createFrenchCard(suitId, rank) {
  const suit = frenchSuits.find(item => item.id === suitId);
  if (!suit || !Number.isInteger(rank) || rank < 1 || rank > 13) throw new RangeError("Unknown French card");
  const card = cardRoot(`${rankLabels[rank] ?? rank} di ${suit.name.toLowerCase()}`, suit.red ? "french-red" : "french-black");
  card.dataset.suit = suit.id;
  card.dataset.rank = rank;
  corner(card, suit.id, rank);
  corner(card, suit.id, rank, true);
  if (rank === 1) pip(card, suit.id, 38, 53, 37);
  else if (rank > 10) {
    const figure = svg("g", { transform: "translate(38 53) scale(1.45) translate(-38 -53)" }, card);
    court(figure, suit.id, rank);
  }
  else for (const [x, y] of pipLayouts[rank]) pip(card, suit.id, x, y, 14, y > 53);
  return card;
}

export function createFrenchJoker(red = false) {
  const card = cardRoot(`Jolly ${red ? "rosso" : "nero"}`, red ? "french-red" : "french-black");
  card.dataset.rank = "joker";
  card.dataset.suit = red ? "red" : "black";
  for (const [x, y] of [[8, 9], [68, 9], [8, 97], [68, 97]]) {
    const symbol = svg("g", { class: "french-joker-symbol" }, card);
    svg("circle", { cx: x, cy: y, r: 4 }, symbol);
    const points = Array.from({ length: 10 }, (_, index) => {
      const angle = -Math.PI / 2 + index * Math.PI / 5;
      const radius = index % 2 ? 1.35 : 3.2;
      return `${x + Math.cos(angle) * radius},${y + Math.sin(angle) * radius}`;
    });
    svg("polygon", { points: points.join(" ") }, symbol);
  }
  svg("path", { d: "M20 50Q18 30 12 34L22 45Q23 19 34 27L34 44Q46 20 56 33L48 47Q62 34 65 43L53 55Z", class: "french-jester-hat" }, card);
  for (const [cx, cy] of [[12, 34], [34, 27], [56, 33], [65, 43]]) svg("circle", { cx, cy, r: 2.7, class: "french-court-gold" }, card);
  svg("path", { d: "M25 51Q38 43 51 51L48 67 38 74 28 67Z", class: "french-court-skin" }, card);
  svg("path", { d: "M30 56q3-3 6 0m5 0q3-3 6 0M33 64q5 5 10 0", class: "french-court-detail" }, card);
  svg("path", { d: "M21 74 29 69 38 77 47 69 55 74 49 83 38 79 27 83Z", class: "french-jester-hat" }, card);
  text("JOLLY", { x: 38, y: 93, "text-anchor": "middle", class: "french-joker-name" }, card);
  return card;
}

export function createFrenchBack(red = false) {
  const card = cardRoot(`Dorso ${red ? "rosso" : "blu"}`, `french-card-back${red ? " french-back-red" : ""}`);
  svg("rect", { x: 5, y: 5, width: 66, height: 96, rx: 4, class: "french-back-field" }, card);
  const weave = svg("g", { class: "french-back-weave" }, card);
  for (let x = 14; x <= 62; x += 8) for (let y = 13; y <= 93; y += 8) {
    svg("path", { d: `M${x} ${y - 2}l2 2-2 2-2-2Z` }, weave);
  }
  svg("rect", { x: 10, y: 10, width: 56, height: 86, rx: 2, class: "french-back-frame" }, card);
  svg("path", { d: "M38 31 53 53 38 75 23 53Z", class: "french-back-medallion" }, card);
  svg("path", { d: "M38 40 47 53 38 66 29 53Z", class: "french-back-frame" }, card);
  return card;
}

// The card with this id (french-deck.js), its id in data-card.
export function createFrenchCardById(id) {
  const card = isJoker(id) ? createFrenchJoker(isRed(id)) : createFrenchCard(suitIds[suitOf(id)], rankOf(id));
  card.dataset.card = id;
  return card;
}

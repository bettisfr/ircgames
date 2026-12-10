const ns = "http://www.w3.org/2000/svg";
export const suits = [
  { id: "coins", name: "Denari" },
  { id: "cups", name: "Coppe" },
  { id: "clubs", name: "Bastoni" },
  { id: "swords", name: "Spade" },
];

const symbols = {
  coins: [
    ["disc", "M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26Z"],
    ["ink", "M16 7a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"],
    ["disc", "m16 10 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"],
  ],
  cups: [
    ["accent", "M4 5h24v4H4z"],
    ["ink", "M6 9h20v3c0 6-4 9-8 10v4h5v3H9v-3h5v-4c-4-1-8-4-8-10Z"],
    ["disc", "M8 11h16v3H8zM10 26h12v2H10z"],
  ],
  clubs: [
    ["ink", "M24 3c4-2 7 2 5 5l-8 9-2 5-9 7-5-4 5-10 4-2Z"],
    ["accent", "M23 4c3-2 6 1 5 3l-5 5-4-4z"],
    ["disc", "m11 18 2-3 3 2-3 4z"],
  ],
  swords: [
    ["ink", "m16 1 3.5 5-1.6 15h-3.8L12.5 6Z"],
    ["disc", "M8 20h16l-2 3h-4v5l-2 3-2-3v-5h-4z"],
    ["accent", "M12 20h8v1.5h-8z"],
  ],
};
const pipRows = [
  [1], [1, 1], [1, 1, 1], [2, 2], [2, 1, 2], [2, 2, 2], [1, 2, 2, 2],
];
const pipSizes = [56, 32, 27, 26, 24, 24, 18];
const rowGaps = [0, 42, 34, 36, 32, 32, 28];
const courts = {
  8: { rank: "F", name: "Fante", body: "M17 37c0-8 4-12 10-13l9 6 9-6c8 2 12 7 13 13l-9 28H22Z", hat: "M23 13h20l5 8H23l-5-4Z" },
  9: { rank: "C", name: "Cavallo", body: "M16 35c4-10 10-13 18-11l7 6 9-4 8 11-2 28H20Z", hat: "M23 19l4-9 12-1 8 5-2 7Z" },
  10: { rank: "R", name: "Re", body: "M12 39c2-9 9-13 19-15l6 7 8-7c9 2 16 7 17 15l-7 26H18Z", hat: "M20 18 18 7l9 5 8-7 8 7 9-5-2 11Z" },
};

function svgNode(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (parent) parent.append(node);
  return node;
}

function motif(suit, parent, x, y, size) {
  const item = svgNode("g", { transform: `translate(${x} ${y}) scale(${size / 32})` }, parent);
  for (const [paint, d] of symbols[suit]) svgNode("path", { class: paint, d }, item);
}

export function suitIcon(suit) {
  const svg = svgNode("svg", { class: "card-suit", viewBox: "0 0 32 32", "aria-hidden": "true" });
  motif(suit, svg, 0, 0, 32);
  return svg;
}

function courtArt(suit, rank, art) {
  const { body, hat } = courts[rank];
  const front = svgNode("g", {}, art);
  svgNode("path", { class: "ink", d: body }, front);
  svgNode("path", { class: "accent", d: "m22 34 8-6 28 29-8 8Z" }, front);
  svgNode("path", { class: "disc", d: "M29 19h14v9l-7 6-7-6z" }, front);
  svgNode("path", { class: "ink", d: hat }, front);
  if (rank === 9) svgNode("path", { class: "disc", d: "m45 47 12-4 5-7 3 8 7 7-3 7-9-3-7 5-12-2Z" }, front);
  motif(suit, front, 6, 43, 13);
  motif(suit, front, 57, 14, 14);
  const mirrored = front.cloneNode(true);
  mirrored.setAttribute("transform", "rotate(180 38 63)");
  art.prepend(mirrored);
}

function aceCoins(art) {
  const eagle = svgNode("g", { transform: "translate(38 63) scale(1.13) translate(-38 -63)" }, art);
  svgNode("path", { class: "ink", d: "m38 32 8 9 17-11-3 16-8 12 11 8-14 3-11 20-11-20-14-3 11-8-8-12-3-16 17 11z" }, eagle);
  svgNode("path", { class: "accent", d: "m32 26 4 3 2-5 2 5 4-3-2 8h-8z" }, eagle);
  motif("coins", eagle, 25, 50, 26);
}

export function cardFace(suit, rank) {
  const court = courts[rank];
  const label = court?.name ?? (rank === 1 ? "Asso" : String(rank));
  const short = court?.rank ?? (rank === 1 ? "A" : String(rank));
  const figure = document.createElement("figure");
  figure.className = "deck-card";
  figure.dataset.suit = suit.id;
  const card = document.createElement("div");
  card.className = "card-face";
  const art = svgNode("svg", { viewBox: "0 0 76 126", "aria-hidden": "true" }, card);
  for (const [x, y, rotate] of [[12, 19, ""], [64, 107, "rotate(180 64 107)"]]) {
    const corner = svgNode("text", { x, y, transform: rotate, class: "card-rank", "text-anchor": "middle" }, art);
    corner.textContent = short;
  }
  if (court) courtArt(suit.id, rank, art);
  else if (rank === 1 && suit.id === "coins") aceCoins(art);
  else {
    const rows = pipRows[rank - 1];
    const size = pipSizes[rank - 1];
    const columnGap = rank >= 4 && rank <= 6 ? 26 : 20;
    rows.forEach((count, row) => {
      const y = 63 + (row - (rows.length - 1) / 2) * rowGaps[rank - 1];
      for (let column = 0; column < count; column++) {
        const x = 38 + (column - (count - 1) / 2) * columnGap;
        motif(suit.id, art, x - size / 2, y - size / 2, size);
      }
    });
  }
  const caption = document.createElement("figcaption");
  caption.textContent = `${label} di ${suit.name.toLowerCase()}`;
  figure.append(card, caption);
  return figure;
}

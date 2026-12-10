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
const pipSizes = [64, 44, 34, 32, 28, 28, 25];
const rowGaps = [0, 48, 38, 43, 28, 28, 24];
const courts = {
  8: { rank: "F", name: "Fante", illustration: [
    ["ink", "M28 34c-9 1-13 5-17 13l9 5-3 11h34l-2-9 8-3-7-12-10-5Z"],
    ["accent", "m23 39 8-3 23 25-2 2H42Z"],
    ["disc", "m17 61 5-15 3 2-4 13Zm23-25 7 2-2 4-8-4Z"],
    ["ink", "m46 38 9 2 7-11 5 2-3 9-8 9-9-3Z"],
    ["disc", "m60 31 2-4 6 2-1 4Z"],
    ["court-skin court-hand", "m62 28 1-5 2-3 2 1-1 3 2-1 1 2-2 5Z"],
    ["court-skin", "M31 19h12v5l4 4-4 2v3l-5 3v4l-10-4 3-7Z"],
    ["ink", "M28 20c-4-1-6-4-4-7 2-4 8-6 15-4l8 5-3 6Z"],
    ["accent", "M27 14c-3-4-9-4-10 0 0-5 3-8 7-8 4 0 6 4 6 7Z"],
    ["court-line", "M39 24h1M42 31h1m1-12-16 1m1 18 7 5 8-5"],
  ] },
  9: { rank: "C", name: "Cavallo", illustration: [
    ["ink", "M18 29c4-3 11-3 16 0l11 8-7 10-5 16H12l5-16-3-6Z"],
    ["accent", "m17 35 6-6 17 12-4 5Z"],
    ["court-skin", "M22 16h11l1 5 3 3-4 1-2 5h-7l-4-5Z"],
    ["ink", "M18 19c-3-4-2-8 1-10l11-2 8 6-2 5Z"],
    ["disc", "m19 17 16-2 4 3-3 2-17 1Z"],
    ["court-horse", "M30 63c3-10 7-19 13-27h9l2-7 4 5 6-3-1 8 5 8 4 6-3 5-6 1-7-6-7-2-6 12Z"],
    ["court-line", "m41 52 5-11 11-5m2 6 2 1m2 9 4 2M29 22h1M40 60l9-9 13-1"],
    ["disc", "m37 58 6-10 3 3-6 10Z"],
    ["ink", "m35 31 12 2 9-6 5-5 5 4-5 6-12 9-14-3Z"],
    ["disc", "m58 25 3-4 6 3-3 4Z"],
    ["court-skin court-hand", "m62 26 1-4 2-3 2 1-1 3 3-1 1 2-4 5Z"],
  ] },
  10: { rank: "R", name: "Re", illustration: [
    ["ink", "M25 35c-9 3-14 7-17 17l5 11h50l5-11c-2-8-9-14-17-17l-13 5Z"],
    ["accent", "M25 36 38 44 51 36l7 5-10 22H28L18 41Z"],
    ["disc", "M24 39l14 9 14-9-3 7-11 8-11-8Z"],
    ["ink", "m47 38 9 2 8-9 2-9 6 1-2 13-10 13-10-2Z"],
    ["disc", "m64 27 2-6 7 2-1 6Z"],
    ["court-skin court-hand", "m67 23 1-5 2-3 2 1-1 3 2-1 1 2-2 5Z"],
    ["court-skin", "M28 18h20v7l-2 8-8 6-8-6-2-8Z"],
    ["ink", "M29 29l4 3 5-2 5 2 4-3-2 7-7 5-7-5Z"],
    ["disc", "m26 20-3-10 8 5 7-8 7 8 8-5-3 10Z"],
    ["court-line", "M27 20h22M32 25h2m8 0h2m-7 0-1 4h3m-1 18v12"],
  ] },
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

function courtArt(suit, rank, art) {
  const inset = "translate(38 63) scale(.92) translate(-38 -63)";
  const king = rank === 10;
  const offset = king ? " translate(-5 4)" : "";
  const front = svgNode("g", { class: "court-half", transform: inset + offset });
  for (const [paint, d] of courts[rank].illustration) {
    svgNode("path", { class: paint, d }, front);
  }
  const mirrored = front.cloneNode(true);
  mirrored.setAttribute("transform", `${inset} rotate(180 38 63)${offset}`);
  if (king) {
    svgNode("g", { class: "king-cut-top" }, art).append(front);
    svgNode("g", { class: "king-cut-bottom" }, art).append(mirrored);
  } else {
    art.append(mirrored, front);
  }
  motif(suit, art, 54.5, 8, 17);
}

function aceCoins(art) {
  const eagle = svgNode("g", { transform: "translate(38 63) scale(1.16) translate(-38 -63)" }, art);
  svgNode("path", { class: "ink", d: "m38 32 8 9 17-11-3 16-8 12 11 8-14 3-11 20-11-20-14-3 11-8-8-12-3-16 17 11z" }, eagle);
  svgNode("path", { class: "accent", d: "m32 26 4 3 2-5 2 5 4-3-2 8h-8z" }, eagle);
  motif("coins", eagle, 25, 50, 26);
}

export function createCardFace(suit, rank) {
  const court = courts[rank];
  const short = court?.rank ?? (rank === 1 ? "A" : String(rank));
  const card = document.createElement("div");
  card.className = "card-face";
  card.dataset.suit = suit;
  const art = svgNode("svg", { viewBox: "0 0 76 126", "aria-hidden": "true" }, card);
  for (const [x, y, rotate] of [[12, 19, ""], [64, 107, "rotate(180 64 107)"]]) {
    const corner = svgNode("text", { x, y, transform: rotate, class: "card-rank", "text-anchor": "middle" }, art);
    corner.textContent = short;
  }
  if (court) courtArt(suit, rank, art);
  else if (rank === 1 && suit === "coins") aceCoins(art);
  else {
    const rows = pipRows[rank - 1];
    const size = pipSizes[rank - 1];
    const columnGap = rank === 7 ? 23 : rank >= 4 ? 32 : 20;
    const centerY = rank === 7 ? 61 : 63;
    rows.forEach((count, row) => {
      const y = centerY + (row - (rows.length - 1) / 2) * rowGaps[rank - 1];
      for (let column = 0; column < count; column++) {
        const x = 38 + (column - (count - 1) / 2) * columnGap;
        motif(suit, art, x - size / 2, y - size / 2, size);
      }
    });
  }
  return card;
}

export function createCardBack() {
  const back = document.createElement("div");
  back.className = "card-back";
  back.setAttribute("aria-hidden", "true");
  const frame = document.createElement("div");
  frame.className = "back-frame";
  frame.append(document.createElement("span"));
  back.append(frame);
  return back;
}

export function cardFace(suit, rank) {
  const label = courts[rank]?.name ?? (rank === 1 ? "Asso" : String(rank));
  const figure = document.createElement("figure");
  figure.className = "deck-card";
  figure.dataset.suit = suit.id;
  const caption = document.createElement("figcaption");
  caption.textContent = `${label} di ${suit.name.toLowerCase()}`;
  figure.append(createCardFace(suit.id, rank), caption);
  return figure;
}

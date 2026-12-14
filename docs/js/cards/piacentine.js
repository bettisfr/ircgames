const ns = "http://www.w3.org/2000/svg";
export const suits = [
  { id: "coins", name: "Denari" },
  { id: "cups", name: "Coppe" },
  { id: "clubs", name: "Bastoni" },
  { id: "swords", name: "Spade" },
];

const clubArt = [
  ["ink", "M0 1c3 0 5 2 5 7 0 4-1 7-1 10l.8 2-1.6 2c-.6 5-1.2 11-2 18L2 43.8Q2.2 45 1 45.3l-2.1 .5q-1.3.2-1.2-1.1l.7-4.7c-.7-5-1.1-9-1.5-13l-1.2-2 .6-2C-4.4 17-5 12-5 7c0-4 2-6 5-6Z"],
  ["accent", "M1 7c2 4 1 11 0 17l-1 12h-1l1-15c1-5 1-11 0-14Z"],
  ["disc", "M0 1c3 0 5 2 5 4S3 8 0 8s-5-1-5-3 2-4 5-4Z"],
  ["accent", "M0 3c1.7 0 3 .8 3 1.8S1.7 6.5 0 6.5s-3-.7-3-1.7S-1.7 3 0 3Z"],
  ["disc", "M-3.1 24q1.7.2 1.2 2l-1.1-.4Zm5.6-5.3q1.5 0 1.2 1.5l-1.2 1Z"],
];

const swordWidth = .76;
const swordArt = [
  ["ink", "M0 0 3 5 2 28H-2L-3 5Z"],
  ["sword-ridge", "M0 3 1 6v21H0Z"],
  ["disc", "M-2 31h4l-1 9h-2Z"],
  ["ink", "M-2 33l4 2v1l-4-2Zm0 3 3 2v1l-3-2Z"],
  ["disc", "M-2 27c-2-3-5-3-5-1.5S-5 30-2 30h4c3 0 5-3 5-4.5S4 24 2 27Z"],
  ["ink", "M-5 26.3a.8.8 0 1 0 0 1.6.8.8 0 1 0 0-1.6Zm10 0a.8.8 0 1 0 0 1.6.8.8 0 1 0 0-1.6Z"],
  ["accent", "m0 26 2 2-2 2-2-2Zm0 13 2 2-2 2-2-2Z"],
];

const symbols = {
  cups: [
    ["ink", "M4 6c1-3 23-3 24 0l-2 7c-1 4-4 6-8 7l1 4 5 3v2H8v-2l5-3 1-4c-4-1-7-3-8-7Z"],
    ["disc", "M5 8c5 2 17 2 22 0l-1 4c-4 2-16 2-20 0Zm9 11h4v2h-4Zm-5 8h14l1 1v1H8v-1Z"],
    ["accent", "M16 3C9 3 4 4 4 6s5 3 12 3 12-1 12-3-5-3-12-3Z"],
    ["cup-inner", "M7 5.8c1.6-1.1 5-1.6 9-1.6s7.4.5 9 1.6c-1.5 1.2-5 1.7-9 1.7s-7.5-.5-9-1.7Z"],
  ],
  clubs: clubArt,
  swords: swordArt,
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
    ["ink", "m45 37 8 5 6 8-5 5-9-8Z"],
    ["disc", "m53 52 4-4 3 2-5 5Z"],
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
    ["court-line", "M29 22h1"],
    ["court-mane", "M22 63c4-7 6-16 13-22 4-4 9-6 16-6l-3 12c-8 2-12 7-14 16Z"],
    ["court-horse", "M27 63c5-10 8-17 17-24l8-5 1-10 6 8 6-4-1 9 2 5 6 9-1 5-6 3-6-2-5-5-6 1-7 10Z"],
    ["court-line", "M40 60c3-7 6-12 13-15m4-8 3 3m5 13 3-1"],
    ["court-eye", "M60 42a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"],
    ["ink", "M26 31l7 1 3 12 6 2-2 5-9-2-7-13Z"],
    ["disc", "m39 45 3 1-2 5-3-1Z"],
  ] },
  10: { rank: "R", name: "Re", illustration: [
    ["ink", "M25 35c-9 3-14 7-17 17l5 11h50l5-11c-2-8-9-14-17-17l-13 5Z"],
    ["accent", "M25 36 38 44 51 36l7 5-10 22H28L18 41Z"],
    ["disc", "M24 39l14 9 14-9-3 7-11 8-11-8Z"],
    ["ink", "m49 37 8 5 7 10-6 4-9-10Z"],
    ["disc", "m57 53 5-4 3 3-6 4Z"],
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

function coinArt(item) {
  svgNode("circle", { cx: 16, cy: 16, r: 14, fill: "#29251e", stroke: "#d6ac44", "stroke-width": .7 }, item);
  for (const [radius, gap] of [[12.3, 2.45], [9.9, 2.04]]) {
    svgNode("circle", { cx: 16, cy: 16, r: radius, fill: "none", stroke: "#f0c84b",
      "stroke-width": 1.4, "stroke-dasharray": `.1 ${gap}`, "stroke-linecap": "round" }, item);
  }
  svgNode("circle", { cx: 16, cy: 16, r: 7.7, fill: "#d94b35", stroke: "#f0c84b", "stroke-width": .6 }, item);
  svgNode("path", { d: "M10.8 13.8q2-2 4.1-.6m2.2 0q2.1-1.4 4.1.6m-9.6 1.2h1.7m5.4 0h1.7m-4.1-.4-1.1 3.2h1.8m-3.8 2q2.8 1.8 5.6 0",
    fill: "none", stroke: "#38241c", "stroke-width": .8, "stroke-linecap": "round", "stroke-linejoin": "round" }, item);
}

function motif(suit, parent, x, y, size, angle = 0, width = 1) {
  const turn = angle ? `rotate(${angle} ${x + size / 2} ${y + size / 2}) ` : "";
  const item = svgNode("g", { transform: `${turn}translate(${x} ${y}) scale(${size / 32})` }, parent);
  if (suit === "coins") {
    coinArt(item);
    return;
  }
  // Held weapons use a vertical axis at x = 0. Fit them into the pip’s 32-unit square.
  const transform = suit === "clubs" ? `translate(16 1) scale(${.845 * width} .65)`
    : suit === "swords" ? `translate(16 1) scale(${.68 * swordWidth} .7)` : null;
  const art = transform ? svgNode("g", { transform }, item) : item;
  for (const [paint, d] of symbols[suit]) svgNode("path", { class: paint, d }, art);
}

function pipSword(parent, x, y, size, angle = 0, detailScale = 1) {
  const scale = .7 * 53 / 32 * detailScale;
  const width = .68 * swordWidth * 53 / 32 * detailScale;
  const length = 43 * .7 * size / 32;
  const guard = length - 16 * scale;
  const sword = svgNode("g", {
    transform: `translate(${x} ${y}) rotate(${angle}) translate(0 ${-length / 2})`,
  }, parent);
  drawSword(sword, width, guard, scale);
}

function drawSword(parent, width, guard, hiltScale) {
  const blade = svgNode("g", { transform: `scale(${width} ${guard / 27})` }, parent);
  const handle = svgNode("g", { transform: `translate(0 ${guard - 27 * hiltScale}) scale(${width} ${hiltScale})` }, parent);
  const [edge, ridge, ...hilt] = swordArt;
  for (const [paint, d] of [edge, ridge]) svgNode("path", { class: paint, d }, blade);
  for (const [paint, d] of hilt) svgNode("path", { class: paint, d }, handle);
}

function courtArt(suit, rank, art) {
  const inset = "translate(38 63) scale(.92) translate(-38 -63)";
  const king = rank === 10;
  const pose = king ? " translate(-5 4)"
    : rank === 8 ? " translate(38 0) scale(.82 1) translate(-38 0)" : "";
  const front = svgNode("g", { class: "court-half", transform: inset + pose });
  for (const [paint, d] of courts[rank].illustration) {
    svgNode("path", { class: paint, d }, front);
  }
  const mirrored = front.cloneNode(true);
  mirrored.setAttribute("transform", `${inset} rotate(180 38 63)${pose}`);
  if (king) {
    svgNode("g", { class: "king-cut-top" }, art).append(front);
    svgNode("g", { class: "king-cut-bottom" }, art).append(mirrored);
  } else {
    art.append(mirrored, front);
  }
  // Each half has the same corner layout, with the suit opposite the rank.
  const emblems = svgNode("g", { class: "court-emblems" }, art);
  const size = 24;
  const x = 59 - size / 2;
  const y = 8.5;
  motif(suit, emblems, x, y, size);
  const reverse = svgNode("g", { transform: "rotate(180 38 63)" }, emblems);
  motif(suit, reverse, x, y, size);
}

// x, y and size for the Piacentine coins, measured from each medallion’s center.
const coinPipSize = 26;
const coinLayouts = {
  1: [[38, 63, 68]],
  2: [[38, 34, 57], [38, 92, 57]],
  3: [[30, 30, 39], [49, 63, 39], [30, 96, 39]],
  4: [[20, 34, coinPipSize], [56, 34, coinPipSize], [20, 92, coinPipSize], [56, 92, coinPipSize]],
  5: [[20, 34, coinPipSize], [56, 34, coinPipSize], [38, 63, 41], [20, 92, coinPipSize], [56, 92, coinPipSize]],
  6: [[20, 33, coinPipSize], [56, 33, coinPipSize], [20, 63, coinPipSize], [56, 63, coinPipSize],
    [20, 93, coinPipSize], [56, 93, coinPipSize]],
  7: [[38, 19, coinPipSize], [25, 44, coinPipSize], [51, 44, coinPipSize], [25, 69, coinPipSize],
    [51, 69, coinPipSize], [25, 94, coinPipSize], [51, 94, coinPipSize]],
};

const cupPipSize = 26;
const cupLayouts = {
  ...coinLayouts,
  1: [[38, 63, 82]],
  3: [[32, 30, 36], [49, 63, 36], [32, 96, 36]],
  4: [[20, 34, cupPipSize], [56, 34, cupPipSize], [20, 92, cupPipSize], [56, 92, cupPipSize]],
  5: [[20, 33, cupPipSize], [56, 33, cupPipSize], [38, 63, cupPipSize], [20, 93, cupPipSize], [56, 93, cupPipSize]],
  6: [[20, 33, cupPipSize], [56, 33, cupPipSize], [20, 63, cupPipSize], [56, 63, cupPipSize],
    [20, 93, cupPipSize], [56, 93, cupPipSize]],
  7: [[26, 26, cupPipSize], [50, 26, cupPipSize], [38, 47, cupPipSize], [26, 70, cupPipSize],
    [50, 70, cupPipSize], [26, 96, cupPipSize], [50, 96, cupPipSize]],
};

const clubPipSize = 44;
const clubLayouts = {
  1: [[39.5, 62, 117]],
  2: [[24, 63, 88], [52, 63, 88]],
  3: [[38, 63, 110, 0, .45], [38, 65, 103, -27, .45], [38, 65, 103, 27, .45]],
  4: [[29, 41, clubPipSize, -15], [47, 41, clubPipSize, 15], [29, 85, clubPipSize, -15], [47, 85, clubPipSize, 15]],
  5: [[26, 35, clubPipSize, 197], [50, 35, clubPipSize, 163], [38, 63, clubPipSize, -90], [26, 91, clubPipSize, -17], [50, 91, clubPipSize, 17]],
  6: [[21, 36, clubPipSize, 180], [38, 36, clubPipSize], [55, 36, clubPipSize, 180], [21, 90, clubPipSize], [38, 90, clubPipSize, 180], [55, 90, clubPipSize]],
  7: [[21, 29, clubPipSize, 180], [38, 29, clubPipSize], [55, 29, clubPipSize, 180], [38, 63, clubPipSize, -90],
    [21, 97, clubPipSize], [38, 97, clubPipSize, 180], [55, 97, clubPipSize]],
};
const swordPipSize = 48;
const swordLayouts = {
  1: [[38, 63, 117]],
  2: [[22, 63, 96, 180], [54, 63, 96]],
  3: [[19, 63, 93, 180], [38, 63, 93], [57, 63, 93, 180]],
  4: [[26, 38, swordPipSize, 160], [50, 38, swordPipSize, 200], [26, 88, swordPipSize, 20], [50, 88, swordPipSize, -20]],
  5: [[26, 30, swordPipSize], [50, 30, swordPipSize], [38, 63, swordPipSize, -90], [26, 96, swordPipSize, 180], [50, 96, swordPipSize, 180]],
  6: [[23, 34, swordPipSize, 180], [38, 34, swordPipSize], [53, 34, swordPipSize, 180], [23, 92, swordPipSize], [38, 92, swordPipSize, 180], [53, 92, swordPipSize]],
  7: [[23, 30, swordPipSize, 180], [38, 30, swordPipSize], [53, 30, swordPipSize, 180], [38, 63, swordPipSize, -90],
    [23, 96, swordPipSize], [38, 96, swordPipSize, 180], [53, 96, swordPipSize]],
};
const suitLayouts = { coins: coinLayouts, cups: cupLayouts, clubs: clubLayouts, swords: swordLayouts };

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
  const layout = suitLayouts[suit]?.[rank];
  if (court) courtArt(suit, rank, art);
  else if (suit === "swords" && rank > 1) {
    const detailScale = rank <= 3 ? 1.18 : 1;
    for (const [x, y, size, angle] of layout) pipSword(art, x, y, size, angle, detailScale);
  } else if (layout) {
    for (const [x, y, size, angle, width] of layout) motif(suit, art, x - size / 2, y - size / 2, size, angle, width);
  } else {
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

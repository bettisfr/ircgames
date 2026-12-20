const ns = "http://www.w3.org/2000/svg";
export const suits = [
  { id: "coins", name: "Denari" },
  { id: "cups", name: "Coppe" },
  { id: "clubs", name: "Bastoni" },
  { id: "swords", name: "Spade" },
];

// The Piacentine club: a green cudgel with yellow streaks and knots where branches were
// cut, the thick end sawn off in red and gold, the thin end cut too. Drawn around a
// vertical axis at x = 0, 46 units long, thick end up.
function clubArt(parent) {
  const path = (fill, d, attrs = {}) => svgNode("path", { fill, d, ...attrs }, parent);
  const ellipse = (cx, cy, rx, ry, attrs) => svgNode("ellipse", { cx, cy, rx, ry, ...attrs }, parent);
  // The knots, behind the trunk.
  path("#24492a", "M-4.8 12.6-6.8 11.6l.2 3.2 1.8.8Zm8.9 9.4 2-1.1v3l-2 .8ZM-3.1 32l-1.8-.6.1 2.4 1.6.4Z");
  ellipse(-6.7, 13.2, .8, 1.3, { fill: "#e0562a", stroke: "#f0c040", "stroke-width": .4 });
  ellipse(6.1, 22.6, .7, 1.2, { fill: "#e0562a", stroke: "#f0c040", "stroke-width": .4 });
  ellipse(-4.9, 32.6, .6, .9, { fill: "#e0562a", stroke: "#f0c040", "stroke-width": .3 });
  path("#2e5a2c", "M-5.2 3.4C-5 13-3.8 25-2.8 34l-.6 10.2h4.8L2.8 34C3.8 25 5 13 5.2 3.4Z", {
    stroke: "#173418", "stroke-width": .6,
  });
  // Bark: dark grooves and yellow streaks.
  path("none", "M-3.2 7c-.4 9 .1 19 .7 29M2.6 10c.2 8-.2 17-.9 28", { stroke: "#173418", "stroke-width": .7, "stroke-linecap": "round" });
  path("none", "M.6 6.5c.8 7 .6 14-.2 21M-1.8 26c-.2 4 0 8 .4 12M3.3 18.5c.2 3 .1 5.5-.2 8", {
    stroke: "#e4cf3c", "stroke-width": .9, "stroke-linecap": "round",
  });
  // The sawn ends.
  ellipse(0, 3.4, 5.2, 2.8, { fill: "#e0562a", stroke: "#f0c040", "stroke-width": 1 });
  ellipse(0, 3.4, 2.9, 1.5, { fill: "none", stroke: "#b3261a", "stroke-width": .6 });
  ellipse(0, 3.4, .9, .5, { fill: "#8c1a10" });
  ellipse(0, 44.2, 2.4, 1.2, { fill: "#d0402a", stroke: "#f0c040", "stroke-width": .6 });
}

const swordWidth = .66;
// The Piacentine sword: a steel-blue blade with a dark edge and a light ridge, point
// up, 27 units to the guard; under it a gold hilt (a curled guard with green stones and
// a red gem, a short grip, a round red pommel), from y = 27 to 41.
const steel = { edge: "#1e3a55", blade: "#3f72a0", ridge: "#a8cde3" };
const hiltGold = { fill: "#e3b23c", stroke: "#8a5a12", "stroke-width": .4 };
const swordArt = {
  blade: [
    [{ fill: steel.edge }, "M0-1.2 3.4 3.4V27.4h-6.8V3.4Z"],
    [{ fill: steel.blade }, "M0 0 2.6 3.6V27h-5.2V3.6Z"],
    [{ fill: steel.ridge }, "M-1.6 4.4h1V26.6h-1Z"],
    [{ fill: steel.edge }, "M-.3 3h.6v23.6h-.6Z"],
  ],
  hilt: [
    // The gold langet over the blade, the grip, the red pommel.
    [hiltGold, "M-2.6 27.2 0 21.6 2.6 27.2Z"],
    [hiltGold, "M-1.5 30.2h3l-.3 4h-2.4Z"],
    [{ fill: "#9a6414" }, "M-1.4 32h2.8v.6h-2.8Z"],
    [{ fill: "#c9331f", stroke: "#e3b23c", "stroke-width": .6 }, "M0 34a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 1 0 0-4.4Z"],
    [hiltGold, "M0 38.2l.9 1.4-.9 1.2-.9-1.2Z"],
    // The guard: a curled gold bar ending in green stones, a red jewel at its heart.
    [hiltGold, "M-9.4 26.2c2.2-1.2 5.4-.8 9.4 1 4-1.8 7.2-2.2 9.4-1v3.4c-2.2 1.2-5.4.8-9.4-1-4 1.8-7.2 2.2-9.4 1Z"],
    [{ fill: "#2f7a3a", stroke: "#e3b23c", "stroke-width": .8 }, "M-12.6 27.9a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm21.2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z"],
    [{ fill: "#f6d25a" }, "M-11.3 27.9a.7.7 0 1 0 1.4 0 .7.7 0 1 0-1.4 0Zm21.2 0a.7.7 0 1 0 1.4 0 .7.7 0 1 0-1.4 0Z"],
    [{ fill: "#c9331f", stroke: "#e3b23c", "stroke-width": .7 }, "M0 25.1c1.3 0 2.2 1.3 2.2 2.8S1.3 30.7 0 30.7-2.2 29.4-2.2 27.9-1.3 25.1 0 25.1Z"],
    [{ fill: "#f39a7a" }, "M-.7 26.6a.6.8 0 1 0 1.2 0 .6.8 0 1 0-1.2 0Z"],
  ],
};
const paintAll = (parent, parts) => {
  for (const [paint, d] of parts) svgNode("path", { ...paint, d }, parent);
};

const pipRows = [
  [1], [1, 1], [1, 1, 1], [2, 2], [2, 1, 2], [2, 2, 2], [1, 2, 2, 2],
];
const pipSizes = [64, 44, 34, 32, 28, 28, 25];
const rowGaps = [0, 48, 38, 43, 28, 28, 24];
const courts = {
  8: { name: "Fante", illustration: [
    ["ink", "M28 34c-9 1-13 5-17 13l9 5-3 11h34l-2-9 8-3-7-12-10-5Z"],
    ["accent", "m23 39 8-3 23 25-2 2H42Z"],
    ["disc", "m17 61 5-15 3 2-4 13Zm23-25 7 2-2 4-8-4Z"],
    ["court-skin", "M31 19h12v5l4 4-4 2v3l-5 3v4l-10-4 3-7Z"],
    ["ink", "M28 20c-4-1-6-4-4-7 2-4 8-6 15-4l8 5-3 6Z"],
    ["accent", "M27 14c-3-4-9-4-10 0 0-5 3-8 7-8 4 0 6 4 6 7Z"],
    ["court-line", "M39 24h1M42 31h1m1-12-16 1m1 18 7 5 8-5"],
  ] },
  9: { name: "Cavallo", illustration: [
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
  ] },
  // A slender king under a tall crown: gold points with a red gem each, just wider
  // than his head and outlined, so the crown reads at any size.
  10: { name: "Re", illustration: [
    ["ink", "M28 35c-7 3-11 7-13 17l4 11h38l4-11c-2-9-6-14-13-17l-10 5Z"],
    ["court-skin", "M34 32h8v9l-4 4-4-4Z"],
    ["accent", "M28 36 38 44 48 36l6 5-8 22H30l-8-22Z"],
    ["disc", "M27 39l11 9 11-9-3 7-8 8-8-8Z"],
    ["court-skin", "M30 19h16v6l-2 8-6 6-6-6-2-8Z"],
    ["court-crown", "M28 21 26 9l6 4 2-7 4 5 4-5 2 7 6-4-2 12Z"],
    ["court-gem", "M26 9m-1.3 0a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0M34 6m-1.3 0a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0M42 6m-1.3 0a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0M50 9m-1.3 0a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0M38 16.5m-1.4 0a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0"],
    ["court-line", "M28 18.5h20M33 25h2m6 0h2m-6 0-1 4h3m-1 18v12"],
  ] },
};

function svgNode(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (parent) parent.append(node);
  return node;
}

// The Piacentine denaro: a dark rim, a broad ring of gold beads, and a red sun with a
// face. Drawn in a 32-unit square; each ring of beads is one dashed circle with round
// caps, a dark bead under a light one for relief.
function coinArt(item) {
  const circle = (r, attrs) => svgNode("circle", { cx: 16, cy: 16, r, ...attrs }, item);
  const beads = (r, count, size, colour) => circle(r, { fill: "none", stroke: colour, "stroke-width": size,
    "stroke-dasharray": `0 ${(2 * Math.PI * r / count).toFixed(4)}`, "stroke-linecap": "round" });
  circle(15.2, { fill: "#1f1a14" });
  circle(13.6, { fill: "#d99a1c", stroke: "#f2c94a", "stroke-width": .45 });
  for (const [r, count, size] of [[12.1, 30, 2.45], [9.85, 24, 2.3]]) {
    beads(r, count, size, "#a5440f");
    beads(r, count, size * .72, "#ffdf4d");
  }
  circle(8.3, { fill: "#d9412b", stroke: "#f0c84b", "stroke-width": .7 });
  circle(5.6, { cx: 15, cy: 14.6, fill: "#ec6a45", opacity: .55 });
  // The face: brows, eyes, nose, cheeks and a smile.
  svgNode("path", { d: "M11.2 13.6q1.9-1.6 3.9-.4m1.8 0q2-1.2 3.9.4M16 14.6l-.7 2.9h1.5m-3.7 2.1q2.9 2 5.8 0",
    fill: "none", stroke: "#4a1a10", "stroke-width": .75, "stroke-linecap": "round", "stroke-linejoin": "round" }, item);
  svgNode("path", { d: "M12.5 15.1h1.9m3.2 0h1.9", stroke: "#2b120b", "stroke-width": 1, "stroke-linecap": "round" }, item);
  circle(.95, { cx: 12.3, cy: 17.9, fill: "#f08a5a", opacity: .8 });
  circle(.95, { cx: 19.7, cy: 17.9, fill: "#f08a5a", opacity: .8 });
}

// The Piacentine cup: a red rim, a gold bowl over a green one, a red collar and a gold
// knot on a green stem, a green foot on a gold base. Drawn in a 32-unit square,
// taller than wide.
function cupArt(item) {
  const path = (fill, d, attrs = {}) => svgNode("path", { fill, d, ...attrs }, item);
  const green = "#1f4b37";
  const gold = "#e6b437";
  const red = "#c9331f";
  // The profile: a flared lip, a gold neck that narrows, a round green belly, a thin
  // stem, a foot that flares again.
  path(gold, "M6.8 4.6C7.6 6.6 9.4 7.8 9.6 9.4 9.2 10.2 8.6 10.8 8.4 11.4H23.6c-.2-.6-.8-1.2-1.2-2C22.6 7.8 24.4 6.6 25.2 4.6Z");
  path("#f7dc6e", "M10.2 5.8c.7 1.3 1.7 2.3 1.9 3.6h1.6c-.3-1.2-1-2.4-1.2-3.6Z", { opacity: .8 });
  path(green, "M8.4 11.4c-1.4 3.2.4 6.6 5.6 6.6h4c5.2 0 7-3.4 5.6-6.6Z");
  path("none", "M9.2 12.8q6.8 1.8 13.6 0M9.6 14.8q6.4 1.7 12.8 0M11.4 16.6q4.6 1.2 9.2 0", {
    stroke: "#0f2a1e", "stroke-width": .55, "stroke-linecap": "round",
  });
  path(red, "M13.6 17.8h4.8v1.6h-4.8Z");
  svgNode("ellipse", { cx: 16, cy: 20.4, rx: 2.8, ry: 1.3, fill: gold }, item);
  path(green, "M14.6 21.5h2.8l.2 2.2c.6 1.8 3.4 3 5.4 4.5H9.2c2-1.5 4.8-2.7 5.4-4.5Z");
  path(gold, "M8.6 28.1h14.8v1.6c-2.4 1-12.4 1-14.8 0Z");
  path(red, "M8.6 28.1h14.8v.6H8.6Z");
  // The rim, seen from above: red, with the dark inside.
  svgNode("ellipse", { cx: 16, cy: 4.4, rx: 9.8, ry: 2.4, fill: red, stroke: "#8c1f12", "stroke-width": .4 }, item);
  svgNode("ellipse", { cx: 16, cy: 4.1, rx: 7.6, ry: 1.5, fill: "#7a1a10" }, item);
}

function motif(suit, parent, x, y, size, angle = 0, width = 1) {
  const turn = angle ? `rotate(${angle} ${x + size / 2} ${y + size / 2}) ` : "";
  const item = svgNode("g", { transform: `${turn}translate(${x} ${y}) scale(${size / 32})` }, parent);
  if (suit === "coins" || suit === "cups") {
    (suit === "coins" ? coinArt : cupArt)(item);
    return;
  }
  // Held weapons use a vertical axis at x = 0. Fit them into the pip’s 32-unit square.
  const transform = suit === "clubs" ? `translate(16 1) scale(${.845 * width} .65)`
    : suit === "swords" ? `translate(16 1) scale(${.68 * swordWidth} .7)` : null;
  const art = transform ? svgNode("g", { transform }, item) : item;
  if (suit === "clubs") clubArt(art);
  else drawSword(art, 1, 27, 1);
}

function pipSword(parent, x, y, size, angle = 0, detailScale = 1) {
  const scale = .7 * 53 / 32 * detailScale;
  const width = .68 * swordWidth * 53 / 32 * detailScale;
  const length = 47 * .7 * size / 32;
  const guard = length - 14 * scale;
  const sword = svgNode("g", {
    transform: `translate(${x} ${y}) rotate(${angle}) translate(0 ${-length / 2})`,
  }, parent);
  drawSword(sword, width, guard, scale);
}

function drawSword(parent, width, guard, hiltScale) {
  const blade = svgNode("g", { transform: `scale(${width} ${guard / 27})` }, parent);
  const handle = svgNode("g", { transform: `translate(0 ${guard - 27 * hiltScale}) scale(${width} ${hiltScale})` }, parent);
  paintAll(blade, swordArt.blade);
  paintAll(handle, swordArt.hilt);
}

// Where each figure's shoulder is on the card.
const courtShoulders = { 8: [42, 45], 9: [32, 40], 10: [43, 47] };

// The arm that holds up the suit: a sleeve in the suit's colour from the shoulder to a
// gold cuff at the grip; the hand is drawn over the suit. A raised arm goes out, then
// up; a lowered one hangs, then comes forward.
function courtArm(parent, rank, [x, y], side = 1) {
  const [sx, sy] = courtShoulders[rank];
  const raised = y < sy;
  const wrist = raised ? [x, y + 3] : [x - 2 * side, y + .5];
  // The knight raises his arm high, over the horse's ears.
  // A lowered arm hangs from the shoulder to an elbow by the body, the forearm comes up
  // to the grip.
  // A knight holding the suit before him bends his arm downward, the elbow under the
  // line from shoulder to hand, then raises it to the corner.
  const elbow = raised
    ? rank === 9 ? [(sx + x) / 2, side > 0 ? sy + 6 : y] : [x - side, sy + 1]
    : [sx + 3 * side, y + 6];
  const d = `M${sx} ${sy}Q${elbow[0]} ${elbow[1]} ${wrist[0]} ${wrist[1]}`;
  svgNode("path", { d, fill: "none", stroke: "#342b2a", "stroke-width": 6.2, "stroke-linecap": "round" }, parent);
  svgNode("path", { d, class: "court-sleeve" }, parent);
  svgNode("circle", { cx: wrist[0], cy: wrist[1], r: 2.6, fill: "#e7b53c", stroke: "#8a5a12", "stroke-width": .4 }, parent);
}

// How each figure stands, as on the Piacentine deck: whether it faces left (drawn
// mirrored) and whether it holds the suit before it or at its back. The knight holds
// it at his back, clear of the horse's head, except the coin: raised high in the top
// right corner, above the horse's ears.
const courtPoses = {
  coins: { 8: { left: true }, 9: {}, 10: {} },
  cups: { 8: {}, 9: {}, 10: {} },
  clubs: { 8: {}, 9: { back: true }, 10: { left: true } },
  swords: { 8: { left: true }, 9: { left: true, back: true }, 10: { left: true } },
};
const mirror = "translate(76 0) scale(-1 1) ";

function courtArt(suit, rank, art) {
  const { left = false, back = false } = courtPoses[suit][rank];
  const turn = left ? mirror : "";
  const inset = "translate(38 63) scale(.92) translate(-38 -63)";
  const pose = rank === 10 ? " translate(-5 4)"
    : rank === 8 ? " translate(38 0) scale(.82 1) translate(-38 0)" : "";
  const front = svgNode("g", { class: `court-half court-${rank}`, transform: turn + inset + pose });
  for (const [paint, d] of courts[rank].illustration) {
    svgNode("path", { class: paint, d }, front);
  }
  const mirrored = front.cloneNode(true);
  mirrored.setAttribute("transform", `${turn}${inset} rotate(180 38 63)${pose}`);
  // Each figure is cut at the middle, where a line divides the two halves.
  svgNode("g", { class: "court-cut-top" }, art).append(front);
  svgNode("g", { class: "court-cut-bottom" }, art).append(mirrored);
  // The suit, drawn as for a figure facing right: coins and cups raised in a corner, a
  // club or a sword held up tall beside the figure.
  const half = svgNode("g", { class: "court-emblems", transform: turn }, art);
  const held = suit === "clubs" || suit === "swords";
  const side = back ? -1 : 1;
  const x = held ? (back ? 13 : 63) : (back ? 16 : 58);
  const grip = suit === "clubs" ? [x - 2.5 * side, 52] : suit === "swords" ? [x, 51.5] : [x, back ? 35 : 32];
  courtArm(half, rank, grip, side);
  if (suit === "clubs") motif(suit, half, x - 25, 34 - 25, 50, 8 * side, .7);
  else if (suit === "swords") pipSword(half, x, 34, 46, 0, .8);
  else if (back) motif(suit, half, x - 10, 14, 20);
  else motif(suit, half, 59 - 12, 8.5, 24);
  svgNode("ellipse", { cx: grip[0], cy: grip[1] + (held ? 0 : 1), rx: 2.4, ry: 2, fill: "#f5d2a3",
    stroke: "#8a5a3a", "stroke-width": .4 }, half);
  const reverse = svgNode("g", { transform: "rotate(180 38 63)" }, art);
  reverse.append(half.cloneNode(true));
  svgNode("path", { class: "court-divider", d: "M3.8 63h68.4", fill: "none", stroke: "#342b2a", "stroke-width": .6 }, art);
}

// x, y and size for the Piacentine coins, measured from each medallion’s center.
const coinPipSize = 24;
const coinLayouts = {
  1: [[38, 63, 56]],
  2: [[38, 36, 50], [38, 90, 50]],
  3: [[28, 28, 34], [48, 63, 34], [28, 98, 34]],
  4: [[23, 24, coinPipSize], [53, 24, coinPipSize], [23, 102, coinPipSize], [53, 102, coinPipSize]],
  5: [[23, 24, coinPipSize], [53, 24, coinPipSize], [38, 63, 45], [23, 102, coinPipSize], [53, 102, coinPipSize]],
  6: [[24, 25, coinPipSize], [52, 25, coinPipSize], [24, 63, coinPipSize], [52, 63, coinPipSize],
    [24, 101, coinPipSize], [52, 101, coinPipSize]],
  7: [[38, 24, coinPipSize], [24, 50, coinPipSize], [52, 50, coinPipSize],
    [24, 76, coinPipSize], [52, 76, coinPipSize], [24, 102, coinPipSize], [52, 102, coinPipSize]],
};

const cupLayouts = {
  1: [[38, 63, 82]],
  2: [[38, 35, 52], [38, 91, 52]],
  3: [[25, 30, 42], [51, 63, 42], [25, 96, 42]],
  4: [[23, 30, 32], [53, 30, 32], [23, 96, 32], [53, 96, 32]],
  5: [[23, 28, 30], [53, 28, 30], [38, 63, 30], [23, 98, 30], [53, 98, 30]],
  6: [[24, 26, 30], [52, 26, 30], [24, 63, 30], [52, 63, 30], [24, 100, 30], [52, 100, 30]],
  7: [[20, 26, 28], [56, 26, 28], [38, 40, 28], [20, 63, 28], [56, 63, 28], [20, 100, 28], [56, 100, 28]],
};

// x, y, size, angle and width: the clubs as they lie on the Piacentine cards.
const clubPipSize = 44;
const clubLayouts = {
  1: [[39.5, 63, 110]],
  2: [[24, 63, 108, 0, .55], [52, 63, 108, 0, .55]],
  3: [[38, 64, 106, -24, .45], [38, 63, 108, 0, .45], [38, 64, 106, 24, .45]],
  4: [[24, 37, 52, -18, .8], [52, 37, 52, 18, .8], [24, 91, 52, -18, .8], [52, 91, 52, 18, .8]],
  5: [[25, 31, clubPipSize, 200, .8], [51, 31, clubPipSize, 160, .8], [38, 63, clubPipSize, -90, .8],
    [25, 95, clubPipSize, -20, .8], [51, 95, clubPipSize, 20, .8]],
  6: [[20, 33, 45, 180, .8], [38, 33, 45, 0, .8], [56, 33, 45, 180, .8],
    [20, 93, 45, 0, .8], [38, 93, 45, 180, .8], [56, 93, 45, 0, .8]],
  7: [[20, 33, clubPipSize, 180, .8], [38, 33, clubPipSize, 0, .8], [56, 33, clubPipSize, 180, .8], [38, 63, clubPipSize, -90, .8],
    [20, 93, clubPipSize, 0, .8], [38, 93, clubPipSize, 180, .8], [56, 93, clubPipSize, 0, .8]],
};

const swordPipSize = 44;
const swordLayouts = {
  1: [[38, 67, 112]],
  2: [[24, 63, 92, 180], [52, 63, 92]],
  3: [[22, 63, 92, 180], [38, 63, 92], [54, 63, 92, 180]],
  4: [[26, 38, 46, 160], [50, 38, 46, 200], [26, 88, 46, 20], [50, 88, 46, -20]],
  5: [[21, 33, 42, 180], [55, 33, 42, 180], [38, 63, 44, -90], [21, 93, 42], [55, 93, 42]],
  6: [[21, 34, swordPipSize, 180], [38, 37, swordPipSize], [55, 34, swordPipSize, 180],
    [21, 92, swordPipSize], [38, 89, swordPipSize, 180], [55, 92, swordPipSize]],
  7: [[21, 33, 40, 180], [38, 33, 40], [55, 33, 40, 180], [38, 63, 40, -90],
    [21, 93, 40], [38, 93, 40, 180], [55, 93, 40]],
};
const suitLayouts = { coins: coinLayouts, cups: cupLayouts, clubs: clubLayouts, swords: swordLayouts };

export function createCardFace(suit, rank) {
  const court = courts[rank];
  const card = document.createElement("div");
  card.className = "card-face";
  card.dataset.suit = suit;
  const art = svgNode("svg", { viewBox: "0 0 76 126", "aria-hidden": "true" }, card);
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

// A small mark of a suit, its pip as on the cards, to stand beside text (an inline SVG
// in a 32-unit square).
export function createSuitIcon(suit) {
  const svg = svgNode("svg", { viewBox: "0 0 32 32", class: `suit-icon suit-icon-${suit}`, "aria-hidden": "true", focusable: "false" });
  // Clubs and swords are slim: drawn diagonally and wider, so they read when small.
  if (suit === "clubs") motif(suit, svg, 1, 1, 30, 35, 1.35);
  else if (suit === "swords") pipSword(svg, 16, 16, 38, 35, .95);
  else motif(suit, svg, 0, 0, 32);
  return svg;
}

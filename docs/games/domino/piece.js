import { svgElement as svg } from "../../js/ui/svg.js";

const corners = [[14, 14], [34, 14], [14, 34], [34, 34]];
const dots = [[], [[24, 24]], [[14, 14], [34, 34]], [[14, 14], [24, 24], [34, 34]],
  corners, [...corners, [24, 24]], [...corners, [14, 24], [34, 24]]];

export function dominoTile(first, second, faceDown = false) {
  if (![first, second].every(value => Number.isInteger(value) && value >= 0 && value <= 6)) throw new RangeError("Unknown domino tile");
  const tile = svg("svg", { viewBox: "0 0 48 96", class: `domino-tile${faceDown ? " domino-back" : ""}`, role: "img",
    "aria-label": faceDown ? "Tessera coperta" : `Domino ${first}–${second}` });
  svg("rect", { x: 1.5, y: 1.5, width: 45, height: 93, rx: 7, class: "domino-body" }, tile);
  svg("rect", { x: 3.6, y: 3.6, width: 40.8, height: 88.8, rx: 5.4, class: "domino-bevel" }, tile);
  svg("rect", { x: 5, y: 5, width: 38, height: 86, rx: 4.4, class: "domino-face" }, tile);
  if (faceDown) {
    svg("path", { d: "M9 10h30v76H9Z", class: "domino-back-rim" }, tile);
    return tile;
  }
  tile.dataset.first = first;
  tile.dataset.second = second;
  svg("path", { d: "M8 48h32", class: "domino-divider" }, tile);
  svg("circle", { cx: 24, cy: 48, r: 2.2, class: "domino-pin" }, tile);
  for (const [half, value] of [first, second].entries()) for (const [cx, cy] of dots[value]) {
    svg("circle", { cx, cy: cy + half * 48, r: 5.2, class: "domino-dimple" }, tile);
    svg("circle", { cx, cy: cy + half * 48, r: 4.6, class: "domino-dot" }, tile);
  }
  return tile;
}

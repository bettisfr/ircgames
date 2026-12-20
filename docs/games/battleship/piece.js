import { svgElement as svg, svgText as text } from "../../js/ui/svg.js";

export const fleet = [
  { id: "carrier", name: "Portaerei", size: 5 },
  { id: "battleship", name: "Corazzata", size: 4 },
  { id: "cruiser", name: "Incrociatore", size: 3 },
  { id: "submarine", name: "Sommergibile", size: 3 },
  { id: "destroyer", name: "Cacciatorpediniere", size: 2 },
];

export function fleetShip(id, sunk = false) {
  const ship = fleet.find(item => item.id === id);
  if (!ship) throw new RangeError("Unknown ship");
  const width = ship.size * 40;
  const art = svg("svg", { viewBox: `0 0 ${width} 40`, class: `fleet-ship${sunk ? " fleet-sunk" : ""}`, role: "img",
    "aria-label": `${ship.name}, ${ship.size} caselle${sunk ? ", affondata" : ""}` });
  art.dataset.ship = id;
  svg("path", { d: `M9 7H${width - 25}Q${width - 12} 7 ${width - 4} 20Q${width - 12} 33 ${width - 25} 33H9Q2 20 9 7Z`, class: "fleet-hull" }, art);
  if (id === "carrier") {
    svg("path", { d: `M15 20H${width - 20}M20 12v16m25-16v16m25-16v16m25-16v16m25-16v16`, class: "fleet-detail" }, art);
    svg("rect", { x: 55, y: 8, width: 30, height: 7, rx: 2, class: "fleet-deck" }, art);
  } else {
    svg("rect", { x: width / 2 - 15, y: 13, width: 30, height: 14, rx: id === "submarine" ? 7 : 3, class: "fleet-deck" }, art);
    if (id === "submarine") svg("path", { d: `M${width / 2} 20v-9h7`, class: "fleet-detail" }, art);
    else for (const x of [22, width - 25]) {
      svg("circle", { cx: x, cy: 20, r: 5, class: "fleet-deck" }, art);
      svg("path", { d: `M${x} 20h10`, class: "fleet-detail" }, art);
    }
  }
  for (let x = 40; x < width; x += 40) svg("path", { d: `M${x} 8v24`, class: "fleet-cell" }, art);
  return art;
}

export function navalMarker(hit = false) {
  const marker = svg("svg", { viewBox: "0 0 28 28", class: `naval-marker${hit ? " naval-hit" : ""}`, role: "img", "aria-label": hit ? "Colpito" : "Acqua" });
  if (hit) {
    svg("circle", { cx: 14, cy: 14, r: 9, class: "naval-impact" }, marker);
    svg("path", { d: "m8 8 12 12M20 8 8 20", class: "naval-shot" }, marker);
  } else svg("circle", { cx: 14, cy: 14, r: 4, class: "naval-shot" }, marker);
  return marker;
}

export function navalBoard(showFleet = true) {
  const board = svg("svg", { viewBox: "0 0 320 320", class: "naval-board", role: "img", "aria-label": showFleet ? "Battaglia navale: la tua flotta" : "Battaglia navale: griglia dei tiri" });
  svg("rect", { x: 24, y: 24, width: 280, height: 280, rx: 3, class: "naval-sea" }, board);
  for (let i = 0; i <= 10; i++) {
    const point = 24 + i * 28;
    svg("path", { d: `M24 ${point}h280M${point} 24v280`, class: "naval-grid-line" }, board);
    if (i === 10) continue;
    text(String.fromCharCode(65 + i), { x: point + 14, y: 16, class: "naval-coord" }, board);
    text(String(i + 1), { x: 12, y: point + 18, class: "naval-coord" }, board);
  }
  const place = (node, column, row, columns = 1) => {
    for (const [name, value] of Object.entries({ x: 24 + column * 28, y: 24 + row * 28, width: columns * 28, height: 28 })) node.setAttribute(name, value);
    node.removeAttribute("role");
    node.removeAttribute("aria-label");
    board.append(node);
  };
  if (showFleet) fleet.forEach((ship, index) => place(fleetShip(ship.id), [1, 4, 1, 5, 0][index], index * 2 + 1, ship.size));
  for (const [column, row, hit] of [[2, 1, true], [3, 1, true], [5, 3, true], [7, 0, false], [8, 6, false], [4, 8, false]]) place(navalMarker(hit), column, row);
  return board;
}

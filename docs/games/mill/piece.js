import { svgElement as svg } from "../../js/ui/svg.js";

export const millPoints = [22, 66, 110].flatMap(inset => {
  const far = 320 - inset;
  return [[inset, inset], [160, inset], [far, inset], [far, 160], [far, far], [160, far], [inset, far], [inset, 160]];
});

export function millPiece(white = false) {
  const piece = svg("svg", { viewBox: "0 0 40 40", class: `mill-piece${white ? " mill-white" : ""}`, role: "img",
    "aria-label": `Pedina ${white ? "bianca" : "nera"}` });
  // Turned like the checkers pieces: a rim below, two grooves with a lit edge, light from the top left.
  const light = `mill-light-${white ? "white" : "black"}`;
  const gradient = svg("linearGradient", { id: light, x1: .2, y1: .1, x2: .8, y2: .9 }, piece);
  svg("stop", { offset: 0, class: "mill-shine" }, gradient);
  svg("stop", { offset: .45, "stop-color": "#fff", "stop-opacity": 0 }, gradient);
  svg("stop", { offset: .46, "stop-color": "#000", "stop-opacity": 0 }, gradient);
  svg("stop", { offset: 1, class: "mill-shade" }, gradient);
  svg("circle", { cx: 20, cy: 22.2, r: 17.4, class: "mill-shadow" }, piece);
  svg("circle", { cx: 20, cy: 20.4, r: 17.4, class: "mill-rim" }, piece);
  svg("circle", { cx: 20, cy: 19, r: 17, class: "mill-disc" }, piece);
  for (const r of [8.8, 13.5]) {
    svg("circle", { cx: 20, cy: 19, r, class: "mill-groove" }, piece);
    svg("circle", { cx: 20, cy: 19, r: r + 1.1, class: "mill-lip" }, piece);
  }
  svg("circle", { cx: 20, cy: 19, r: 17, fill: `url(#${light})` }, piece);
  return piece;
}

export function millBoard(pieces = []) {
  const board = svg("svg", { viewBox: "0 0 320 320", class: "mill-board", role: "img", "aria-label": "Mulino: tavoliere a 24 punti" });
  svg("rect", { x: 1, y: 1, width: 318, height: 318, rx: 12, class: "mill-wood" }, board);
  const lines = svg("g", { class: "mill-lines" }, board);
  for (const inset of [22, 66, 110]) svg("rect", { x: inset, y: inset, width: 320 - 2 * inset, height: 320 - 2 * inset }, lines);
  svg("path", { d: "M160 22v88M210 160h88M160 210v88M22 160h88" }, lines);
  for (const [cx, cy] of millPoints) svg("circle", { cx, cy, r: 3, class: "mill-point" }, board);
  for (const { point, white } of pieces) {
    const [x, y] = millPoints[point];
    const piece = millPiece(white);
    for (const [name, value] of Object.entries({ x: x - 15, y: y - 15, width: 30, height: 30 })) piece.setAttribute(name, value);
    piece.removeAttribute("role");
    piece.removeAttribute("aria-label");
    board.append(piece);
  }
  return board;
}

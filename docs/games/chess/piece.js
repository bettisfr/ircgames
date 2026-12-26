const shapes = {
  p: {
    body: "M24 7a6.5 6.5 0 0 1 4.3 11.4c3.1 3.5 3.7 8.2 6.9 12.2h1.3l2 5.3v4H9.5v-4l2-5.3h1.3c3.2-4 3.8-8.7 6.9-12.2A6.5 6.5 0 0 1 24 7Z",
    detail: "M13 31h22M11 36h26",
  },
  r: {
    body: "M10 8h7v5h4V8h6v5h4V8h7v12l-6 4 2.5 7H36l2.5 5v4h-29v-4l2.5-5h1.5l2.5-7-6-4Z",
    detail: "M11 19h26M16 24h16M13 31h22M11 36h26",
  },
  n: {
    body: "M14 31c2-7 12-10 12-16l-7 3-4 7-7-3 2-7 7-6 1-5 5 5c10 0 14 8 13 22h1l2 5v4H10v-4l2-5Z",
    detail: "M15 31h21M11 36h27M17.5 15h.1M16 19l-4 2",
  },
  b: {
    body: "M24 5c2.4 0 3.4 2.4 2.2 4.1 4.2 3.3 7 6.8 7 11 0 3.3-1.6 6.1-4.4 7.6l2.6 3.3H36l2.5 5v4h-29v-4l2.5-5h4.6l2.6-3.3a8.6 8.6 0 0 1-4.4-7.6c0-4.2 2.8-7.7 7-11C20.6 7.4 21.6 5 24 5Z",
    detail: "m22.5 13 5 6M16.5 31h15M11 36h26",
  },
  q: {
    body: "m11.5 14 7 6 3.4-11h4.2l3.4 11 7-6 3 2-6 14.8H36l2.5 5.2v4h-29v-4l2.5-5.2h2.5L8.5 16Z",
    detail: "M14 31h20M11 36h26",
    dots: [[8, 13], [24, 7], [40, 13]],
  },
  k: {
    body: "M24 15c3.7-5.3 13-4.5 14 1.5.8 4.6-4.5 8-7.4 14.5H36l2.5 5v4h-29v-4l2.5-5h5.4C14.5 24.5 9.2 21.1 10 16.5c1-6 10.3-6.8 14-1.5Z",
    detail: "M17.5 31h13M11 36h26",
    cross: "M24 3.5v11M19.5 7.5h9",
  },
};

const namespace = "http://www.w3.org/2000/svg";

export function chessPiece(type, color) {
  const shape = shapes[type];
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("class", `chess-piece chess-piece-${color}`);
  svg.setAttribute("viewBox", "0 0 48 45");
  svg.setAttribute("aria-hidden", "true");
  // The king's cross: its outline first, then the piece's own color.
  for (const part of shape.cross ? ["piece-cross-edge", "piece-cross"] : []) {
    const cross = document.createElementNS(namespace, "path");
    cross.setAttribute("class", part);
    cross.setAttribute("d", shape.cross);
    svg.append(cross);
  }
  const body = document.createElementNS(namespace, "path");
  body.setAttribute("class", "piece-body");
  body.setAttribute("d", shape.body);
  svg.append(body);
  const detail = document.createElementNS(namespace, "path");
  detail.setAttribute("class", "piece-detail");
  detail.setAttribute("d", shape.detail);
  svg.append(detail);
  for (const [x, y] of shape.dots ?? []) {
    const dot = document.createElementNS(namespace, "circle");
    dot.setAttribute("class", "piece-body");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
    dot.setAttribute("r", "2.5");
    svg.append(dot);
  }
  return svg;
}

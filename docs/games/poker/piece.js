import { svgElement as svg, svgText as text } from "../../js/ui/svg.js";

export function pokerChip(value) {
  if (![1, 5, 25, 100, 500].includes(value)) throw new RangeError("Unknown chip");
  const chip = svg("svg", { viewBox: "0 0 64 64", class: `poker-chip poker-chip-${value}`, role: "img", "aria-label": `Fiche ${value}` });
  svg("circle", { cx: 32, cy: 32, r: 29, class: "poker-chip-body" }, chip);
  svg("circle", { cx: 32, cy: 32, r: 25, class: "poker-chip-edge" }, chip);
  svg("circle", { cx: 32, cy: 32, r: 19, class: "poker-chip-center" }, chip);
  text(String(value), { x: 32, y: 37, class: "poker-chip-value" }, chip);
  return chip;
}

export function pokerButton(label = "D") {
  if (!["D", "SB", "BB"].includes(label)) throw new RangeError("Unknown poker button");
  const names = { D: "Dealer", SB: "Small blind", BB: "Big blind" };
  const button = svg("svg", { viewBox: "0 0 64 64", class: "poker-button", role: "img", "aria-label": names[label] });
  svg("circle", { cx: 32, cy: 32, r: 28, class: "poker-button-body" }, button);
  svg("circle", { cx: 32, cy: 32, r: 23, class: "poker-button-ring" }, button);
  text(label, { x: 32, y: 38, class: "poker-button-label" }, button);
  return button;
}

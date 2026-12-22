// The players round the table, for every game: one line each with an optional mark (a
// team letter, a game's piece), the name, a slot for a flag and a count. The seat to
// move lights up, so no "your turn" line is needed. Styles in assets/seats.css.
import { element } from "./controls.js";

// entries: in the order shown, each { name, title, mark, markLabel, team, flag, count,
// countLabel, active, className }; mark is text (a team letter) or a node (a piece).
// arrow: how play goes round, "↺" for four, "⇄" for two. Returns the round and the
// line items in the order of the entries.
export function seatRound(entries, arrow) {
  const round = element("div", "", "seat-round");
  const list = element("ul", "", "seat-list");
  const items = entries.map(entry => {
    const item = element("li", "", entry.className ?? "");
    if (entry.active) {
      item.classList.add("seat-active");
      item.setAttribute("aria-current", "true");
    }
    if (entry.mark !== undefined) {
      const mark = element("span", typeof entry.mark === "string" ? entry.mark : "",
        `seat-mark${typeof entry.mark === "string" ? " seat-mark-letter" : ""}`);
      if (typeof entry.mark !== "string" && entry.mark) mark.append(entry.mark);
      if (entry.markLabel) {
        mark.title = entry.markLabel;
        mark.setAttribute("aria-label", entry.markLabel);
      }
      item.append(mark);
    } else item.classList.add("seat-unmarked");
    const name = element("strong", entry.name, "seat-name");
    name.title = entry.title ?? entry.name;
    const slot = element("span", "", "seat-flag-slot");
    if (entry.flag) slot.append(entry.flag);
    const count = element("span", entry.count === undefined ? "" : String(entry.count), "seat-count");
    if (entry.countLabel) {
      count.title = entry.countLabel;
      count.setAttribute("aria-label", entry.countLabel);
    }
    item.append(name, slot, count);
    return item;
  });
  list.append(...items);
  const way = element("span", arrow, "seat-round-arrow");
  way.setAttribute("aria-hidden", "true");
  round.append(list, way);
  return { round, items };
}

// Which way play goes round a table for four: a curved arrow in each of the felt's
// corners, the first named by label. Goes in the round; styles in games/cards/felt.css.
export function turnWay(clockwise, label) {
  return ["top-left", "top-right", "bottom-right", "bottom-left"].map(corner => {
    const arrow = element("span", "", `turn-way turn-way-${corner} turn-way-${clockwise ? "clockwise" : "anticlockwise"}`);
    arrow.title = label;
    if (corner === "top-left") {
      arrow.setAttribute("role", "img");
      arrow.setAttribute("aria-label", label);
    } else arrow.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 21C4 12 10 6 20 6M15 1.5 20 6 15 10.5");
    svg.append(path);
    arrow.append(svg);
    return arrow;
  });
}

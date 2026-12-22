import { createCardFace } from "./cards/piacentine.js";
import { createFrenchCard, createFrenchJoker } from "./cards/french.js";
import { dominoTile } from "../games/domino/piece.js";
import { millBoard } from "../games/mill/piece.js";
import { navalBoard } from "../games/battleship/piece.js";
import { pokerChip } from "../games/poker/piece.js";
import { svgElement as svg } from "./ui/svg.js";

// Catalog entries only: these games do not yet have rules or playable tables.
export const plannedGames = [
];

const italianCards = {
  traversone: [["swords", 8], ["cups", 1], ["coins", 3]],
};
const frenchCards = {
  "scala-40": [["spades", 8], ["spades", 9], ["spades", 10]],
  ramino: [["hearts", 12], ["diamonds", 12], ["clubs", 12]],
  burraco: [["hearts", 5], ["hearts", 6]],
  "texas-holdem": [["spades", 1], ["hearts", 13]],
  poker: [["spades", 10], ["spades", 11], ["spades", 12], ["spades", 13], ["spades", 1]],
};

export function plannedGamePreview(id) {
  const preview = document.createElement("div");
  preview.className = `game-art planned-preview preview-${id}`;
  preview.setAttribute("aria-hidden", "true");
  if (id === "domino") {
    const cover = svg("svg", { viewBox: "-6 0 192 124", class: "domino-cover", "aria-hidden": "true" });
    const tiles = [[6, 6, 7, 17, -14], [3, 5, 65, 9, 4], [0, 4, 123, 17, 17]];
    for (const [first, second, x, y, angle] of tiles) {
      const group = svg("g", { transform: `translate(${x} ${y}) rotate(${angle} 24 48)` }, cover);
      svg("rect", { x: 2, y: 4, width: 45, height: 93, rx: 7, fill: "#211b25", opacity: .24 }, group);
      group.append(...dominoTile(first, second).children);
    }
    preview.append(cover);
  } else if (id === "mill") {
    preview.append(millBoard([
      ...[0, 7, 9, 13, 16].map(point => ({ point, white: true })),
      ...[2, 3, 11, 14, 21].map(point => ({ point, white: false })),
    ]));
  } else if (id === "battleship") {
    preview.append(navalBoard());
  } else {
    const fan = document.createElement("div");
    fan.className = "planned-card-fan";
    for (const [suit, rank] of italianCards[id] ?? frenchCards[id] ?? []) {
      const card = italianCards[id] ? createCardFace(suit, rank) : createFrenchCard(suit, rank);
      card.classList.add("mini-card");
      fan.append(card);
    }
    if (id === "burraco") {
      const joker = createFrenchJoker(true);
      joker.classList.add("mini-card");
      fan.append(joker);
    }
    preview.append(fan);
    if (id === "texas-holdem" || id === "poker") {
      const chip = pokerChip(id === "poker" ? 5 : 100);
      chip.classList.add("planned-chip");
      preview.append(chip);
    }
  }
  return preview;
}

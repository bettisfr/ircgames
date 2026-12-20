import { createCardFace } from "./cards/piacentine.js";
import { createFrenchCard, createFrenchJoker } from "./cards/french.js";
import { dominoTile } from "../games/domino/piece.js";
import { millBoard } from "../games/mill/piece.js";
import { navalBoard } from "../games/battleship/piece.js";
import { pokerChip } from "../games/poker/piece.js";

// Catalog entries only: these games do not yet have rules or playable tables.
export const plannedGames = [
  { id: "domino", category: "board", planned: true },
  { id: "mill", category: "board", planned: true },
  { id: "battleship", category: "board", planned: true },
  { id: "rubamazzo", category: "card", planned: true },
  { id: "asso-pigliatutto", category: "card", planned: true },
  { id: "traversone", category: "card", planned: true },
  { id: "scala-40", category: "card", planned: true },
  { id: "ramino", category: "card", planned: true },
  { id: "burraco", category: "card", planned: true },
  { id: "texas-holdem", category: "card", planned: true },
  { id: "poker", category: "card", planned: true },
];

const italianCards = {
  rubamazzo: [["coins", 7], ["cups", 1], ["swords", 3]],
  "asso-pigliatutto": [["clubs", 4], ["coins", 1]],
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
    for (const [first, second] of [[6, 6], [3, 5], [0, 4]]) preview.append(dominoTile(first, second));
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

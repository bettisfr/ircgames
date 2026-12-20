import { element } from "./ui/controls.js";
import { createFrenchCard } from "./cards/french.js";
import { dominoTile } from "../games/domino/piece.js";
import { millPiece, millBoard } from "../games/mill/piece.js";
import { fleet, fleetShip, navalBoard, navalMarker } from "../games/battleship/piece.js";
import { pokerChip, pokerButton } from "../games/poker/piece.js";

function sample(node, caption, className = "") {
  const figure = element("figure", "", `artwork-piece ${className}`.trim());
  figure.append(node, element("figcaption", caption));
  return figure;
}

export function renderPlannedArtwork() {
  const domino = document.querySelector("#domino-set");
  for (let first = 0; first <= 6; first++) for (let second = first; second <= 6; second++) {
    domino.append(sample(dominoTile(first, second), `${first}–${second}`));
  }
  document.querySelector("#domino-back").append(sample(dominoTile(0, 0, true), "Back"));

  const mill = document.querySelector("#mill-artwork");
  mill.append(sample(millBoard([
    ...[0, 7, 9, 13, 16].map(point => ({ point, white: true })),
    ...[2, 3, 11, 14, 21].map(point => ({ point, white: false })),
  ]), "24 intersections · example position", "artwork-board-example"));
  const reserves = element("div", "", "artwork-sample");
  for (const white of [true, false]) {
    reserves.append(element("h3", `9 ${white ? "white" : "black"} pieces`));
    const row = element("div", "", "mill-reserve");
    for (let i = 0; i < 9; i++) row.append(millPiece(white));
    reserves.append(row);
  }
  mill.append(reserves);

  const naval = document.querySelector("#naval-artwork");
  for (const own of [true, false]) naval.append(sample(navalBoard(own), own ? "Your fleet" : "Shot grid", "artwork-board-example"));
  const ships = document.querySelector("#fleet-samples");
  for (const ship of fleet) ships.append(sample(fleetShip(ship.id), `${ship.name} · ${ship.size}`, "artwork-ship-example"));
  const markers = document.querySelector("#naval-markers");
  markers.append(sample(navalMarker(), "Miss"), sample(navalMarker(true), "Hit"), sample(fleetShip("destroyer", true), "Sunk", "artwork-sunk-example"));

  const poker = document.querySelector("#poker-pieces");
  for (const value of [1, 5, 25, 100, 500]) poker.append(sample(pokerChip(value), String(value)));
  for (const label of ["D", "SB", "BB"]) {
    const node = pokerButton(label);
    poker.append(sample(node, node.getAttribute("aria-label")));
  }
  const community = document.querySelector("#poker-community");
  for (const [index, [suit, rank]] of [["hearts", 10], ["clubs", 10], ["spades", 2], ["diamonds", 13], ["spades", 1]].entries()) {
    community.append(sample(createFrenchCard(suit, rank), index < 3 ? "Flop" : index === 3 ? "Turn" : "River", "deck-card"));
  }
  const combinations = document.querySelector("#card-combinations");
  for (const [label, cards] of [
    ["Run", [["spades", 8], ["spades", 9], ["spades", 10]]],
    ["Set", [["hearts", 12], ["diamonds", 12], ["clubs", 12]]],
    ["Seven-card run", Array.from({ length: 7 }, (_, i) => ["hearts", i + 3])],
  ]) {
    const group = element("div", "", "artwork-sample");
    group.append(element("h3", label));
    const row = element("div", "", "artwork-card-samples");
    for (const [suit, rank] of cards) {
      const card = createFrenchCard(suit, rank);
      row.append(sample(card, card.getAttribute("aria-label"), "deck-card"));
    }
    group.append(row);
    combinations.append(group);
  }
}

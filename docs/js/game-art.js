import { chessPiece } from "../games/chess/piece.js";
import { initial as checkersInitial, squareAt } from "../games/checkers/rules.js";
import { connectFourDisc } from "../games/connect-four/piece.js";
import { plannedGamePreview } from "./catalog-planned.js";

import { createCardFace } from "./cards/piacentine.js";

export function gamePreview(id, game) {
  if (game.preview) return game.preview();
  if (["domino", "mill", "battleship", "traversone", "scala-40", "ramino", "burraco"].includes(id)) return plannedGamePreview(id);
  const preview = document.createElement("div");
  preview.className = `game-art preview-${id}`;
  preview.setAttribute("aria-hidden", "true");
  const positions = id === "checkers" ? checkersPreview : boardPreviews[id];
  if (positions) {
    const board = document.createElement("div");
    board.className = "mini-board";
    const size = id === "connect-four" ? 7 : 8;
    const rows = id === "connect-four" ? 6 : size;
    board.style.setProperty("--size", size);
    for (let i = 0; i < size * rows; i++) {
      const cell = document.createElement("span");
      cell.className = "mini-square";
      if (id === "checkers" || id === "chess") {
        const row = Math.floor(i / size);
        const column = i % size;
        const dark = id === "checkers" ? squareAt(row, column) > 0 : (row + column) % 2 !== 0;
        cell.classList.add(dark ? "mini-dark" : "mini-light");
      }
      if (positions[i] && id === "chess") {
        const [color, piece] = positions[i];
        cell.append(chessPiece(piece, color));
      } else if (positions[i] && id === "connect-four") {
        cell.append(connectFourDisc(positions[i] === "light"));
      } else if (positions[i]) {
        const disc = document.createElement("span");
        disc.className = positions[i] === "light" ? "disc light" : "disc";
        cell.append(disc);
      }
      board.append(cell);
    }
    preview.append(board);
  } else {
    for (const [rank, suit] of cardPreviews[id]) {
      const card = createCardFace(suit, rank);
      card.classList.add("mini-card");
      preview.append(card);
    }
  }
  return preview;
}

const boardPreviews = {
  chess: { 0: "br", 4: "bk", 13: "bp", 14: "bp", 18: "bn", 28: "bp", 35: "wp", 37: "wb",
    45: "wn", 48: "wp", 54: "wp", 55: "wp", 58: "wq", 62: "wk", 63: "wr" },
  othello: { 27: "light", 28: "dark", 35: "dark", 36: "light" },
  "connect-four": { 24: "light", 30: "light", 31: "dark", 32: "dark",
    36: "light", 37: "dark", 38: "light", 39: "dark", 40: "light" },
};
const checkersPreview = {};
const startingCheckers = checkersInitial().squares;
for (let index = 0; index < 64; index++) {
  const square = squareAt(Math.floor(index / 8), index % 8);
  const piece = startingCheckers[square - 1];
  if (piece === "b" || piece === "w") checkersPreview[index] = piece === "w" ? "light" : "dark";
}

const cardPreviews = {
  briscola: [[3, "coins"], [1, "swords"]],
  tressette: [[2, "cups"], [3, "coins"]],
  scopa: [[7, "coins"], [4, "clubs"]],
  scopone: [[1, "clubs"], [7, "coins"], [5, "swords"]],
  rubamazzo: [[7, "coins"], [1, "cups"], [3, "swords"]],
  "asso-pigliatutto": [[4, "clubs"], [1, "coins"]],
  "scopa-dassi": [[1, "coins"], [7, "clubs"]],
};

import { chessPiece } from "../games/chess/piece.js";
import { checkers, squareAt } from "../games/checkers/index.js";

import { suitIcon } from "./cards/piacentine.js";

export function gamePreview(id, game) {
  if (game.preview) return game.preview();
  const preview = document.createElement("div");
  preview.className = `game-art preview-${id}`;
  preview.setAttribute("aria-hidden", "true");
  const positions = id === "checkers" ? checkersPreview : boardPreviews[id];
  if (positions) {
    const board = document.createElement("div");
    board.className = "mini-board";
    const size = id === "go" ? 19 : 8;
    board.style.setProperty("--size", size);
    for (let i = 0; i < size * size; i++) {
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
      } else if (positions[i]) {
        const disc = document.createElement("span");
        disc.className = positions[i] === "light" ? "disc light" : "disc";
        cell.append(disc);
      }
      if (id === "go" && [3, 9, 15].includes(i % size) && [3, 9, 15].includes(Math.floor(i / size))) {
        cell.classList.add("mini-hoshi");
      }
      board.append(cell);
    }
    preview.append(board);
  } else {
    for (const [rank, suit] of cardPreviews[id]) {
      const card = document.createElement("span");
      card.className = "mini-card";
      card.textContent = rank;
      card.dataset.suit = suit;
      card.append(suitIcon(suit));
      preview.append(card);
    }
  }
  return preview;
}

const boardPreviews = {
  chess: { 0: "br", 4: "bk", 13: "bp", 14: "bp", 18: "bn", 28: "bp", 35: "wp", 37: "wb",
    45: "wn", 48: "wp", 54: "wp", 55: "wp", 58: "wq", 62: "wk", 63: "wr" },
  othello: { 27: "light", 28: "dark", 35: "dark", 36: "light" },
  go: { 60: "dark", 61: "light", 77: "light", 79: "dark", 103: "dark", 119: "light", 180: "dark", 183: "light", 227: "dark", 300: "light" },
};
const checkersPreview = {};
const startingCheckers = checkers.initial().squares;
for (let index = 0; index < 64; index++) {
  const square = squareAt(Math.floor(index / 8), index % 8);
  const piece = startingCheckers[square - 1];
  if (piece === "b" || piece === "w") checkersPreview[index] = piece === "w" ? "light" : "dark";
}

const cardPreviews = {
  briscola: [["3", "coins"], ["A", "swords"]],
  tressette: [["2", "cups"], ["3", "coins"]],
  scopa: [["7", "coins"], ["4", "clubs"]],
  scopone: [["A", "clubs"], ["7", "coins"], ["5", "swords"]],
};

import { games } from "./games/index.js?v=catalog-order";
import { chessPiece } from "./games/chess-piece.js";
import { squareAt } from "./games/checkers.js?v=artwork";
import { nicknamePattern } from "./session.js?v=turns";

const lists = {
  board: document.querySelector("#board-games"),
  card: document.querySelector("#card-games"),
};
const profile = document.querySelector("#profile");
const input = document.querySelector("#nickname");
const status = document.querySelector("#profile-status");
input.value = sessionStorage.getItem("nick") || "";

function saveNickname() {
  const name = input.value.trim().toLowerCase();
  if (name && !new RegExp(`^${nicknamePattern}$`).test(name)) {
    status.textContent = "Use 3–16 letters, numbers or hyphens, starting with a letter.";
    input.focus();
    return false;
  }
  if (name !== sessionStorage.getItem("nick")) {
    sessionStorage.removeItem("room");
    if (name) sessionStorage.setItem("nick", name);
    else sessionStorage.removeItem("nick");
  }
  input.value = name;
  return true;
}

profile.onsubmit = event => {
  event.preventDefault();
  if (saveNickname()) status.textContent = "Nickname saved for this tab.";
};

const suitArtwork = {
  coins: "M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26Zm0 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4 3 4-3 4-3-4Z",
  cups: "M6 5h20v7c0 5-4 9-8 10v4h6v3H8v-3h6v-4c-4-1-8-5-8-10Z",
  swords: "m24 3 5 0 0 5-14 14-4-4L24 3ZM7 17l8 8-2 2-2-2-5 5-4-4 5-5-2-2Z",
  clubs: "M23 3c3-2 7 2 5 5L15 25l-5-5L23 3ZM8 21l4 4-5 5-4-4Z",
};

function cardSuit(suit) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("class", `card-suit suit-${suit}`);
  icon.setAttribute("viewBox", "0 0 32 32");
  const path = document.createElementNS(namespace, "path");
  path.setAttribute("d", suitArtwork[suit]);
  path.setAttribute("fill-rule", "evenodd");
  icon.append(path);
  return icon;
}

function gamePreview(id) {
  const preview = document.createElement("div");
  preview.className = `game-art preview-${id}`;
  preview.setAttribute("aria-hidden", "true");
  const positions = id === "checkers" ? checkersPreview : boardPreviews[id];
  if (positions) {
    const board = document.createElement("div");
    board.className = "mini-board";
    const size = id === "go" ? 9 : 8;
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
      board.append(cell);
    }
    preview.append(board);
  } else {
    for (const [rank, suit] of cardPreviews[id]) {
      const card = document.createElement("span");
      card.className = "mini-card";
      card.textContent = rank;
      card.append(cardSuit(suit));
      preview.append(card);
    }
  }
  return preview;
}

const boardPreviews = {
  chess: { 0: "br", 4: "bk", 13: "bp", 14: "bp", 18: "bn", 28: "bp", 35: "wp", 37: "wb",
    45: "wn", 48: "wp", 54: "wp", 55: "wp", 58: "wq", 62: "wk", 63: "wr" },
  othello: { 27: "light", 28: "dark", 35: "dark", 36: "light" },
  go: { 20: "dark", 29: "light", 31: "dark", 39: "light", 41: "dark", 49: "light", 57: "dark" },
};
const checkersPreview = {};
const startingCheckers = games.checkers.initial().squares;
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

const planned = [
  { id: "briscola", title: "Briscola", category: "card", modes: { duel: { label: "1vs1" }, teams: { label: "2vs2" } } },
  { id: "tressette", title: "Tressette", category: "card", modes: { duel: { label: "1vs1" }, teams: { label: "2vs2" } } },
  { id: "scopa", title: "Scopa", category: "card", modes: { duel: { label: "1vs1" } } },
  { id: "scopone", title: "Scopone scientifico", category: "card", modes: { teams: { label: "2vs2" } } },
];

const upcoming = planned.filter(game => !Object.hasOwn(games, game.id));
for (const [id, game] of [...Object.entries(games), ...upcoming.map(game => [game.id, game])]) {
  const playable = Object.hasOwn(games, id);
  const item = document.createElement("li");
  const card = document.createElement(playable ? "a" : "article");
  card.className = "game-card";
  if (playable) {
    card.href = `./play.html#${encodeURIComponent(id)}`;
    card.onclick = event => {
      if (!saveNickname()) event.preventDefault();
    };
  }
  card.append(game.preview ? game.preview() : gamePreview(id));

  const details = document.createElement("div");
  details.className = "game-card-details";
  const title = document.createElement("h2");
  title.textContent = game.title;
  const modes = document.createElement("span");
  modes.className = "game-mode";
  modes.textContent = Object.values(game.modes).map(mode => mode.label).join(" · ");
  const action = document.createElement("span");
  action.className = playable ? "game-play" : "game-planned";
  action.textContent = playable ? "Play" : "Planned";
  const meta = document.createElement("div");
  meta.className = "game-meta";
  meta.append(modes, action);
  details.append(title, meta);
  card.append(details);
  item.append(card);
  lists[game.category].append(item);
}

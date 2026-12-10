import { games } from "./games/index.js?v=sections";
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

function plannedPreview(id) {
  const preview = document.createElement("div");
  preview.className = `game-art preview-${id}`;
  preview.setAttribute("aria-hidden", "true");
  const positions = boardPreviews[id];
  if (positions) {
    const board = document.createElement("div");
    board.className = "mini-board";
    const size = id === "go" ? 9 : 8;
    board.style.setProperty("--size", size);
    for (let i = 0; i < size * size; i++) {
      const cell = document.createElement("span");
      cell.className = "mini-square";
      if (positions[i]) {
        const disc = document.createElement("span");
        disc.className = positions[i] === "light" ? "disc light" : "disc";
        if (id === "chess") {
          disc.className = "mini-piece";
          disc.textContent = positions[i];
        }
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
      const symbol = document.createElement("strong");
      symbol.textContent = suit;
      card.append(symbol);
      preview.append(card);
    }
  }
  return preview;
}

const boardPreviews = {
  chess: { 3: "♛", 4: "♚", 11: "♟", 13: "♟", 27: "♞", 36: "♘", 50: "♙", 52: "♙", 59: "♕", 60: "♔" },
  checkers: { 10: "dark", 12: "dark", 14: "dark", 17: "dark", 19: "dark", 21: "dark",
    42: "light", 44: "light", 46: "light", 49: "light", 51: "light", 53: "light" },
  othello: { 27: "light", 28: "dark", 35: "dark", 36: "light" },
  go: { 20: "dark", 29: "light", 31: "dark", 39: "light", 41: "dark", 49: "light", 57: "dark" },
};

const cardPreviews = {
  briscola: [["3", "◉"], ["A", "⚔︎"]],
  tressette: [["2", "♣"], ["3", "◉"]],
  scopa: [["7", "◉"], ["4", "♣"]],
  scopone: [["A", "♣"], ["7", "◉"], ["5", "⚔︎"]],
};

const planned = [
  { id: "chess", title: "Chess", category: "board", modes: { duel: { label: "1vs1" } } },
  { id: "checkers", title: "Italian checkers", category: "board", modes: { duel: { label: "1vs1" } } },
  { id: "othello", title: "Othello", category: "board", modes: { duel: { label: "1vs1" } } },
  { id: "go", title: "Go", category: "board", modes: { duel: { label: "1vs1" } } },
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
  card.append(game.preview ? game.preview() : plannedPreview(id));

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

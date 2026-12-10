import { games } from "./games/index.js?v=library";
import { nicknamePattern } from "./session.js";

const list = document.querySelector("#games");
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
  if (id === "othello") {
    const board = document.createElement("div");
    board.className = "mini-board";
    for (let i = 0; i < 64; i++) {
      const cell = document.createElement("span");
      cell.className = "mini-square";
      if ([27, 28, 35, 36].includes(i)) {
        const disc = document.createElement("span");
        disc.className = [27, 36].includes(i) ? "disc light" : "disc";
        cell.append(disc);
      }
      board.append(cell);
    }
    preview.append(board);
  } else {
    for (const [rank, suit] of [["3", "◉"], ["A", "⚔︎"]]) {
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

const planned = [
  { id: "othello", title: "Othello", modes: { duel: { label: "1vs1" } } },
  { id: "briscola", title: "Briscola", modes: { teams: { label: "2vs2" } } },
];

for (const [id, game] of [...Object.entries(games), ...planned.map(game => [game.id, game])]) {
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
  list.append(item);
}

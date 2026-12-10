import { games } from "../games/index.js?v=final-card-scores";
import { gamePreview } from "./game-art.js?v=connect-four-playable";
import { nicknamePattern } from "./session.js";
import { labelWithIcon } from "./ui/controls.js";

const lists = {
  board: document.querySelector("#board-games"),
  card: document.querySelector("#card-games"),
};
const profile = document.querySelector("#profile");
const input = document.querySelector("#nickname");
const status = document.querySelector("#profile-status");
input.value = sessionStorage.getItem("nick") || "";
labelWithIcon(profile.querySelector("button"), "Save", "save");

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

for (const [id, game] of Object.entries(games)) {
  const item = document.createElement("li");
  const card = document.createElement("a");
  card.className = "game-card";
  card.href = `./play.html#${encodeURIComponent(id)}`;
  card.onclick = event => {
    if (!saveNickname()) event.preventDefault();
  };
  card.append(gamePreview(id, game));

  const details = document.createElement("div");
  details.className = "game-card-details";
  const title = document.createElement("h2");
  title.textContent = game.title;
  const modes = document.createElement("span");
  modes.className = "game-mode";
  modes.textContent = Object.values(game.modes).map(mode => mode.label).join(" · ");
  const action = document.createElement("span");
  action.className = "game-play";
  labelWithIcon(action, "Play", "play");
  const meta = document.createElement("div");
  meta.className = "game-meta";
  meta.append(modes, action);
  details.append(title, meta);
  card.append(details);
  item.append(card);
  lists[game.category].append(item);
}

import { games } from "./games/index.js";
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

for (const [id, game] of Object.entries(games)) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = `./play.html#${encodeURIComponent(id)}`;
  link.className = "game-card";
  link.onclick = event => {
    if (!saveNickname()) event.preventDefault();
  };
  if (game.preview) link.append(game.preview());

  const details = document.createElement("div");
  details.className = "game-card-details";
  const title = document.createElement("h2");
  title.textContent = game.title;
  const modes = document.createElement("span");
  modes.textContent = Object.values(game.modes).map(mode => mode.label).join(" · ");
  details.append(title, modes);
  link.append(details);
  item.append(link);
  list.append(item);
}

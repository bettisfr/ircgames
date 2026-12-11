import { games } from "../games/index.js?v=i18n-cache";
import { gamePreview } from "./game-art.js?v=i18n-cache";
import { nicknamePattern } from "./session.js?v=i18n-cache";
import { labelWithIcon } from "./ui/controls.js?v=i18n-cache";
import { onLanguageChange, t } from "./i18n.js?v=i18n-cache";
import { readableName } from "./names.js?v=i18n-cache";

const lists = {
  board: document.querySelector("#board-games"),
  card: document.querySelector("#card-games"),
};
const profile = document.querySelector("#profile");
const input = document.querySelector("#nickname");
const status = document.querySelector("#profile-status");
// A new player gets a readable name to keep or change; it is saved on the way to a game.
let suggested = sessionStorage.getItem("nick") ? null : readableName();
input.value = sessionStorage.getItem("nick") || suggested;
let profileMessage = "";

function saveNickname() {
  const name = input.value.trim().toLowerCase();
  if (name && !new RegExp(`^${nicknamePattern}$`).test(name)) {
    showStatus("profile.invalid");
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
  if (saveNickname()) showStatus("profile.saved");
};

function showStatus(key) {
  profileMessage = key;
  status.textContent = key ? t(key) : "";
}

function listGames() {
  if (suggested !== null && input.value === suggested) input.value = suggested = readableName();
  labelWithIcon(profile.querySelector("button"), t("profile.save"), "save");
  showStatus(profileMessage);
  for (const list of Object.values(lists)) list.replaceChildren();
  for (const [id, game] of Object.entries(games)) addGame(id, game);
}

function addGame(id, game) {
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
  title.textContent = t(`game.${id}`);
  const modes = document.createElement("span");
  modes.className = "game-mode";
  modes.textContent = Object.values(game.modes).map(mode => mode.label).join(" · ");
  const action = document.createElement("span");
  action.className = "game-play";
  labelWithIcon(action, t("catalog.play"), "play");
  const meta = document.createElement("div");
  meta.className = "game-meta";
  meta.append(modes, action);
  details.append(title, meta);
  card.append(details);
  item.append(card);
  lists[game.category].append(item);
}

listGames();
onLanguageChange(listGames);

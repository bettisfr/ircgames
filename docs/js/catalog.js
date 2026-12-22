import { webGames as games } from "../games/web.js";
import { gamePreview } from "./game-art.js";
import { plannedGames, plannedGamePreview } from "./catalog-planned.js";
import { nicknamePattern, rememberNick, rememberedNick } from "./session.js";
import { labelWithIcon } from "./ui/controls.js";
import { modeLabel, onLanguageChange, t } from "./i18n.js";
import { readableName } from "./names.js";

const lists = {
  board: document.querySelector("#board-games"),
  card: document.querySelector("#card-games"),
};
const profile = document.querySelector("#profile");
const input = document.querySelector("#nickname");
const status = document.querySelector("#profile-status");
// A new player gets a readable name to keep or change; it is saved on the way to a
// game, and remembered in this browser for the next visit.
const known = sessionStorage.getItem("nick") || rememberedNick();
if (known) sessionStorage.setItem("nick", known);
let suggested = known ? null : readableName();
input.value = known || suggested;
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
  rememberNick(name);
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
  for (const game of plannedGames) addGame(game.id, game);
}

function addGame(id, game) {
  const item = document.createElement("li");
  item.dataset.game = id;
  const card = document.createElement(game.planned ? "article" : "a");
  card.className = `game-card${game.planned ? " game-card-planned" : ""}`;
  if (!game.planned) {
    card.href = `./play.html#${encodeURIComponent(id)}`;
    card.onclick = event => {
      if (!saveNickname()) event.preventDefault();
    };
  }
  card.append(game.planned ? plannedGamePreview(id) : gamePreview(id, game));

  const details = document.createElement("div");
  details.className = "game-card-details";
  const title = document.createElement("h2");
  title.textContent = t(`game.${id}`);
  const modes = document.createElement("span");
  modes.className = game.planned ? "game-planned" : "game-modes";
  if (game.planned) modes.textContent = t("catalog.comingSoon");
  else for (const mode of Object.values(game.modes)) {
    const badge = document.createElement("span");
    badge.className = "game-mode";
    badge.textContent = modeLabel(mode);
    modes.append(badge);
  }
  const meta = document.createElement("div");
  meta.className = "game-meta";
  meta.append(modes);
  if (!game.planned) {
    const action = document.createElement("span");
    action.className = "game-play";
    labelWithIcon(action, t("catalog.play"), "play");
    meta.append(action);
  }
  details.append(title, meta);
  card.append(details);
  item.append(card);
  lists[game.category].append(item);
}

listGames();
onLanguageChange(listGames);

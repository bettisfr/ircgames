import { games } from "../games/index.js?v=match-result";
import { gamePreview } from "./game-art.js?v=connect-four-artwork";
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

const planned = [
  { id: "connect-four", title: "Connect Four", category: "board", modes: { duel: { label: "1vs1" } } },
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
  card.append(gamePreview(id, game));

  const details = document.createElement("div");
  details.className = "game-card-details";
  const title = document.createElement("h2");
  title.textContent = game.title;
  const modes = document.createElement("span");
  modes.className = "game-mode";
  modes.textContent = Object.values(game.modes).map(mode => mode.label).join(" · ");
  const action = document.createElement("span");
  action.className = playable ? "game-play" : "game-planned";
  if (playable) labelWithIcon(action, "Play", "play");
  else action.textContent = "Planned";
  const meta = document.createElement("div");
  meta.className = "game-meta";
  meta.append(modes, action);
  details.append(title, meta);
  card.append(details);
  item.append(card);
  lists[game.category].append(item);
}

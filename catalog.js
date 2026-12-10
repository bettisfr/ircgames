import { games } from "./games/index.js";

const endpoint = new URLSearchParams(location.search).get("irc");
const list = document.querySelector("#games");

for (const [id, game] of Object.entries(games)) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  const url = new URL("./play.html", location.href);
  url.searchParams.set("game", id);
  if (endpoint) url.searchParams.set("irc", endpoint);
  link.href = url.href;
  link.className = "game-card";

  const title = document.createElement("h2");
  title.textContent = game.title;
  const modes = document.createElement("span");
  modes.textContent = Object.values(game.modes).map(mode => mode.label).join(" · ");
  link.append(title, modes);
  item.append(link);
  list.append(item);
}

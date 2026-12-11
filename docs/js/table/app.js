// The game page: connects the table workflow (core.js) to the DOM, the browser's
// storage and WebSocket, and the confirmations before leaving a match.
import { Irc } from "../transport/irc.js?v=modular";
import { games } from "../../games/index.js?v=modular";
import { tableChat } from "./chat.js?v=chat-line";
import { renderTable, seatArrivalMs } from "./view.js?v=modular";
import { configuredEndpoint } from "../session.js";
import { labelWithIcon } from "../ui/controls.js";
import { createTable, randomHex } from "./core.js";

const screen = document.querySelector("#screen");
const connection = document.querySelector("#connection");
const connectionText = connection.querySelector(".connection-text");
const notice = document.querySelector("#notice");
const identity = document.querySelector("#identity");
const leaveConfirmation = document.querySelector("#leave-confirmation");
labelWithIcon(leaveConfirmation.querySelector('[value="stay"]'), "Stay", "back");
labelWithIcon(leaveConfirmation.querySelector('[value="leave"]'), "Leave table", "exit");

const nick = sessionStorage.nick ||= `ig${randomHex().slice(0, 7)}`;
identity.textContent = nick;

const table = createTable({
  games,
  nick,
  endpoint: configuredEndpoint,
  requestedGame: location.hash.slice(1),
  saved: JSON.parse(sessionStorage.getItem("room") || "null"),
  connect: (url, name, receive, disconnected) => new Irc(url, name, receive, disconnected),
  storage: {
    save: entry => sessionStorage.setItem("room", JSON.stringify(entry)),
    clear: () => sessionStorage.removeItem("room"),
  },
  ui: {
    changed: render,
    notice(text) {
      notice.textContent = text;
      notice.hidden = !text;
    },
    connection(label, state) {
      connection.dataset.state = state;
      connection.title = label;
      connectionText.textContent = label;
    },
    chat: (sender, text) => chat.add(sender, text),
    chatCleared: () => chat.clear(),
  },
  reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  seatArrivalMs,
});

const chat = tableChat(nick, table.chatPeers, table.sendChat);
const commands = { ...table.commands, leave: () => confirmLeave(table.commands.leave) };

function confirmPageExit(event) {
  event.preventDefault();
  event.returnValue = true;
}

function confirmLeave(onLeave) {
  if (!table.matchInProgress()) {
    onLeave();
    return;
  }
  if (leaveConfirmation.open) return;
  leaveConfirmation.querySelector("form").onsubmit = event => {
    event.preventDefault();
    leaveConfirmation.close();
    if (event.submitter?.value === "leave") onLeave();
  };
  leaveConfirmation.showModal();
}

function confirmLinkExit(event) {
  const link = event.target.closest("a[href]");
  if (!link || link.origin !== location.origin || link.target || link.hasAttribute("download")
      || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey
      || event.shiftKey || event.altKey || !table.matchInProgress()) return;
  event.preventDefault();
  confirmLeave(() => {
    removeEventListener("beforeunload", confirmPageExit);
    location.assign(link.href);
  });
}

function changeGame(event) {
  const requested = location.hash.slice(1);
  const next = Object.hasOwn(games, requested) ? requested : "tris";
  if (next === table.gameId) return;
  if (table.matchInProgress()) history.replaceState(history.state, "", event.oldURL);
  confirmLeave(() => {
    history.replaceState(history.state, "", event.newURL);
    table.switchGame(next);
  });
}

function render() {
  if (table.matchInProgress()) addEventListener("beforeunload", confirmPageExit);
  else removeEventListener("beforeunload", confirmPageExit);
  const view = table.view();
  chat.update(Boolean(view.state?.players.includes(nick)));
  renderTable(screen, { ...view, commands });
}

render();
addEventListener("hashchange", changeGame);
document.addEventListener("click", confirmLinkExit);
addEventListener("pagehide", () => table.dispose());
table.start();

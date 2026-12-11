// The game page: connects the table workflow (core.js) to the DOM, the browser's
// storage and WebSocket, and the confirmations before leaving a match.
import { Irc } from "../transport/irc.js?v=i18n-cache";
import { games } from "../../games/index.js?v=i18n-cache";
import { tableChat } from "./chat.js?v=i18n-cache";
import { myTurn, renderTable, seatArrivalMs } from "./view.js?v=i18n-cache";
import { configuredEndpoint } from "../session.js?v=i18n-cache";
import { labelWithIcon } from "../ui/controls.js?v=i18n-cache";
import { createTable } from "./core.js?v=i18n-cache";
import { onLanguageChange, t } from "../i18n.js?v=i18n-cache";
import { readableName } from "../names.js?v=i18n-cache";
import { TABLE_PREFIX, validRoom } from "../protocol/messages.js?v=i18n-cache";

const screen = document.querySelector("#screen");
const connection = document.querySelector("#connection");
const connectionText = connection.querySelector(".connection-text");
const notice = document.querySelector("#notice");
const identity = document.querySelector("#identity");
const leaveConfirmation = document.querySelector("#leave-confirmation");
let noticeCode = "";
let connectionCode = { code: "connecting", state: "pending" };

function showNotice() {
  notice.textContent = noticeCode ? t(`notice.${noticeCode}`) : "";
  notice.hidden = !noticeCode;
}

function showConnection() {
  const label = t(`connection.${connectionCode.code}`);
  connection.dataset.state = connectionCode.state;
  connection.title = label;
  connectionText.textContent = label;
}

function labelDialog() {
  labelWithIcon(leaveConfirmation.querySelector('[value="stay"]'), t("leave.stay"), "back");
  labelWithIcon(leaveConfirmation.querySelector('[value="leave"]'), t("table.leave"), "exit");
}
labelDialog();

const nick = sessionStorage.nick ||= readableName();
identity.textContent = nick;

// An invitation link (?table=<id>#game) seats the player straight at that table.
let saved = JSON.parse(sessionStorage.getItem("room") || "null");
{
  const url = new URL(location.href);
  const invited = url.searchParams.get("table");
  if (invited !== null) {
    const channel = TABLE_PREFIX + invited;
    if (validRoom(channel) && saved?.channel !== channel) {
      saved = { channel, game: decodeURIComponent(location.hash.slice(1)) || "tris", state: null };
    }
    url.searchParams.delete("table");
    history.replaceState(history.state, "", url);
  }
}
let invite = { status: "" };
let tableName = null; // The name typed for a new table; null keeps the default.

const table = createTable({
  games,
  nick,
  endpoint: configuredEndpoint,
  requestedGame: location.hash.slice(1),
  saved,
  connect: (url, name, receive, disconnected) => new Irc(url, name, receive, disconnected),
  storage: {
    save: entry => sessionStorage.setItem("room", JSON.stringify(entry)),
    clear: () => sessionStorage.removeItem("room"),
  },
  ui: {
    changed: render,
    notice(code) {
      noticeCode = code;
      showNotice();
    },
    connection(code, state) {
      connectionCode = { code, state };
      showConnection();
    },
    chat: (sender, text) => chat.add(sender, text),
    chatCleared: () => chat.clear(),
  },
  reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  seatArrivalMs,
});

const chat = tableChat(nick, table.chatPeers, table.sendChat);
const commands = {
  ...table.commands,
  leave: () => confirmLeave(table.commands.leave),
  invite: copyInvite,
  nameTable(value) { tableName = value; },
};

function inviteUrl() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("table", table.view().room.slice(TABLE_PREFIX.length));
  const endpoint = sessionStorage.getItem("ircEndpoint");
  if (endpoint) url.searchParams.set("irc", endpoint);
  url.hash = table.gameId;
  return url.href;
}

async function copyInvite() {
  const url = inviteUrl();
  try {
    await navigator.clipboard.writeText(url);
    invite = { status: "copied", url };
  } catch {
    invite = { status: "manual", url };
  }
  render();
  if (invite.status === "manual") screen.querySelector(".table-invite-link")?.focus();
}

// The tab's title says when it is the player's move, for players in another tab.
function showTitle(view) {
  const game = t(`game.${view.gameId}`);
  document.title = myTurn(view) ? `● ${t("turn.title", { game })}` : `${game} · IRC Games`;
}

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
  if (view.page !== "room" || view.state?.board !== null) invite = { status: "" };
  chat.update(Boolean(view.state?.players.includes(nick)));
  showTitle(view);
  // Redrawing replaces the name field: keep the typing position if it had the focus.
  const typing = document.activeElement?.id === "table-name"
    ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  renderTable(screen, { ...view, commands, invite, tableName, now: Date.now() });
  if (typing) {
    const field = screen.querySelector("#table-name");
    field?.focus();
    field?.setSelectionRange(...typing);
  }
}

render();
onLanguageChange(() => {
  labelDialog();
  showNotice();
  showConnection();
  chat.relabel();
  render();
});
addEventListener("hashchange", changeGame);
document.addEventListener("click", confirmLinkExit);
addEventListener("pagehide", () => table.dispose());
table.start();

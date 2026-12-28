// The game page: connects the table workflow (core.js) to the DOM, the browser's
// storage and WebSocket, and the confirmations before leaving a match.
import { Irc } from "../transport/irc.js";
import { games } from "../../games/index.js";
import { webGames } from "../../games/web.js";
import { tableChat } from "./chat.js";
import { myTurn, renderTable, seatArrivalMs } from "./view.js";
import { configuredEndpoint, customEndpoint, tabNick } from "../session.js";
import { labelWithIcon } from "../ui/controls.js";
import { desktopViewport as wide, landscapePhone } from "../ui/layout.js";
import { createTable } from "./core.js";
import { openSolo, playingAlone, savedMatch } from "./solo.js";
import { onLanguageChange, t } from "../i18n.js";
import { readableName } from "../names.js";
import { TABLE_PREFIX, validRoom } from "../protocol/messages.js";

const screen = document.querySelector("#screen");
const heading = document.querySelector("#game-heading");
const page = document.querySelector("main");
const connection = document.querySelector("#connection");
const connectionText = connection.querySelector(".connection-text");
const notice = document.querySelector("#notice");
const identity = document.querySelector("#identity");
const leaveConfirmation = document.querySelector("#leave-confirmation");
const screenOrientation = window.screen.orientation;
let noticeCode = "";
let connectionCode = { code: "connecting", state: "pending" };
// The match played alone against bots, on a table of its own; null: the online table shows.
let solo = null;
let soloLevel = null; // The bots' level picked for it; null: the default.

function showNotice() {
  // Alone, what happens on the server does not matter.
  const code = solo ? "" : noticeCode;
  notice.textContent = code ? t(`notice.${code}`) : "";
  notice.hidden = !code;
}

function showConnection() {
  const { code, state } = solo ? { code: "solo", state: "online" } : connectionCode;
  const label = t(`connection.${code}`);
  connection.dataset.state = state;
  connection.title = label;
  connectionText.textContent = label;
}

function labelDialog() {
  labelWithIcon(leaveConfirmation.querySelector('[value="stay"]'), t("leave.stay"), "back");
  labelWithIcon(leaveConfirmation.querySelector('[value="leave"]'), t("table.leave"), "exit");
}
labelDialog();

const nick = tabNick(readableName);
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
let tableOptions = {}; // The rules picked for a new table, by option id.
let tableMode = null; // The mode picked for a new table (1vs1, 2vs2); null: the first.

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    changed() { if (!solo) render(); },
    notice(code) {
      noticeCode = code;
      showNotice();
    },
    connection(code, state) {
      connectionCode = { code, state };
      showConnection();
    },
    chat: (sender, text) => chat.add(sender, text),
    chatCleared: () => chat.clear(table?.view().room ?? ""),
  },
  reducedMotion,
  seatArrivalMs,
});

const chat = tableChat(nick, table.chatPeers, table.sendChat);
// A reload goes back to the saved room without opening it again: bring its messages back.
chat.clear(table.view().room ?? "");
const commands = {
  ...table.commands,
  leave: () => confirmLeave(table.commands.leave),
  invite: copyInvite,
  // Phones, and some computers, hand the link to any of their apps.
  share: navigator.share ? shareInvite : null,
  // Only where the browser can: Safari on iPhone has no full screen for a page.
  fullscreen: document.fullscreenEnabled && matchMedia("(pointer: coarse)").matches ? toggleFullscreen : null,
  optionTable(id, value) {
    tableOptions = { ...tableOptions, [id]: value };
    render();
  },
  modeTable(mode) {
    tableMode = mode;
    render();
  },
  levelSolo(level) {
    soloLevel = level;
    render();
  },
  playSolo(mode, options, level) {
    startSolo({ mode, options, level, label: t(`bot.level.${level}`).toLowerCase() });
  },
  resumeSolo: () => startSolo(null),
};

// The table on screen.
const current = () => solo?.table ?? table;

// match: see openSolo; null takes up the saved one.
function startSolo(match) {
  solo?.end();
  const opened = openSolo({
    games, gameId: table.gameId, nick, match, reducedMotion, seatArrivalMs,
    ui: {
      changed() { if (solo === opened) render(); },
      notice() {}, connection() {}, chat() {}, chatCleared() {},
    },
  });
  solo = opened;
  solo?.begin();
  showNotice();
  showConnection();
  render();
}

function endSolo() {
  solo?.end();
  solo = null;
  showNotice();
  showConnection();
}

const soloCommands = () => ({
  ...commands,
  ...solo.table.commands,
  leave: () => confirmLeave(() => {
    solo.table.commands.leave();
    endSolo();
    render();
  }),
});

// Full screen, sideways where the browser lets a page turn the screen (Android).
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      await screenOrientation?.lock?.("landscape");
    }
  } catch {
    // Refused: the player can still turn the phone.
  }
}

function inviteUrl() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("table", table.view().room.slice(TABLE_PREFIX.length));
  if (customEndpoint) url.searchParams.set("irc", configuredEndpoint);
  url.hash = table.gameId;
  return url.href;
}

async function shareInvite() {
  try {
    await navigator.share({ title: "IRC Games", text: t("table.shareText", { game: t(`game.${table.gameId}`) }), url: inviteUrl() });
  } catch {
    // Closed without choosing: the code and the link are still there.
  }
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
  if (!current().matchInProgress()) {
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
    endSolo(); // Its match stays saved.
    table.switchGame(next);
  });
}

// Whether the last screen showed a game under way: when one starts, the page goes back
// to its top, so a phone that had scrolled down to "Start" shows the game whole.
let shownPlaying = false;

function render() {
  // A match played alone is saved: only the online one asks before the page goes.
  if (table.matchInProgress()) addEventListener("beforeunload", confirmPageExit);
  else removeEventListener("beforeunload", confirmPageExit);
  const view = current().view();
  if (view.page !== "room" || view.state?.board !== null) invite = { status: "" };
  page.classList.toggle("landscape-match", landscapePhone.matches && view.page === "room" && view.state?.board != null);
  chat.update(!solo && Boolean(view.state?.players.includes(nick)));
  showTitle(view);
  renderTable(screen, heading, { ...view, game: webGames[view.gameId], commands: solo ? soloCommands() : commands, invite,
    inviteUrl: view.page === "room" && !solo ? inviteUrl() : null, soloLevel, soloSaved: view.page === "home" && savedMatch(view.gameId) !== null, tableOptions, tableMode, fullscreen: Boolean(document.fullscreenElement) });
  fitBoard();
  const playing = view.page === "room" && view.state?.board != null;
  if (playing && !shownPlaying) scrollTo({ top: 0, left: 0, behavior: "instant" });
  shownPlaying = playing;
}

// Measure the available height once per table and viewport. Changes to turn
// instructions, captures or other controls may extend the page, but the board
// must stay the same size until the window changes.
const boards = ".board, .connect-four-board, .othello-board, .checkers-board, .chess-board, .go-board, .mill-game-board";
// A row of buttons with its margin above (4.45rem).
const actionsRoom = 4.45 * parseFloat(getComputedStyle(document.documentElement).fontSize);
let boardChrome = null;
function fitBoard() {
  const chessLayout = screen.querySelector(":scope > .chess-layout");
  const board = chessLayout?.querySelector(".chess-board") ?? screen.querySelector(`:scope > :is(${boards})`);
  const arrangeCaptures = () => {
    if (!chessLayout) return false;
    const unit = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap = parseFloat(getComputedStyle(chessLayout).columnGap);
    const fits = chessLayout.clientWidth - board.getBoundingClientRect().width >= 6.5 * unit + 2 * gap;
    chessLayout.classList.toggle("chess-layout-side", fits);
    return fits;
  };
  if (!wide.matches || !board) {
    screen.style.removeProperty("--board-chrome");
    chessLayout?.classList.remove("chess-layout-side");
    return;
  }
  const key = `${current().view().room}|${location.hash}|${innerWidth}x${innerHeight}`;
  if (boardChrome?.key === key) {
    screen.style.setProperty("--board-chrome", `${boardChrome.value}px`);
    arrangeCaptures();
    return;
  }
  const top = screen.getBoundingClientRect().top + scrollY;
  // The rows of buttons under the board (a draw offer, play again) come and go:
  // their room is always kept, so the board does not change size when they do.
  const rows = [...screen.querySelectorAll(":scope > :is(.actions, [class$='-controls'])")];
  const shown = rows.reduce((sum, row) => sum + row.offsetHeight + parseFloat(getComputedStyle(row).marginTop), 0);
  // The result line at the end of a match is left out: the board stays as it was and
  // the page grows under it instead.
  const status = screen.querySelector(":scope > .game-status");
  const result = status ? status.offsetHeight + parseFloat(getComputedStyle(status).marginTop) + parseFloat(getComputedStyle(status).marginBottom) : 0;
  const rest = screen.offsetHeight - (chessLayout ?? board).offsetHeight - shown - result + actionsRoom;
  // Room under the panel: the page's own bottom margin and a little air.
  const below = parseFloat(getComputedStyle(screen.closest("main")).paddingBottom) + 8;
  let chrome = Math.ceil(top + rest + below);
  screen.style.setProperty("--board-chrome", `${chrome}px`);
  if (chessLayout && !arrangeCaptures()) {
    chrome += Math.max(0, chessLayout.offsetHeight - board.offsetHeight);
    screen.style.setProperty("--board-chrome", `${chrome}px`);
    arrangeCaptures();
  }
  boardChrome = { key, value: chrome };
}
let fitFrame;
addEventListener("resize", () => {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitBoard);
});
// Some controls move between the compact and desktop layouts.
wide.addEventListener("change", render);
landscapePhone.addEventListener("change", render);
document.addEventListener("fullscreenchange", render);

if (table.view().page === "home" && playingAlone(table.gameId)) startSolo(null);
else render();
onLanguageChange(() => {
  labelDialog();
  showNotice();
  showConnection();
  chat.relabel();
  render();
});
addEventListener("hashchange", changeGame);
document.addEventListener("click", confirmLinkExit);
addEventListener("pagehide", () => {
  table.dispose();
  solo?.table.dispose();
});
// While a phone sends the invitation from another app, the page may lose its connection.
document.addEventListener("visibilitychange", () => { if (!document.hidden) table.wake(); });
addEventListener("online", () => table.wake());
// Back to a page the browser had set aside: its tables were closed, so open them again.
addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
table.start();

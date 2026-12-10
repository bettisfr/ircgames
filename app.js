import { Irc } from "./irc.js";
import { games } from "./games/index.js?v=othello-pass";
import { gamePreview } from "./game-art.js";
import { configuredEndpoint, nicknamePattern } from "./session.js?v=turns";
import { actionFrom, decodeSnapshot, encodeSnapshot, MAX_SNAPSHOT_CHUNKS,
  SNAPSHOT_CHUNK_SIZE, topicFor } from "./wire.js";

const prefix = "#ircgames-";
const lobby = "#ircgames-lobby";
const screen = document.querySelector("#screen");
const connection = document.querySelector("#connection");
const connectionText = connection.querySelector(".connection-text");
const notice = document.querySelector("#notice");
const identity = document.querySelector("#identity");
const chat = document.querySelector("#chat");
const messages = document.querySelector("#messages");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-message");
const chatClock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const requestedGame = location.hash.slice(1);
const endpoint = configuredEndpoint;
const hex = () => [...crypto.getRandomValues(new Uint8Array(8))]
  .map(byte => byte.toString(16).padStart(2, "0")).join("");
const nick = sessionStorage.nick ||= `ig${hex().slice(0, 7)}`;
const nickFormat = new RegExp(`^${nicknamePattern}$`);
const validNick = value => typeof value === "string" && nickFormat.test(value);
identity.textContent = nick;
const validRoom = channel => /^#ircgames-[a-f0-9]{16}$/.test(channel);
const saved = JSON.parse(sessionStorage.getItem("room") || "null");
let room = saved && validRoom(saved.channel) && (saved.game ?? "tris") === (requestedGame || "tris")
  ? saved.channel : null;
let state = room ? readState(saved.state) : null;
let gameId = state?.game ?? (Object.hasOwn(games, requestedGame) ? requestedGame : "tris");
let page = room ? "room" : "home";
let irc, ready = false, joined = false, hostOnline = false, attempts = 0;
let occupants = new Set();
let listing = false, rooms = new Map(), pending = false;
let query;
let reconnect, listTimer;
let nicknameRejected = false;
let throttledUntil = 0;
let snapshotRequest;
let snapshotReply;

function readState(value) {
  try {
    const item = JSON.parse(value);
    const game = Object.hasOwn(games, item.game) && games[item.game];
    const mode = game && Object.hasOwn(game.modes, item.mode) && game.modes[item.mode];
    if (item.v === 1 && mode && validNick(item.host) && Array.isArray(item.players)
        && item.players.length === mode.seats && item.players[0] === item.host
        && item.players.every(player => player === null || validNick(player))
        && Number.isSafeInteger(item.rev) && item.rev >= 0
        && (item.round === undefined || (Number.isSafeInteger(item.round) && item.round >= 0))
        && (item.starter === undefined || item.starter === 0 || item.starter === 1)
        && (item.rematch === undefined || (Number.isInteger(item.rematch) && item.rematch >= 0 && item.rematch < 3))
        && (item.board === null || (item.players.every(Boolean) &&
          (item.remote === true ? item.board === undefined : game.validState(item.board))))
        && (item.lastMove == null || !game.validLastMove || game.validLastMove(item.board, item.lastMove))) {
      return item;
    }
  } catch {
    // Topics can contain arbitrary IRC text.
  }
  return null;
}

function element(tag, label = "", style = "") {
  const node = document.createElement(tag);
  node.textContent = label;
  node.className = style;
  return node;
}

function button(label, click, disabled = false, style = "") {
  const node = element("button", label, style);
  node.disabled = disabled;
  node.onclick = click;
  return node;
}

function say(message) {
  notice.textContent = message;
  notice.hidden = !message;
}

function showConnection(label, state) {
  connection.dataset.state = state;
  connection.title = label;
  connectionText.textContent = label;
}

function chatPeer() {
  if (!ready || !joined || !state?.players.includes(nick)) return null;
  return state.players.find(player => player && player !== nick);
}

function addMessage(sender, text) {
  const now = new Date();
  const message = element("li");
  const meta = element("div", "", "chat-meta");
  const time = element("time", chatClock.format(now));
  time.dateTime = now.toISOString();
  meta.append(element("strong", sender === nick ? "You" : sender), time);
  message.append(meta, element("span", text));
  messages.append(message);
  if (messages.children.length > 50) messages.firstChild.remove();
  messages.scrollTop = messages.scrollHeight;
}

chatInput.oninput = () => chatInput.setCustomValidity("");
chatForm.onsubmit = event => {
  event.preventDefault();
  const peer = chatPeer();
  const text = chatInput.value.replace(/[\x00-\x1f\x7f]/g, " ").trim();
  if (!peer || !text) return;
  if (new TextEncoder().encode(text).length > 240) {
    chatInput.setCustomValidity("This message is too long. Try a shorter message.");
    chatInput.reportValidity();
    return;
  }
  irc.send(`PRIVMSG ${peer} :ig1 chat ${room} ${text}`);
  addMessage(nick, text);
  chatInput.value = "";
};

function render() {
  const game = games[gameId];
  const title = element("h1", game.title);
  const actions = element("div", "", "actions");
  screen.replaceChildren(title);
  const peer = chatPeer();
  chat.hidden = !state?.players.includes(nick);
  chatInput.disabled = !peer;
  chatForm.querySelector("button").disabled = !peer;
  if (page === "home") {
    const artwork = gamePreview(gameId, game);
    artwork.classList.add("game-entry-art");
    screen.append(artwork);
    actions.append(button("Create", createRoom, !ready, "primary"),
      button("Join", () => { page = "list"; refresh(); render(); }, !ready));
    if (nicknameRejected) {
      const change = element("a", "Choose another nickname", "text-link");
      change.href = "./#nickname";
      screen.append(change);
    }
  } else if (page === "list") {
    const list = element("ul", "", "rooms");
    for (const [channel, candidate] of rooms) {
      if (candidate.game !== gameId || candidate.board !== null
          || candidate.players.every(Boolean)) continue;
      const seats = candidate.players.filter(Boolean).length;
      const row = element("li");
      row.append(element("span", `${game.modes[candidate.mode].label} · ${candidate.host} · ${seats}/${candidate.players.length}`),
        button("Enter", () => openRoom(channel, null), !ready));
      list.append(row);
    }
    screen.append(element("h2", "Open tables"));
    if (!list.children.length) {
      screen.append(element("p", listing ? "Finding tables…" : "No open tables.", "muted"));
    }
    screen.append(list);
    actions.append(button("Refresh", refresh, !ready || listing),
      button("Back", () => { page = "home"; render(); }));
  } else {
    const seat = state?.players.indexOf(nick) ?? -1;
    const hosting = state?.host === nick;
    if (!state) screen.append(element("p", "Joining table…"));
    else {
      const seats = state.players.filter(Boolean).length;
      screen.append(element("p", `${game.modes[state.mode].label} · ${seats}/${state.players.length} players`, "muted"));
      if (state.board === null) {
        screen.append(element("h2", "Waiting room"));
        state.players.forEach((player, index) => {
          screen.append(element("p", `Seat ${index + 1} · ${player === nick ? "You" : player || "Open"}`));
        });
        const mark = game.firstMark ?? "X";
        screen.append(element("p", hosting ? `You start as ${mark}.` : `${state.host} starts as ${mark}.`, "muted"));
        if (hosting) actions.append(button("Start", () => publish({ board: game.initial() }),
          !ready || !joined || !state.players.every(Boolean), "primary"));
        else if (seat >= 0) screen.append(element("p", "Waiting for the host to start the game."));
        else if (state.players.every(Boolean)) screen.append(element("p", "The table is full."));
        else screen.append(element("p", "Claiming a seat…"));
      } else if (state.remote) {
        const syncing = element("p", "Recovering the game…", "game-status");
        syncing.setAttribute("role", "status");
        screen.append(syncing);
      } else {
        const view = game.view(state.board, seat);
        const canPlay = ready && joined && hostOnline && !pending;
        const starter = state.starter ?? 0;
        const turn = game.turn(view, starter);
        const players = element("ul", "", "players");
        state.players.forEach((player, index) => {
          const item = element("li", player === nick ? `${player} (you)` : player);
          if (game.mark && game.markForSeat) item.prepend(game.mark(game.markForSeat(index, starter)));
          if (!game.finished(view) && index === turn) item.classList.add("current-player");
          players.append(item);
        });
        screen.append(players, ...game.render(view, {
          seat, starter, canPlay, players: state.players, lastMove: state.lastMove, notice: state.gameNotice,
        },
          action => {
            if (hosting) applyMove(nick, action);
            else {
              const encoded = JSON.stringify(action);
              if (actionFrom(encoded) === undefined) return;
              const request = Symbol();
              pending = request;
              irc.send(`PRIVMSG ${room} :ig1 move ${state.rev} ${encoded}`);
              setTimeout(() => {
                if (pending !== request) return;
                pending = false;
                if (page === "room") render();
              }, 1500);
              render();
            }
          }, element));
        if (game.finished(state.board) && seat >= 0) {
          const accepted = Boolean((state.rematch ?? 0) & (1 << seat));
          actions.append(button(accepted ? "Waiting for opponent" : "Play again", () => {
            if (hosting) acceptRematch(nick, state.round ?? 0);
            else irc.send(`PRIVMSG ${room} :ig1 again ${state.round ?? 0}`);
          }, accepted || !canPlay, "primary"));
          if (!accepted && state.rematch) screen.append(element("p", "Your opponent wants a rematch.", "muted"));
        }
      }
    }
    actions.append(button("Leave table", leaveRoom, false, "leave-table"));
  }
  screen.append(actions);
}

function remember() {
  if (room && state) sessionStorage.setItem("room", JSON.stringify({
    channel: room, game: state.game, state: state.host === nick ? JSON.stringify(state) : null,
  }));
}

function createRoom() {
  const [mode, config] = Object.entries(games[gameId].modes)[0];
  const players = Array(config.seats).fill(null);
  players[0] = nick;
  openRoom(prefix + hex(), { v: 1, game: gameId, mode, host: nick, players, rev: 0, board: null });
}

function openRoom(channel, initial) {
  room = channel;
  state = initial;
  page = "room";
  joined = false;
  occupants = new Set();
  hostOnline = false;
  pending = false;
  snapshotRequest = snapshotReply = undefined;
  messages.replaceChildren();
  chatInput.value = "";
  say("");
  remember();
  irc.send(`JOIN ${room}`);
  render();
}

function leaveRoom() {
  if (ready) irc.send(`PART ${room}`);
  sessionStorage.removeItem("room");
  room = state = null;
  joined = false;
  snapshotRequest = snapshotReply = undefined;
  page = "home";
  messages.replaceChildren();
  say("");
  render();
}

function refresh() {
  if (!ready || listing) return;
  listing = true;
  rooms = new Map();
  const request = hex();
  query = request;
  irc.send(`PRIVMSG ${lobby} :ig1 find ${request} ${gameId}`);
  setTimeout(() => {
    if (query !== request) return;
    listing = false;
    query = null;
    if (page === "list") render();
  }, 2000);
  render();
}

function publish(changes, step) {
  state = { ...state, ...changes, rev: state.rev + 1 };
  const topic = topicFor(state);
  if (step && topic !== JSON.stringify(state)) {
    irc.send(`PRIVMSG ${room} :ig1 step ${state.rev} ${step.sender} ${JSON.stringify(step.action)}`);
  }
  irc.send(`TOPIC ${room} :${topic}`);
  remember();
  render();
}

function moveChanges(sender, action) {
  const game = games[gameId];
  const board = game.action(state.board, state.players.indexOf(sender), action, state.starter ?? 0);
  if (board === null) return null;
  const changes = { board, lastMove: action };
  if (game.moveNotice) changes.gameNotice = game.moveNotice(state.board, board, state.gameNotice);
  return changes;
}

function applyMove(sender, action) {
  if (state.board == null) return;
  const changes = moveChanges(sender, action);
  if (changes) publish(changes, { sender, action });
}

function acceptRematch(sender, round) {
  const game = games[gameId];
  const seat = state.players.indexOf(sender);
  if (seat < 0 || state.board === null || !game.finished(state.board) || round !== (state.round ?? 0)) return;
  const accepted = (state.rematch ?? 0) | (1 << seat);
  if (accepted === state.rematch) return;
  if (accepted === 3) publish({
    board: game.initial(), round: round + 1, starter: 1 - (state.starter ?? 0), rematch: 0,
    lastMove: null, gameNotice: undefined,
  });
  else publish({ rematch: accepted });
}

function snapshot(value, sender) {
  const next = readState(value);
  if (!next || (sender && next.host !== sender)
      || (state && (next.host !== state.host || next.rev < state.rev))) return;
  if (state?.rev === next.rev && state.remote !== true) return;
  state = next;
  gameId = next.game;
  pending = false;
  if (state.remote === true) requestSnapshot();
  else snapshotRequest = undefined;
  remember();
  render();
}

function requestSnapshot() {
  if (!joined || !hostOnline || !state?.remote || !state.players.includes(nick)
      || snapshotRequest?.rev === state.rev) return;
  const request = { id: hex(), rev: state.rev, parts: new Map() };
  snapshotRequest = request;
  irc.send(`PRIVMSG ${state.host} :ig1 sync ${room} ${request.id}`);
  const retry = () => {
    if (snapshotRequest !== request) return;
    if (Date.now() - request.activity < 5000) {
      setTimeout(retry, 5000);
      return;
    }
    snapshotRequest = undefined;
    requestSnapshot();
  };
  setTimeout(retry, 5000);
}

function sendSnapshot(peer, id) {
  const chunks = encodeSnapshot(state);
  if (!chunks.length) return;
  const reply = { room, peer, id };
  snapshotReply = reply;
  const rev = state.rev;
  chunks.forEach((chunk, index) => {
    setTimeout(() => {
      if (snapshotReply !== reply || room !== reply.room || !ready || !joined) return;
      irc.send(`PRIVMSG ${peer} :ig1 part ${room} ${id} ${rev} ${index} ${chunks.length} ${chunk}`);
    }, index * 350);
  });
}

function receivePart(sender, text) {
  const part = /^ig1 part (\S+) ([a-f0-9]{16}) (\d+) (\d+) (\d+) ([A-Za-z0-9+/=]+)$/.exec(text);
  const request = snapshotRequest;
  if (!part || !request || sender !== state?.host || part[1] !== room || part[2] !== request.id) return;
  const rev = Number(part[3]);
  const index = Number(part[4]);
  const total = Number(part[5]);
  if (!Number.isSafeInteger(rev) || rev < request.rev || total < 1 || total > MAX_SNAPSHOT_CHUNKS
      || index >= total || part[6].length > SNAPSHOT_CHUNK_SIZE
      || (request.total != null && (request.total !== total || request.responseRev !== rev))) return;
  request.total = total;
  request.responseRev = rev;
  request.activity = Date.now();
  request.parts.set(index, part[6]);
  if (request.parts.size !== total) return;
  const json = decodeSnapshot(Array.from({ length: total }, (_, offset) => request.parts.get(offset)));
  const next = readState(json);
  if (next?.rev === rev && next.remote !== true) snapshot(json, sender);
}

function receiveStep(sender, text) {
  const step = /^ig1 step (\d+) (\S+) (.+)$/.exec(text);
  if (!step || sender !== state?.host || state.host === nick || state.board == null
      || Number(step[1]) !== state.rev + 1 || !state.players.includes(step[2])) return;
  const action = actionFrom(step[3]);
  if (action === undefined) return;
  const changes = moveChanges(step[2], action);
  if (!changes) return;
  state = { ...state, ...changes, rev: Number(step[1]) };
  pending = false;
  render();
}

function receive(command, sender, params) {
  if (command === "ERROR" && /connect too many times/i.test(params[0] ?? "")) {
    throttledUntil = Date.now() + 120_000;
    say("The IRC server is limiting new connections. Retrying in two minutes.");
  } else if (command === "433" || command === "432" || command === "437") {
    nicknameRejected = true;
    say(command === "433" ? "This nickname is already in use." : "This nickname is unavailable.");
    irc.socket.close();
  } else if (command === "001") {
    irc.send(`JOIN ${lobby}`);
  } else if (command === "366" && params[1] === lobby) {
    ready = true;
    attempts = 0;
    throttledUntil = 0;
    say("");
    showConnection("Connected", "online");
    if (room) irc.send(`JOIN ${room}`);
    if (page === "list") refresh();
    render();
  } else if (command === "PRIVMSG" && params[0] === lobby) {
    const [protocol, type, request, requestedGame] = params[1].split(" ");
    if (protocol === "ig1" && type === "find" && /^[a-f0-9]{16}$/.test(request)
        && validNick(sender) && joined && state?.host === nick
        && state.game === requestedGame && state.board === null && state.players.includes(null)) {
      irc.send(`PRIVMSG ${sender} :ig1 table ${request} ${room} ${JSON.stringify(state)}`);
    }
  } else if (command === "PRIVMSG" && params[0] === nick && params[1].startsWith("ig1 chat ")) {
    const message = /^ig1 chat (\S+) (.+)$/.exec(params[1]);
    if (message && message[1] === room && sender === chatPeer()) addMessage(sender, message[2]);
  } else if (command === "PRIVMSG" && params[0] === nick && params[1].startsWith("ig1 sync ")) {
    const request = /^ig1 sync (\S+) ([a-f0-9]{16})$/.exec(params[1]);
    if (request && request[1] === room && joined && state?.host === nick
        && state.board != null && sender !== nick && state.players.includes(sender)) sendSnapshot(sender, request[2]);
  } else if (command === "PRIVMSG" && params[0] === nick && params[1].startsWith("ig1 part ")) {
    receivePart(sender, params[1]);
  } else if (command === "PRIVMSG" && params[0] === nick && listing) {
    const reply = /^ig1 table ([a-f0-9]{16}) (\S+) (.+)$/.exec(params[1]);
    if (!reply || reply[1] !== query || !validRoom(reply[2])) return;
    const candidate = readState(reply[3]);
    if (candidate?.host !== sender || candidate.game !== gameId) return;
    rooms.set(reply[2], candidate);
    if (page === "list") render();
  } else if (!room) {
    return;
  } else if (command === "332" && params[1] === room) {
    snapshot(params[2]);
  } else if (command === "353" && params[2] === room) {
    for (const occupant of params[3].split(" ")) {
      occupants.add(occupant.replace(/^[~&@%+]+/, ""));
    }
  } else if (command === "366" && params[1] === room) {
    joined = true;
    if (state?.host === nick) {
      hostOnline = true;
      irc.send(`MODE ${room} -t`);
      publish({});
    } else if (state) {
      hostOnline = occupants.has(state.host);
      if (!hostOnline) say("The host has disconnected.");
      if (state.board === null) irc.send(`PRIVMSG ${room} :ig1 seat`);
      else requestSnapshot();
    } else {
      say("The table has expired.");
    }
    render();
  } else if (command === "TOPIC" && params[0] === room) {
    snapshot(params[1], sender);
  } else if (command === "JOIN" && params[0] === room && sender === state?.host) {
    hostOnline = true;
    say("");
    requestSnapshot();
    render();
  } else if ((command === "QUIT" || (command === "PART" && params[0] === room)) && state) {
    if (sender === state.host) {
      hostOnline = false;
      snapshotRequest = undefined;
      say("The host has disconnected.");
      render();
    } else if (state.host === nick && state.board === null && state.players.includes(sender)) {
      publish({ players: state.players.map(player => player === sender ? null : player) });
    }
  } else if (command === "PRIVMSG" && params[0] === room && params[1].startsWith("ig1 step ")) {
    receiveStep(sender, params[1]);
  } else if (command === "PRIVMSG" && params[0] === room && state?.host === nick && validNick(sender)) {
    const [protocol, type, rev] = params[1].split(" ");
    if (protocol !== "ig1") return;
    if (type === "seat" && state.board === null && !state.players.includes(sender)) {
      const free = state.players.indexOf(null);
      if (free < 0) return;
      const players = [...state.players];
      players[free] = sender;
      publish({ players });
    } else if (type === "move" && rev === String(state.rev)) {
      const action = actionFrom(params[1].slice(`ig1 move ${rev} `.length));
      if (action !== undefined) applyMove(sender, action);
    } else if (type === "again" && /^\d+$/.test(rev)) {
      acceptRematch(sender, Number(rev));
    }
  }
}

function connect() {
  showConnection("Connecting…", "pending");
  try {
    irc = new Irc(endpoint, nick, receive, () => {
      ready = joined = hostOnline = listing = false;
      query = null;
      snapshotRequest = snapshotReply = undefined;
      occupants = new Set();
      const delay = Math.max(0, throttledUntil - Date.now());
      showConnection(delay ? "Waiting to reconnect" : "Disconnected", delay ? "pending" : "offline");
      render();
      clearTimeout(reconnect);
      if (!nicknameRejected) reconnect = setTimeout(connect,
        Math.max(delay, Math.min(8000, 1000 * (2 ** attempts++))));
    });
  } catch {
    showConnection("Invalid IRC address", "offline");
  }
}

render();
listTimer = setInterval(() => { if (page === "list") refresh(); }, 5000);
addEventListener("pagehide", () => {
  clearInterval(listTimer);
  clearTimeout(reconnect);
  if (irc) {
    irc.socket.onclose = null;
    irc.socket.close();
  }
});
connect();

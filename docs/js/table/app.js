import { Irc } from "../transport/irc.js";
import { games } from "../../games/index.js?v=final-card-scores";
import { tableChat } from "./chat.js?v=chat-line";
import { renderTable, seatArrivalMs } from "./view.js?v=team-roster";
import { configuredEndpoint, nicknamePattern } from "../session.js";
import { labelWithIcon } from "../ui/controls.js";
import { actionFrom, decodeSnapshot, encodeSnapshot, MAX_SNAPSHOT_CHUNKS,
  SNAPSHOT_CHUNK_SIZE, topicFor } from "../transport/wire.js?v=card-games";

const prefix = "#ircgames-";
const lobby = "#ircgames-lobby";
const screen = document.querySelector("#screen");
const connection = document.querySelector("#connection");
const connectionText = connection.querySelector(".connection-text");
const notice = document.querySelector("#notice");
const identity = document.querySelector("#identity");
const leaveConfirmation = document.querySelector("#leave-confirmation");
labelWithIcon(leaveConfirmation.querySelector('[value="stay"]'), "Stay", "back");
labelWithIcon(leaveConfirmation.querySelector('[value="leave"]'), "Leave table", "exit");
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
let pendingPrivate;
let requestedTeam;
let transition;
let previewedMove;
const seatArrivals = new Map();

function readState(value, audience = null) {
  try {
    const item = JSON.parse(value);
    const game = Object.hasOwn(games, item.game) && games[item.game];
    const mode = game && Object.hasOwn(game.modes, item.mode) && game.modes[item.mode];
    if (item.v === 1 && mode && validNick(item.host) && Array.isArray(item.players)
        && (item.teamChoice === undefined || (item.teamChoice === true && mode.seats === 4))
        && (item.teamMove === undefined || (item.teamMove === true && item.teamChoice))
        && item.players.length === mode.seats && (item.teamMove ? item.players.includes(item.host) : item.players[0] === item.host)
        && item.players.every(player => player === null || validNick(player))
        && Number.isSafeInteger(item.rev) && item.rev >= 0
        && (item.round === undefined || (Number.isSafeInteger(item.round) && item.round >= 0))
        && (item.starter === undefined || (Number.isInteger(item.starter) && item.starter >= 0 && item.starter < mode.seats))
        && (item.rematch === undefined || (Number.isInteger(item.rematch) && item.rematch >= 0 && item.rematch < (1 << mode.seats) - 1))
        && (item.board === null || (item.players.every(Boolean) &&
          (item.remote === true ? item.board === undefined
            : audience === null || !game.privateHands
              ? game.validState(item.board, mode.seats)
              : game.validView(item.board, item.players.indexOf(audience), mode.seats))))
        && (item.lastMove == null || !game.validLastMove || game.validLastMove(item.board, item.lastMove))) {
      return item;
    }
  } catch {
    // Topics can contain arbitrary IRC text.
  }
  return null;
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

function chatPeers() {
  if (!ready || !joined || !state?.players.includes(nick)) return [];
  return state.players.filter(player => player && player !== nick);
}

const chat = tableChat(nick, chatPeers, (peer, text) => {
  irc.send(`PRIVMSG ${peer} :ig1 chat ${room} ${text}`);
});

function matchInProgress() {
  return page === "room" && state?.players.includes(nick)
    && (state.remote === true || (state.board != null && !games[gameId].finished(state.board)));
}

function confirmPageExit(event) {
  event.preventDefault();
  event.returnValue = true;
}

function confirmLeave(onLeave) {
  if (!matchInProgress()) {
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
      || event.shiftKey || event.altKey || !matchInProgress()) return;
  event.preventDefault();
  confirmLeave(() => {
    removeEventListener("beforeunload", confirmPageExit);
    location.assign(link.href);
  });
}

function render() {
  if (matchInProgress()) addEventListener("beforeunload", confirmPageExit);
  else removeEventListener("beforeunload", confirmPageExit);
  chat.update(Boolean(state?.players.includes(nick)));
  renderTable(screen, {
    game: games[gameId], gameId, page, ready, listing, rooms, state, nick, joined,
    hostOnline, pending, nicknameRejected, commands, transition, seatArrivals, requestedTeam,
  });
}

function play(action, previewed = false) {
  if (pendingPrivate) return;
  if (previewed) previewedMove = { room, rev: state.rev, action };
  if (state.host === nick) {
    applyMove(nick, action);
    return;
  }
  const encoded = JSON.stringify(action);
  if (actionFrom(encoded) === undefined) return;
  const request = Symbol();
  pending = request;
  irc.send(`PRIVMSG ${room} :ig1 move ${state.rev} ${encoded}`);
  setTimeout(() => {
    if (pending !== request) return;
    pending = false;
    previewedMove = undefined;
    if (page === "room") render();
  }, 1500);
  if (!previewed) render();
}

const commands = {
  create: createRoom,
  list() { page = "list"; refresh(); render(); },
  enter(channel, team) { openRoom(channel, null, team); },
  joinTeam(team) {
    if (!ready || !joined || !state?.teamChoice || state.board !== null) return;
    if (state.players.includes(nick) && !state.teamMove) return;
    requestedTeam = team;
    if (state.host === nick) assignSeat(nick, String(team));
    else irc.send(`PRIVMSG ${room} :ig1 seat ${team}`);
    render();
  },
  refresh,
  back() { page = "home"; render(); },
  start() {
    const game = games[gameId];
    publish({ board: game.privateHands ? game.initial(state.players.length, state.starter ?? 0) : game.initial() });
  },
  play,
  rematch() {
    if (state.host === nick) acceptRematch(nick, state.round ?? 0);
    else irc.send(`PRIVMSG ${room} :ig1 again ${state.round ?? 0}`);
  },
  leave() { confirmLeave(leaveRoom); },
};

function remember() {
  if (room && state) sessionStorage.setItem("room", JSON.stringify({
    channel: room, game: state.game, state: state.host === nick ? JSON.stringify(state) : null,
  }));
}

function createRoom(mode) {
  const game = games[gameId];
  const config = game.modes[mode];
  if (!config) return;
  const players = Array(config.seats).fill(null);
  players[0] = nick;
  const teamChoice = config.seats === 4 ? true : undefined;
  openRoom(prefix + hex(), { v: 1, game: gameId, mode, host: nick, players, rev: 0, board: null, teamChoice, teamMove: teamChoice });
}

function assignSeat(player, team) {
  if (state.board !== null || (team !== undefined && (!state.teamChoice || !/^[01]$/.test(team)))) return;
  const current = state.players.indexOf(player);
  if (current >= 0 && (!state.teamMove || team === undefined || current % 2 === Number(team))) return;
  const free = state.players.findIndex((occupant, index) => occupant === null
    && (team === undefined || index % 2 === Number(team)));
  if (free < 0) return;
  const players = [...state.players];
  if (current >= 0) players[current] = null;
  players[free] = player;
  const starter = current === (state.starter ?? 0) ? free : state.starter;
  publish({ players, starter });
}

function openRoom(channel, initial, team) {
  room = channel;
  state = initial;
  transition = undefined;
  previewedMove = undefined;
  seatArrivals.clear();
  page = "room";
  joined = false;
  occupants = new Set();
  hostOnline = false;
  pending = false;
  snapshotRequest = snapshotReply = undefined;
  pendingPrivate = undefined;
  requestedTeam = team;
  chat.clear();
  say("");
  remember();
  irc.send(`JOIN ${room}`);
  render();
}

function leaveRoom() {
  if (ready) irc.send(`PART ${room}`);
  sessionStorage.removeItem("room");
  room = state = null;
  transition = undefined;
  previewedMove = undefined;
  seatArrivals.clear();
  joined = false;
  snapshotRequest = snapshotReply = undefined;
  pendingPrivate = undefined;
  requestedTeam = undefined;
  page = "home";
  chat.clear();
  say("");
  render();
}

function changeGame(event) {
  const requested = location.hash.slice(1);
  const next = Object.hasOwn(games, requested) ? requested : "tris";
  if (next === gameId) return;
  if (matchInProgress()) history.replaceState(history.state, "", event.oldURL);
  confirmLeave(() => {
    history.replaceState(history.state, "", event.newURL);
    if (room) leaveRoom();
    gameId = next;
    page = "home";
    listing = false;
    query = null;
    rooms.clear();
    render();
  });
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

function updateState(next) {
  const previous = state;
  state = next;
  if (previous?.board === null && next.board === null) {
    next.players.forEach((player, seat) => {
      if (player === previous.players[seat]) return;
      seatArrivals.delete(seat);
      if (!player) return;
      const arrived = performance.now();
      seatArrivals.set(seat, arrived);
      setTimeout(() => {
        if (seatArrivals.get(seat) !== arrived) return;
        seatArrivals.delete(seat);
        if (page === "room" && state?.board === null) render();
      }, seatArrivalMs);
    });
  }
  if (previous?.board === next.board && previous?.round === next.round) return;
  transition = undefined;
  if (previewedMove?.room === room && next.rev > previewedMove.rev) {
    const previewMatches = next.rev === previewedMove.rev + 1 && next.lastMove === previewedMove.action;
    previewedMove = undefined;
    if (previewMatches) return;
  }
  const game = games[next.game];
  const timing = game.moveAnimationMs;
  if (!timing || previous?.board == null || next.board == null
      || previous.game !== next.game || previous.rev + 1 !== next.rev
      || previous.round !== next.round
      || (!game.privateHands && (next.lastMove == null || matchMedia("(prefers-reduced-motion: reduce)").matches))) return;
  const duration = typeof timing === "function" ? timing(next.lastMove, previous.board, next.board) : timing;
  if (!duration) return;
  const current = { board: previous.board, started: performance.now() };
  transition = current;
  setTimeout(() => {
    if (transition !== current) return;
    transition = undefined;
    render();
  }, duration);
}

function publish(changes, step) {
  updateState({ ...state, ...changes, rev: state.rev + 1 });
  const privateHands = games[gameId].privateHands;
  const topic = topicFor(state, privateHands);
  if (!privateHands && step && topic !== JSON.stringify(state)) {
    irc.send(`PRIVMSG ${room} :ig1 step ${state.rev} ${step.sender} ${JSON.stringify(step.action)}`);
  }
  irc.send(`TOPIC ${room} :${topic}`);
  if (privateHands && state.board !== null) {
    state.players.forEach((player, seat) => {
      if (player !== nick) sendPrivateView(player, seat);
    });
  }
  remember();
  render();
}

function moveChanges(sender, action) {
  const game = games[gameId];
  const board = game.action(state.board, state.players.indexOf(sender), action,
    state.starter ?? 0, state.players.indexOf(state.host));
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
  const nextStarter = ((state.starter ?? 0) + 1) % state.players.length;
  if (accepted === (1 << state.players.length) - 1) publish({
    board: game.restart ? game.restart(state.board, nextStarter) : game.initial(),
    round: round + 1, starter: nextStarter, rematch: 0,
    lastMove: null, gameNotice: undefined,
  });
  else publish({ rematch: accepted });
}

function snapshot(value, sender) {
  const next = readState(value, nick);
  if (!next || (sender && next.host !== sender)
      || (state && (next.host !== state.host || next.rev < state.rev))) return;
  if (games[next.game].privateHands) {
    if (next.board != null) return;
    if (next.remote && state?.board != null) {
      if (next.rev <= state.rev || next.rev <= pendingPrivate?.rev) return;
      pendingPrivate = next;
      requestSnapshot();
      return;
    }
  }
  if (state?.rev === next.rev && state.remote !== true) return;
  updateState(next);
  gameId = next.game;
  pending = false;
  if (state.remote === true) requestSnapshot();
  else snapshotRequest = undefined;
  remember();
  render();
}

function requestSnapshot() {
  const metadata = pendingPrivate ?? state;
  if (!joined || !hostOnline || !metadata?.remote || !metadata.players.includes(nick)
      || snapshotRequest?.rev === metadata.rev) return;
  const request = { id: hex(), rev: metadata.rev, parts: new Map() };
  snapshotRequest = request;
  const ask = () => {
    if (snapshotRequest === request) irc.send(`PRIVMSG ${metadata.host} :ig1 sync ${room} ${request.id}`);
  };
  if (games[gameId].privateHands) setTimeout(ask, 800);
  else ask();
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
  if (games[gameId].privateHands) {
    sendPrivateView(peer, state.players.indexOf(peer));
    return;
  }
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

function sendPrivateView(peer, seat) {
  if (seat < 0) return;
  const view = JSON.stringify(games[gameId].privateView(state.board, seat));
  irc.send(`PRIVMSG ${peer} :ig1 view ${room} ${state.rev} ${view}`);
}

function receivePrivateView(sender, text) {
  const message = /^ig1 view (\S+) (\d+) (.+)$/.exec(text);
  const incoming = pendingPrivate ?? state;
  if (!message || !incoming?.remote || sender !== incoming.host || message[1] !== room || Number(message[2]) !== incoming.rev
      || !games[gameId].privateHands || !incoming.players.includes(nick)) return;
  const { remote, ...metadata } = incoming;
  let board;
  try { board = JSON.parse(message[3]); } catch { return; }
  const next = readState(JSON.stringify({ ...metadata, board }), nick);
  if (!next) return;
  pendingPrivate = undefined;
  updateState(next);
  snapshotRequest = undefined;
  pending = false;
  remember();
  render();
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
  if (!step || sender !== state?.host || state.host === nick || state.board == null || games[gameId].privateHands
      || Number(step[1]) !== state.rev + 1 || !state.players.includes(step[2])) return;
  const action = actionFrom(step[3]);
  if (action === undefined) return;
  const changes = moveChanges(step[2], action);
  if (!changes) return;
  updateState({ ...state, ...changes, rev: Number(step[1]) });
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
    if (message && message[1] === room && chatPeers().includes(sender)) chat.add(sender, message[2]);
  } else if (command === "PRIVMSG" && params[0] === nick && params[1].startsWith("ig1 view ")) {
    receivePrivateView(sender, params[1]);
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
      publish(state.players.length === 4 ? { teamChoice: true, teamMove: true } : {});
    } else if (state) {
      hostOnline = occupants.has(state.host);
      if (!hostOnline) say("The host has disconnected.");
      if (state.board === null && !state.players.includes(nick)) {
        if (state.teamChoice && requestedTeam !== undefined) commands.joinTeam(requestedTeam);
        else if (!state.teamChoice) irc.send(`PRIVMSG ${room} :ig1 seat`);
      }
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
    if (type === "seat") assignSeat(sender, rev);
    else if (type === "move" && rev === String(state.rev)) {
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
      pendingPrivate = undefined;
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
addEventListener("hashchange", changeGame);
document.addEventListener("click", confirmLinkExit);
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

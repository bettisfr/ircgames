import { Irc } from "./irc.js";
import { tris } from "./games/tris.js";

const games = { tris };
const prefix = "#ircgames-";
const screen = document.querySelector("#screen");
const connection = document.querySelector("#connection");
const notice = document.querySelector("#notice");
const endpoint = new URLSearchParams(location.search).get("irc")
  || (["localhost", "127.0.0.1"].includes(location.hostname)
    ? "ws://127.0.0.1:8765/" : "");
const hex = () => [...crypto.getRandomValues(new Uint8Array(8))]
  .map(byte => byte.toString(16).padStart(2, "0")).join("");
const nick = sessionStorage.nick ||= `ig${hex().slice(0, 7)}`;
const validNick = value => typeof value === "string" && /^ig[a-f0-9]{7}$/.test(value);
const validRoom = channel => /^#ircgames-[a-f0-9]{16}$/.test(channel);
const saved = JSON.parse(sessionStorage.getItem("room") || "null");
let room = saved && validRoom(saved.channel) ? saved.channel : null;
let state = room ? readState(saved.state) : null;
let gameId = state?.game ?? "tris";
let page = room ? "room" : "home";
let irc, ready = false, joined = false, hostOnline = false, attempts = 0;
let occupants = new Set();
let listing = false, rooms = new Map(), pending = false;
let reconnect, listTimer;

function readState(value) {
  try {
    const item = JSON.parse(value);
    const game = Object.hasOwn(games, item.game) && games[item.game];
    const mode = game && Object.hasOwn(game.modes, item.mode) && game.modes[item.mode];
    if (item.v === 1 && mode && validNick(item.host) && Array.isArray(item.players)
        && item.players.length === mode.seats && item.players[0] === item.host
        && item.players.every(player => player === null || validNick(player))
        && Number.isSafeInteger(item.rev) && item.rev >= 0
        && (item.board === null || (item.players.every(Boolean) && game.validState(item.board)))) {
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
}

function render() {
  const game = games[gameId];
  const title = element("h1", game.title);
  const actions = element("div", "", "actions");
  screen.replaceChildren(title);
  if (page === "home") {
    const label = element("label", "Gioco");
    const select = element("select");
    for (const [id, entry] of Object.entries(games)) {
      const option = element("option", entry.title);
      option.value = id;
      select.append(option);
    }
    select.value = gameId;
    select.onchange = () => { gameId = select.value; };
    label.append(select);
    screen.append(label);
    actions.append(button("Crea", createRoom, !ready, "primary"),
      button("Partecipa", () => { page = "list"; refresh(); render(); }, !ready));
  } else if (page === "list") {
    const list = element("ul", "", "rooms");
    for (const [channel, candidate] of rooms) {
      if (candidate.game !== gameId || candidate.board !== null
          || candidate.players.every(Boolean)) continue;
      const seats = candidate.players.filter(Boolean).length;
      const row = element("li");
      row.append(element("span", `${game.modes[candidate.mode].label} · ${candidate.host} · ${seats}/${candidate.players.length}`),
        button("Entra", () => openRoom(channel, null), !ready));
      list.append(row);
    }
    screen.append(element("h2", "Tavoli aperti"));
    if (!list.children.length) {
      screen.append(element("p", listing ? "Ricerca dei tavoli…" : "Nessun tavolo disponibile.", "muted"));
    }
    screen.append(list);
    actions.append(button("Aggiorna", refresh, !ready || listing),
      button("Indietro", () => { page = "home"; render(); }));
  } else {
    const seat = state?.players.indexOf(nick) ?? -1;
    const hosting = state?.host === nick;
    if (!state) screen.append(element("p", "Ingresso nel tavolo…"));
    else {
      const seats = state.players.filter(Boolean).length;
      screen.append(element("p", `${game.modes[state.mode].label} · ${seats}/${state.players.length} giocatori`, "muted"));
      if (state.board === null) {
        screen.append(element("h2", "Stanza d’attesa"));
        state.players.forEach((player, index) => {
          screen.append(element("p", `Posto ${index + 1} · ${player === nick ? "Tu" : player || "Libero"}`));
        });
        if (hosting) actions.append(button("Avvia", () => publish({ board: game.initial() }),
          !ready || !joined || !state.players.every(Boolean), "primary"));
        else if (seat >= 0) screen.append(element("p", "In attesa che chi ospita avvii la partita."));
        else if (state.players.every(Boolean)) screen.append(element("p", "Il tavolo è al completo."));
        else screen.append(element("p", "Assegnazione del posto…"));
      } else {
        screen.append(...game.render(game.view(state.board, seat), ready && joined && hostOnline && !pending ? seat : -1,
          action => {
            if (hosting) applyMove(nick, action);
            else {
              pending = true;
              irc.send(`PRIVMSG ${room} :ig1 move ${state.rev} ${action}`);
              setTimeout(() => { pending = false; if (page === "room") render(); }, 1500);
              render();
            }
          }, element));
      }
    }
    actions.append(button("Esci dal tavolo", leaveRoom));
  }
  screen.append(actions);
}

function remember() {
  if (room && state) sessionStorage.setItem("room", JSON.stringify({
    channel: room, state: state.host === nick ? JSON.stringify(state) : null,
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
  page = "home";
  say("");
  render();
}

function refresh() {
  if (!ready || listing) return;
  listing = true;
  rooms = new Map();
  irc.send("LIST");
  render();
}

function publish(changes) {
  state = { ...state, ...changes, rev: state.rev + 1 };
  irc.send(`TOPIC ${room} :${JSON.stringify(state)}`);
  remember();
  render();
}

function applyMove(sender, action) {
  if (state.board === null) return;
  const board = games[gameId].action(state.board, state.players.indexOf(sender), action);
  if (board !== null) publish({ board });
}

function snapshot(value, sender) {
  const next = readState(value);
  if (!next || (sender && next.host !== sender)
      || (state && (next.host !== state.host || next.rev < state.rev))) return;
  state = next;
  gameId = next.game;
  pending = false;
  remember();
  render();
}

function receive(command, sender, params) {
  if (command === "001") {
    ready = true;
    attempts = 0;
    say("");
    connection.textContent = "Connesso";
    if (room) irc.send(`JOIN ${room}`);
    if (page === "list") refresh();
    render();
  } else if (command === "322" && listing && validRoom(params[1])) {
    const candidate = readState(params[3]);
    if (candidate) rooms.set(params[1], candidate);
  } else if (command === "323" && listing) {
    listing = false;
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
      if (!hostOnline) say("Chi ospita si è scollegato.");
      irc.send(`PRIVMSG ${room} :ig1 seat`);
    } else {
      say("Il tavolo è scaduto.");
    }
    render();
  } else if (command === "TOPIC" && params[0] === room) {
    snapshot(params[1], sender);
  } else if (command === "JOIN" && params[0] === room && sender === state?.host) {
    hostOnline = true;
    say("");
    render();
  } else if ((command === "QUIT" || (command === "PART" && params[0] === room)) && state) {
    if (sender === state.host) {
      hostOnline = false;
      say("Chi ospita si è scollegato.");
      render();
    } else if (state.host === nick && state.board === null && state.players.includes(sender)) {
      publish({ players: state.players.map(player => player === sender ? null : player) });
    }
  } else if (command === "PRIVMSG" && params[0] === room && state?.host === nick && validNick(sender)) {
    const [protocol, type, rev, cell] = params[1].split(" ");
    if (protocol !== "ig1") return;
    if (type === "seat" && state.board === null && !state.players.includes(sender)) {
      const free = state.players.indexOf(null);
      if (free < 0) return;
      const players = [...state.players];
      players[free] = sender;
      publish({ players });
    } else if (type === "move" && rev === String(state.rev) && /^\d+$/.test(cell)) {
      applyMove(sender, Number(cell));
    }
  }
}

function connect() {
  connection.textContent = "Connessione…";
  try {
    irc = new Irc(endpoint, nick, receive, () => {
      ready = joined = hostOnline = listing = false;
      occupants = new Set();
      connection.textContent = "Disconnesso";
      render();
      clearTimeout(reconnect);
      reconnect = setTimeout(connect, Math.min(8000, 1000 * (2 ** attempts++)));
    });
  } catch {
    connection.textContent = "Indirizzo IRC non valido";
  }
}

render();
if (endpoint && /^wss?:\/\//.test(endpoint)) {
  connect();
  listTimer = setInterval(() => { if (page === "list") refresh(); }, 5000);
  addEventListener("pagehide", () => {
    clearInterval(listTimer);
    clearTimeout(reconnect);
    irc?.socket.close();
  });
} else {
  connection.textContent = "Disconnesso";
  say("Serve un endpoint IRC WebSocket. Aggiungi ?irc=wss://… all’indirizzo.");
}

// The table workflow without a page: lobby search, seats, the host's authority over
// moves, rematches, reconnection and snapshot recovery. Everything outside, such as
// the IRC socket, storage, timers, the clock and the screen, comes in as a port, so
// the same code runs in the browser (app.js) and in Node tests.
import { actionFrom } from "../transport/wire.js";
import { format, LOBBY, parse, TABLE_PREFIX, validNick, validRoom } from "../protocol/messages.js";
import { privateSync } from "./sync/private.js";
import { publicSync } from "./sync/public.js";
import { botDecision, randomPolicy, validBotLevel } from "./bots.js";

const browserTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: id => clearTimeout(id),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: id => clearInterval(id),
};

// A table's optional name: printable text, at most 32 characters and 48 bytes, so the
// topic stays well within IRC's limits.
const nameBytes = new TextEncoder();
export function tableName(value) {
  const name = String(value ?? "").replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim();
  const short = [...name].slice(0, 32).join("");
  return nameBytes.encode(short).length <= 48 ? short : [...short].slice(0, 16).join("");
}
const validName = name => name === undefined || (typeof name === "string" && name !== "" && tableName(name) === name);

// A seat drawn at random, out of count.
export const randomSeat = count => crypto.getRandomValues(new Uint32Array(1))[0] % count;
// Seats a host may fill with the random bot: a mask, bit n for seat n.
export const botSeats = state => state?.players.flatMap((player, seat) => ((state.bots ?? 0) >> seat) & 1 ? [seat] : []) ?? [];
export const isBot = (state, player) => botSeats(state).some(seat => state.players[seat] === player);
export const randomHex = () => [...crypto.getRandomValues(new Uint8Array(8))]
  .map(byte => byte.toString(16).padStart(2, "0")).join("");

// Ports
//   connect(endpoint, nick, receive, disconnected) → { send(line), close(), dispose() }
//   storage: { save({ channel, game, state }), clear() }   the table to rejoin after a reload
//   ui: { changed(), notice(code), connection(code, state), chat(sender, text), chatCleared() }
//       notice and connection get language-neutral codes, such as "hostDisconnected"
//       or "connected"; an empty notice clears it. The page translates them.
//   saved: what storage last saved, or null
//   clock: wall-clock milliseconds, for when a table was opened (now() is monotonic)
export function createTable({
  games, nick, endpoint, requestedGame = "", saved = null, connect, storage, ui,
  timers = browserTimers, now = () => performance.now(), random = randomHex, drawSeat = randomSeat,
  reducedMotion = () => false, seatArrivalMs = 1800, clock = () => Date.now(),
  botPick = randomSeat, botDelayMs = 900, botPolicy = randomPolicy(botPick),
}) {
  const defaultGame = "tris";
  let room = saved && validRoom(saved.channel) && (saved.game ?? defaultGame) === (requestedGame || defaultGame)
    ? saved.channel : null;
  let state = room ? readState(saved.state) : null;
  let gameId = state?.game ?? (Object.hasOwn(games, requestedGame) ? requestedGame : defaultGame);
  let page = room ? "room" : "home";
  let irc, ready = false, joined = false, hostOnline = false, attempts = 0;
  let occupants = new Set();
  // listed: a search for this game's tables has ended, so an empty list means none.
  let listing = false, listed = false, rooms = new Map(), pending = false;
  let query;
  let reconnect, listTimer;
  let nicknameRejected = false;
  let throttledUntil = 0;
  let snapshotRequest;
  let awaitedView; // Card games: the topic of a newer revision whose view has not arrived yet.
  let requestedTeam;
  let transition;
  let previewedMove;
  let botTimer, animationUntil = 0;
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
          && validName(item.name) && game.validOptions(item.options)
          && (item.created === undefined || (Number.isSafeInteger(item.created) && item.created > 0))
          && (item.round === undefined || (Number.isSafeInteger(item.round) && item.round >= 0))
          && (item.starter === undefined || (Number.isInteger(item.starter) && item.starter >= 0 && item.starter < mode.seats))
          && (item.rematch === undefined || (Number.isInteger(item.rematch) && item.rematch >= 0 && item.rematch < (1 << mode.seats) - 1))
          && (item.bots === undefined || (Number.isInteger(item.bots) && item.bots > 0 && item.bots < (1 << mode.seats)
            && item.players.every((player, seat) => !((item.bots >> seat) & 1) || (player !== null && player !== item.host))))
          // A stronger bot's level, by seat (null: random); only for bot seats.
          && (item.botLevels === undefined || (Array.isArray(item.botLevels) && item.botLevels.length === mode.seats
            && item.botLevels.some(Boolean) && item.botLevels.every((level, seat) => level === null
              || (((item.bots ?? 0) >> seat) & 1 && validBotLevel(game, level)))))
          && (item.board === null || (item.players.every(Boolean) &&
            (item.remote === true ? item.board === undefined
              : audience === null || !game.privateHands
                ? game.validState(item.board, mode.seats)
                : game.validView(item.board, item.players.indexOf(audience), mode.seats))))
          && (item.lastMove == null || game.validLastMove(item.board, item.lastMove))) {
        return item;
      }
    } catch {
      // Topics can contain arbitrary IRC text.
    }
    return null;
  }

  const changed = () => ui.changed();
  const say = text => ui.notice(text);

  function message(target, text) {
    irc.send(`PRIVMSG ${target} :${text}`);
  }

  // How the table's state reaches guests depends on whether the game has private hands.
  const syncs = { public: publicSync(), private: privateSync() };
  const syncFor = id => games[id].privateHands ? syncs.private : syncs.public;
  // What a sync strategy may read and send.
  const io = {
    nick,
    timers,
    get room() { return room; },
    get state() { return state; },
    get game() { return games[gameId]; },
    live: () => ready && joined,
    message,
    topic: text => irc.send(`TOPIC ${room} :${text}`),
  };

  function resetSync() {
    snapshotRequest = undefined;
    awaitedView = undefined;
    syncs.public.reset();
    syncs.private.reset();
  }

  function chatPeers() {
    if (!ready || !joined || !state?.players.includes(nick)) return [];
    return state.players.filter(player => player && player !== nick && !isBot(state, player));
  }

  function matchInProgress() {
    return page === "room" && Boolean(state?.players.includes(nick))
      && (state.remote === true || (state.board != null && !games[gameId].finished(state.board)));
  }

  function play(action, previewed = false) {
    if (awaitedView) return;
    if (previewed) previewedMove = { room, rev: state.rev, action };
    if (state.host === nick) {
      applyMove(nick, action);
      return;
    }
    if (actionFrom(JSON.stringify(action)) === undefined) return;
    const request = Symbol();
    pending = request;
    if (games[gameId].privateActions) message(state.host, format.privateMove(room, state.rev, action));
    else message(room, format.move(state.rev, action));
    timers.setTimeout(() => {
      if (pending !== request) return;
      pending = false;
      previewedMove = undefined;
      if (page === "room") changed();
    }, 1500);
    if (!previewed) changed();
  }

  const commands = {
    create: createRoom,
    // The open tables are listed on the game's own page: "list" is kept as a name for
    // looking again.
    list() { refresh(true); },
    enter(channel, team) { openRoom(channel, null, team); },
    joinTeam(team) {
      if (!ready || !joined || !state?.teamChoice || state.board !== null) return;
      if (state.players.includes(nick) && !state.teamMove) return;
      requestedTeam = team;
      if (state.host === nick) assignSeat(nick, String(team));
      else message(room, format.seat(team));
      changed();
    },
    refresh,
    back() { page = "home"; refresh(); changed(); },
    start() {
      const game = games[gameId];
      // Who begins is drawn, so the host has no edge; rematches and deals then rotate.
      // (drawSeat null keeps the host's seat, for tests.)
      const starter = drawSeat ? drawSeat(state.players.length) : state.starter ?? 0;
      publish({ board: game.initial({ seats: state.players.length, starter, options: state.options }), starter });
    },
    play,
    // Host, before the start: a bot takes a free seat.
    // level: "random", or one of the game's botLevels; label: its name in the host's
    // language (as "forte"), which with the seat names the bot: "forte-2".
    addBot(seat, level = "random", label = level) {
      if (!state || state.host !== nick || state.board !== null || state.players[seat] !== null) return;
      const game = games[gameId];
      if (level !== "random" && !validBotLevel(game, level)) return;
      const named = `${label}-${seat + 1}`;
      const name = [named, `bot-${seat + 1}`].find(candidate => validNick(candidate) && !state.players.includes(candidate));
      if (!name) return;
      const players = [...state.players];
      players[seat] = name;
      publish({ players, bots: (state.bots ?? 0) | (1 << seat), botLevels: withLevel(seat, level === "random" ? null : level) });
    },
    removeBot(seat) {
      if (!state || state.host !== nick || state.board !== null || !((state.bots ?? 0) >> seat & 1)) return;
      const players = [...state.players];
      players[seat] = null;
      const bots = (state.bots ?? 0) & ~(1 << seat);
      publish({ players, bots: bots || undefined, botLevels: withLevel(seat, null) });
    },
    rematch() {
      if (state.host === nick) acceptRematch(nick, state.round ?? 0);
      else message(room, format.again(state.round ?? 0));
    },
    leave: leaveRoom,
  };

  function remember() {
    if (room && state) storage.save({
      channel: room, game: state.game, state: state.host === nick ? JSON.stringify(state) : null,
    });
  }

  function createRoom(mode, name, options) {
    const game = games[gameId];
    const config = game.modes[mode];
    if (!config) return;
    const players = Array(config.seats).fill(null);
    players[0] = nick;
    // Four seats play in two teams, unless the mode says each plays for themselves.
    const teamChoice = config.seats === 4 && config.teams !== false ? true : undefined;
    openRoom(TABLE_PREFIX + random(), {
      v: 1, game: gameId, mode, host: nick, name: tableName(name) || undefined, options: game.chooseOptions(options),
      created: Math.floor(clock() / 1000), players, rev: 0, board: null, teamChoice, teamMove: teamChoice,
    });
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
    resetSync();
    requestedTeam = team;
    ui.chatCleared();
    say("");
    remember();
    irc.send(`JOIN ${room}`);
    changed();
  }

  function leaveRoom() {
    if (ready) irc.send(`PART ${room}`);
    storage.clear();
    room = state = null;
    transition = undefined;
    previewedMove = undefined;
    seatArrivals.clear();
    joined = false;
    resetSync();
    requestedTeam = undefined;
    page = "home";
    ui.chatCleared();
    say("");
    refresh();
    changed();
  }

  // Called once the page has confirmed that the player may leave a match.
  function switchGame(next) {
    if (room) leaveRoom();
    gameId = next;
    page = "home";
    listing = false;
    listed = false;
    query = null;
    rooms.clear();
    refresh();
    changed();
  }

  // Asks the lobby for the open tables of this game. The list on screen stays while the
  // answers come in (a new table shows at once); those that did not answer then go.
  let found = null;
  // force: a new search even while one runs (whoever asks wants what is open now).
  function refresh(force = false) {
    if (!ready || (listing && !force)) return;
    listing = true;
    found = new Map();
    const request = random();
    query = request;
    message(LOBBY, format.find(request, gameId));
    timers.setTimeout(() => {
      if (query !== request) return;
      listing = false;
      query = null;
      rooms = found;
      found = null;
      listed = true;
      if (page === "home") changed();
    }, 2000);
    changed();
  }

  function updateState(next) {
    const previous = state;
    state = next;
    if (previous?.board === null && next.board === null) {
      next.players.forEach((player, seat) => {
        if (player === previous.players[seat]) return;
        seatArrivals.delete(seat);
        if (!player) return;
        const arrived = now();
        seatArrivals.set(seat, arrived);
        timers.setTimeout(() => {
          if (seatArrivals.get(seat) !== arrived) return;
          seatArrivals.delete(seat);
          if (page === "room" && state?.board === null) changed();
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
    // A match begins, or begins again: a game whose first hand flies in (the cards)
    // keeps the bots waiting until it has landed.
    if (next.board != null && (previous?.board == null || previous.round !== next.round) && game?.dealAnimationMs) {
      animationUntil = Math.max(animationUntil, now() + game.dealAnimationMs(next.board));
    }
    if (previous?.board == null || next.board == null
        || previous.game !== next.game || previous.rev + 1 !== next.rev
        || previous.round !== next.round
        || (!game.privateHands && (next.lastMove == null || reducedMotion()))) return;
    const duration = game.moveAnimationMs(next.lastMove, previous.board, next.board);
    if (!duration) return;
    animationUntil = now() + duration;
    const current = { board: previous.board, started: now() };
    transition = current;
    timers.setTimeout(() => {
      if (transition !== current) return;
      transition = undefined;
      changed();
    }, duration);
  }

  // The bot levels with this seat's set (null: random), or undefined when all are random.
  function withLevel(seat, level) {
    const levels = state.botLevels ? [...state.botLevels] : state.players.map(() => null);
    levels[seat] = level;
    return levels.some(Boolean) ? levels : undefined;
  }

  function publish(changes, step) {
    updateState({ ...state, ...changes, rev: state.rev + 1 });
    syncFor(gameId).publish(io, step);
    remember();
    changed();
    scheduleBot();
  }

  // Host: when a bot is to move, it plays, after a pause and once the last move has
  // been shown, the move its policy picks (see bots.js).
  function scheduleBot() {
    timers.clearTimeout(botTimer);
    if (!state || state.host !== nick || state.board == null || !state.bots) return;
    const game = games[gameId];
    if (game.finished(state.board)) return;
    const seat = game.turn(state.board, state.starter ?? 0);
    if (!Number.isInteger(seat) || !((state.bots >> seat) & 1)) return;
    const rev = state.rev;
    // The bot starts thinking once the last move has been shown, and plays no sooner
    // than a short pause after it, however fast it decides: a bot that thinks long
    // (an engine in a worker) thinks during the pause.
    const earliest = Math.max(animationUntil, now()) + botDelayMs;
    botTimer = timers.setTimeout(() => {
      if (!state || state.rev !== rev || !ready || !joined) return;
      const bot = state.players[seat];
      const level = state.botLevels?.[seat];
      const decided = botDecision({
        game, board: state.board, seat, starter: state.starter ?? 0, pick: botPick,
        policy: level ? game.botLevels[level] : game.botLevels?.random ?? botPolicy, level: level ?? "random",
        accepts: candidate => moveChanges(bot, candidate) !== null,
      });
      // By the time it answers the table may have moved on, or been left.
      const play = move => {
        if (!state || state.rev !== rev || !ready || !joined || move === undefined) return;
        if (moveChanges(bot, move) !== null) applyMove(bot, move);
      };
      const playInTime = move => {
        const wait = earliest - now();
        if (wait > 0) botTimer = timers.setTimeout(() => play(move), wait);
        else play(move);
      };
      if (typeof decided?.then === "function") decided.then(playInTime);
      else playInTime(decided);
    }, Math.max(0, animationUntil - now()));
  }

  function moveChanges(sender, action) {
    const game = games[gameId];
    const board = game.action(state.board, action, {
      seat: state.players.indexOf(sender), starter: state.starter ?? 0, hostSeat: state.players.indexOf(state.host),
    });
    if (board === null) return null;
    return { board, lastMove: action, gameNotice: game.moveNotice(state.board, board, state.gameNotice) };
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
    // Bots always want another game.
    const accepted = (state.rematch ?? 0) | (1 << seat) | (state.bots ?? 0);
    if (accepted === state.rematch) return;
    const nextStarter = ((state.starter ?? 0) + 1) % state.players.length;
    if (accepted === (1 << state.players.length) - 1) publish({
      board: game.restart(state.board, { seats: state.players.length, starter: nextStarter, options: state.options }),
      round: round + 1, starter: nextStarter, rematch: 0,
      lastMove: null, gameNotice: undefined,
    });
    else publish({ rematch: accepted });
  }

  function snapshot(value, sender) {
    const next = readState(value, nick);
    if (!next || (sender && next.host !== sender)
        || (state && (next.host !== state.host || next.rev < state.rev))) return;
    const decision = syncFor(next.game).topicUpdate(next, state, awaitedView);
    if (decision === "ignore") return;
    if (decision === "await") {
      awaitedView = next;
      requestSnapshot();
      return;
    }
    if (state?.rev === next.rev && state.remote !== true) return;
    updateState(next);
    gameId = next.game;
    pending = false;
    if (state.remote === true) requestSnapshot();
    else snapshotRequest = undefined;
    remember();
    changed();
  }

  function requestSnapshot() {
    const metadata = awaitedView ?? state;
    if (!joined || !hostOnline || !metadata?.remote || !metadata.players.includes(nick)
        || snapshotRequest?.rev === metadata.rev) return;
    const request = { id: random(), rev: metadata.rev, parts: new Map() };
    snapshotRequest = request;
    const ask = () => {
      if (snapshotRequest === request) message(metadata.host, format.sync(room, request.id));
    };
    const delay = syncFor(gameId).askDelayMs;
    if (delay) timers.setTimeout(ask, delay);
    else ask();
    const retry = () => {
      if (snapshotRequest !== request) return;
      if (now() - request.activity < 5000) {
        timers.setTimeout(retry, 5000);
        return;
      }
      snapshotRequest = undefined;
      requestSnapshot();
    };
    timers.setTimeout(retry, 5000);
  }

  function receiveView(sender, view) {
    const next = syncFor(gameId).acceptView?.({ incoming: awaitedView ?? state, nick, room, sender, view, readState });
    if (!next) return;
    awaitedView = undefined;
    updateState(next);
    snapshotRequest = undefined;
    pending = false;
    remember();
    changed();
  }

  function receivePart(sender, part) {
    const complete = syncFor(gameId).collectPart?.({ request: snapshotRequest, state, room, sender, part, now: now() });
    if (!complete) return;
    const next = readState(complete.json);
    if (next?.rev === complete.rev && next.remote !== true) snapshot(complete.json, sender);
  }

  function receiveStep(sender, step) {
    const next = syncFor(gameId).replayStep?.({ state, nick, sender, step, moveChanges });
    if (!next) return;
    updateState(next);
    pending = false;
    changed();
  }

  function receive(command, sender, params) {
    if (command === "ERROR" && /connect too many times/i.test(params[0] ?? "")) {
      throttledUntil = now() + 120_000;
      say("throttled");
    } else if (command === "433" || command === "432" || command === "437") {
      nicknameRejected = true;
      say(command === "433" ? "nicknameInUse" : "nicknameUnavailable");
      irc.close();
    } else if (command === "001") {
      irc.send(`JOIN ${LOBBY}`);
    } else if (command === "366" && params[1] === LOBBY) {
      ready = true;
      attempts = 0;
      throttledUntil = 0;
      say("");
      ui.connection("connected", "online");
      if (room) irc.send(`JOIN ${room}`);
      if (page === "home") refresh();
      changed();
    } else if (command === "PRIVMSG" && params[0] === LOBBY) {
      const find = parse(params[1]);
      if (find?.type === "find" && validNick(sender) && joined && state?.host === nick
          && state.game === find.game && state.board === null && state.players.includes(null)) {
        message(sender, format.table(find.request, room, state));
      }
    } else if (command === "PRIVMSG" && params[0] === nick) {
      receiveDirect(sender, parse(params[1]));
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
        publish(state.players.length === 4 && games[state.game]?.modes[state.mode]?.teams !== false ? { teamChoice: true, teamMove: true } : {});
      } else if (state) {
        hostOnline = occupants.has(state.host);
        if (!hostOnline) say("hostDisconnected");
        if (state.board === null && !state.players.includes(nick)) {
          if (state.teamChoice && requestedTeam !== undefined) commands.joinTeam(requestedTeam);
          else if (!state.teamChoice) message(room, format.seat());
        }
        else requestSnapshot();
      } else {
        say("tableExpired");
      }
      changed();
    } else if (command === "TOPIC" && params[0] === room) {
      snapshot(params[1], sender);
    } else if (command === "JOIN" && params[0] === room && sender === state?.host) {
      hostOnline = true;
      say("");
      requestSnapshot();
      changed();
    } else if ((command === "QUIT" || (command === "PART" && params[0] === room)) && state) {
      if (sender === state.host) {
        hostOnline = false;
        snapshotRequest = undefined;
        say("hostDisconnected");
        changed();
      } else if (state.host === nick && state.board === null && state.players.includes(sender) && !isBot(state, sender)) {
        publish({ players: state.players.map(player => player === sender ? null : player) });
      }
    } else if (command === "PRIVMSG" && params[0] === room) {
      receiveTable(sender, parse(params[1]));
    }
  }

  // Direct messages: chat, private views and snapshots, and replies to a table search.
  function receiveDirect(sender, received) {
    if (received?.type === "chat") {
      if (received.room === room && chatPeers().includes(sender)) ui.chat(sender, received.text);
    } else if (received?.type === "privateMove") {
      if (games[gameId].privateActions && joined && state?.host === nick && received.room === room
          && received.rev === state.rev && validNick(sender) && sender !== nick
          && state.players.includes(sender) && !isBot(state, sender)) applyMove(sender, received.action);
    } else if (received?.type === "view") {
      receiveView(sender, received);
    } else if (received?.type === "viewPart") {
      const view = syncFor(gameId).collectViewPart?.({ incoming: awaitedView ?? state, room, sender, part: received });
      if (view) receiveView(sender, view);
    } else if (received?.type === "sync") {
      if (received.room === room && joined && state?.host === nick && state.board != null
          && sender !== nick && state.players.includes(sender) && !isBot(state, sender)) syncFor(gameId).answer(io, sender, received.request);
    } else if (received?.type === "part") {
      receivePart(sender, received);
    } else if (received?.type === "table" && listing) {
      if (received.request !== query || !validRoom(received.room)) return;
      const candidate = readState(received.state);
      if (candidate?.host !== sender || candidate.game !== gameId) return;
      rooms.set(received.room, candidate);
      found?.set(received.room, candidate);
      if (page === "home") changed();
    }
  }

  // Table channel: the host replays steps for guests; guests send seats, moves and rematches to the host.
  function receiveTable(sender, received) {
    if (!received || !state) return;
    if (received.type === "step") {
      receiveStep(sender, received);
      return;
    }
    // Nobody on IRC speaks for a bot, even someone with its name.
    if (state.host !== nick || !validNick(sender) || isBot(state, sender)) return;
    if (received.type === "seat") assignSeat(sender, received.team);
    else if (received.type === "move" && !games[gameId].privateActions && received.rev === state.rev) applyMove(sender, received.action);
    else if (received.type === "again") acceptRematch(sender, received.round);
  }

  function connectIrc() {
    ui.connection("connecting", "pending");
    try {
      irc = connect(endpoint, nick, receive, () => {
        ready = joined = hostOnline = listing = false;
        query = null;
        resetSync();
        occupants = new Set();
        const delay = Math.max(0, throttledUntil - now());
        ui.connection(delay ? "waiting" : "disconnected", delay ? "pending" : "offline");
        changed();
        timers.clearTimeout(reconnect);
        if (!nicknameRejected) reconnect = timers.setTimeout(connectIrc,
          Math.max(delay, Math.min(8000, 1000 * (2 ** attempts++))));
      });
    } catch {
      ui.connection("invalid", "offline");
    }
  }

  return {
    commands,
    chatPeers,
    matchInProgress,
    switchGame,
    sendChat(peer, text) { message(peer, format.chat(room, text)); },
    get gameId() { return gameId; },
    // What the screen shows; renderTable adds the commands.
    view() {
      return {
        game: games[gameId], gameId, page, room, ready, listing, listed, rooms, state, nick, joined,
        hostOnline, pending, nicknameRejected, transition, seatArrivals, requestedTeam,
      };
    },
    start() {
      // The game's page keeps its list of open tables fresh.
      listTimer = timers.setInterval(() => { if (page === "home") refresh(); }, 6000);
      connectIrc();
    },
    dispose() {
      timers.clearInterval(listTimer);
      timers.clearTimeout(botTimer);
      timers.clearTimeout(reconnect);
      irc?.dispose();
    },
  };
}

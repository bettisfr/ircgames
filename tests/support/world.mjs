// An in-memory IRC network and a virtual clock for running several table cores
// against each other in Node. Lines travel through one FIFO queue, so a reply is
// never handled inside the call that caused it, as on a real socket.
import { parseLine } from "../../docs/js/transport/irc.js";
import { createTable } from "../../docs/js/table/core.js";
import { games } from "../../docs/games/index.js";

export function createWorld() {
  let time = 0;
  let sequence = 0;
  let tasks = [];
  const queue = [];
  const clients = new Map();
  const channels = new Map();
  const log = [];

  const timers = {
    setTimeout(callback, ms) {
      const id = ++sequence;
      tasks.push({ id, at: time + Math.max(0, Number(ms) || 0), callback });
      return id;
    },
    clearTimeout(id) { tasks = tasks.filter(task => task.id !== id); },
    setInterval(callback, ms) {
      const id = ++sequence;
      tasks.push({ id, at: time + ms, every: ms, callback });
      return id;
    },
    clearInterval(id) { tasks = tasks.filter(task => task.id !== id); },
  };

  function deliver(client, line) {
    queue.push(() => {
      if (!client.open) return;
      const parsed = parseLine(line);
      if (parsed) client.receive(parsed.command, parsed.sender, parsed.params);
    });
  }

  function part(client, name, line) {
    const channel = channels.get(name);
    if (!channel?.has(client.nick)) return;
    for (const member of channel) deliver(clients.get(member), line);
    channel.delete(client.nick);
    if (!channel.size) channels.delete(name);
  }

  function handle(client, line) {
    if (!client.open) return;
    log.push(`${client.nick} > ${line}`);
    const [head, ...trail] = line.split(" :");
    const text = trail.join(" :");
    const [command, ...params] = head.split(" ");
    const prefix = `${client.nick}!user@host`;
    if (command === "NICK") {
      if (clients.has(params[0])) {
        deliver(client, `:irc 433 * ${params[0]} :Nickname is already in use`);
        return;
      }
      clients.set(params[0], client);
      client.registered = true;
      deliver(client, `:irc 001 ${client.nick} :Welcome`);
    } else if (!client.registered) {
      return;
    } else if (command === "JOIN") {
      const name = params[0];
      const channel = channels.get(name) ?? new Set();
      channels.set(name, channel);
      if (channel.has(client.nick)) return;
      channel.add(client.nick);
      channel.topic ??= "";
      for (const member of channel) deliver(clients.get(member), `:${prefix} JOIN ${name}`);
      if (channel.topic) deliver(client, `:irc 332 ${client.nick} ${name} :${channel.topic}`);
      deliver(client, `:irc 353 ${client.nick} = ${name} :${[...channel].join(" ")}`);
      deliver(client, `:irc 366 ${client.nick} ${name} :End of /NAMES list`);
    } else if (command === "PART") {
      part(client, params[0], `:${prefix} PART ${params[0]}`);
    } else if (command === "TOPIC") {
      const channel = channels.get(params[0]);
      if (!channel?.has(client.nick)) return;
      channel.topic = text;
      for (const member of channel) deliver(clients.get(member), `:${prefix} TOPIC ${params[0]} :${text}`);
    } else if (command === "PRIVMSG") {
      const out = `:${prefix} PRIVMSG ${params[0]} :${text}`;
      if (params[0].startsWith("#")) {
        for (const member of channels.get(params[0]) ?? []) if (member !== client.nick) deliver(clients.get(member), out);
      } else if (clients.has(params[0])) deliver(clients.get(params[0]), out);
    }
  }

  function disconnect(client, notify) {
    if (!client.open) return;
    client.open = false;
    if (clients.get(client.nick) === client) {
      clients.delete(client.nick);
      const peers = new Set();
      for (const [name, channel] of channels) {
        if (!channel.delete(client.nick)) continue;
        for (const member of channel) peers.add(member);
        if (!channel.size) channels.delete(name);
      }
      for (const peer of peers) deliver(clients.get(peer), `:${client.nick}!user@host QUIT :Quit`);
    }
    if (notify) queue.push(() => client.disconnected());
  }

  function connect(endpoint, nick, receive, disconnected) {
    const client = { nick, receive, disconnected, open: true, registered: false };
    queue.push(() => {
      handle(client, `NICK ${nick}`);
      handle(client, `USER ${nick} 0 * :IRC Games`);
    });
    return {
      send: line => queue.push(() => handle(client, line)),
      close: () => disconnect(client, true),
      dispose: () => disconnect(client, false),
      drop: () => disconnect(client, true),
    };
  }

  // Runs queued lines and due timers for up to ms of virtual time.
  function run(ms = 0) {
    const until = time + ms;
    for (let steps = 0; steps < 200_000; steps++) {
      if (queue.length) {
        queue.shift()();
        continue;
      }
      const next = tasks.reduce((soonest, task) => !soonest || task.at < soonest.at ? task : soonest, null);
      if (!next || next.at > until) break;
      time = next.at;
      if (next.every) next.at += next.every;
      else tasks = tasks.filter(task => task !== next);
      next.callback();
    }
    time = Math.max(time, until);
  }

  // Wall-clock time for when tables open: a fixed day plus the virtual clock.
  const epoch = Date.UTC(2026, 0, 1);

  function player(nick, { game = "tris", saved = null, drawSeat = null } = {}) {
    const record = { nick, notices: [], chat: [], renders: 0, saved, connection: null };
    let link;
    const table = createTable({
      games, nick, endpoint: "ws://test", requestedGame: game, saved,
      connect: (...args) => (link = connect(...args)),
      storage: {
        save: entry => { record.saved = structuredClone(entry); },
        clear: () => { record.saved = null; },
      },
      ui: {
        changed: () => { record.renders++; },
        notice: text => { record.notices.push(text); },
        connection: (label, state) => { record.connection = { label, state }; },
        chat: (sender, text) => { record.chat.push([sender, text]); },
        chatCleared: () => { record.chat.length = 0; },
      },
      timers, now: () => time, clock: () => epoch + time,
      // The first game's opener is drawn in play; tests keep the host's seat.
      drawSeat,
    });
    table.start();
    Object.defineProperties(record, {
      view: { get: () => table.view() },
      state: { get: () => table.view().state },
      notice: { get: () => record.notices.at(-1) ?? "" },
    });
    return Object.assign(record, {
      table,
      drop: () => link.drop(),
      sendRaw: line => link.send(line),
      // A page reload: the old page goes away, a new one starts from what storage kept.
      reload() {
        table.dispose();
        return world.player(nick, { game: table.gameId, saved: record.saved });
      },
    });
  }

  const world = { run, player, log, channels, get time() { return time; } };
  return world;
}

// Seats the given players at a table the first one hosts.
export function seat(world, [host, ...guests], { mode, teams, options } = {}) {
  world.run(100);
  const game = host.view.game;
  host.table.commands.create(mode ?? Object.keys(game.modes)[0], undefined, options);
  world.run(100);
  guests.forEach((guest, index) => {
    guest.table.commands.list();
    world.run(500);
    const [channel] = guest.view.rooms.keys();
    guest.table.commands.enter(channel, teams?.[index]);
    world.run(500);
  });
  return host.state;
}

// Plays the action chosen for whichever player's turn it is.
export function playTurn(world, players, choose) {
  const { state, game } = players[0].view;
  const turn = game.turn(game.view(state.board, 0), state.starter ?? 0);
  const mover = players.find(player => player.nick === state.players[turn]);
  const view = mover.state.board;
  mover.table.commands.play(choose(view, turn, mover));
  world.run(3000);
  return mover;
}

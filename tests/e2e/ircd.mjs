// Minimal IRC-over-WebSocket server for the browser tests: just enough of Ergo's
// behaviour for IRC Games (registration, JOIN with topic and names, PART, TOPIC,
// PRIVMSG to channels and nicks, QUIT on disconnect). Port 0 picks a free port.
import { WebSocketServer } from "ws";

export async function startIrc(port = 0, { host = "127.0.0.1", recordLog = true } = {}) {
  const clients = new Map(); // nick -> socket
  const channels = new Map(); // name -> { members: Set<nick>, topic }
  const wss = new WebSocketServer({ port, host, handleProtocols: protocols => protocols.has("text.ircv3.net") ? "text.ircv3.net" : false });
  const log = [];
  await new Promise((resolve, reject) => {
    wss.once("listening", resolve);
    wss.once("error", reject);
  });

  wss.on("connection", socket => {
    let nick = null;
    let registered = false;
    const send = line => socket.readyState === 1 && socket.send(line);
    const prefix = () => `${nick}!u@h`;
    const leave = (name, line) => {
      const channel = channels.get(name);
      if (!channel?.members.has(nick)) return;
      for (const member of channel.members) clients.get(member)?.send(line);
      channel.members.delete(nick);
      if (!channel.members.size) channels.delete(name);
    };

    socket.on("message", data => {
      for (const line of String(data).split(/\r?\n/)) {
        if (!line) continue;
        if (recordLog) log.push(`${nick ?? "?"} > ${line}`);
        const [head, ...trail] = line.split(" :");
        const text = trail.join(" :");
        const [command, ...params] = head.split(" ");
        if (command === "NICK") {
          if (clients.has(params[0])) { send(`:irc 433 * ${params[0]} :Nickname is already in use`); continue; }
          nick = params[0];
          clients.set(nick, { send });
        } else if (command === "USER" && nick && !registered) {
          registered = true;
          send(`:irc 001 ${nick} :Welcome`);
        } else if (command === "PING") {
          send(`:irc PONG irc :${text || params[0]}`);
        } else if (command === "JOIN") {
          const name = params[0];
          const channel = channels.get(name) ?? { members: new Set(), topic: "" };
          channels.set(name, channel);
          if (channel.members.has(nick)) continue;
          channel.members.add(nick);
          for (const member of channel.members) clients.get(member)?.send(`:${prefix()} JOIN ${name}`);
          if (channel.topic) send(`:irc 332 ${nick} ${name} :${channel.topic}`);
          send(`:irc 353 ${nick} = ${name} :${[...channel.members].join(" ")}`);
          send(`:irc 366 ${nick} ${name} :End of /NAMES list`);
        } else if (command === "PART") {
          leave(params[0], `:${prefix()} PART ${params[0]}`);
        } else if (command === "TOPIC") {
          const channel = channels.get(params[0]);
          if (!channel?.members.has(nick)) continue;
          channel.topic = text;
          for (const member of channel.members) clients.get(member)?.send(`:${prefix()} TOPIC ${params[0]} :${text}`);
        } else if (command === "PRIVMSG") {
          const target = params[0];
          const out = `:${prefix()} PRIVMSG ${target} :${text}`;
          if (target.startsWith("#")) {
            for (const member of channels.get(target)?.members ?? []) if (member !== nick) clients.get(member)?.send(out);
          } else clients.get(target)?.send(out);
        }
      }
    });
    socket.on("close", () => {
      if (!nick) return;
      const quit = `:${prefix()} QUIT :Quit`;
      const peers = new Set();
      for (const [name, channel] of channels) {
        if (!channel.members.has(nick)) continue;
        channel.members.delete(nick);
        for (const member of channel.members) peers.add(member);
        if (!channel.members.size) channels.delete(name);
      }
      for (const peer of peers) clients.get(peer)?.send(quit);
      clients.delete(nick);
    });
  });
  return { port: wss.address().port, close: () => new Promise(resolve => wss.close(resolve)), log, channels };
}

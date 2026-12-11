// Splits one IRC line into its command, the sender's nick and the parameters.
export function parseLine(line) {
  const match = /^(?::([^ ]+) )?([^ ]+)(?: (.*))?$/.exec(line);
  if (!match) return null;
  const [, prefix = "", command, rest = ""] = match;
  const trailing = rest.startsWith(":") ? 0 : rest.indexOf(" :");
  const params = (trailing < 0 ? rest : rest.slice(0, trailing)).split(" ").filter(Boolean);
  if (trailing >= 0) params.push(rest.slice(trailing === 0 ? 1 : trailing + 2));
  return { command, sender: prefix.split("!")[0], params };
}

// An IRC connection over WebSocket. receive(command, sender, params) gets every
// line but PING; disconnected() runs once the socket closes.
export class Irc {
  constructor(url, nick, receive, disconnected) {
    this.socket = new WebSocket(url, "text.ircv3.net");
    this.socket.onopen = () => {
      this.send(`NICK ${nick}`);
      this.send(`USER ${nick} 0 * :IRC Games`);
    };
    this.socket.onmessage = ({ data }) => {
      for (const line of data.split(/\r?\n/)) {
        const parsed = parseLine(line);
        if (!parsed) continue;
        if (parsed.command === "PING") this.send(`PONG :${parsed.params[0]}`);
        else receive(parsed.command, parsed.sender, parsed.params);
      }
    };
    this.socket.onclose = disconnected;
    this.socket.onerror = () => this.socket.close();
  }

  send(line) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(line);
  }

  close() {
    this.socket.close();
  }

  // Closes without reporting a disconnection, when the page goes away.
  dispose() {
    this.socket.onclose = null;
    this.socket.close();
  }
}

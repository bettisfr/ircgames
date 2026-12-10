export class Irc {
  constructor(url, nick, receive, disconnected) {
    this.socket = new WebSocket(url, "text.ircv3.net");
    this.socket.onopen = () => {
      this.send(`NICK ${nick}`);
      this.send(`USER ${nick} 0 * :IRC Games`);
    };
    this.socket.onmessage = ({ data }) => {
      for (const line of data.split(/\r?\n/)) {
        const match = /^(?::([^ ]+) )?([^ ]+)(?: (.*))?$/.exec(line);
        if (!match) continue;
        const [, prefix = "", command, rest = ""] = match;
        const trailing = rest.startsWith(":") ? 0 : rest.indexOf(" :");
        const params = (trailing < 0 ? rest : rest.slice(0, trailing)).split(" ").filter(Boolean);
        if (trailing >= 0) params.push(rest.slice(trailing === 0 ? 1 : trailing + 2));
        if (command === "PING") this.send(`PONG :${params[0]}`);
        else receive(command, prefix.split("!")[0], params);
      }
    };
    this.socket.onclose = disconnected;
    this.socket.onerror = () => this.socket.close();
  }

  send(line) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(line);
  }
}

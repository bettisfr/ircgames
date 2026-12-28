// A connection that never leaves the device, for a table where only bots sit with the
// player (see connect in table/core.js). It answers what an IRC server would to a
// player alone on it: the welcome, and an empty channel for each JOIN. Topics and
// messages have nobody to reach.
export function connectLocal(endpoint, nick, receive, disconnected, later = callback => setTimeout(callback)) {
  let open = true;
  const channels = new Set();
  // Never inside the call that caused it, as on a real socket.
  const reply = (command, ...params) => later(() => { if (open) receive(command, "local", params); });
  reply("001", nick, "Welcome");
  return {
    send(line) {
      const [command, channel] = line.split(" ");
      if (command === "PART") channels.delete(channel);
      if (command !== "JOIN" || channels.has(channel)) return;
      channels.add(channel);
      reply("353", nick, "=", channel, nick);
      reply("366", nick, channel, "End of /NAMES list");
    },
    close() {
      if (!open) return;
      open = false;
      later(disconnected);
    },
    dispose() { open = false; },
  };
}

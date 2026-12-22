// The ig1 protocol: every IRC message text the frontend sends or accepts.
// format.* builds a message; parse() turns a received text into a typed message
// or null. Parsing checks only the shape of a message: the caller checks the
// sender, the room and the revision against the table it belongs to.
import { actionFrom } from "../transport/wire.js";

export const PROTOCOL = "ig1";
export const LOBBY = "#ircgames-lobby";
export const TABLE_PREFIX = "#ircgames-";
export const nicknamePattern = "[a-z][a-z0-9-]{2,15}";

const nickFormat = new RegExp(`^${nicknamePattern}$`);
export const validNick = value => typeof value === "string" && nickFormat.test(value);
export const validRoom = channel => typeof channel === "string" && /^#ircgames-[a-f0-9]{16}$/.test(channel);

const id = /^[a-f0-9]{16}$/;

export const format = {
  // Lobby channel: a browser looks for open tables of one game.
  find: (request, game) => `${PROTOCOL} find ${request} ${game}`,
  // Direct message from a host: one open table, in reply to find.
  table: (request, room, state) => `${PROTOCOL} table ${request} ${room} ${JSON.stringify(state)}`,
  // Table channel, guest to host.
  seat: team => team === undefined ? `${PROTOCOL} seat` : `${PROTOCOL} seat ${team}`,
  move: (rev, action) => `${PROTOCOL} move ${rev} ${JSON.stringify(action)}`,
  privateMove: (room, rev, action) => `${PROTOCOL} privateMove ${room} ${rev} ${JSON.stringify(action)}`,
  again: round => `${PROTOCOL} again ${round}`,
  // Table channel, host to guests: a move to replay when the board is too large for the topic.
  step: (rev, sender, action) => `${PROTOCOL} step ${rev} ${sender} ${JSON.stringify(action)}`,
  // Direct messages between players of one table.
  chat: (room, text) => `${PROTOCOL} chat ${room} ${text}`,
  sync: (room, request) => `${PROTOCOL} sync ${room} ${request}`,
  part: (room, request, rev, index, total, chunk) =>
    `${PROTOCOL} part ${room} ${request} ${rev} ${index} ${total} ${chunk}`,
  viewPart: (room, rev, index, total, chunk) => `${PROTOCOL} viewPart ${room} ${rev} ${index} ${total} ${chunk}`,
  view: (room, rev, view) => `${PROTOCOL} view ${room} ${rev} ${JSON.stringify(view)}`,
};

const parsers = {
  find(text) {
    const [, , request, game] = text.split(" ");
    return id.test(request ?? "") ? { request, game } : null;
  },
  table(text) {
    const match = /^ig1 table ([a-f0-9]{16}) (\S+) (.+)$/.exec(text);
    return match && { request: match[1], room: match[2], state: match[3] };
  },
  seat(text) {
    return { team: text.split(" ")[2] };
  },
  move(text) {
    const match = /^ig1 move (0|[1-9]\d*) (.+)$/.exec(text);
    const action = match ? actionFrom(match[2]) : undefined;
    return action === undefined ? null : { rev: Number(match[1]), action };
  },
  privateMove(text) {
    const match = /^ig1 privateMove (\S+) (0|[1-9]\d*) (.+)$/.exec(text);
    if (!match || !validRoom(match[1])) return null;
    const action = actionFrom(match[3]);
    return action === undefined ? null : { room: match[1], rev: Number(match[2]), action };
  },
  again(text) {
    const round = text.split(" ")[2] ?? "";
    return /^\d+$/.test(round) ? { round: Number(round) } : null;
  },
  step(text) {
    const match = /^ig1 step (\d+) (\S+) (.+)$/.exec(text);
    const action = match ? actionFrom(match[3]) : undefined;
    return action === undefined ? null : { rev: Number(match[1]), sender: match[2], action };
  },
  chat(text) {
    const match = /^ig1 chat (\S+) (.+)$/.exec(text);
    return match && { room: match[1], text: match[2] };
  },
  sync(text) {
    const match = /^ig1 sync (\S+) ([a-f0-9]{16})$/.exec(text);
    return match && { room: match[1], request: match[2] };
  },
  part(text) {
    const match = /^ig1 part (\S+) ([a-f0-9]{16}) (\d+) (\d+) (\d+) ([A-Za-z0-9+/=]+)$/.exec(text);
    if (!match) return null;
    const [, room, request, rev, index, total, chunk] = match;
    return { room, request, rev: Number(rev), index: Number(index), total: Number(total), chunk };
  },
  viewPart(text) {
    const match = /^ig1 viewPart (\S+) (\d+) (\d+) (\d+) ([A-Za-z0-9+/=]+)$/.exec(text);
    if (!match || !validRoom(match[1])) return null;
    return { room: match[1], rev: Number(match[2]), index: Number(match[3]), total: Number(match[4]), chunk: match[5] };
  },
  view(text) {
    const match = /^ig1 view (\S+) (\d+) (.+)$/.exec(text);
    if (!match) return null;
    try {
      return { room: match[1], rev: Number(match[2]), view: JSON.parse(match[3]) };
    } catch {
      return null;
    }
  },
};

export function parse(text) {
  if (typeof text !== "string") return null;
  const [protocol, type] = text.split(" ", 2);
  if (protocol !== PROTOCOL || !Object.hasOwn(parsers, type)) return null;
  const message = parsers[type](text);
  return message && { type, ...message };
}

// Playing alone: a table of its own, beside the online one, whose other seats are all
// bots and whose connection stays on the device. Each game keeps its unfinished match
// in this browser, so it can be taken up again after the page or the app is closed.
import { connectLocal } from "../transport/local.js";
import { createTable } from "./core.js";

const matchKey = gameId => `ircgames-solo-${gameId}`;
// The game this tab is playing alone: a reload goes straight back to it.
const tabKey = "ircgames-solo";

export function savedMatch(gameId) {
  try {
    const entry = JSON.parse(localStorage.getItem(matchKey(gameId)));
    const state = JSON.parse(entry.state);
    return entry.game === gameId && state?.board != null ? { entry, host: state.host } : null;
  } catch {
    return null;
  }
}
export const playingAlone = gameId => sessionStorage.getItem(tabKey) === gameId;

// match: { mode, options, level, label } for a new one, or null to take up the saved
// one. ports: what createTable needs from the page. Null when there is none to take up.
export function openSolo({ gameId, nick, match = null, ...ports }) {
  const saved = match ? null : savedMatch(gameId);
  if (!match && !saved) return null;
  const table = createTable({
    ...ports,
    // The name the match was begun with, should the player have changed it since.
    nick: saved?.host ?? nick,
    endpoint: "local", requestedGame: gameId, saved: saved?.entry ?? null, connect: connectLocal,
    storage: {
      save(entry) {
        try {
          localStorage.setItem(matchKey(gameId), JSON.stringify(entry));
        } catch {
          // Without storage the match lasts as long as the page.
        }
      },
      clear: () => localStorage.removeItem(matchKey(gameId)),
    },
  });
  // Rules that changed since may refuse the saved match.
  if (saved && !table.view().state) {
    localStorage.removeItem(matchKey(gameId));
    return null;
  }
  sessionStorage.setItem(tabKey, gameId);
  return {
    table,
    begin() {
      table.start();
      if (match) seatBots(table, match);
    },
    end() {
      sessionStorage.removeItem(tabKey);
      table.dispose();
    },
  };
}

// Opens the table, fills it with bots of one level and starts the match.
export function seatBots(table, { mode, options, level, label }) {
  const { create, addBot, start } = table.commands;
  create(mode, options);
  table.view().state.players.forEach((player, seat) => { if (!player) addBot(seat, level, label); });
  start();
}

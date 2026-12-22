// Which IRC server the site talks to: the default for this site unless this device
// chose another (in the settings, or once through a link with ?irc=ws://…). The
// choice is kept per site, so a local copy and GitHub Pages keep their own.
export { nicknamePattern } from "./protocol/messages.js";

import { defaultEndpoint } from "./transport/endpoint.js";
export { defaultEndpoint };
const storageKey = "ircgames-irc";
export const validEndpoint = value => {
  try {
    return /^wss?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
};

function stored() {
  try {
    return localStorage.getItem(storageKey) || sessionStorage.getItem("ircEndpoint");
  } catch {
    return null;
  }
}

// Saves the server to use from now on; null goes back to the default.
export function setEndpoint(value) {
  try {
    sessionStorage.removeItem("ircEndpoint");
    if (value && value !== defaultEndpoint) localStorage.setItem(storageKey, value);
    else localStorage.removeItem(storageKey);
  } catch {
    // Without storage the choice cannot be kept.
  }
}

const url = new URL(location.href);
const requestedEndpoint = url.searchParams.get("irc");
if (requestedEndpoint && validEndpoint(requestedEndpoint)) setEndpoint(requestedEndpoint);
if (url.searchParams.has("game") && !url.hash) {
  url.hash = encodeURIComponent(url.searchParams.get("game"));
}
if (url.searchParams.has("irc") || url.searchParams.has("game")) {
  url.searchParams.delete("irc");
  url.searchParams.delete("game");
  history.replaceState(null, "", url);
}

const chosen = stored();
export const configuredEndpoint = chosen && validEndpoint(chosen) ? chosen : defaultEndpoint;
export const customEndpoint = configuredEndpoint !== defaultEndpoint;
// The server's address without the protocol, for labels: "testnet.ergo.chat".
export const endpointHost = value => new URL(value).host;

// The nickname a player chose, kept in this browser (not a cookie: it never goes to a
// server) so a new tab or a new visit starts with it. Each tab still holds the name it
// plays under in sessionStorage.
const nickKey = "ircgames-nick";
export function rememberedNick() {
  try {
    return localStorage.getItem(nickKey);
  } catch {
    return null;
  }
}
export function rememberNick(name) {
  try {
    if (name) localStorage.setItem(nickKey, name);
    else localStorage.removeItem(nickKey);
  } catch {
    // Without storage the name lasts as long as the tab.
  }
}
// The name this tab plays under: the one it had, else the one remembered, else a new
// one, remembered too, so that a player who comes straight to a table keeps it.
export function tabNick(fresh) {
  if (!sessionStorage.nick) {
    const remembered = rememberedNick();
    sessionStorage.nick = remembered || fresh();
    if (!remembered) rememberNick(sessionStorage.nick);
  }
  return sessionStorage.nick;
}

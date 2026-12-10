export const publicTest = "wss://testnet.ergo.chat/webirc";
export const nicknamePattern = "[a-z][a-z0-9-]{2,15}";

const url = new URL(location.href);
const requestedEndpoint = url.searchParams.get("irc");
if (requestedEndpoint && /^wss?:\/\//.test(requestedEndpoint)) {
  sessionStorage.setItem("ircEndpoint", requestedEndpoint);
}
if (url.searchParams.has("game") && !url.hash) {
  url.hash = encodeURIComponent(url.searchParams.get("game"));
}
if (url.searchParams.has("irc") || url.searchParams.has("game")) {
  url.searchParams.delete("irc");
  url.searchParams.delete("game");
  history.replaceState(null, "", url);
}

export const configuredEndpoint = sessionStorage.getItem("ircEndpoint")
  || (["localhost", "127.0.0.1"].includes(location.hostname) ? "ws://127.0.0.1:8765/" : "");

const publicTest = "wss://testnet.ergo.chat/webirc";
export { nicknamePattern } from "./protocol/messages.js?v=i18n-cache";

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

export const configuredEndpoint = sessionStorage.getItem("ircEndpoint") || publicTest;

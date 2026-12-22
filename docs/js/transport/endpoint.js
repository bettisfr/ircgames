const localPreview = typeof location !== "undefined" && location.protocol === "http:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

export const defaultEndpoint = localPreview ? "ws://127.0.0.1:8765/" : "wss://testnet.ergo.chat/webirc";

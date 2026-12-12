const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export const SNAPSHOT_CHUNK_SIZE = 280;
export const MAX_SNAPSHOT_CHUNKS = 512;

// The largest topic. Ergo allows 390 bytes; relayed with the sender's prefix (up to
// about 100 bytes) and the channel, the line must also fit IRC's 512. A waiting room
// with four 16-byte nicks, a 48-byte table name, options and a rematch round takes
// about 350.
export const TOPIC_LIMIT = 370;
const fits = json => encoder.encode(json).length <= TOPIC_LIMIT;

export function topicFor(state, privateHands = false) {
  if (!privateHands || state.board === null) {
    const json = JSON.stringify(state);
    if (fits(json)) return json;
  }
  // A waiting room keeps its seats and drops what only decorates the lobby.
  if (state.board === null) {
    const { name, created, ...room } = state;
    return JSON.stringify(room);
  }
  // During a game the table's name, opening time and options are no longer needed.
  const { board, lastMove, name, created, options, ...metadata } = state;
  return JSON.stringify({ ...metadata, remote: true });
}

export function encodeSnapshot(state) {
  const bytes = encoder.encode(JSON.stringify(state));
  if (Math.ceil(bytes.length / 3) * 4 > SNAPSHOT_CHUNK_SIZE * MAX_SNAPSHOT_CHUNKS) return [];
  const base64 = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
  const chunks = [];
  for (let offset = 0; offset < base64.length; offset += SNAPSHOT_CHUNK_SIZE) {
    chunks.push(base64.slice(offset, offset + SNAPSHOT_CHUNK_SIZE));
  }
  return chunks;
}

export function decodeSnapshot(chunks) {
  try {
    return decoder.decode(Uint8Array.from(atob(chunks.join("")), char => char.charCodeAt(0)));
  } catch {
    return null;
  }
}

export function actionFrom(value) {
  if (!value || encoder.encode(value).length > 160) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

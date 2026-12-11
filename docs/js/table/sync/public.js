// Sync for games whose whole board is public (board games). A small board travels in
// the channel topic. For a larger one the topic keeps only the metadata: the host
// replays every move to the channel as a step, and a guest who reconnects asks for a
// snapshot, which the host sends in chunks.
import { decodeSnapshot, encodeSnapshot, MAX_SNAPSHOT_CHUNKS, SNAPSHOT_CHUNK_SIZE, topicFor } from "../../transport/wire.js?v=i18n-cache";
import { format } from "../../protocol/messages.js?v=i18n-cache";

const chunkIntervalMs = 350;

export function publicSync() {
  let reply; // The snapshot being sent. A newer request, leaving or disconnecting cancels it.

  return {
    askDelayMs: 0,

    // Host: announce the new state.
    publish(io, step) {
      const { state } = io;
      const topic = topicFor(state, false);
      if (step && topic !== JSON.stringify(state)) io.message(io.room, format.step(state.rev, step.sender, step.action));
      io.topic(topic);
    },

    // Host: a guest asked for the whole state.
    answer(io, peer, request) {
      const chunks = encodeSnapshot(io.state);
      if (!chunks.length) return;
      const current = { room: io.room, peer, request };
      reply = current;
      const { rev } = io.state;
      chunks.forEach((chunk, index) => {
        io.timers.setTimeout(() => {
          if (reply !== current || io.room !== current.room || !io.live()) return;
          io.message(peer, format.part(current.room, request, rev, index, chunks.length, chunk));
        }, index * chunkIntervalMs);
      });
    },

    reset() {
      reply = undefined;
    },

    // Guest: every valid topic replaces the state.
    topicUpdate: () => "apply",

    // Guest: the host's step for the move after ours, or null.
    replayStep({ state, nick, sender, step, moveChanges }) {
      if (sender !== state?.host || state.host === nick || state.board == null
          || step.rev !== state.rev + 1 || !state.players.includes(step.sender)) return null;
      const changes = moveChanges(step.sender, step.action);
      return changes && { ...state, ...changes, rev: step.rev };
    },

    // Guest: adds a chunk to the pending request. Returns { json, rev } once every chunk is in.
    collectPart({ request, state, room, sender, part, now }) {
      if (!request || sender !== state?.host || part.room !== room || part.request !== request.id) return null;
      const { rev, index, total, chunk } = part;
      if (!Number.isSafeInteger(rev) || rev < request.rev || total < 1 || total > MAX_SNAPSHOT_CHUNKS
          || index >= total || chunk.length > SNAPSHOT_CHUNK_SIZE
          || (request.total != null && (request.total !== total || request.responseRev !== rev))) return null;
      request.total = total;
      request.responseRev = rev;
      request.activity = now;
      request.parts.set(index, chunk);
      if (request.parts.size !== total) return null;
      return { json: decodeSnapshot(Array.from({ length: total }, (_, offset) => request.parts.get(offset))), rev };
    },
  };
}

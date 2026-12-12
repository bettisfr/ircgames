// Sync for games with private hands (card games). The channel topic carries only
// the table metadata and revision. The host sends each player a separate view of the
// board by direct message, so opponents' hands and the stock order stay with the host.
import { topicFor } from "../../transport/wire.js";
import { format } from "../../protocol/messages.js";

function sendView(io, peer, seat) {
  if (seat < 0) return;
  io.message(peer, format.view(io.room, io.state.rev, io.game.privateView(io.state.board, seat)));
}

export function privateSync() {
  return {
    // Gives the host time to send the views of a move before a guest asks again.
    askDelayMs: 800,

    // Host: announce the new revision and send every other player their view.
    publish(io) {
      const { state } = io;
      io.topic(topicFor(state, true));
      if (state.board === null) return;
      state.players.forEach((player, seat) => {
        if (player !== io.nick && !((state.bots ?? 0) >> seat & 1)) sendView(io, player, seat);
      });
    },

    // Host: a guest asked for its view again.
    answer(io, peer) {
      sendView(io, peer, io.state.players.indexOf(peer));
    },

    reset() {},

    // Guest: a topic never carries a board. During a deal a newer revision means a view
    // is on its way, so the guest waits for it ("await") instead of replacing its board.
    topicUpdate(next, state, awaiting) {
      if (next.board != null) return "ignore";
      if (next.remote && state?.board != null) {
        return next.rev <= state.rev || next.rev <= awaiting?.rev ? "ignore" : "await";
      }
      return "apply";
    },

    // Guest: the state made from the host's view, or null.
    acceptView({ incoming, nick, room, sender, view, readState }) {
      if (!incoming?.remote || sender !== incoming.host || view.room !== room || view.rev !== incoming.rev
          || !incoming.players.includes(nick)) return null;
      const { remote: _remote, ...metadata } = incoming;
      return readState(JSON.stringify({ ...metadata, board: view.view }), nick);
    },
  };
}

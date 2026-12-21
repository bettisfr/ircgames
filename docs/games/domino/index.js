import { defineGame } from "../define.js";
import * as rules from "./rules.js";

export const domino = defineGame({
  title: "Domino", category: "board", privateHands: true, privateActions: true,
  modes: { duel: { label: "1vs1", seats: 2 } },
  initial: ({ starter }) => rules.initial(starter),
  action: (board, move, { seat }) => rules.action(board, seat, move),
  finished: board => board.points !== null,
  validState: rules.validState, validView: rules.validView,
  privateView: rules.privateView,
  view: (board, seat) => board.hands ? rules.privateView(board, seat) : board,
  turn: board => board.turn,
  botMoves: rules.movesFor,
  botLevels: {
    medium: ({ moves, pick, view }) => {
      if (!Array.isArray(moves[0])) return moves[0];
      // Shed high-pip tiles and prefer an exposed value present in the remaining hand.
      const scored = moves.map(move => {
        const [tile, side] = move;
        const [a, b] = rules.ends(tile);
        const match = !view.chain.length ? a : side === "left" ? rules.ends(view.chain[0])[0] : view.chain.at(-1) % 7;
        const exposed = match === a ? b : a;
        const support = view.hand.filter(other => other !== tile && rules.ends(other).includes(exposed)).length;
        return { move, score: a + b + support * 2 };
      });
      const best = Math.max(...scored.map(candidate => candidate.score));
      const choices = scored.filter(candidate => candidate.score === best);
      return choices[pick(choices.length)].move;
    },
  },
});

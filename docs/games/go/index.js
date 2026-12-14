import { defineGame } from "../define.js";
import * as rules from "./rules.js";
import { easyPolicy, mediumPolicy, randomPolicy, strongPolicy } from "./bot.js";

export const go = defineGame({
  title: "Go",
  category: "board",
  firstMark: "black",
  modes: { duel: { label: "1vs1", seats: 2 } },
  // The goban: the quick 9×9 by default, or the full 19×19.
  options: [{ id: "size", choices: [9, 19], default: 9 }],
  initial: ({ options } = {}) => rules.initial(options?.size),
  restart: (board, { options } = {}) => rules.initial(options?.size ?? Math.sqrt(board.grid.length)),
  action: (board, move, { seat, starter }) => rules.action(board, seat, move, starter),
  finished: rules.finished,
  validState: rules.validState,
  validLastMove: rules.validLastMove,
  turn: rules.turn,
  markForSeat: rules.markForSeat,
  // Any empty point but its own eyes (which would only throw its groups away), and a
  // pass once the other player has passed; nothing left, a pass.
  botMoves: board => {
    const size = Math.sqrt(board.grid.length);
    const own = "BW"[board.next];
    const points = [...board.grid].flatMap((cell, point) => {
      if (cell !== ".") return [];
      const row = Math.floor(point / size), column = point % size;
      const neighbors = [[row - 1, column], [row + 1, column], [row, column - 1], [row, column + 1]]
        .filter(([r, c]) => r >= 0 && r < size && c >= 0 && c < size);
      return neighbors.every(([r, c]) => board.grid[r * size + c] === own) ? [] : [point];
    });
    return points.length ? (board.passes ? ["pass", ...points] : points) : ["pass"];
  },
  // The random bot passes once the other player has passed; the others decide.
  botLevels: { random: randomPolicy, easy: easyPolicy, medium: mediumPolicy, strong: strongPolicy },
  botFallback: "pass",
  optionsLabel: options => options?.size ? `${options.size}×${options.size}` : "",
  moveAnimationMs: rules.moveAnimationMs,
});

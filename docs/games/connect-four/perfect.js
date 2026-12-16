// The perfect Connect Four bot: it plays from connect-four-ai (vendor/connect-four-ai),
// a solver compiled to WebAssembly with the first eight moves in its own book. Just past
// those, solving takes seconds, so the moves it would make there are in our book
// (connect-four-book.json, from scripts/connect-four-book.mjs). It wins whenever the
// position allows, and otherwise holds out as long as it can.
// Both load the first time the bot plays.
import { columns, markForSeat, marks, rows, turn } from "./rules.js";

const vendor = new URL("./vendor/connect-four-ai/", import.meta.url);
const read = async url => url.protocol === "file:"
  ? (await import("node:fs/promises")).readFile(url)
  : new Uint8Array(await (await fetch(url)).arrayBuffer());

let loading = null;
export function loadEngine() {
  loading ??= (async () => {
    const solver = await import(new URL("connect_four_ai_wasm.js", vendor).href);
    const wasm = new URL("connect_four_ai_wasm_bg.wasm", vendor);
    if (wasm.protocol === "file:") solver.initSync({ module: await read(wasm) });
    else await solver.default({ module_or_path: wasm });
    // The book: base-36 position keys and, in the same order, a string of columns.
    const { keys, moves } = JSON.parse(new TextDecoder().decode(await read(new URL("./connect-four-book.json", import.meta.url))));
    const book = new Map(keys.map((key, index) => [key, Number(moves[index])]));
    return { solver, player: new solver.AIPlayer(solver.Difficulty.IMPOSSIBLE), book };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

// A position's key in our book, from the board and the mark to move: per column, from
// the bottom, a bit for each disc of the side to move and one above the discs, seven
// bits a column, in base 36. (The solver's own key is the same for a position and its
// mirror image, so it cannot say which way a move goes.)
export function boardKey(board, mine) {
  let key = 0;
  for (let column = 0; column < columns; column++) {
    let bits = 0, height = 0;
    for (let row = rows - 1; row >= 0 && board[row * columns + column] !== "."; row--, height++) {
      if (board[row * columns + column] === mine) bits |= 1 << height;
    }
    key += (bits | (1 << height)) * 128 ** column;
  }
  return key.toString(36);
}

export async function perfectPolicy({ view, seat, starter, moves }) {
  if (turn(view, starter) !== seat) return moves[0];
  const { solver, player, book } = await loadEngine();
  // The board as the solver reads it: x for the side to move, o for the other.
  const mine = marks[markForSeat(seat, starter)];
  const position = solver.Position.fromBoardString([...view].map(cell => cell === "." ? "." : cell === mine ? "x" : "o").join(""));
  try {
    return book.get(boardKey(view, mine)) ?? player.getMove(position);
  } finally {
    position.free();
  }
}

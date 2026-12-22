import { games } from "./index.js";
import * as tris from "./tris/ui.js";
import * as connectFour from "./connect-four/ui.js";
import * as othello from "./othello/ui.js";
import * as checkers from "./checkers/ui.js";
import * as chess from "./chess/ui.js";
import * as go from "./go/ui.js";
import * as domino from "./domino/ui.js";
import * as mill from "./mill/ui.js";
import * as battleship from "./battleship/ui.js";
import { render as renderRummy } from "./rummy/ui.js";
import { render as renderPoker } from "./poker/ui.js";
import { renderTable } from "./cards/ui.js";

const renderers = {
  tris: { mark: tris.mark, preview: tris.preview, render: tris.render },
  "connect-four": { mark: connectFour.mark, render: connectFour.render },
  othello: { mark: othello.mark, render: othello.render, seatCounter: othello.seatCounter },
  checkers: { mark: checkers.mark, render: checkers.render, seatCounter: checkers.seatCounter },
  chess: { mark: chess.mark, render: chess.render },
  go: { mark: go.mark, preview: go.preview, render: go.render },
  domino: { render: domino.render },
  mill: { mark: mill.mark, render: mill.render, seatCounter: mill.seatCounter },
  battleship: { render: battleship.render },
};

export const webGames = Object.fromEntries(Object.entries(games).map(([id, game]) => {
  const renderer = ["scala-40", "ramino", "burraco"].includes(id)
    ? { render: (view, options, play, element) => renderRummy(id, view, options, play, element) }
    : game.variant ? { render: (view, options, play, element) => renderPoker(game.variant, view, options, play, element) }
    : game.category === "card"
    ? { render: (view, options, play, element) => renderTable(id, view, options, play, element) }
    : renderers[id];
  if (typeof renderer?.render !== "function"
      || (typeof renderer.mark === "function") !== (typeof game.markForSeat === "function")) {
    throw new TypeError(`Incomplete web renderer for ${id}`);
  }
  return [id, Object.freeze({ ...game, ...renderer })];
}));

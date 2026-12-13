import { games } from "./index.js";
import * as tris from "./tris/ui.js";
import * as connectFour from "./connect-four/ui.js";
import * as othello from "./othello/ui.js";
import * as checkers from "./checkers/ui.js";
import * as chess from "./chess/ui.js";
import * as go from "./go/ui.js";
import { renderTable } from "./cards/ui.js";

const renderers = {
  tris: { mark: tris.mark, preview: tris.preview, render: tris.render },
  "connect-four": { mark: connectFour.mark, render: connectFour.render },
  othello: { mark: othello.mark, render: othello.render, seatCounter: othello.seatCounter },
  checkers: { mark: checkers.mark, render: checkers.render, seatCounter: checkers.seatCounter },
  chess: { mark: chess.mark, render: chess.render },
  go: { mark: go.mark, preview: go.preview, render: go.render },
};

export const webGames = Object.fromEntries(Object.entries(games).map(([id, game]) => {
  const renderer = game.category === "card"
    ? { render: (view, options, play, element) => renderTable(id, view, options, play, element) }
    : renderers[id];
  if (typeof renderer?.render !== "function"
      || (typeof renderer.mark === "function") !== (typeof game.markForSeat === "function")) {
    throw new TypeError(`Incomplete web renderer for ${id}`);
  }
  return [id, Object.freeze({ ...game, ...renderer })];
}));

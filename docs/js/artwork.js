import { webGames as games } from "../games/web.js";
import { chessPiece } from "../games/chess/piece.js";
import { cardFace, createCardBack, suits } from "./cards/piacentine.js";
import { createFrenchCard, createFrenchJoker, createFrenchBack, frenchSuits } from "./cards/french.js";
import { element } from "./ui/controls.js";
import { renderPlannedArtwork } from "./artwork-planned.js";

const deck = document.querySelector("#deck");
document.querySelector(".back-sample").prepend(createCardBack());
for (const suit of suits) {
  const section = element("section", "", "showcase-suit");
  const heading = element("h3", suit.name);
  heading.setAttribute("lang", "it");
  const row = element("div", "", "deck-row");
  for (let rank = 1; rank <= 10; rank++) row.append(cardFace(suit, rank));
  section.append(heading, row);
  deck.append(section);
}

const boards = document.querySelector("#boards");
const frenchDeck = document.querySelector("#french-deck");
for (const suit of frenchSuits) {
  const section = element("section", "", "showcase-suit");
  const heading = element("h3", suit.name);
  heading.lang = "it";
  const row = element("div", "", "deck-row french-deck-row");
  for (let rank = 1; rank <= 13; rank++) {
    const card = createFrenchCard(suit.id, rank);
    const figure = element("figure", "", "deck-card");
    figure.append(card, element("figcaption", card.getAttribute("aria-label")));
    row.append(figure);
  }
  section.append(heading, row);
  frenchDeck.append(section);
}
for (const card of [createFrenchJoker(), createFrenchJoker(true), createFrenchBack(), createFrenchBack(true)]) {
  const figure = element("figure", "", "deck-card");
  figure.append(card, element("figcaption", card.getAttribute("aria-label")));
  document.querySelector("#french-extras").append(figure);
}
const samples = { tris: [0, 4, 8], othello: [26, 18], chess: ["e2e4"], "connect-four": [2, 1, 4, 2, 3, 3, 1, 5, 3] };
renderPlannedArtwork();

for (const [id, game] of Object.entries(games)) {
  if (game.category !== "board") continue;
  const article = element("article", "", "panel board-sample");
  article.append(element("h3", game.title));
  const pieces = element("div", "", "piece-samples");
  pieces.setAttribute("aria-label", `${game.title} pieces`);
  if (id === "chess") {
    for (const color of ["w", "b"]) {
      for (const piece of ["p", "n", "b", "r", "q", "k"]) pieces.append(chessPiece(piece, color));
    }
  } else if (game.mark) {
    for (const seat of [0, 1]) {
      pieces.append(game.mark(seat));
      if (id === "checkers") {
        const king = game.mark(seat);
        king.classList.add("checkers-king");
        pieces.append(king);
      }
    }
  }
  if (pieces.childElementCount) article.append(pieces);

  let board = game.initial({ seats: 2, starter: 0 });
  let lastMove;
  for (const action of samples[id] ?? []) {
    const next = game.action(board, action, { seat: game.turn(board, 0), starter: 0 });
    if (next === null) continue;
    board = next;
    lastMove = action;
  }
  article.append(...game.render(game.view(board, 0), {
    seat: 0, starter: 0, canPlay: false, players: ["Player 1", "Player 2"], lastMove,
  }, () => {}, element));
  boards.append(article);
}

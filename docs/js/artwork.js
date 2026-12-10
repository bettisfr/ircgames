import { games } from "../games/index.js?v=promotion-motion";
import { chessPiece } from "../games/chess/piece.js";
import { cardFace, suits } from "./cards/piacentine.js?v=preview-faces";
import { element } from "./ui/controls.js";
import { connectFourDisc, gamePreview } from "./game-art.js?v=connect-four-artwork";

const deck = document.querySelector("#deck");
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
const samples = { tris: [0, 4, 8], othello: [26, 18], chess: ["e2e4"] };

for (const [id, game] of Object.entries(games)) {
  const article = element("article", "", "panel board-sample");
  article.append(element("h3", game.title));
  const pieces = element("div", "", "piece-samples");
  pieces.setAttribute("aria-label", `${game.title} pieces`);
  if (id === "chess") {
    for (const color of ["w", "b"]) {
      for (const piece of ["p", "n", "b", "r", "q", "k"]) pieces.append(chessPiece(piece, color));
    }
  } else {
    for (const seat of [0, 1]) {
      pieces.append(game.mark(seat));
      if (id === "checkers") {
        const king = game.mark(seat);
        king.classList.add("checkers-king");
        pieces.append(king);
      }
    }
  }
  article.append(pieces);

  let board = game.initial();
  let lastMove;
  for (const action of samples[id] ?? []) {
    const next = game.action(board, game.turn(board, 0), action, 0);
    if (next === null) continue;
    board = next;
    lastMove = action;
  }
  article.append(...game.render(game.view(board, 0), {
    seat: 0, starter: 0, canPlay: false, players: ["Player 1", "Player 2"], lastMove,
  }, () => {}, element));
  boards.append(article);
}

const connectFour = element("article", "", "panel board-sample");
const tokens = element("div", "", "piece-samples");
tokens.setAttribute("role", "img");
tokens.setAttribute("aria-label", "Red and yellow Connect Four discs");
tokens.append(connectFourDisc(false), connectFourDisc(true));
const connectFourBoard = gamePreview("connect-four", {});
connectFourBoard.removeAttribute("aria-hidden");
connectFourBoard.setAttribute("role", "img");
connectFourBoard.setAttribute("aria-label", "Connect Four board, seven columns by six rows");
connectFour.append(element("h3", "Connect Four"), tokens, connectFourBoard);
boards.append(connectFour);

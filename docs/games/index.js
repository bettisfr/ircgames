import { tris } from "./tris.js?v=match-result";
import { chess } from "./chess/index.js?v=promotion-motion";
import { checkers } from "./checkers/index.js?v=match-result";
import { othello } from "./othello/index.js?v=match-result";
import { go } from "./go/index.js?v=match-result";
import { connectFour } from "./connect-four/index.js";

export const games = { tris, othello, checkers, chess, go, "connect-four": connectFour };

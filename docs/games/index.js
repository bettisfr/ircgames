import { tris } from "./tris.js";
import { chess } from "./chess/index.js";
import { checkers } from "./checkers/index.js";
import { othello } from "./othello/index.js?v=flip";
import { go } from "./go/index.js?v=goban";

export const games = { tris, othello, checkers, chess, go };

import { tris } from "./tris.js?v=match-result";
import { chess } from "./chess/index.js?v=promotion-motion";
import { checkers } from "./checkers/index.js?v=match-result";
import { othello } from "./othello/index.js?v=match-result";
import { go } from "./go/index.js?v=go-preview-stones";
import { connectFour } from "./connect-four/index.js?v=landing";
import { briscola, tressette, scopa, scopone } from "./cards/index.js?v=final-card-scores";

export const games = { tris, "connect-four": connectFour, othello, checkers, chess, go, briscola, tressette, scopa, scopone };

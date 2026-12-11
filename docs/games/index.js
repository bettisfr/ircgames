import { tris } from "./tris/index.js?v=language";
import { chess } from "./chess/index.js?v=layout";
import { checkers } from "./checkers/index.js?v=language";
import { othello } from "./othello/index.js?v=language";
import { go } from "./go/index.js?v=territory";
import { connectFour } from "./connect-four/index.js?v=stroke";
import { briscola, tressette, scopa, scopone } from "./cards/index.js?v=trump-pile";

export const games = { tris, "connect-four": connectFour, othello, checkers, chess, go, briscola, tressette, scopa, scopone };

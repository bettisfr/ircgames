import { tris } from "./tris/index.js?v=language";
import { chess } from "./chess/index.js?v=language";
import { checkers } from "./checkers/index.js?v=language";
import { othello } from "./othello/index.js?v=language";
import { go } from "./go/index.js?v=language";
import { connectFour } from "./connect-four/index.js?v=language";
import { briscola, tressette, scopa, scopone } from "./cards/index.js?v=language";

export const games = { tris, "connect-four": connectFour, othello, checkers, chess, go, briscola, tressette, scopa, scopone };

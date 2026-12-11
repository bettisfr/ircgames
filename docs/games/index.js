import { tris } from "./tris/index.js?v=modular";
import { chess } from "./chess/index.js?v=modular";
import { checkers } from "./checkers/index.js?v=modular";
import { othello } from "./othello/index.js?v=modular";
import { go } from "./go/index.js?v=modular";
import { connectFour } from "./connect-four/index.js?v=modular";
import { briscola, tressette, scopa, scopone } from "./cards/index.js?v=modular";

export const games = { tris, "connect-four": connectFour, othello, checkers, chess, go, briscola, tressette, scopa, scopone };

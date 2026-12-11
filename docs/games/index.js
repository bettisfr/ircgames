import { tris } from "./tris/index.js?v=i18n-cache";
import { chess } from "./chess/index.js?v=i18n-cache";
import { checkers } from "./checkers/index.js?v=i18n-cache";
import { othello } from "./othello/index.js?v=i18n-cache";
import { go } from "./go/index.js?v=i18n-cache";
import { connectFour } from "./connect-four/index.js?v=i18n-cache";
import { briscola, tressette, scopa, scopone } from "./cards/index.js?v=i18n-cache";

export const games = { tris, "connect-four": connectFour, othello, checkers, chess, go, briscola, tressette, scopa, scopone };

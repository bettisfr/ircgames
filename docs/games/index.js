import { tris } from "./tris/index.js";
import { chess } from "./chess/index.js";
import { checkers } from "./checkers/index.js";
import { othello } from "./othello/index.js";
import { go } from "./go/index.js";
import { connectFour } from "./connect-four/index.js";
import { domino } from "./domino/index.js";
import { mill } from "./mill/index.js";
import { battleship } from "./battleship/index.js";
import { briscola, tressette, scopa, scopone, rubamazzo, assoPigliatutto, traversone } from "./cards/index.js";

import { scala40, ramino, burraco } from "./rummy/index.js";
import { texasHoldem, poker } from "./poker/index.js";

export const games = { tris, "connect-four": connectFour, othello, checkers, chess, go, domino, mill, battleship, briscola, tressette, scopa, scopone, rubamazzo, "asso-pigliatutto": assoPigliatutto, traversone, "scala-40": scala40, ramino, burraco, "texas-holdem": texasHoldem, poker };

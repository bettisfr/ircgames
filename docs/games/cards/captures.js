// What a card may take in each fishing game, from what a player sees: the table, and
// in rubamazzo the tops of the piles (tops) and the player's side. Each option is what
// a move [card, option] carries: the table cards taken, or rubamazzo's "steal".
import { captureOptions } from "./rules.js";
import { assoCaptures } from "./asso.js";
import { rubamazzoOptions } from "./rubamazzo.js";

export function captureChoices(kind, table, card, tops, side, sumCaptures) {
  if (kind === "rubamazzo") return rubamazzoOptions(table, tops, side, card);
  if (kind === "asso-pigliatutto") return assoCaptures(table, card, sumCaptures);
  return captureOptions(table, card);
}

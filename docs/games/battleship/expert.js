// The Battleship expert. It fires as the strong bot does: firing on whole possible
// fleets, or with the next shot in mind, was tried and sinks a fleet no sooner. What it
// adds is hiding its own fleet where such a search looks last.
import { shipOdds, strongPolicy } from "./bot.js";
import { empty, randomFleet } from "./rules.js";

const opening = shipOdds(empty);
// How likely the fleet's cells are to hold a ship, before any shot.
export const exposure = fleet => [...fleet].reduce((sum, mark, i) => mark === "." ? sum : sum + opening[i], 0);

// The least exposed of twelve fleets at random; one time in four any fleet, so that
// always looking near the edges gains little. It costs the strong bot two shots more.
export function hiddenFleet(pick, tries = 12, plain = 4) {
  const fleets = Array.from({ length: pick(plain) === 0 ? 1 : tries }, () => randomFleet(pick));
  return fleets.reduce((best, fleet) => exposure(fleet) < exposure(best) ? fleet : best);
}

export function expertPolicy(args) {
  const [move] = args.moves;
  return Array.isArray(move) && move[0] === "fleet" ? ["fleet", hiddenFleet(args.pick)] : strongPolicy(args);
}

// The experts' searches, off the page (experts.js): a request { id, kind, budget,
// context } gets back { id, move }, null if the search failed.
import { expertHere } from "./experts.js";

self.onmessage = async ({ data: { id, kind, budget, context } }) => {
  let move = null;
  try {
    move = await expertHere(kind, budget)(context);
  } catch {
    move = null;
  }
  self.postMessage({ id, move });
};

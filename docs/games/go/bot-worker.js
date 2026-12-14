// The Go search, off the page: a request { id, position, candidates, settings } gets
// back { id, result }.
import { searchMove } from "./mcts.js";

self.onmessage = ({ data: { id, position, candidates, settings } }) => {
  let result;
  try {
    result = searchMove(position, candidates, settings);
  } catch {
    result = null;
  }
  self.postMessage({ id, result });
};

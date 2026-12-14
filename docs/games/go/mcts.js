// A Monte Carlo tree search for Go (UCT with RAVE). From the position, it plays out
// thousands of quick games to the end, with a little sense (take a group left in
// atari, save one's own, never fill one's own eyes), and grows a tree of the moves
// that win most often. "All moves as first" (RAVE) lets each playout teach about every
// move it made, which makes the first few hundred playouts count. Pure functions, no
// DOM: the browser runs it in a worker (bot-worker.js), the tests call it directly.
//
//   searchMove({ grid, next }, candidates, { timeMs, komi, random }) →
//     { move, winRate, playouts }   (move: a point of candidates)

const EMPTY = 0;
const raveWeight = 600;
const exploration = 0.25;

function geometry(size) {
  const count = size * size;
  const neighbours = new Int16Array(count * 4).fill(-1);
  const diagonals = new Int16Array(count * 4).fill(-1);
  for (let point = 0; point < count; point++) {
    const x = point % size;
    const y = Math.floor(point / size);
    const near = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
    const far = [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]];
    near.forEach(([a, b], index) => { if (a >= 0 && a < size && b >= 0 && b < size) neighbours[point * 4 + index] = b * size + a; });
    far.forEach(([a, b], index) => { if (a >= 0 && a < size && b >= 0 && b < size) diagonals[point * 4 + index] = b * size + a; });
  }
  return { size, count, neighbours, diagonals };
}
const geometries = new Map();
const geometryOf = size => geometries.get(size) ?? geometries.set(size, geometry(size)).get(size);

// A board: 1 black, 2 white; simple ko only (the root moves come from the rules,
// which check superko).
class Board {
  constructor(shape, stones, ko = -1) {
    this.shape = shape;
    this.stones = stones;
    this.ko = ko;
    this.mark = new Int32Array(shape.count);
    this.generation = 0;
    this.stack = new Int16Array(shape.count);
    this.group = new Int16Array(shape.count);
  }
  copy() {
    return new Board(this.shape, this.stones.slice(), this.ko);
  }
  // The stones of the group at point into this.group (returns their number) and its
  // liberties, counted up to limit.
  groupAt(point, limit = 4) {
    const { neighbours } = this.shape;
    const colour = this.stones[point];
    const generation = ++this.generation;
    let size = 0;
    let top = 0;
    let liberties = 0;
    this.stack[top++] = point;
    this.mark[point] = generation;
    while (top) {
      const stone = this.stack[--top];
      this.group[size++] = stone;
      for (let side = 0; side < 4; side++) {
        const next = neighbours[stone * 4 + side];
        if (next < 0 || this.mark[next] === generation) continue;
        if (this.stones[next] === colour) {
          this.mark[next] = generation;
          this.stack[top++] = next;
        } else if (this.stones[next] === EMPTY) {
          this.mark[next] = generation;
          if (++liberties >= limit && limit < 4) { this.groupSize = size; return liberties; }
        }
      }
    }
    this.groupSize = size;
    return liberties;
  }
  // The first liberty of the group at point (after groupAt), or -1.
  libertyOf(point) {
    const { neighbours } = this.shape;
    const colour = this.stones[point];
    const generation = ++this.generation;
    const stack = [point];
    this.mark[point] = generation;
    while (stack.length) {
      const stone = stack.pop();
      for (let side = 0; side < 4; side++) {
        const next = neighbours[stone * 4 + side];
        if (next < 0 || this.mark[next] === generation) continue;
        if (this.stones[next] === EMPTY) return next;
        if (this.stones[next] === colour) {
          this.mark[next] = generation;
          stack.push(next);
        }
      }
    }
    return -1;
  }
  // Whether point is an eye of colour: surrounded by it, with the corners mostly its own.
  isEye(point, colour) {
    const { neighbours, diagonals } = this.shape;
    let edges = 0;
    for (let side = 0; side < 4; side++) {
      const next = neighbours[point * 4 + side];
      if (next < 0) edges++;
      else if (this.stones[next] !== colour) return false;
    }
    let bad = 0;
    for (let corner = 0; corner < 4; corner++) {
      const next = diagonals[point * 4 + corner];
      if (next >= 0 && this.stones[next] === 3 - colour) bad++;
    }
    return edges ? bad === 0 : bad <= 1;
  }
  // Plays colour at point; false (and the board unchanged) if illegal.
  play(point, colour) {
    if (this.stones[point] !== EMPTY || point === this.ko) return false;
    const { neighbours } = this.shape;
    const other = 3 - colour;
    this.stones[point] = colour;
    let captured = 0;
    let capturedAt = -1;
    for (let side = 0; side < 4; side++) {
      const next = neighbours[point * 4 + side];
      if (next < 0 || this.stones[next] !== other) continue;
      if (this.groupAt(next, 1) === 0) {
        const size = this.groupSize;
        for (let index = 0; index < size; index++) this.stones[this.group[index]] = EMPTY;
        captured += size;
        capturedAt = this.group[0];
      }
    }
    const liberties = this.groupAt(point, 2);
    if (liberties === 0) {
      this.stones[point] = EMPTY;
      return false;
    }
    // A single stone taking a single stone, left with one liberty: a ko.
    this.ko = captured === 1 && this.groupSize === 1 && liberties === 1 ? capturedAt : -1;
    return true;
  }
  // Black's area minus white's, less komi: stones and the empty points next to one
  // colour only (at the end of a playout, every empty point is an eye).
  score(komi) {
    const { count, neighbours } = this.shape;
    let total = 0;
    for (let point = 0; point < count; point++) {
      const stone = this.stones[point];
      if (stone === 1) total++;
      else if (stone === 2) total--;
      else {
        let black = false;
        let white = false;
        for (let side = 0; side < 4; side++) {
          const next = neighbours[point * 4 + side];
          if (next < 0) continue;
          if (this.stones[next] === 1) black = true;
          else if (this.stones[next] === 2) white = true;
        }
        if (black && !white) total++;
        else if (white && !black) total--;
      }
    }
    return total - komi;
  }
}

// A sensible reply to the last move: take a group it left in atari, or save one's own
// group it put in atari. -1 when there is none.
function urgentReply(board, last, colour) {
  if (last < 0) return -1;
  const { neighbours } = board.shape;
  for (let side = 0; side < 4; side++) {
    const next = neighbours[last * 4 + side];
    if (next < 0 || board.stones[next] !== colour) continue;
    if (board.groupAt(next, 2) === 1) {
      const escape = board.libertyOf(next);
      if (escape >= 0) {
        const trial = board.copy();
        if (trial.play(escape, colour) && trial.groupAt(escape, 3) >= 2) return escape;
      }
    }
  }
  if (board.stones[last] === 3 - colour && board.groupAt(last, 2) === 1) return board.libertyOf(last);
  return -1;
}

// Plays a quick game to the end; returns black's score and, for RAVE, which colour
// first played each point.
function playout(board, colour, last, random, firstPlayed) {
  const { count } = board.shape;
  const limit = count * 3;
  let passes = 0;
  for (let moves = 0; moves < limit && passes < 2; moves++) {
    let played = -1;
    const urgent = random() < 0.9 ? urgentReply(board, last, colour) : -1;
    if (urgent >= 0 && !board.isEye(urgent, colour) && board.play(urgent, colour)) played = urgent;
    else {
      const start = Math.floor(random() * count);
      for (let step = 0; step < count; step++) {
        const point = (start + step) % count;
        if (board.stones[point] === EMPTY && !board.isEye(point, colour) && board.play(point, colour)) {
          played = point;
          break;
        }
      }
    }
    if (played >= 0) {
      passes = 0;
      if (!firstPlayed[played]) firstPlayed[played] = colour;
    } else passes++;
    last = played;
    colour = 3 - colour;
  }
}

class Node {
  constructor(move, colour) {
    this.move = move; // the point played to reach this node
    this.colour = colour; // who played it
    this.visits = 0;
    this.wins = 0;
    this.raveVisits = 0;
    this.raveWins = 0;
    this.children = null;
  }
  value(parentVisits) {
    const mean = this.visits ? this.wins / this.visits : 0.5;
    const rave = this.raveVisits ? this.raveWins / this.raveVisits : 0.5;
    const beta = this.raveVisits / (this.raveVisits + this.visits + this.visits * this.raveVisits / raveWeight + 1e-9);
    return (1 - beta) * mean + beta * rave + exploration * Math.sqrt(Math.log(parentVisits + 1) / (this.visits + 1));
  }
}

function expand(node, board, colour, only) {
  node.children = [];
  const { count } = board.shape;
  for (let point = 0; point < count; point++) {
    if (only && !only.has(point)) continue;
    if (board.stones[point] !== EMPTY || board.isEye(point, colour)) continue;
    const trial = board.copy();
    if (trial.play(point, colour)) node.children.push(new Node(point, colour));
  }
}

export function searchMove({ grid, next }, candidates, { timeMs = 1000, komi = 7.5, random = Math.random, maxPlayouts = Infinity } = {}) {
  const size = Math.round(Math.sqrt(grid.length));
  const shape = geometryOf(size);
  const stones = Int8Array.from(grid, cell => cell === "B" ? 1 : cell === "W" ? 2 : 0);
  const rootBoard = new Board(shape, stones);
  const colour = next === 0 ? 1 : 2;
  const root = new Node(-1, 3 - colour);
  expand(root, rootBoard, colour, new Set(candidates));
  if (!root.children.length) return { move: null, winRate: 0, playouts: 0 };
  if (root.children.length === 1) return { move: root.children[0].move, winRate: 0.5, playouts: 0 };
  const deadline = performance.now() + timeMs;
  const firstPlayed = new Int8Array(shape.count);
  let playouts = 0;
  while (playouts < maxPlayouts && ((playouts & 15) !== 0 || performance.now() < deadline)) {
    const board = rootBoard.copy();
    firstPlayed.fill(0);
    const path = [root];
    let node = root;
    let toPlay = colour;
    // Down the tree, by the best value.
    while (node.children && node.children.length) {
      let best = null;
      let bestValue = -Infinity;
      for (const child of node.children) {
        const value = child.value(node.visits);
        if (value > bestValue) {
          bestValue = value;
          best = child;
        }
      }
      if (!board.play(best.move, toPlay)) {
        // Illegal here after all (a ko): drop it.
        node.children.splice(node.children.indexOf(best), 1);
        break;
      }
      if (!firstPlayed[best.move]) firstPlayed[best.move] = toPlay;
      node = best;
      path.push(node);
      toPlay = 3 - toPlay;
    }
    // A leaf visited before grows its children.
    if (!node.children && node.visits > 0) expand(node, board, toPlay);
    playout(board, toPlay, node.move, random, firstPlayed);
    const blackWins = board.score(komi) > 0;
    playouts++;
    for (const visited of path) {
      visited.visits++;
      if ((visited.colour === 1) === blackWins) visited.wins++;
      // All moves as first: each child whose point its colour played later in this
      // game learns from the result too.
      if (!visited.children) continue;
      for (const child of visited.children) {
        if (firstPlayed[child.move] !== child.colour) continue;
        child.raveVisits++;
        if ((child.colour === 1) === blackWins) child.raveWins++;
      }
    }
  }
  const best = root.children.reduce((a, b) => b.visits > a.visits ? b : a);
  return { move: best.move, winRate: best.visits ? best.wins / best.visits : 0.5, playouts };
}

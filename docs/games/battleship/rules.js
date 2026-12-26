// Ten by ten, with five straight ships. Ships may touch, but may not overlap.
export const sizes = [5, 4, 3, 3, 2];
export const shipMarks = "ABCDE";
export const empty = ".".repeat(100);
const seats = [0, 1];
const cell = index => Number.isInteger(index) && index >= 0 && index < 100;
const set = (grid, index, value) => grid.slice(0, index) + value + grid.slice(index + 1);
const indices = (grid, mark) => [...grid].flatMap((value, i) => value === mark ? [i] : []);
const count = grid => [...shipMarks].filter(mark => grid.includes(mark)).length;

export function placement(grid, start, vertical) {
  const ship = count(grid);
  if (!cell(start) || typeof vertical !== "boolean" || ship === sizes.length) return null;
  const size = sizes[ship];
  if ((vertical ? Math.floor(start / 10) : start % 10) + size > 10) return null;
  const cells = Array.from({ length: size }, (_, i) => start + i * (vertical ? 10 : 1));
  if (cells.some(i => grid[i] !== ".")) return null;
  return cells.reduce((next, i) => set(next, i, shipMarks[ship]), grid);
}

// Turns a ship around its first cell, sliding it back along the new direction when it
// would cross the edge or another ship; null when no position covering that cell fits.
export function turnShip(grid, mark) {
  const cells = indices(grid, mark);
  if (!cells.length) return null;
  const vertical = cells[1] - cells[0] !== 10;
  const step = vertical ? 10 : 1;
  const rest = grid.replaceAll(mark, ".");
  const along = vertical ? Math.floor(cells[0] / 10) : cells[0] % 10;
  for (let back = 0; back < cells.length && back <= along; back++) {
    const start = cells[0] - back * step;
    if ((vertical ? Math.floor(start / 10) : start % 10) + cells.length > 10) continue;
    const turned = cells.map((_, i) => start + i * step);
    if (turned.every(i => rest[i] === ".")) return turned.reduce((next, i) => set(next, i, mark), rest);
  }
  return null;
}
export const flipLast = grid => turnShip(grid, shipMarks[count(grid) - 1]);

export function lastShip(grid) {
  const placed = count(grid);
  return placed ? indices(grid, shipMarks[placed - 1]) : [];
}

export function randomFleet(pick = n => Math.floor(Math.random() * n)) {
  let fleet = empty;
  for (const _size of sizes) {
    const candidates = Array.from({ length: 100 }, (_, i) => [placement(fleet, i, false), placement(fleet, i, true)]).flat().filter(Boolean);
    fleet = candidates[pick(candidates.length)];
  }
  return fleet;
}

export function initial(starter = 0) {
  return { fleets: [empty, empty], shots: [empty, empty], ready: [false, false], active: starter, starter, winner: null };
}

export function action(board, seat, move) {
  if (!seats.includes(seat) || seat !== board.active || board.winner !== null) return null;
  const fleets = [...board.fleets];
  const shots = [...board.shots];
  const ready = [...board.ready];
  let active = seat;
  let winner = null;
  if (!ready[seat]) {
    const grid = fleets[seat];
    if (move === "confirm" && count(grid) === sizes.length) {
      ready[seat] = true;
      active = ready.every(Boolean) ? board.starter : 1 - seat;
    } else if (move === "flip" && count(grid)) {
      fleets[seat] = flipLast(grid);
      if (fleets[seat] === null) return null;
    } else if (move === "undo" && count(grid)) {
      fleets[seat] = grid.replaceAll(shipMarks[count(grid) - 1], ".");
    } else if (Array.isArray(move) && move.length === 2 && move[0] === "fleet" && validFleet(move[1], true)) {
      fleets[seat] = move[1];
    } else if (Array.isArray(move) && move.length === 2) {
      fleets[seat] = placement(grid, ...move);
      if (fleets[seat] === null) return null;
    } else return null;
  } else {
    if (!ready.every(Boolean) || !cell(move) || shots[seat][move] !== ".") return null;
    shots[seat] = set(shots[seat], move, "x");
    if ([...fleets[1 - seat]].every((mark, i) => mark === "." || shots[seat][i] === "x")) winner = seat;
    active = winner === null ? 1 - seat : null;
  }
  return { ...board, fleets, shots, ready, active, winner };
}

function validFleet(grid, complete = false) {
  if (typeof grid !== "string" || !/^[.A-E]{100}$/.test(grid)) return false;
  const placed = count(grid);
  if (complete && placed !== sizes.length) return false;
  let built = empty;
  for (let i = 0; i < placed; i++) {
    const cells = indices(grid, shipMarks[i]);
    if (cells.length !== sizes[i]) return false;
    built = placement(built, cells[0], cells[1] - cells[0] === 10);
    if (!built) return false;
  }
  return built === grid;
}

export function finished(board) { return board.winner !== null; }
export function turn(board) { return board.active; }

export function validState(board, seatCount) {
  if (seatCount !== 2 || !board || !seats.includes(board.starter) || ![null, ...seats].includes(board.winner)) return false;
  const { fleets, shots, ready, active, starter, winner } = board;
  if (![fleets, shots, ready].every(list => Array.isArray(list) && list.length === 2)) return false;
  if (!ready.every(value => typeof value === "boolean") || !fleets.every((grid, seat) => validFleet(grid, ready[seat])) ||
      !shots.every(grid => typeof grid === "string" && /^[.x]{100}$/.test(grid))) return false;
  if (!ready.every(Boolean)) {
    return winner === null && shots.every(grid => grid === empty) && (ready[starter]
      ? !ready[1 - starter] && active === 1 - starter : !ready[1 - starter] && fleets[1 - starter] === empty && active === starter);
  }
  const hits = seats.map(seat => [...fleets[1 - seat]].every((mark, i) => mark === "." || shots[seat][i] === "x"));
  const delta = indices(shots[starter], "x").length - indices(shots[1 - starter], "x").length;
  if (delta !== 0 && delta !== 1) return false;
  const next = delta === 0 ? starter : 1 - starter;
  return winner === null ? !hits.some(Boolean) && active === next : active === null && winner === 1 - next && hits[winner] && !hits[1 - winner];
}

// Own ships and incoming shots; only outgoing shot results on the enemy grid.
export function privateView(board, seat) {
  const own = [...board.fleets[seat]].map((mark, i) => board.shots[1 - seat][i] === "x" ? mark === "." ? "-" : mark.toLowerCase() : mark).join("");
  const enemyFleet = board.fleets[1 - seat];
  const outgoing = board.shots[seat];
  const sunk = [...shipMarks].filter(mark => enemyFleet.includes(mark) && indices(enemyFleet, mark).every(i => outgoing[i] === "x"));
  const enemy = [...outgoing].map((shot, i) => shot === "." ? "." : enemyFleet[i] === "." ? "-" : sunk.includes(enemyFleet[i]) ? enemyFleet[i] : "x").join("");
  const view = { seat, own, enemy, active: board.active, phase: board.ready.every(Boolean) ? "fire" : "place", winner: board.winner, ready: board.ready[seat] };
  // Once the game is over, the loser sees where the enemy ships still afloat were: three characters a ship,
  // its first cell in two digits and h or v, or "---" for a ship already sunk.
  if (board.winner !== null) view.reveal = [...shipMarks].map(mark => {
    if (sunk.includes(mark)) return "---";
    const cells = indices(enemyFleet, mark);
    return String(cells[0]).padStart(2, "0") + (cells[1] - cells[0] === 10 ? "v" : "h");
  }).join("");
  return view;
}

// The whole enemy fleet as a finished view shows it: sunk ships from the shots, the others from reveal.
export function revealedFleet(view) {
  if (typeof view.reveal !== "string" || !/^(---|\d\d[hv]){5}$/.test(view.reveal)) return null;
  let grid = view.enemy.replace(/[^A-E]/g, ".");
  for (const [i, mark] of [...shipMarks].entries()) {
    const spot = view.reveal.slice(3 * i, 3 * i + 3);
    if (spot === "---") { if (!grid.includes(mark)) return null; continue; }
    const start = Number(spot.slice(0, 2)), vertical = spot[2] === "v", step = vertical ? 10 : 1;
    if (grid.includes(mark) || (vertical ? Math.floor(start / 10) : start % 10) + sizes[i] > 10) return null;
    for (let k = 0; k < sizes[i]; k++) {
      if (grid[start + k * step] !== ".") return null;
      grid = set(grid, start + k * step, mark);
    }
  }
  if (![...view.enemy].every((shot, i) => shot === "x" ? grid[i] !== "." : shot === "-" ? grid[i] === "." : true)) return null;
  return grid;
}

export function validView(view, seat, seatCount) {
  if (!view || seatCount !== 2 || !seats.includes(seat) || view.seat !== seat) return false;
  const { own, enemy, active, phase, winner, ready } = view;
  if (winner === null ? "reveal" in view : !revealedFleet(view)) return false;
  if (typeof own !== "string" || !/^[.A-Ea-e-]{100}$/.test(own) || typeof enemy !== "string" || !/^[.xA-E-]{100}$/.test(enemy)) return false;
  if (typeof ready !== "boolean" || !validFleet(own.toUpperCase().replaceAll("-", "."), ready)) return false;
  if (phase === "place") return winner === null && seats.includes(active) && own === own.toUpperCase() && !own.includes("-") && enemy === empty && !(ready && active === seat);
  if (phase !== "fire" || !ready || ![null, ...seats].includes(winner)) return false;
  // A revealed enemy ship must be a complete straight ship of its declared size.
  const revealed = [...shipMarks].map(mark => indices(enemy, mark));
  if (!revealed.every((cells, i) => !cells.length || (cells.length === sizes[i] &&
      (cells.every((cell, j) => cell === cells[0] + j && Math.floor(cell / 10) === Math.floor(cells[0] / 10)) ||
       cells.every((cell, j) => cell === cells[0] + 10 * j))))) return false;
  if (revealed.reduce((total, cells) => total + cells.length, 0) + indices(enemy, "x").length > 17) return false;
  const sunk = revealed.every(cells => cells.length > 0);
  const lost = !/[A-E]/.test(own);
  return winner === null ? seats.includes(active) && !sunk && !lost : active === null && (winner === seat ? sunk && !lost : lost && !sunk);
}

export function botMoves(view) {
  if (view.active !== view.seat || view.winner !== null) return [];
  if (view.phase === "fire") return indices(view.enemy, ".");
  if (count(view.own) === sizes.length) return ["confirm"];
  return [["fleet", randomFleet()]];
}

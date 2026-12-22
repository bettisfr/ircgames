// Battleship bots. These place their fleet at random (rules.js); expert.js hides it.
// - easy: fires anywhere, and next to a hit when there is one; one shot in four is random.
// - medium: hunts on a checkerboard, which meets every ship, and follows a line of hits.
// - strong: fires where most of the ways the enemy ships can still lie have a ship.
import { withSlips } from "../bot-kit.js";
import { shipMarks, sizes } from "./rules.js";

// The cells beside a cell, as [cell, step to it].
const beside = i => [[i - 1, -1], [i + 1, 1], [i - 10, -10], [i + 10, 10]]
  .filter(([next, step]) => next >= 0 && next < 100 && (Math.abs(step) === 10 || Math.floor(next / 10) === Math.floor(i / 10)));
const nearHits = (enemy, moves) => moves.filter(i => beside(i).some(([next]) => enemy[next] === "x"));
const one = (list, pick) => list[pick(list.length)];

export const easyPolicy = args => args.view.phase !== "fire" ? args.moves[0] : careless(args);
const careless = withSlips(({ view, moves, pick }) => {
  const near = nearHits(view.enemy, moves);
  return one(near.length ? near : moves, pick);
}, 4);

export function mediumPolicy({ view, moves, pick }) {
  if (view.phase !== "fire") return moves[0];
  const near = nearHits(view.enemy, moves);
  // Two hits in a row point at the cell.
  const inLine = near.filter(i => beside(i).some(([next, step]) => view.enemy[next] === "x"
    && beside(next).some(([after, way]) => way === step && view.enemy[after] === "x")));
  const hunt = moves.filter(i => (i % 10 + Math.floor(i / 10)) % 2 === 0);
  return one([inLine, near, hunt, moves].find(list => list.length), pick);
}

// Every way a ship of each size lies on the board, and those over each cell.
const spots = new Map([...new Set(sizes)].map(size => [size, Array.from({ length: 100 }, (_, i) => [1, 10].flatMap(step =>
  (step === 1 ? i % 10 : Math.floor(i / 10)) + size > 10 ? [] : [Array.from({ length: size }, (_, k) => i + k * step)])).flat()]));

// How likely each cell is to hold a ship still afloat (not to scale). The hits not yet
// explained are covered in every possible way by the ships left; the other ships then
// lie anywhere free, each counted on its own.
export function shipOdds(enemy) {
  const odds = new Array(100).fill(0);
  const afloat = sizes.filter((_, ship) => !enemy.includes(shipMarks[ship]));
  // A ship with every cell hit would show as sunk.
  const possible = new Map(afloat.map(size => [size, spots.get(size)
    .filter(cells => cells.every(i => enemy[i] === "." || enemy[i] === "x") && cells.some(i => enemy[i] === "."))]));
  const free = new Map([...possible].map(([size, list]) => [size, list.filter(cells => cells.every(i => enemy[i] === "."))]));
  const hits = [...enemy].flatMap((mark, i) => mark === "x" ? [i] : []);
  const used = new Set();
  function cover(ships) {
    const hit = hits.find(i => !used.has(i));
    if (hit === undefined) {
      const open = ships.map(size => free.get(size).filter(cells => !cells.some(i => used.has(i))));
      const ways = open.reduce((product, list) => product * list.length, 1);
      if (!ways) return;
      for (const i of used) odds[i] += ways;
      for (const list of open) for (const cells of list) for (const i of cells) odds[i] += ways / list.length;
      return;
    }
    ships.forEach((size, index) => {
      if (ships.indexOf(size) !== index) return; // the two ships of three are alike
      for (const cells of possible.get(size)) {
        if (!cells.includes(hit) || cells.some(i => used.has(i))) continue;
        cells.forEach(i => used.add(i));
        cover(ships.toSpliced(index, 1));
        cells.forEach(i => used.delete(i));
      }
    });
  }
  cover(afloat);
  return odds;
}

export function strongPolicy({ view, moves, pick }) {
  if (view.phase !== "fire") return moves[0];
  const odds = shipOdds(view.enemy);
  const best = Math.max(...moves.map(i => odds[i]));
  return one(moves.filter(i => odds[i] >= best * (1 - 1e-9)), pick);
}

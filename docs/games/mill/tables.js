// The endgame tables of Nine Men's Morris: with few men a side and none in reserve, how
// each position ends under perfect play. A side's men are a mask of 24 bits, one a point.
//
// A table is for the number of men of the side to move, then of the other: a byte a
// position. 0 is a draw; 1–50 a win, with the plies to the next capture (or to the end);
// 64–114 a loss, with the plies plus 64. A win that needs more than the 50 quiet plies
// the rules allow counts as a draw, so the tables are exact for our rules. The board's 16
// symmetries leave one arrangement in about 16 for the side to move (its class).
// The tables come from rl/mill_tables.mjs; endings.bin holds those with up to 8 men.
import { mills, neighbors, points } from "./rules.js";

export const LOSS = 64;
export const millMasks = mills.map(line => line.reduce((mask, point) => mask | 1 << point, 0));
export const neighborMasks = neighbors.map(list => list.reduce((mask, point) => mask | 1 << point, 0));
// The two mills through each point, without the point.
export const linesAt = points.map(point => millMasks.filter(mask => mask >> point & 1).map(mask => mask & ~(1 << point)));

export function countMen(mask) {
  mask -= mask >> 1 & 0x555555;
  mask = (mask & 0x333333) + (mask >> 2 & 0x333333);
  return ((mask + (mask >> 4) & 0x0f0f0f) * 0x010101 >> 16) & 0xff;
}

// Rotations and reflections, and the inner ring swapped with the outer: per symmetry,
// where each byte of a mask goes.
const symmetries = [];
for (const swap of [false, true]) for (const mirror of [false, true]) for (let turn = 0; turn < 8; turn += 2) {
  const to = points.map(point => {
    const ring = point >> 3, place = point & 7;
    return 8 * (swap ? 2 - ring : ring) + ((mirror ? 8 - place : place) + turn) % 8;
  });
  const bytes = new Int32Array(3 * 256);
  for (let part = 0; part < 3; part++) for (let byte = 0; byte < 256; byte++) {
    for (let bit = 0; bit < 8; bit++) if (byte >> bit & 1) bytes[256 * part + byte] |= 1 << to[8 * part + bit];
  }
  symmetries.push(bytes);
}
const turned = (mask, symmetry) => {
  const bytes = symmetries[symmetry];
  return bytes[mask & 255] | bytes[256 + (mask >> 8 & 255)] | bytes[512 + (mask >> 16)];
};

const choose = Array.from({ length: 25 }, () => new Int32Array(10));
for (let n = 0; n <= 24; n++) for (let k = 0; k < 10; k++) choose[n][k] = k === 0 ? 1 : n === 0 ? 0 : choose[n - 1][k - 1] + choose[n - 1][k];
function rank(mask) {
  let value = 0;
  for (let k = 1; mask; k++, mask &= mask - 1) value += choose[31 - Math.clz32(mask & -mask)][k];
  return value;
}
// The rank of a mask among the points another leaves free.
function rankBeside(mask, taken) {
  let value = 0;
  for (let k = 1; mask; k++, mask &= mask - 1) {
    const low = mask & -mask;
    value += choose[31 - Math.clz32(low) - countMen(taken & low - 1)][k];
  }
  return value;
}

// Per number of men: each arrangement's class and the symmetry that takes it there, and
// each class's own arrangement.
const classes = [];
export function classesOf(men) {
  if (classes[men]) return classes[men];
  const size = choose[24][men];
  const of = new Int32Array(size).fill(-1), by = new Uint8Array(size), sets = [];
  const visit = (mask, from, left) => {
    if (left) {
      for (let point = from; point <= 24 - left; point++) visit(mask | 1 << point, point + 1, left - 1);
      return;
    }
    if (of[rank(mask)] >= 0) return;
    // Its images; the way back from each is the symmetry that takes it to this one.
    const images = new Set(symmetries.map((_, symmetry) => turned(mask, symmetry)));
    for (const image of images) {
      const at = rank(image);
      of[at] = sets.length;
      by[at] = symmetries.findIndex((_, symmetry) => turned(image, symmetry) === mask);
    }
    sets.push(mask);
  };
  visit(0, 0, men);
  return classes[men] = { of, by, sets };
}
export const tableSize = (mine, others) => classesOf(mine).sets.length * choose[24 - mine][others];

export function tableIndex(me, other, mine, others) {
  const { of, by } = classesOf(mine);
  const at = rank(me), symmetry = by[at];
  return of[at] * choose[24 - mine][others] + rankBeside(turned(other, symmetry), turned(me, symmetry));
}
// Every index of a position: more than one when its class is symmetric.
export function tableIndexes(me, other, mine, others) {
  const { of, sets } = classesOf(mine);
  const kind = of[rank(me)], set = sets[kind];
  return symmetries.flatMap((_, symmetry) => turned(me, symmetry) === set
    ? [kind * choose[24 - mine][others] + rankBeside(turned(other, symmetry), set)] : []);
}
// The position at an index, as [me, other].
export function positionAt(index, mine, others) {
  const each = choose[24 - mine][others];
  const me = classesOf(mine).sets[Math.floor(index / each)];
  const free = points.filter(point => !(me >> point & 1));
  let left = index % each, other = 0;
  for (let k = others, n = free.length - 1; k; n--) {
    if (choose[n][k] <= left) { left -= choose[n][k--]; other |= 1 << free[n]; }
  }
  return [me, other];
}

// Works out the endgame tables of Nine Men's Morris backwards from the ends (see
// docs/games/mill/tables.js): node rl/mill_tables.mjs <folder> <men a side, at most> [men in all, at most]
// It then packs the ones the site uses into docs/games/mill/endings.bin.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { tableNames } from "../docs/games/mill/expert.js";
import { LOSS, linesAt, neighborMasks, positionAt, tableIndex, tableIndexes, tableSize } from "../docs/games/mill/tables.js";

const [, , folder, most, total = 99] = process.argv;
const limit = 50, FULL = 0xffffff;
const tables = {};
const closes = (men, point) => linesAt[point].some(line => (men & line) === line);
const bits = mask => { const list = []; for (; mask; mask &= mask - 1) list.push(31 - Math.clz32(mask & -mask)); return list; };

// Calls quiet(me after) and capture(me after, other after) for the moves.
function moves(me, other, flying, quiet, capture) {
  const free = FULL & ~(me | other);
  let targets = null;
  for (const from of bits(me)) {
    const rest = me & ~(1 << from);
    for (const to of bits(flying ? free : free & neighborMasks[from])) {
      const after = rest | 1 << to;
      if (!closes(rest, to)) { if (quiet(after)) return; continue; }
      if (!targets) {
        targets = bits(other).filter(point => !closes(other, point));
        if (!targets.length) targets = bits(other);
      }
      for (const point of targets) if (capture(after, other & ~(1 << point))) return;
    }
  }
}

function solve(a, b) {
  const pairs = a === b ? [[a, b]] : [[a, b], [b, a]];
  const table = {}, safe = {};
  let layers = Array.from({ length: limit + 1 }, () => []);
  for (const [mine, others] of pairs) {
    const name = `${mine}${others}`, size = tableSize(mine, others);
    table[name] = new Uint8Array(size).fill(255);
    safe[name] = new Uint8Array(size);
    const lower = others > 3 ? tables[`${others - 1}${mine}`] : null;
    for (let index = 0; index < size; index++) {
      const [me, other] = positionAt(index, mine, others);
      let any = false, quiet = false, win = false, draw = false;
      moves(me, other, mine === 3, () => { any = quiet = true; }, (after, left) => {
        any = true;
        const value = lower ? lower[tableIndex(left, after, others - 1, mine)] : LOSS;
        if (value >= LOSS) win = true; else if (value === 0) draw = true;
        return win;
      });
      const value = !any ? LOSS : win ? 1 : !quiet && !draw ? LOSS + 1 : 255;
      if (draw) safe[name][index] = 1;
      if (value !== 255) { table[name][index] = value; layers[value % LOSS].push(name, index); }
    }
  }
  for (let depth = 0; depth < limit; depth++) {
    const layer = layers[depth];
    layers[depth] = null;
    for (let i = 0; i < layer.length; i += 2) {
      const name = layer[i], mine = Number(name[0]), others = Number(name[1]);
      const lost = table[name][layer[i + 1]] >= LOSS;
      const [me, other] = positionAt(layer[i + 1], mine, others);
      const before = `${others}${mine}`, free = FULL & ~(me | other);
      // The quiet moves that led here, the other side's.
      for (const to of bits(other)) {
        const rest = other & ~(1 << to);
        if (closes(rest, to)) continue;
        for (const from of bits(others === 3 ? free : free & neighborMasks[to])) {
          const mover = rest | 1 << from;
          const index = tableIndex(mover, me, others, mine);
          if (table[before][index] !== 255) continue;
          if (!lost) {
            if (safe[before][index]) continue;
            let held = false;
            moves(mover, me, others === 3, after => held = table[name][tableIndex(me, after, mine, others)] - 1 >= LOSS - 1, () => false);
            if (held) continue;
          }
          for (const same of tableIndexes(mover, me, others, mine)) {
            if (table[before][same] !== 255) continue;
            table[before][same] = lost ? depth + 1 : LOSS + depth + 1;
            layers[depth + 1].push(before, same);
          }
        }
      }
    }
  }
  for (const [name, values] of Object.entries(table)) {
    const count = [0, 0, 0];
    let deepest = 0;
    values.forEach((value, index) => {
      if (value === 255) values[index] = 0;
      count[value === 255 ? 1 : value >= LOSS ? 2 : 0]++;
      if (value !== 255) deepest = Math.max(deepest, value % LOSS);
    });
    tables[name] = values;
    writeFileSync(join(folder, `${name}.bin`), values);
    console.log(name, values.length, `win ${count[0]} draw ${count[1]} loss ${count[2]} deepest ${deepest}`, Math.round(process.uptime()) + " s");
  }
}

for (let sum = 6; sum <= Math.min(total, 2 * most); sum++) {
  for (let a = Math.ceil(sum / 2); a <= most; a++) {
    const b = sum - a;
    if (b < 3) continue;
    const names = [...new Set([`${a}${b}`, `${b}${a}`])];
    if (names.every(name => existsSync(join(folder, `${name}.bin`)))) {
      for (const name of names) tables[name] = new Uint8Array(readFileSync(join(folder, `${name}.bin`)));
    } else solve(a, b);
  }
}

if (tableNames.every(name => tables[name])) {
  writeFileSync(new URL("../docs/games/mill/endings.bin", import.meta.url), gzipSync(Buffer.concat(tableNames.map(name => tables[name])), { level: 9 }));
}

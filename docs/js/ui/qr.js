// QR codes for the invitation links (ISO/IEC 18004), drawn here so that no link goes to
// another service: byte mode, error correction M, versions 1 to 10 (up to 213 bytes).
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346]; // codewords, by version
const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // check codewords in each block
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

// Multiplication in GF(256), modulo x^8 + x^4 + x^3 + x^2 + 1.
function times(a, b) {
  let product = 0;
  for (let bit = 7; bit >= 0; bit--) {
    product = (product << 1) ^ ((product >> 7) * 0x11d);
    product ^= ((b >> bit) & 1) * a;
  }
  return product;
}

function checkCodewords(data, count) {
  const divisor = Array(count).fill(0);
  divisor[count - 1] = 1;
  for (let i = 0, root = 1; i < count; i++, root = times(root, 2)) {
    for (let j = 0; j < count; j++) divisor[j] = times(divisor[j], root) ^ (divisor[j + 1] ?? 0);
  }
  const rest = Array(count).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    divisor.forEach((value, i) => { rest[i] ^= times(value, factor); });
  }
  return rest;
}

// The message with its header, padding and check codewords, its blocks interleaved.
function codewords(bytes, version) {
  const total = TOTAL[version - 1], check = CHECK[version - 1], blocks = BLOCKS[version - 1];
  const room = total - check * blocks;
  const bits = [];
  const put = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  put(4, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach(byte => put(byte, 8));
  put(0, Math.min(4, room * 8 - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < room * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = Array.from({ length: room }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(""), 2));
  const short = Math.floor(room / blocks), shorter = blocks - room % blocks;
  const parts = [];
  for (let i = 0, from = 0; i < blocks; i++) {
    const part = data.slice(from, from += short + (i < shorter ? 0 : 1));
    parts.push({ part, rest: checkCodewords(part, check) });
  }
  const result = [];
  for (let i = 0; i <= short; i++) for (const { part } of parts) if (i < part.length) result.push(part[i]);
  for (let i = 0; i < check; i++) for (const { rest } of parts) result.push(rest[i]);
  return result;
}

const masks = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
  (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
];

// The four rules by which a mask that is easier to read is picked.
function penalty(rows) {
  const size = rows.length;
  let score = 0, dark = 0;
  const columns = rows.map((_, x) => rows.map(row => row[x]));
  for (const line of [...rows, ...columns]) {
    const text = line.map(Number).join("");
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    for (let i = 0; i + 11 <= size; i++) if (["10111010000", "00001011101"].includes(text.slice(i, i + 11))) score += 40;
  }
  rows.forEach((row, y) => row.forEach((value, x) => {
    dark += value;
    if (x && y && value === row[x - 1] && value === rows[y - 1][x] && value === rows[y - 1][x - 1]) score += 3;
  }));
  return score + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
}

// The code's modules, as rows of booleans (true: dark), or null when the text is too long.
export function qrModules(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const version = TOTAL.findIndex((total, i) =>
    bytes.length + (i < 9 ? 2 : 3) <= total - CHECK[i] * BLOCKS[i]) + 1;
  if (!version) return null;
  const size = version * 4 + 17;
  const rows = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, value) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    rows[y][x] = Boolean(value);
    fixed[y][x] = true;
  };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const ring = Math.max(Math.abs(x), Math.abs(y));
      set(cx + x, cy + y, ring !== 2 && ring !== 4);
    }
  }
  const centres = ALIGN[version - 1], last = size - 7;
  for (const cx of centres) for (const cy of centres) {
    if ((cx === 6 && (cy === 6 || cy === last)) || (cx === last && cy === 6)) continue;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }
  const format = mask => {
    let rest = mask; // Level M is 00.
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
    const bits = ((mask << 10) | rest) ^ 0x5412;
    const bit = i => (bits >> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (version >= 7) {
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + i % 3, b = Math.floor(i / 3);
      set(a, b, (bits >> i) & 1);
      set(b, a, (bits >> i) & 1);
    }
  }
  // The data goes up and down in columns two wide, from the right, past the timing line.
  const words = codewords(bytes, version);
  let at = 0;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - step : step;
      if (fixed[y][x]) continue;
      rows[y][x] = Boolean((words[at >> 3] >> (7 - at % 8)) & 1);
      at++;
    }
  }
  const flip = mask => rows.forEach((row, y) => row.forEach((value, x) => {
    if (!fixed[y][x] && masks[mask](x, y)) row[x] = !value;
  }));
  let best = 0, lowest = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    flip(mask);
    format(mask);
    const score = penalty(rows);
    if (score < lowest) [best, lowest] = [mask, score];
    flip(mask);
  }
  flip(best);
  format(best);
  return rows;
}

// The code as a picture, dark on white in either theme, with the blank edge readers need.
let drawn = { text: null, path: "", side: 0 };
export function qrCode(text, label) {
  if (drawn.text !== text) {
    const rows = qrModules(text);
    if (!rows) return null;
    drawn = {
      text, side: rows.length + 8,
      path: rows.flatMap((row, y) => row.flatMap((value, x) => value ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join(""),
    };
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "qr-code");
  svg.setAttribute("viewBox", `0 0 ${drawn.side} ${drawn.side}`);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", drawn.path);
  svg.append(path);
  return svg;
}

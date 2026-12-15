// The expert briscola bot (two players): a small network trained by self-play
// (rl/train_briscola.py). It sees what a player sees, laid out as in
// rl/briscola.py (observe), and scores each card; the bot plays the best one in hand.
// Its weights load the first time it plays.
import { readView } from "./views.js";

const suit = card => Math.floor(card / 10);
const points = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
const worth = cards => cards.reduce((sum, card) => sum + points[card % 10 + 1], 0);
export const FEATURES = 209;

// What the seat to play sees: the same numbers, in the same places, as the training.
export function features(view, memory, seat) {
  const { hand, table, trump, stock } = readView(view);
  const won = memory?.won ?? [[], []];
  const [mine, theirs] = [won[seat % 2], won[1 - seat % 2]];
  const x = new Float32Array(FEATURES);
  for (const card of hand) x[card] = 1;
  if (table.length) x[40 + table[0]] = 1;
  // The trump card while under the stock, and after, in the other hand (who drew it was seen).
  const elsewhere = hand.includes(trump) || table.includes(trump) || mine.includes(trump) || theirs.includes(trump);
  if (stock || !elsewhere) x[80 + trump] = 1;
  for (const card of mine) x[120 + card] = 1;
  for (const card of theirs) x[160 + card] = 1;
  x[200 + suit(trump)] = 1;
  x[204] = stock / 34;
  x[205] = worth(mine) / 120;
  x[206] = worth(theirs) / 120;
  x[207] = table.length ? 1 : 0;
  x[208] = hand.length / 3;
  return x;
}

// Weights: { layers: [{ w: rows of inputs, b }] }, two hidden layers, then the card
// scores and the outcome guess.
function dense({ w, b }, input, relu) {
  const out = new Float32Array(b.length);
  for (let row = 0; row < b.length; row++) {
    const weights = w[row];
    let sum = b[row];
    for (let col = 0; col < input.length; col++) sum += weights[col] * input[col];
    out[row] = relu && sum < 0 ? 0 : sum;
  }
  return out;
}

export function scores(net, x) {
  const [first, second, policy] = net.layers;
  return dense(policy, dense(second, dense(first, x, true), true), false);
}

// From the site's file (rl/pack.py): each layer's weights as signed bytes, base64,
// with a scale per row; to rows of numbers.
export function unpack(data) {
  return { ...data, layers: data.layers.map(layer => {
    if (typeof layer.w !== "string") return layer;
    const bytes = Int8Array.from(atob(layer.w), char => (char.charCodeAt(0) << 24) >> 24);
    const w = Array.from({ length: layer.rows }, (_, row) =>
      Float32Array.from(bytes.subarray(row * layer.cols, (row + 1) * layer.cols), value => value * layer.scale[row]));
    return { w, b: layer.b };
  }) };
}

let loading = null;
export function loadNet() {
  loading ??= (async () => {
    const url = new URL("./briscola-net.json", import.meta.url);
    if (url.protocol === "file:") {
      const { readFile } = await import("node:fs/promises");
      return unpack(JSON.parse(await readFile(url, "utf8")));
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error(`briscola net: ${response.status}`);
    return unpack(await response.json());
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

export function netCard(net, view, memory, seat, moves) {
  const out = scores(net, features(view, memory, seat));
  return moves.reduce((best, card) => out[card] > out[best] ? card : best, moves[0]);
}

export const expertPolicy = async ({ view, seat, moves, memory }) => {
  if (moves.length === 1) return moves[0];
  return netCard(await loadNet(), view, memory, seat, moves);
};

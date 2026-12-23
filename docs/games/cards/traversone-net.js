// The expert traversone bot: a small network trained by self-play (rl/traversone.py).
// It sees what a player sees, laid out as in training (observe), scores each card, and
// the bot plays the best. Its weights load the first time it plays.
import { loadCardNet } from "./card-net.js";
import { readView } from "./views.js";

const thirds = [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1];
export const FEATURES = 342;

// The hand (40 inputs); the trick's cards by who played them (3 × 40: one, two or three
// seats on from this one); the cards each seat has taken, this one first (4 × 40); the
// suits each other seat has shown it lacks (3 × 4); the suit led (4); the thirds each
// seat has taken (4), the cards on the table and those in hand, as shares.
export function features(view, memory, seat) {
  const { hand, table, sizes } = readView(view);
  const x = new Float32Array(FEATURES);
  for (const card of hand) x[card] = 1;
  table.forEach((card, index) => { x[40 + (3 - table.length + index) * 40 + card] = 1; });
  for (let relative = 0; relative < 4; relative++) {
    const other = (seat + relative) % 4;
    for (const card of memory?.won?.[other] ?? []) {
      x[160 + relative * 40 + card] = 1;
      x[336 + relative] += thirds[card % 10 + 1] / 32;
    }
    if (relative) for (let suit = 0; suit < 4; suit++) if ((memory?.voids?.[other] ?? 0) & 1 << suit) x[320 + (relative - 1) * 4 + suit] = 1;
  }
  if (table.length) x[332 + Math.floor(table[0] / 10)] = 1;
  x[340] = table.length / 3;
  x[341] = sizes[seat] / 10;
  return x;
}

// Every layer but the last keeps only what is above zero; the last scores the 40 cards.
export function scores(net, x) {
  return net.layers.reduce((input, { w, b }, depth) => Float32Array.from(b, (bias, unit) => {
    let sum = bias;
    for (let col = 0; col < input.length; col++) if (input[col]) sum += w[unit][col] * input[col];
    return depth < net.layers.length - 1 && sum < 0 ? 0 : sum;
  }), x);
}

export function netCard(net, view, memory, seat, moves) {
  if (moves.length === 1) return moves[0];
  const out = scores(net, features(view, memory, seat));
  return moves.reduce((best, card) => out[card] > out[best] ? card : best);
}

export const expertPolicy = async ({ view, seat, moves, memory }) => moves.length === 1 ? moves[0]
  : netCard(await loadCardNet("traversone"), view, memory, seat, moves);

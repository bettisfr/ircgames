// The expert briscola bot (two players): a small network trained by self-play
// (rl/train_briscola.py). It sees what a player sees, laid out as in
// rl/briscola.py (observe), and scores each card. The expert bot searches with it
// (expertCard): the network plays the imagined deals out.
// Its weights load the first time it plays.
import { readView } from "./views.js";

const suit = card => Math.floor(card / 10);
const points = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
const worth = cards => cards.reduce((sum, card) => sum + points[card % 10 + 1], 0);
export const FEATURES = 209;

export const MEMORY_FEATURES = FEATURES + 40 * 3 + 2;

// What the seat to play sees: the same numbers, in the same places, as the training.
// With size MEMORY_FEATURES, also how the other player has played (rl/briscola.py).
export function features(view, memory, seat, size = FEATURES) {
  const { hand, table, trump, stock } = readView(view);
  const won = memory?.won ?? [[], []];
  const [mine, theirs] = [won[seat % 2], won[1 - seat % 2]];
  const x = new Float32Array(size);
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
  if (size > FEATURES) {
    const other = 1 - seat % 2;
    const trumpSuit = suit(trump);
    for (const [leader, lead, answer] of memory?.tricks ?? []) {
      const responder = 1 - leader;
      const beats = suit(answer) === suit(lead) ? order.indexOf(answer % 10 + 1) > order.indexOf(lead % 10 + 1) : suit(answer) === trumpSuit;
      if (leader === other) x[209 + lead] = 1;
      if (responder !== other) continue;
      x[(beats ? 249 : 289) + answer] = 1;
      const plainLead = suit(lead) !== trumpSuit;
      if (plainLead && pointsOf(lead) >= 10 && !beats) x[329] += .2;
      if (plainLead && beats && suit(answer) === trumpSuit && pointsOf(lead) === 0) x[330] += .2;
    }
  }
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

// The hidden layers, then the card scores (the last layer is the outcome guess).
export function scores(net, x) {
  const hidden = net.layers.slice(0, -2);
  return dense(net.layers.at(-2), hidden.reduce((input, layer) => dense(layer, input, true), x), false);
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
  const out = scores(net, features(view, memory, seat, net.features));
  return moves.reduce((best, card) => out[card] > out[best] ? card : best, moves[0]);
}

// The network made quick to run many times: the first layer by columns (the input is
// mostly zeros, so only the columns of its few ones are added), the next as one array.
const fast = new WeakMap();
export function prepare(net) {
  if (fast.has(net)) return fast.get(net);
  const [first, second, policy] = net.layers;
  const hidden = first.b.length;
  const columns = new Float32Array(FEATURES * hidden);
  first.w.forEach((row, unit) => { for (let input = 0; input < FEATURES; input++) columns[input * hidden + unit] = row[input]; });
  const flat = layer => {
    const cols = layer.w[0].length;
    const out = new Float32Array(layer.w.length * cols);
    layer.w.forEach((row, index) => out.set(row, index * cols));
    return { w: out, b: Float32Array.from(layer.b), rows: layer.w.length, cols };
  };
  const value = net.layers[3];
  const ready = { hidden, columns, b1: Float32Array.from(first.b), second: flat(second), policy: flat(policy),
    value: { w: Float32Array.from(value.w[0]), b: value.b[0] },
    h1: new Float32Array(hidden), h2: new Float32Array(second.b.length) };
  fast.set(net, ready);
  return ready;
}

// The score of each card in hand, for the seat to play in a deal the search imagines.
export function quickScores(ready, state, valueOnly = false) {
  const { hidden, columns, b1, second, policy, h1, h2 } = ready;
  const seat = state.turn;
  const other = 1 - seat;
  h1.set(b1);
  const add = (input, value = 1) => {
    const base = input * hidden;
    for (let unit = 0; unit < hidden; unit++) h1[unit] += value * columns[base + unit];
  };
  for (const card of state.hands[seat]) add(card);
  if (state.lead >= 0) add(40 + state.lead);
  if (state.stock.length || state.hands[other].includes(state.trump)) add(80 + state.trump);
  for (let card = 0; card < 40; card++) {
    if (state.owner[card] === seat + 1) add(120 + card);
    else if (state.owner[card] === other + 1) add(160 + card);
  }
  add(200 + suit(state.trump));
  add(204, state.stock.length / 34);
  add(205, state.points[seat] / 120);
  add(206, state.points[other] / 120);
  if (state.lead >= 0) add(207);
  add(208, state.hands[seat].length / 3);
  for (let unit = 0; unit < hidden; unit++) if (h1[unit] < 0) h1[unit] = 0;
  for (let row = 0; row < second.rows; row++) {
    let sum = second.b[row];
    const base = row * second.cols;
    for (let col = 0; col < second.cols; col++) sum += second.w[base + col] * h1[col];
    h2[row] = sum < 0 ? 0 : sum;
  }
  if (valueOnly) {
    let sum = ready.value.b;
    for (let col = 0; col < h2.length; col++) sum += ready.value.w[col] * h2[col];
    return sum;
  }
  return state.hands[seat].map(card => {
    let sum = policy.b[card];
    const base = card * policy.cols;
    for (let col = 0; col < policy.cols; col++) sum += policy.w[base + col] * h2[col];
    return sum;
  });
}

// Two-player briscola as the search plays it: hands, the stock (drawn from the front,
// the trump card last), the card led (-1 if none), whose turn, the points, and who
// took each card (0 nobody, seat + 1).
const order = [2, 4, 5, 6, 7, 8, 9, 10, 3, 1];
const strength = card => order.indexOf(card % 10 + 1);
const pointsOf = card => points[card % 10 + 1];
const copyState = state => ({ ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock],
  points: [...state.points], owner: Uint8Array.from(state.owner) });

function playCard(state, card) {
  const seat = state.turn;
  state.hands[seat] = state.hands[seat].filter(other => other !== card);
  if (state.lead < 0) {
    state.lead = card;
    state.turn = 1 - seat;
    return;
  }
  const lead = state.lead;
  const beats = suit(card) === suit(lead) ? strength(card) > strength(lead) : suit(card) === suit(state.trump);
  const winner = beats ? seat : 1 - seat;
  state.points[winner] += pointsOf(lead) + pointsOf(card);
  state.owner[lead] = state.owner[card] = winner + 1;
  state.lead = -1;
  state.turn = winner;
  if (state.stock.length) {
    state.hands[winner].push(state.stock.shift());
    state.hands[1 - winner].push(state.stock.shift());
  }
}

const finished = state => !state.hands[0].length && !state.hands[1].length;
const outcome = (state, seat) => state.points[seat] - state.points[1 - seat]
  + (state.points[seat] > 60 ? 40 : state.points[1 - seat] > 60 ? -40 : 0);

// With every card known (the stock gone): the exact result, each side at its best.
function solve(state, seat, alpha = -Infinity, beta = Infinity) {
  if (finished(state)) return outcome(state, seat);
  const mine = state.turn === seat;
  let best = mine ? -Infinity : Infinity;
  for (const card of state.hands[state.turn]) {
    const next = copyState(state);
    playCard(next, card);
    const value = solve(next, seat, alpha, beta);
    if (mine) { best = Math.max(best, value); alpha = Math.max(alpha, value); }
    else { best = Math.min(best, value); beta = Math.min(beta, value); }
    if (alpha >= beta) break;
  }
  return best;
}

// A deal played out: both sides as the network would, then solved once the stock is gone.
function playOut(ready, state, seat) {
  while (state.stock.length && !finished(state)) {
    const hand = state.hands[state.turn];
    const out = quickScores(ready, state);
    let best = 0;
    for (let index = 1; index < hand.length; index++) if (out[index] > out[best]) best = index;
    playCard(state, hand[best]);
  }
  return solve(state, seat);
}

// Expert: like the strong bot, it imagines the hidden cards many times over and plays
// each candidate card out in every imagined deal; but in those deals both sides play as
// the network does, rather than by rules of thumb, and the end is solved exactly.
export function expertCard(net, view, memory, seat, moves, { random = Math.random, budget = 250 } = {}) {
  if (moves.length === 1) return moves[0];
  const ready = prepare(net);
  const { hand, table, trump, stock, sizes } = readView(view);
  const won = memory?.won ?? [[], []];
  const owner = new Uint8Array(40);
  won.forEach((cards, side) => { for (const card of cards) owner[card] = side + 1; });
  const seen = new Set([...hand, ...table, ...won.flat(), ...(stock ? [trump] : [])]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  const base = { trump, lead: table.length ? table[0] : -1, turn: seat, owner,
    points: [0, 1].map(side => won[side].reduce((sum, card) => sum + pointsOf(card), 0)) };
  const totals = new Map(moves.map(card => [card, 0]));
  // Without a stock the other hand is no secret: it is all the unseen cards.
  const deals = stock ? 400 : 1;
  const deadline = performance.now() + budget;
  for (let round = 0; round < deals && (round < 8 || performance.now() < deadline); round++) {
    const pool = [...unseen];
    for (let index = pool.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [pool[index], pool[swap]] = [pool[swap], pool[index]];
    }
    const hands = [];
    hands[seat] = [...hand];
    hands[1 - seat] = pool.splice(0, sizes[1 - seat]);
    const deal = { ...base, hands, stock: stock ? [...pool.splice(0, stock - 1), trump] : [] };
    for (const card of moves) {
      const state = copyState(deal);
      playCard(state, card);
      totals.set(card, totals.get(card) + playOut(ready, state, seat));
    }
  }
  const best = Math.max(...totals.values());
  const choices = moves.filter(card => totals.get(card) >= best - 1e-9);
  return choices[Math.floor(random() * choices.length)];
}

// How the deal will end for seat, as the network guesses it (+1 a win, -1 a loss),
// from whoever is to play.
const guess = (ready, state, seat) => {
  if (finished(state)) return Math.sign(state.points[seat] - 60);
  const value = quickScores(ready, state, true);
  return state.turn === seat ? value : -value;
};

// The state of the game from the bot's seat, with the hidden cards dealt at random.
function imagine(view, memory, seat) {
  const { hand, table, trump, stock, sizes } = readView(view);
  const won = memory?.won ?? [[], []];
  const owner = new Uint8Array(40);
  won.forEach((cards, side) => { for (const card of cards) owner[card] = side + 1; });
  const seen = new Set([...hand, ...table, ...won.flat(), ...(stock ? [trump] : [])]);
  const unseen = Array.from({ length: 40 }, (_, card) => card).filter(card => !seen.has(card));
  const base = { trump, lead: table.length ? table[0] : -1, turn: seat, owner,
    points: [0, 1].map(side => won[side].reduce((sum, card) => sum + pointsOf(card), 0)) };
  return random => {
    const pool = [...unseen];
    for (let index = pool.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [pool[index], pool[swap]] = [pool[swap], pool[index]];
    }
    const hands = [];
    hands[seat] = [...hand];
    hands[1 - seat] = pool.splice(0, sizes[1 - seat]);
    return { ...base, hands, stock: stock ? [...pool.splice(0, stock - 1), trump] : [] };
  };
}

// With the stock gone every card is known: the exact best card.
function endgameCard(view, memory, seat, moves) {
  const deal = imagine(view, memory, seat)(Math.random);
  let best = moves[0], bestValue = -Infinity;
  for (const card of moves) {
    const state = copyState(deal);
    playCard(state, card);
    const value = solve(state, seat);
    if (value > bestValue) [best, bestValue] = [card, value];
  }
  return best;
}

// The expert: the network's card while the stock lasts (or, with search, the card whose
// imagined deals the network likes best), and the exact best card once it is gone.
export function expertMove(net, view, memory, seat, moves, { search = false, budget = 120, random = Math.random } = {}) {
  if (moves.length === 1) return moves[0];
  if (!readView(view).stock) return endgameCard(view, memory, seat, moves);
  if (!search) return netCard(net, view, memory, seat, moves);
  const ready = prepare(net);
  const deal = imagine(view, memory, seat);
  const totals = new Map(moves.map(card => [card, 0]));
  const deadline = performance.now() + budget;
  for (let round = 0; round < 2000 && (round < 50 || performance.now() < deadline); round++) {
    const sample = deal(random);
    for (const card of moves) {
      const state = copyState(sample);
      playCard(state, card);
      totals.set(card, totals.get(card) + guess(ready, state, seat));
    }
  }
  const best = Math.max(...totals.values());
  return moves.find(card => totals.get(card) >= best - 1e-9);
}

export const expertPolicy = async ({ view, seat, moves, memory }) => {
  if (moves.length === 1) return moves[0];
  return expertMove(await loadNet(), view, memory, seat, moves);
};

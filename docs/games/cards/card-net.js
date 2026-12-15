// Expert bots from networks trained by self-play (rl/train_cards.py): briscola for
// four, tressette for two or four, scopa and scopone. A network sees what a player
// sees, laid out as in rl/cards.py (observe), and scores each card; the bot plays the
// best. In scopa, when a card can take in more than one way, a fixed rule picks the
// capture (bestCapture), the same the training used.
// Each game's weights load the first time its bot plays.
import { readView } from "./views.js";
import { scores, unpack } from "./briscola-net.js";

const suit = card => Math.floor(card / 10);
const rank = card => card % 10 + 1;
const briscolaPoints = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
const tressetteThirds = [0, 3, 1, 1, 0, 0, 0, 0, 1, 1, 1];
const fishing = kind => kind === "scopa" || kind === "scopone";
const handSize = kind => kind === "briscola" || kind === "scopa" ? 3 : 10;
const firstStock = (kind, seats) => 40 - handSize(kind) * seats - (kind === "scopa" ? 4 : 0);

// The network's file for a game and a number of players.
export const netName = (kind, seats) => fishing(kind) ? kind : `${kind}${seats}`;

// Where each part of a seat's view goes in the network's input: { name: [start, size] }.
export function layout(kind, seats) {
  const others = seats - 1;
  const parts = fishing(kind)
    ? [["hand", 40], ["table", 40], ["mine", 40], ["theirs", 40], ["scalars", 6]]
    : [["hand", 40], ["table", 40 * others], ["known", 40 * others], ["mine", 40], ["theirs", 40], ["lead", 4],
      kind === "briscola" ? ["trump", 44] : ["voids", 4 * others], ["scalars", 5]];
  const out = {};
  let start = 0;
  for (const [name, size] of parts) {
    out[name] = start;
    start += size;
  }
  return { at: out, size: start };
}

// What the seat to play sees, as the training laid it out.
export function features(kind, view, memory, seat) {
  const { hand, table, trump, stock, sizes, revealed } = readView(view);
  const seats = sizes.length;
  const { at, size } = layout(kind, seats);
  const x = new Float32Array(size);
  const won = memory?.won ?? [[], []];
  const [mine, theirs] = [won[seat % 2], won[1 - seat % 2]];
  for (const card of hand) x[card] = 1;
  for (const card of mine) x[at.mine + card] = 1;
  for (const card of theirs) x[at.theirs + card] = 1;
  const stockShare = stock / Math.max(1, firstStock(kind, seats));
  if (fishing(kind)) {
    for (const card of table) x[at.table + card] = 1;
    const sweeps = memory?.sweeps ?? [0, 0];
    const last = memory?.lastCapture ?? null;
    x[at.scalars] = stockShare;
    x[at.scalars + 1] = sweeps[seat % 2] / 5;
    x[at.scalars + 2] = sweeps[1 - seat % 2] / 5;
    x[at.scalars + 3] = last !== null && last % 2 === seat % 2 ? 1 : 0;
    x[at.scalars + 4] = last !== null && last % 2 !== seat % 2 ? 1 : 0;
    x[at.scalars + 5] = hand.length / 10;
    return x;
  }
  // The table in play order: card i was played by the leader + i.
  const leader = (seat - table.length + seats) % seats;
  table.forEach((card, index) => {
    const relative = (leader + index - seat + seats) % seats;
    x[at.table + (relative - 1) * 40 + card] = 1;
  });
  if (table.length) x[at.lead + suit(table[0])] = 1;
  const played = new Set([...won.flat(), ...table]);
  for (let relative = 1; relative < seats; relative++) {
    const other = (seat + relative) % seats;
    const start = at.known + (relative - 1) * 40;
    if (kind === "tressette") {
      // The cards it drew face up and has not played.
      for (const card of memory?.drawn?.[other] ?? []) if (!played.has(card)) x[start + card] = 1;
      const voids = memory?.voids?.[other] ?? 0;
      for (let cardSuit = 0; cardSuit < 4; cardSuit++) if (voids & (1 << cardSuit)) x[at.voids + (relative - 1) * 4 + cardSuit] = 1;
    } else if (relative === 2 && !stock) {
      // Briscola for four: with the stock gone, partners show each other their hands.
      for (const card of revealed) x[start + card] = 1;
    }
  }
  const worth = kind === "briscola" ? briscolaPoints : tressetteThirds;
  const total = cards => cards.reduce((sum, card) => sum + worth[rank(card)], 0);
  if (kind === "briscola") {
    if (stock) x[at.trump + trump] = 1;
    x[at.trump + 40 + suit(trump)] = 1;
  }
  const whole = kind === "briscola" ? 120 : 32;
  x[at.scalars] = stockShare;
  x[at.scalars + 1] = total(mine) / whole;
  x[at.scalars + 2] = total(theirs) / whole;
  x[at.scalars + 3] = table.length / (seats - 1);
  x[at.scalars + 4] = hand.length / handSize(kind);
  return x;
}

// What a scopa capture is worth to the rule that picks among them: a card, a coin,
// the settebello, the re bello, the cards the primiera wants; a sweep most of all.
const primiera = { 7: 3, 6: 2, 1: 1 };
const captureWorth = card => 1 + (suit(card) === 0 ? 2 : 0) + (card === 6 ? 10 : 0) + (card === 9 ? 3 : 0) + (primiera[rank(card)] ?? 0);
export function bestCapture(table, options) {
  if (!options.length) return [];
  const sorted = options.map(option => [...option].sort((a, b) => a - b));
  const worth = option => option.reduce((sum, card) => sum + captureWorth(card), 0) + (option.length === table.length ? 20 : 0);
  const before = (a, b) => {
    for (let index = 0; index < Math.min(a.length, b.length); index++) if (a[index] !== b[index]) return a[index] < b[index];
    return a.length < b.length;
  };
  return sorted.reduce((best, option) => worth(option) > worth(best) || (worth(option) === worth(best) && before(option, best))
    ? option : best);
}

const loading = new Map();
export function loadCardNet(name) {
  if (!loading.has(name)) {
    const promise = (async () => {
      const url = new URL(`./nets/${name}.json`, import.meta.url);
      if (url.protocol === "file:") {
        const { readFile } = await import("node:fs/promises");
        return unpack(JSON.parse(await readFile(url, "utf8")));
      }
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${name} net: ${response.status}`);
      return unpack(await response.json());
    })();
    promise.catch(() => loading.delete(name));
    loading.set(name, promise);
  }
  return loading.get(name);
}

// The card the network likes best of those allowed; in scopa, with the capture the rule picks.
export function netMove(kind, net, view, memory, seat, moves) {
  const out = scores(net, features(kind, view, memory, seat));
  if (!fishing(kind)) return moves.reduce((best, card) => out[card] > out[best] ? card : best, moves[0]);
  const card = moves.map(([played]) => played).reduce((best, played) => out[played] > out[best] ? played : best, moves[0][0]);
  const options = moves.filter(([played]) => played === card).map(([, taken]) => taken);
  return [card, bestCapture(readView(view).table, options.filter(taken => taken.length))];
}

export const cardNetPolicy = kind => async ({ view, seat, moves, memory }) =>
  netMove(kind, await loadCardNet(netName(kind, readView(view).sizes.length)), view, memory, seat, moves);

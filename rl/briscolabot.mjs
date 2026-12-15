// BriscolaBot v3 (github.com/LetteraUnica/BriscolaBot, MIT), the two-player network of
// a master's thesis, as an opponent for the bench. Its weights stay out of this
// repository: export them from its checkpoint (actor layers) to JSON.
//
// Its cards: suit * 10 + rank index, the same rank order as ours (ace, two, three, ...)
// but the suits as clubs, cups, coins, swords. It sees the cards played, the trump card,
// the card on the table, its hand and both scores.
import { readView } from "../docs/games/cards/views.js";

const theirs = card => [2, 1, 0, 3][Math.floor(card / 10)] * 10 + card % 10;
const points = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
const worth = cards => cards.reduce((sum, card) => sum + points[card % 10 + 1], 0);
const mish = x => x * Math.tanh(Math.log1p(Math.exp(x)));

function dense({ w, b }, input, activate) {
  return b.map((bias, row) => {
    let sum = bias;
    for (let col = 0; col < input.length; col++) sum += w[row][col] * input[col];
    return activate ? mish(sum) : sum;
  });
}

export function briscolaBotPolicy(net, { greedy = false } = {}) {
  return ({ view, seat, moves, memory }) => {
    if (moves.length === 1) return moves[0];
    const { hand, table, trump } = readView(view);
    const won = memory?.won ?? [[], []];
    const x = new Array(162).fill(0);
    for (const card of won.flat()) x[theirs(card)] = 1;
    x[40 + theirs(trump)] = 1;
    if (table.length) x[80 + theirs(table[0])] = 1;
    for (const card of hand) x[120 + theirs(card)] = 1;
    x[160] = worth(won[seat % 2]) / 120;
    x[161] = worth(won[1 - seat % 2]) / 120;
    const [first, second, out] = net.layers;
    const logits = dense(out, dense(second, dense(first, x, true), true), false);
    const scored = moves.map(card => [card, logits[theirs(card)]]);
    if (greedy) return scored.reduce((best, item) => item[1] > best[1] ? item : best)[0];
    // As it plays in its own game: a card drawn by its probabilities.
    const top = Math.max(...scored.map(([, value]) => value));
    const weights = scored.map(([, value]) => Math.exp(value - top));
    let left = Math.random() * weights.reduce((sum, value) => sum + value, 0);
    for (let index = 0; index < scored.length; index++) if ((left -= weights[index]) <= 0) return scored[index][0];
    return scored.at(-1)[0];
  };
}

// Draw dominoes for two players, one round. The shared table chooses the starter.
// A tile is 7 * left + right; hands use ascending pip values, the chain is oriented.
export const ends = tile => [Math.floor(tile / 7), tile % 7];
const encode = (a, b) => 7 * a + b;
const canonical = tile => encode(...ends(tile).sort((a, b) => a - b));
const allTiles = Array.from({ length: 49 }, (_, tile) => tile).filter(tile => canonical(tile) === tile);
const sum = hand => hand.reduce((total, tile) => total + ends(tile).reduce((a, b) => a + b), 0);
const validTile = tile => Number.isInteger(tile) && tile >= 0 && tile < 49;
const validTiles = list => Array.isArray(list) && list.length <= 28 && list.every(validTile);
const validHand = list => validTiles(list) && list.every(tile => canonical(tile) === tile);
const unique = list => new Set(list.map(canonical)).size === list.length;
const validSeat = seat => seat === 0 || seat === 1;
const validCount = count => Number.isInteger(count) && count >= 0 && count <= 28;
const validChain = chain => validTiles(chain) && chain.every((tile, index) => !index || chain[index - 1] % 7 === ends(tile)[0]);

export function initial(starter, random = Math.random) {
  const tiles = [...allTiles];
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return { hands: [tiles.splice(0, 7), tiles.splice(0, 7)], stock: tiles, chain: [], turn: starter, passes: 0, points: null, lacks: [0, 0], drew: 0 };
}

export function placements(hand, chain) {
  if (!chain.length) return hand.map(tile => [tile, "right"]);
  const left = ends(chain[0])[0], right = chain.at(-1) % 7;
  return hand.flatMap(tile => {
    const values = ends(tile);
    const moves = [];
    if (values.includes(left)) moves.push([tile, "left"]);
    if (values.includes(right)) moves.push([tile, "right"]);
    return moves;
  });
}

export function movesFor(view) {
  if (view.points !== null) return [];
  const moves = placements(view.hand, view.chain);
  return moves.length ? moves : [view.stock ? "draw" : "pass"];
}

// What the table has seen: lacks holds, for each seat, a bit for each value none of its
// tiles has, as it had to draw or pass with that value at an end. A tile drawn and kept
// did not fit either, but may have a value ruled out before; one that fits is played.
function withoutEnds(board, seat) {
  const shown = 1 << ends(board.chain[0])[0] | 1 << board.chain.at(-1) % 7;
  const lacks = [...(board.lacks ?? [0, 0])];
  lacks[seat] = board.drew ? shown : lacks[seat] | shown;
  return lacks;
}

export function action(board, seat, move) {
  if (board.points !== null || board.turn !== seat) return null;
  const hand = board.hands[seat];
  const legal = placements(hand, board.chain);
  if (move === "draw") {
    if (legal.length || !board.stock.length) return null;
    const stock = [...board.stock];
    const hands = board.hands.map(list => [...list]);
    hands[seat].push(stock.pop());
    return { ...board, stock, hands, lacks: withoutEnds(board, seat), drew: (board.drew ?? 0) + 1 };
  }
  if (move === "pass") {
    if (legal.length || board.stock.length) return null;
    const passes = board.passes + 1;
    return { ...board, passes, lacks: withoutEnds(board, seat), drew: 0, turn: passes === 2 ? null : 1 - seat,
      points: passes === 2 ? board.hands.map(sum) : null };
  }
  if (!Array.isArray(move) || move.length !== 2 || !legal.some(([tile, side]) => tile === move[0] && side === move[1])) return null;
  const [tile, side] = move;
  const [a, b] = ends(tile);
  const chain = [...board.chain];
  if (!chain.length) chain.push(tile);
  else if (side === "left") chain.unshift(b === ends(chain[0])[0] ? tile : encode(b, a));
  else chain.push(a === chain.at(-1) % 7 ? tile : encode(b, a));
  const hands = board.hands.map(list => [...list]);
  hands[seat] = hands[seat].filter(value => value !== tile);
  const done = !hands[seat].length;
  return { ...board, chain, hands, drew: 0, passes: 0, turn: done ? null : 1 - seat, points: done ? hands.map(sum) : null };
}

// Only the public chain, counts, own hand and final scores are sent to a guest.
export function privateView(board, seat) {
  return { hand: [...(board.hands[seat] ?? [])], sizes: board.hands.map(hand => hand.length),
    stock: board.stock.length, chain: [...board.chain], turn: board.turn, passes: board.passes, points: board.points };
}

function validEnd({ turn, passes, points, stock }, sizes) {
  if (!Number.isInteger(passes) || passes < 0 || passes > 2 || (stock && passes)) return false;
  const done = sizes.includes(0) || passes === 2;
  return done ? turn === null && Array.isArray(points) && points.length === 2
    && points.every((point, seat) => Number.isInteger(point) && point >= 0 && point <= Math.min(168, sizes[seat] * 12))
    : validSeat(turn) && points === null;
}

export function validState(board, seats) {
  if (seats !== 2 || !board || !Array.isArray(board.hands) || board.hands.length !== 2 || !board.hands.every(validHand)
      || !validHand(board.stock) || !validChain(board.chain)
      || !(board.lacks === undefined || (Array.isArray(board.lacks) && board.lacks.length === 2 && board.lacks.every(mask => Number.isInteger(mask) && mask >= 0 && mask < 128)))
      || !(board.drew === undefined || validCount(board.drew))) return false;
  const all = [...board.hands.flat(), ...board.stock, ...board.chain];
  return all.length === 28 && unique(all) && validEnd({ ...board, stock: board.stock.length }, board.hands.map(hand => hand.length))
    && (board.points === null || board.points.every((point, seat) => point === sum(board.hands[seat])));
}

export function validView(view, seat, seats) {
  if (!view || seats !== 2 || !validSeat(seat) || Object.keys(view).length !== 7 || !validHand(view.hand)
      || !Array.isArray(view.sizes) || view.sizes.length !== 2 || !view.sizes.every(validCount)
      || view.sizes[seat] !== view.hand.length || !validCount(view.stock) || !validChain(view.chain)) return false;
  return view.sizes[0] + view.sizes[1] + view.stock + view.chain.length === 28
    && unique([...view.chain, ...view.hand]) && validEnd(view, view.sizes)
    && (view.points === null || view.points[seat] === sum(view.hand));
}

export function winner(view) {
  if (view.points === null) return null;
  if (view.sizes.includes(0)) return view.sizes.indexOf(0);
  return view.points[0] === view.points[1] ? "draw" : view.points[0] < view.points[1] ? 0 : 1;
}

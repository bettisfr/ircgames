// What each card player may see, and checks for boards and views received over IRC.
// A view is [turn, scores, breakdown, hand sizes, own hand, table, trump, stock size,
// last play, deal number, revealed cards].
const isCard = card => Number.isInteger(card) && card >= 0 && card < 40;
const cards = value => Array.isArray(value) && value.length <= 40 && value.every(isCard);
const points = value => Number.isSafeInteger(value) && value >= 0;
const scores = value => Array.isArray(value) && value.length === 2 && value.every(points);
const scoreDetails = value => value === null || (Array.isArray(value) && value.length === 2
  && value.every(line => Array.isArray(line) && (line.length === 1 || line.length === 5) && line.every(points)));
const seatIndex = (value, count) => Number.isInteger(value) && value >= 0 && value < count;
const lastPlay = (value, count) => value === null || (Array.isArray(value) && value.length >= 2
  && seatIndex(value[0], count) && cards(value.slice(1)));

export function validBoard(board, count) {
  if (!board || ![2, 4].includes(count) || !Array.isArray(board.hands) || board.hands.length !== count
      || !board.hands.every(cards) || !cards(board.stock) || !cards(board.table)
      || !Array.isArray(board.won) || board.won.length !== 2 || !board.won.every(cards)
      || !scores(board.scores) || !scores(board.sweeps) || !scoreDetails(board.breakdown)
      || !seatIndex(board.opening, count) || !(board.turn === null ? board.breakdown !== null : seatIndex(board.turn, count))
      || !(board.trump === null || isCard(board.trump)) || !lastPlay(board.last, count)
      || !(board.lastCapture === null || seatIndex(board.lastCapture, count)) || !points(board.number) || !cards(board.shown)) return false;
  const all = [...board.hands.flat(), ...board.stock, ...board.table, ...board.won.flat()];
  return all.length === 40 && new Set(all).size === 40;
}

export function canSeePartner(kind, seats, seat, stock) {
  return kind === "briscola" && seats === 4 && seatIndex(seat, seats) && stock === 0;
}

export function privateView(kind, board, seat) {
  const revealed = canSeePartner(kind, board.hands.length, seat, board.stock.length)
    ? board.hands[(seat + 2) % 4] : board.shown;
  return [board.turn, board.scores, board.breakdown, board.hands.map(hand => hand.length),
    board.hands[seat] ?? [], board.table, board.trump, board.stock.length,
    board.last, board.number, revealed];
}

export function validView(kind, view, seat, count) {
  if (!Array.isArray(view) || view.length !== 11) return false;
  const [turn, totals, breakdown, sizes, hand, table, trump, stock, last, number, revealed] = view;
  return (turn === null ? breakdown !== null : seatIndex(turn, count)) && scores(totals)
    && scoreDetails(breakdown) && Array.isArray(sizes) && sizes.length === count
    && sizes.every(size => Number.isInteger(size) && size >= 0 && size <= 10)
    && cards(hand) && hand.length === sizes[seat] && new Set(hand).size === hand.length && cards(table)
    && (trump === null || isCard(trump)) && points(stock) && stock <= 40
    && lastPlay(last, count) && points(number) && cards(revealed)
    && (!revealed.length || kind === "tressette" || (canSeePartner(kind, count, seat, stock)
      && revealed.length === sizes[(seat + 2) % 4] && new Set(revealed).size === revealed.length
      && revealed.every(card => !hand.includes(card) && !table.includes(card))));
}

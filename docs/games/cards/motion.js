// Cards in flight: a trick or a capture going to its taker, new cards coming from the deck.
import { createCardBack } from "../../js/cards/piacentine.js";

const flyMs = 650;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The cards last drawn, as they fly from the deck: to the own hand, face up, and to
// the other players' seats, face down. Kept across redraws, so a redraw in the middle
// picks the flight up where it was; with what the last screen showed, to see what is new.
const drawMs = 550;
const drawStagger = 90;
let lastSeen = null;
let drawFlight = null;

function flyFromDeck(origin, cards, seats, started) {
  if (reducedMotion()) return;
  requestAnimationFrame(() => {
    if (!origin.isConnected) return;
    const from = origin.getBoundingClientRect();
    const elapsed = performance.now() - started;
    const fly = (node, index, keep) => {
      const to = node.getBoundingClientRect();
      const x = from.x + from.width / 2 - (to.x + to.width / 2);
      const y = from.y + from.height / 2 - (to.y + to.height / 2);
      const animation = node.animate([
        { transform: `translate(${x}px, ${y}px) scale(.6)`, opacity: keep ? .4 : 1 },
        { transform: "none", opacity: keep ? 1 : 0 },
      ], { duration: drawMs, delay: index * drawStagger, easing: "cubic-bezier(.2, .7, .3, 1)", fill: "backwards" });
      animation.currentTime = elapsed;
      if (!keep) animation.finished.then(() => node.remove(), () => node.remove());
    };
    cards.forEach((card, index) => fly(card, index, true));
    // A card back for each other player, landing on their seat and fading there.
    seats.forEach((seat, index) => {
      const back = createCardBack();
      back.classList.add("card-draw-back");
      const box = seat.getBoundingClientRect();
      Object.assign(back.style, { left: `${box.x + box.width / 2}px`, top: `${box.y + box.height / 2}px` });
      document.body.append(back);
      fly(back, cards.length + index, false);
    });
  });
}

// The count on the deck goes down as the cards leave it, from what it held before
// the flight to what it holds after (final, the stock now).
function countDown(label, flight, final) {
  if (!label || reducedMotion() || !flight.dealt || !Number.isInteger(final)) return;
  const span = drawMs + (flight.fresh.length + flight.grown.length) * drawStagger;
  const step = () => {
    const progress = Math.min(1, (performance.now() - flight.started) / span);
    // The screen is built before it is shown: wait for the label to be on it.
    if (!label.isConnected) {
      if (progress < 1) requestAnimationFrame(step);
      return;
    }
    label.textContent = String(final + Math.round(flight.dealt * (1 - progress)));
    if (progress < 1) requestAnimationFrame(step);
  };
  step();
}

// New cards since the last screen of this table (key), or all of a fresh deal shown
// first: a draw, a fresh hand. They fly
// from origin (the deck) to the own hand, found by data-card in body, and a back to
// each other seat that grew.
export function flyDrawnCards({ key, hand, sizes, seat, seatItems, origin, body, stock, fresh = false }) {
  // A fresh deal on a table's first screen: as if every hand had been empty.
  const before = lastSeen?.key === key ? lastSeen : fresh ? { hand: [], sizes: sizes.map(() => 0) } : null;
  lastSeen = { key, hand: [...hand], sizes: [...sizes] };
  if (before) {
    const fresh = hand.filter(card => !before.hand.includes(card));
    const grown = sizes.flatMap((size, index) => index !== seat && size > (before.sizes[index] ?? size) ? [index] : []);
    // How many cards leave the deck: the own new ones and each other hand's growth.
    const dealt = fresh.length + grown.reduce((sum, index) => sum + sizes[index] - (before.sizes[index] ?? sizes[index]), 0);
    if (fresh.length || grown.length) drawFlight = { key, fresh, grown, dealt, started: performance.now() };
  }
  if (drawFlight?.key !== key || performance.now() - drawFlight.started >= drawMs + 12 * drawStagger) return;
  const handNodes = drawFlight.fresh.map(card => body.querySelector(`.card-hand-grid [data-card="${card}"]`)).filter(Boolean);
  flyFromDeck(origin, handNodes, drawFlight.grown.map(index => seatItems[index]).filter(Boolean), drawFlight.started);
  countDown(body.querySelector(".card-pile-count"), drawFlight, stock);
}

// Flies the cards (a container's children, or a list) to the taker.
export function collectTrick(cards, target, started, duration) {
  if (reducedMotion()) return;
  requestAnimationFrame(() => {
    const list = Array.isArray(cards) ? cards : [...cards.children];
    if (!list[0]?.isConnected) return;
    const winner = target.getBoundingClientRect();
    const elapsed = performance.now() - started;
    for (const card of list) {
      const position = card.getBoundingClientRect();
      const x = winner.x + (winner.width - position.width) / 2 - position.x;
      const y = winner.y + (winner.height - position.height) / 2 - position.y;
      const animation = card.animate([
        { transform: "none", opacity: 1, offset: 0 },
        { transform: "none", opacity: 1, offset: 1 - flyMs / duration, easing: "ease-in-out" },
        { transform: `translate(${x}px, ${y}px) scale(.25)`, opacity: 0, offset: 1 },
      ], { duration, fill: "both" });
      animation.currentTime = elapsed;
    }
  });
}

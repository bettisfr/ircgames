// Cards in flight at a rummy table: from the stock (turning over), the discards or a
// pozzetto to the hand that takes them, and from a hand to the discards. A copy of the
// card flies over the page and the real one shows as it lands, so a redraw in the
// middle of a flight does not disturb it.
import { copyOf } from "../../js/cards/french-deck.js";
import { createFrenchBack } from "../../js/cards/french.js";
import { frenchCardFace } from "../french/hand-ui.js";

const flyMs = 600;
const staggerMs = 45;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let seen = null;
// By card: when its flight ends.
let landing = new Map();
// Where the own card just discarded was, as the hand is redrawn without it.
let leaving = null;

export function leaveFrom(card, node) {
  if (node) leaving = { card, box: node.getBoundingClientRect() };
}

// Starts the flights of what changed since the table's last screen. order: the seats as
// their tags are listed, the own first.
export function flyCards(body, { key, view, seat, order }) {
  const before = seen?.key === key ? seen : null;
  seen = { key, hand: view.hand, sizes: view.sizes, discard: view.discard, discardCount: view.discardCount,
    stockRed: view.stockRed, pozzettoRed: view.pozzetti?.red[0] };
  if (!before || reducedMotion()) return;
  const flights = [];
  const [mover, code, note] = view.last ?? [];
  const source = note === "z" ? ".rummy-pozzetti" : code === "p" ? ".rummy-discards" : ".rummy-stock";
  const tag = index => () => body.querySelector(`.seat-list > li:nth-child(${order.indexOf(index) + 1})`);
  const find = selector => () => body.querySelector(selector);
  if (code === "d" && view.discardCount > before.discardCount) {
    const card = view.discard.at(-1);
    const from = leaving?.card === card ? () => leaving.box : tag(mover);
    flights.push({ card, from, to: find(".rummy-discard-card:last-child") });
    // Where only the top discard is known, the one it covers stays until it lands.
    const covered = before.discard.at(-1);
    if (covered !== undefined && view.discard.length === 1) {
      const under = frenchCardFace(covered);
      under.classList.add("rummy-discard-under");
      body.querySelector(".rummy-discard-cards")?.prepend(under);
      setTimeout(() => under.remove(), flyMs + 50);
    }
  }
  for (const card of view.hand.filter(card => !before.hand.includes(card))) {
    flights.push({ card, turning: source !== ".rummy-discards", from: find(source), to: find(`.french-hand button[data-card="${card}"] > .french-face`) });
  }
  // The others' cards stay face down, but for those taken from the discards.
  view.sizes.forEach((size, index) => {
    if (index === seat || index !== mover || size <= before.sizes[index]) return;
    flights.push({ card: code === "p" ? before.discard.at(-1) : null, fades: true,
      red: note === "z" ? before.pozzettoRed : before.stockRed, from: find(source), to: tag(index) });
  });
  const started = performance.now();
  flights.forEach((flight, index) => {
    flight.delay = Math.min(index, 12) * staggerMs;
    if (flight.card != null && !flight.fades) landing.set(flight.card, started + flight.delay + flyMs);
  });
  // Once the new screen is on the page and has its measures.
  requestAnimationFrame(() => { for (const flight of flights) launch(flight); leaving = null; });
}

// Keeps the cards still in flight out of sight where they are to land.
export function hideFlying(body) {
  const now = performance.now();
  for (const [card, end] of landing) {
    if (end <= now) { landing.delete(card); continue; }
    for (const node of body.querySelectorAll(`button[data-card="${card}"], .rummy-discard-card:last-child > [data-card="${card}"]`)) {
      node.animate([{ opacity: 0 }, { opacity: 0 }], { duration: end - now });
    }
  }
}

function launch({ card, turning, fades, red, delay, from, to }) {
  const start = from();
  const target = to();
  if (!start || !target?.isConnected) return;
  const a = start instanceof Element ? start.getBoundingClientRect() : start;
  const b = target.getBoundingClientRect();
  // A name tag is no card: land on its middle, as large as a small card.
  const width = fades ? 34 : b.width;
  const flying = document.createElement("div");
  flying.className = "rummy-flying";
  flying.setAttribute("aria-hidden", "true");
  Object.assign(flying.style, { width: `${width}px`, left: `${b.x + (b.width - width) / 2}px`, top: `${b.y + b.height / 2 - width * 53 / 76}px` });
  const face = card === null ? createFrenchBack(red) : frenchCardFace(card);
  if (turning) {
    flying.classList.add("card-flip");
    flying.style.animationDelay = `${delay}ms`;
    const back = createFrenchBack(copyOf(card) === 1);
    back.classList.add("card-flip-back");
    flying.append(face, back);
  } else flying.append(face);
  // The flight is on a frame of its own: the card inside it turns over.
  const frame = document.createElement("div");
  frame.className = "rummy-flight";
  frame.append(flying);
  document.body.append(frame);
  const x = a.x + Math.min(a.width, 70) / 2 - (b.x + b.width / 2);
  const y = a.y + a.height / 2 - (b.y + b.height / 2);
  const origin = `${b.x + b.width / 2}px ${b.y + b.height / 2}px`;
  frame.style.transformOrigin = origin;
  const animation = frame.animate([
    { transform: `translate(${x}px, ${y}px)`, opacity: 1 },
    { transform: `translate(${x * .45}px, ${y * .45 - 18}px) scale(1.12)`, opacity: 1, offset: .5 },
    { transform: "none", opacity: fades ? .2 : 1 },
  ], { duration: flyMs, delay, easing: "cubic-bezier(.3, .6, .3, 1)", fill: "both" });
  const done = () => frame.remove();
  animation.finished.then(done, done);
}

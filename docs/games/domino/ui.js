import { t } from "../../js/i18n.js";
import { seatRound } from "../../js/ui/seats.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { dominoTile } from "./piece.js";
import { ends, movesFor, winner } from "./rules.js";

function tileArt(tile) {
  const [a, b] = ends(tile);
  const art = dominoTile(a, b);
  art.setAttribute("aria-label", t("domino.tile", { a, b }));
  return art;
}

function backs(count, className) {
  const row = document.createElement("span");
  row.className = className;
  for (let i = 0; i < count; i++) {
    const back = dominoTile(0, 0, true);
    back.removeAttribute("role");
    back.setAttribute("aria-hidden", "true");
    row.append(back);
  }
  return row;
}

const isDouble = tile => ends(tile)[0] === ends(tile)[1];

// Positions in units of half a tile. A tile lies along its row, two units long; a double
// lies across it, two units tall around the row's centre. When the next tile does not fit,
// a tile hangs down from the row's last half and the next row runs the other way, its first
// tile beside that tile's lower half. A double lies across only when a tile still fits after it,
// so no turn ever hangs from a double. The start slot lies before the first tile; the end slot
// is placed as one more tile would be.
export function chainLayout(chain, width) {
  const boxes = [];
  let cursor = 2, centre = 0, direction = 1;
  const room = size => direction === 1 ? cursor + size <= width : cursor - size >= 0;
  const place = double => {
    const across = double && room(1) && (direction === 1 ? cursor + 3 <= width : cursor - 3 >= 0);
    if (across || room(2)) {
      const size = across ? 1 : 2;
      const x = direction === 1 ? cursor : cursor - size;
      cursor += direction * size;
      return across ? { x, y: centre - 1, w: 1, h: 2, angle: 0 } : { x, y: centre - .5, w: 2, h: 1, angle: direction === 1 ? -90 : 90 };
    }
    const x = direction === 1 ? cursor - 1 : cursor;
    const box = { x, y: centre + .5, w: 1, h: 2, angle: 0 };
    centre += 2;
    direction *= -1;
    cursor = direction === 1 ? x + 1 : x;
    return box;
  };
  for (const tile of chain) boxes.push(place(isDouble(tile)));
  const start = { x: 0, y: -.5, w: 2, h: 1, angle: 90 };
  const end = place(false);
  return { boxes, start, end };
}

let chainObserver;

const chainRows = layout => {
  const all = [...layout.boxes, layout.start, layout.end];
  return Math.max(...all.map(box => box.y + box.h)) - Math.min(...all.map(box => box.y));
};

function positionChain(canvas, unit, layout) {
  canvas.style.setProperty("--domino-half", `${unit}px`);
  const all = [...layout.boxes, layout.start, layout.end];
  const minX = Math.min(...all.map(box => box.x)), minY = Math.min(...all.map(box => box.y));
  const maxX = Math.max(...all.map(box => box.x + box.w)), maxY = Math.max(...all.map(box => box.y + box.h));
  canvas.style.width = `${(maxX - minX) * unit}px`;
  canvas.style.height = `${(maxY - minY) * unit}px`;
  const nodes = [...canvas.querySelectorAll(".domino-chain-tile"), canvas.querySelector(".domino-slot-start"), canvas.querySelector(".domino-slot-end")];
  all.forEach((box, i) => {
    const node = nodes[i];
    node.style.left = `${(box.x - minX) * unit}px`;
    node.style.top = `${(box.y - minY) * unit}px`;
    node.style.width = `${box.w * unit}px`;
    node.style.height = `${box.h * unit}px`;
    node.style.setProperty("--tile-angle", `${box.angle}deg`);
  });
}

export function render(view, { seat, canPlay, players }, play, element) {
  const outcome = winner(view);
  const active = outcome === null && view.turn === seat && canPlay;
  const own = seat < 0 ? 0 : seat;
  const legal = active ? movesFor(view) : [];
  const { round } = seatRound([own, 1 - own].map(index => ({
    name: index === seat ? t("chat.you") : players[index], title: players[index],
    count: view.sizes[index], countLabel: t("domino.count", { count: view.sizes[index] }),
    active: outcome === null && view.turn === index,
  })), "⇄");
  const strip = element("div", "", "seat-strip board-seat-strip");
  strip.append(round);
  const message = outcome === "draw" ? t("play.tie") : outcome !== null
    ? `${winText(seat, outcome, t("cards.wins", { name: players[outcome] }))} · ${t("domino.score", { points: view.points[1 - outcome] - view.points[outcome] })}`
    : view.turn === seat ? t("cards.yourTurn") : t("cards.theirTurn", { name: players[view.turn] });
  const status = element("p", message, `game-status domino-status${outcome === null ? view.turn === seat ? " your-turn" : " waiting-turn" : ""}`);
  status.setAttribute("role", "status");
  // The lit player says whose turn it is: the line is for screen readers.
  if (outcome === null) status.classList.add("game-status-quiet");
  colorResult(status, seat, typeof outcome === "number" ? outcome : null);

  const table = element("section", "", "domino-table");
  const opponent = 1 - own;
  const rival = backs(view.sizes[opponent], "domino-rival");
  rival.setAttribute("role", "img");
  rival.setAttribute("aria-label", `${players[opponent]}: ${t("domino.count", { count: view.sizes[opponent] })}`);
  table.append(rival);

  const chain = element("div", "", "domino-chain");
  chain.setAttribute("aria-label", t("domino.chain"));
  const slots = {};
  if (!view.chain.length) chain.append(element("p", t("domino.empty"), "domino-empty"));
  else {
    const canvas = element("div", "", "domino-canvas");
    for (const tile of view.chain) {
      const item = element("span", "", `domino-chain-tile${isDouble(tile) ? " domino-double" : ""}`);
      item.append(tileArt(tile));
      canvas.append(item);
    }
    for (const side of ["left", "right"]) {
      const value = side === "left" ? ends(view.chain[0])[0] : view.chain.at(-1) % 7;
      const slot = element("button", String(value), `domino-slot domino-slot-${side === "left" ? "start" : "end"}`);
      slot.type = "button";
      slot.disabled = true;
      slot.setAttribute("aria-label", t(side === "left" ? "domino.left" : "domino.right", { value }));
      slot.title = slot.getAttribute("aria-label");
      slots[side] = slot;
      canvas.append(slot);
    }
    chain.append(canvas);
    const unit = element("span", "", "domino-unit");
    chain.append(unit);
    chainObserver?.disconnect();
    let last = "";
    chainObserver = new ResizeObserver(([entry], observer) => {
      if (!chain.isConnected) return observer.disconnect();
      const { width, height } = entry.contentRect;
      const size = `${width} ${height}`;
      if (size === last) return;
      last = size;
      const least = unit.getBoundingClientRect().width;
      const layoutAt = half => chainLayout(view.chain, Math.max(6, Math.floor(width / half)));
      // Where the felt has a height of its own, the tiles grow as long as the chain fits it.
      let half = least;
      const most = parseFloat(getComputedStyle(unit).maxWidth);
      if (most > least) {
        half = Math.floor(most);
        while (half > least && chainRows(layoutAt(half)) * half > height) half--;
        half = Math.max(half, least);
      }
      positionChain(canvas, half, layoutAt(half));
    });
    chainObserver.observe(chain);
  }
  table.append(chain);

  const stock = element("div", "", "domino-stock");
  const pile = backs(Math.min(3, view.stock), "domino-pile");
  stock.append(pile, element("span", t("domino.stock", { count: view.stock }), "domino-stock-count"));
  if (outcome === null) {
    const move = view.stock ? "draw" : "pass";
    const action = element("button", t(view.stock ? "domino.draw" : "go.pass"), "domino-stock-action");
    action.type = "button";
    action.disabled = !legal.includes(move);
    action.onclick = () => play(move);
    stock.append(action);
  }
  table.append(stock);

  const hand = element("section", "", `domino-hand${active ? " domino-hand-active" : ""}`);
  hand.append(element("h2", t("domino.hand")));
  const tiles = element("div", "", "domino-hand-tiles");
  const hint = element("p", "", "domino-hint");
  const tileButtons = [];
  const choose = (control, moves) => {
    const wasSelected = control.getAttribute("aria-pressed") === "true";
    tileButtons.forEach(node => node.setAttribute("aria-pressed", "false"));
    for (const slot of Object.values(slots)) { slot.disabled = true; slot.classList.remove("domino-slot-open"); slot.onclick = null; }
    hint.textContent = "";
    if (wasSelected) return;
    control.setAttribute("aria-pressed", "true");
    hint.textContent = t("domino.chooseEnd");
    for (const move of moves) {
      const slot = slots[move[1]];
      slot.disabled = false;
      slot.classList.add("domino-slot-open");
      slot.onclick = () => play(move);
    }
    slots[moves[0][1]].focus({ preventScroll: true });
  };
  for (const tile of [...view.hand].sort((a, b) => a - b)) {
    const moves = legal.filter(move => Array.isArray(move) && move[0] === tile);
    const control = element("button", "", "domino-hand-tile");
    control.type = "button";
    control.disabled = !moves.length;
    const [a, b] = ends(tile);
    control.setAttribute("aria-label", t("domino.tile", { a, b }));
    control.setAttribute("aria-pressed", "false");
    control.append(tileArt(tile));
    control.onclick = () => moves.length === 1 ? play(moves[0]) : choose(control, moves);
    tileButtons.push(control);
    tiles.append(control);
  }
  hand.append(tiles, hint);
  const nodes = outcome === null ? [strip, status, table] : [strip, table, status]; // The end shows under the table, which stays where it was.
  if (view.hand.length) nodes.push(hand);
  if (outcome !== null) {
    const score = element("p", players.map((name, index) => t("domino.remaining", { name: index === seat ? t("chat.you") : name, points: view.points[index] })).join(" · "), "domino-score muted");
    nodes.push(score);
  }
  return nodes;
}

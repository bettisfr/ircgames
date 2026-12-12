// Card table interface: hands, tricks, captures, scores and trick pauses.
import { createCardBack, createCardFace, suits } from "../../js/cards/piacentine.js";
import { button } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";
import { captureOptions, finished, fishing, matchTarget, orderedHand, playableCards, rank, suit, targets } from "./rules.js";
import { canSeePartner } from "./views.js";
import { t } from "../../js/i18n.js";

// How long a finished trick (briscola, tressette) or a capture (scopa, scopone) stays
// on the table, still for all but the last 650 ms, before it flies to its taker.
const trickPause = 2200;
const capturePause = 2500;
const dealPause = 1500;
const flyMs = 650;
function cardLabel(card) {
  return t("cards.card", { rank: t("cards.rank", { rank: rank(card) }), suit: suits[suit(card)].name });
}

// When this tab first saw each declaration (kept across reloads), and how long it stays in sight.
const declarationMs = 6000;
const seenKey = "ircgames-accusi-seen";
const declarationSeen = new Map((() => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(seenKey) || "[]");
    return Array.isArray(stored) ? stored.filter(([key, time]) => typeof key === "string" && Number.isFinite(time)) : [];
  } catch {
    return [];
  }
})());
function rememberSeen(key, time) {
  declarationSeen.set(key, time);
  try {
    sessionStorage.setItem(seenKey, JSON.stringify([...declarationSeen].slice(-40)));
  } catch {
    // Without storage a reload shows the declaration again.
  }
}

function cardFace(card) {
  const face = createCardFace(suits[suit(card)].id, rank(card));
  face.setAttribute("role", "img");
  face.setAttribute("aria-label", cardLabel(card));
  return face;
}

function cardButton(card, onClick, element) {
  const control = element("button", "", "card-action");
  control.type = "button";
  control.setAttribute("aria-label", cardLabel(card));
  control.append(cardFace(card));
  control.onclick = onClick;
  return control;
}

function trickLeaderFlag(element, key = "cards.trickLeader") {
  const flag = element("span", "", "card-lead-flag");
  flag.setAttribute("role", "img");
  flag.setAttribute("aria-label", t(key));
  flag.title = t(key);
  return flag;
}

// team: 0 or 1 in games played in pairs, coloring the caption with the team's color.
function labeledCard(face, owner, element, leader = false, team = undefined) {
  const item = element("figure", "", `card-played${team === undefined ? "" : ` card-team-${"ab"[team]}`}`);
  const caption = element("figcaption", "", "muted");
  if (leader) caption.append(trickLeaderFlag(element));
  caption.append(element("span", owner));
  item.append(caption, face);
  return item;
}

// The cards last drawn, as they fly from the deck: to the own hand, face up, and to
// the other players' seats, face down. Kept across redraws, so a redraw in the middle
// picks the flight up where it was; with what the last screen showed, to see what is new.
const drawMs = 550;
const drawStagger = 90;
let lastSeen = null;
let drawFlight = null;

function flyFromDeck(origin, cards, seats, started) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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

// Whether the player keeps the last trick open, across redraws.
let lastTrickOpen = false;

function trickLength(board) {
  return Array.isArray(board) ? board[5].length : board.table.length;
}

function trickPauseDuration(_action, previous, next) {
  const seats = Array.isArray(next) ? next[3].length : next.hands.length;
  return trickLength(previous) === seats - 1 && trickLength(next) === 0 ? trickPause : 0;
}

// Scopa: a capture pauses; so does the last card before a fresh hand of three, so
// it is seen on the table before the new cards come.
const handSizes = board => Array.isArray(board) ? board[3] : board.hands.map(hand => hand.length);
const cardsInHands = board => handSizes(board).reduce((sum, size) => sum + size, 0);
const newCapture = (previous, next) => {
  const before = Array.isArray(previous) ? previous[8] : previous.last;
  const after = Array.isArray(next) ? next[8] : next.last;
  return after?.length > 2 && before?.[1] !== after[1];
};
function capturePauseDuration(_action, previous, next) {
  if (newCapture(previous, next)) return capturePause;
  return cardsInHands(next) > cardsInHands(previous) ? dealPause : 0;
}

// Flies the cards (a container's children, or a list) to the taker.
function collectTrick(cards, target, started, duration) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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


export const moveAnimationMs = kind => fishing(kind) ? capturePauseDuration : trickPauseDuration;

export function renderTable(kind, view, { seat, starter = 0, canPlay, players, hostSeat = 0, transition }, play, element) {
  const [turn, totals, breakdown, sizes, hand, table, trump, stock, last, number, revealed, extra] = view;
  const accusi = extra?.declared;
  const target = extra?.target ?? targets[kind];
  const bestOf = kind === "briscola" ? extra?.bestOf ?? 1 : 1;
  const partner = canSeePartner(kind, players.length, seat, stock) ? revealed : [];
  const teamsMode = players.length === 4;
  const label = side => teamsMode ? t("table.team", { team: side }) : players[side];
  const over = finished(kind, totals, breakdown, matchTarget(kind, extra));
  const winner = over && totals[0] !== totals[1] ? Number(totals[1] > totals[0]) : null;
  const isFishing = fishing(kind);
  const previous = transition?.board;
  // In scopa a pause may only hold back a new hand: then nothing is being taken.
  const taking = Boolean(transition && last && (!isFishing || newCapture(previous, view)));
  const taker = taking ? last[0] : null;
  const waiting = !taking && turn !== null && turn !== seat;
  const active = canPlay && turn === seat;
  // Scopa: while a pause lasts, the hands as they were (less the card just played),
  // so a fresh hand of three shows only once the last play is over.
  const dealing = Boolean(transition && isFishing && cardsInHands(view) > cardsInHands(previous));
  const mover = dealing ? (Array.isArray(previous) ? previous[0] : previous.turn) : null;
  // Briscola and tressette: while a trick is collected, the cards drawn after it wait;
  // they fly from the deck once it is gone.
  const previousHand = previous && seat >= 0 ? (Array.isArray(previous) ? previous[4] : previous.hands[seat]) : null;
  const drawing = Boolean(taking && !isFishing && previous && cardsInHands(view) > cardsInHands(previous) - 1);
  const shownSizes = dealing ? handSizes(previous).map((size, index) => index === mover ? size - 1 : size)
    : drawing ? sizes.map(size => size - 1) : sizes;
  const shownHand = dealing && seat >= 0
    ? previousHand.filter(card => !table.includes(card) && !(last ?? []).includes(card))
    : drawing && previousHand ? hand.filter(card => previousHand.includes(card)) : hand;
  const leadTurn = taking ? (Array.isArray(previous) ? previous[0] : previous?.turn) : turn;
  const playedCount = taking && previous ? trickLength(previous) : table.length;
  const lead = !isFishing && Number.isInteger(leadTurn)
    ? (leadTurn - playedCount + players.length) % players.length : null;
  // A scopa: a capture that clears the table before the deal's last card.
  const sweep = taking && isFishing && !table.length && !breakdown;
  const takeKey = sweep ? `cards.${taker === seat ? "you" : "they"}Sweep`
    : `cards.${taker === seat ? "you" : "they"}Take${isFishing ? "Cards" : "Trick"}`;
  const statusText = taking ? t(takeKey, { name: players[taker] })
    : over ? (winner === null ? t("play.tie") : t("cards.wins", { name: label(winner) }))
    : turn === null ? t("cards.dealComplete") : waiting ? t("cards.theirTurn", { name: players[turn] }) : t("cards.yourTurn");
  const status = element("p", statusText,
    `game-status${taking ? " card-trick-result" : waiting ? " waiting-turn" : active ? " your-turn" : ""}`);
  status.setAttribute("role", "status");
  // While the deal goes on, the lit seat says whose turn it is: the line is only
  // for screen readers, and shows again at the end of a deal or of the game.
  if (!over && !breakdown) status.classList.add("card-status-quiet");
  const ownSide = seat < 0 ? seat : seat % 2;
  colorResult(status, ownSide, taking ? taker % 2 : winner);
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const body = element("div", "", "card-table-content");
  const matchHeader = element("div", "", "card-match-header");
  // One line per player: the name on the left, then the trick leader's flag in a
  // slot of its own (so nothing moves) and the hand size.
  const seatItems = [];
  function seatItem(index) {
    const item = element("li");
    seatItems[index] = item;
    if (index === taker) {
      item.classList.add("card-seat-taker");
      colorResult(item, ownSide, taker % 2);
    } else if (!taking && index === turn) {
      item.classList.add("card-seat-active");
      item.setAttribute("aria-current", "true");
    }
    const player = players[index];
    // Your own seat just says "You": the names of the others need the room.
    const name = element("strong", index === seat ? t("chat.you") : player, "card-seat-name");
    name.title = index === seat ? t("table.you", { name: player }) : player;
    const flagSlot = element("span", "", "card-lead-slot");
    // The flag: who leads the trick, or in scopa, who began the deal (the opener
    // moves one seat each deal, from the game's starter).
    if (isFishing ? index === (starter + number - 1) % players.length : index === lead) {
      flagSlot.append(trickLeaderFlag(element, isFishing ? "cards.dealOpener" : "cards.trickLeader"));
    }
    const detail = t("cards.count", { count: shownSizes[index] });
    const count = element("span", String(shownSizes[index]), "card-seat-count");
    count.title = detail;
    count.setAttribute("aria-label", detail);
    item.append(name, flagSlot, count);
    return item;
  }
  // The seats as round a table, in playing order, you at the bottom left. In pairs:
  // the next player at your right, your partner across, the last at your left, play
  // going round anticlockwise as the arrow in the middle says. Face to face: you on
  // the left, the other player on the right, taking turns.
  {
    const count = players.length;
    const own = seat >= 0 ? seat : 0;
    const at = step => (own + step) % count;
    const round = element("div", "", "card-round");
    const list = element("ul", "", "card-seats card-round-seats");
    list.append(...(teamsMode ? [3, 2, 0, 1] : [0, 1]).map(step => {
      const item = seatItem(at(step));
      if (teamsMode) {
        const team = at(step) % 2;
        item.classList.add(`card-team-${"ab"[team]}`);
        const label = element("span", "AB"[team], "card-seat-team");
        label.title = t("table.team", { team });
        label.setAttribute("aria-label", t("table.team", { team }));
        item.prepend(label);
      } else item.classList.add("card-seat-solo");
      return item;
    }));
    const arrow = element("span", teamsMode ? "↺" : "⇄", "card-round-arrow");
    arrow.setAttribute("aria-hidden", "true");
    round.append(list, arrow);
    matchHeader.append(round, status);
  }
  // The match so far, always in sight above the players: points of the deals already
  // played, never those of the deal in progress (0 – 0 at the start).
  if (kind !== "briscola" || bestOf > 1) {
    const line = element("p", "", "card-match-score");
    line.append(element("span", t("cards.match"), "card-match-score-label"));
    // "Squadra A – Squadra B  13 – 2": the names, then the score.
    const name = index => element("span", ownSide === index && !teamsMode ? t("chat.you") : label(index),
      `card-match-side card-match-name${teamsMode ? ` card-team-${"ab"[index]}` : ""}`);
    const score = element("strong", `${totals[0]} – ${totals[1]}`, "card-match-points");
    line.append(name(0), element("span", "–", "card-match-dash"), name(1), score,
      element("span", kind === "briscola" ? t("option.bestOf.value", { count: bestOf }) : t("cards.matchTarget", { points: target }), "card-match-target"));
    matchHeader.prepend(line);
  }
  body.append(matchHeader);
  // The match total, above the deal's points (briscola's deals won are in the match line).
  if (breakdown && !taking && kind !== "briscola") {
    const scoreboard = element("section", "", "card-scoreboard");
    const score = element("ul", "", "card-score");
    totals.forEach((value, side) => {
      const item = element("li");
      item.append(element("span", label(side)), element("strong", String(value)));
      score.append(item);
    });
    scoreboard.append(element("h2", t("cards.totalScore")), score);
    body.append(scoreboard);
  }
  // The deck as it lies on a real table: in briscola the trump card face up and
  // sideways under the stock, until it is drawn as the last card.
  const deckInfo = element("div", "", `card-deck-info card-deck-${kind}`);
  const pile = element("div", "", "card-pile");
  pile.setAttribute("aria-hidden", "true");
  if (trump !== null) {
    const face = cardFace(trump);
    face.classList.add("card-pile-trump");
    if (!stock) face.classList.add("card-pile-drawn");
    pile.append(face);
  }
  if (stock) pile.append(createCardBack());
  if (pile.children.length) deckInfo.append(pile);
  const deckText = element("div", "", "card-deck-text");
  if (trump !== null) {
    const trumpLine = element("p", "", "card-trump-line");
    trumpLine.append(element("span", t("cards.trump")), element("strong", suits[suit(trump)].name, `card-suit-${suits[suit(trump)].id}`));
    trumpLine.setAttribute("aria-label", `${t("cards.trump")}: ${cardLabel(trump)}`);
    deckText.append(trumpLine);
  }
  deckText.append(element("p", t("cards.stock", { number, stock }), "muted"));
  deckInfo.append(deckText);
  body.append(deckInfo);
  // Declarations, shown for a few seconds from when this page first sees them (a new
  // declaration later in the deal shows again); the deal's summary keeps their points.
  const now = Date.now();
  // Each declaration on its own, so one made later shows alone.
  const seenAt = (index, item) => declarationSeen.get(`${number}:${index}:${JSON.stringify(item)}`);
  const fresh = (accusi ?? []).map((list, index) => [index, (list ?? []).filter(item => {
    const key = `${number}:${index}:${JSON.stringify(item)}`;
    if (!declarationSeen.has(key)) rememberSeen(key, now);
    return now - declarationSeen.get(key) < declarationMs;
  })]).filter(([, list]) => list.length);
  if (fresh.length && !breakdown) {
    const line = element("div", "", "card-accusi");
    const firstSeen = Math.min(...fresh.flatMap(([index, list]) => list.map(item => seenAt(index, item))));
    line.style.animationDelay = `-${Math.round(now - firstSeen)}ms`;
    line.append(element("span", t("cards.accusi"), "card-accusi-label"));
    for (const [index, list] of fresh) {
      const entry = element("span", "", `card-accuso${teamsMode ? ` card-team-${"ab"[index % 2]}` : ""}`);
      entry.append(element("strong", index === seat ? t("chat.you") : players[index]), " ",
        list.map(([type, value, points]) => `${type === 0
          ? t("cards.napoletana", { suit: suits[value].name })
          : t("cards.sameRank", { rank: value, count: points })} (${points})`).join(", "));
      line.append(entry);
    }
    body.append(line);
    // Redraw once it has faded, so it leaves the page even if nothing else happens.
    setTimeout(() => { if (line.isConnected) line.remove(); }, declarationMs - (now - firstSeen));
  }

  const surface = element("div", "", "card-surface");
  const tableCards = element("div", "", "card-fan");
  tableCards.setAttribute("aria-label", t(isFishing ? "cards.tableCards" : "cards.currentTrick"));
  if (lead !== null) {
    tableCards.classList.add("card-trick-grid");
    tableCards.style.setProperty("--trick-seats", players.length);
  }
  const note = element("p", "", "card-capture-note");
  note.setAttribute("aria-live", "polite");
  let selected = null;
  let choices = [];
  let chosen = new Set();
  const handControls = new Map();
  function playedCard(card, index) {
    if (lead === null) return cardFace(card);
    const ownerSeat = (lead + index) % players.length;
    const face = card === undefined ? element("span", "", "card-trick-empty") : cardFace(card);
    return labeledCard(face, players[ownerSeat], element, index === 0, teamsMode ? ownerSeat % 2 : undefined);
  }
  function showTable() {
    tableCards.replaceChildren();
    if (lead !== null) {
      players.forEach((_, index) => tableCards.append(playedCard(table[index], index)));
      return;
    }
    // An empty table (after a scopa) keeps one card's height: the table never shrinks.
    if (!table.length) {
      const spacer = cardFace(0);
      spacer.classList.add("card-capture-spacer");
      spacer.setAttribute("aria-hidden", "true");
      tableCards.append(spacer);
    }
    for (const [index, card] of table.entries()) {
      if (selected === null || !choices.length) {
        tableCards.append(playedCard(card, index));
        continue;
      }
      // A tap adds the card (only those that fit with the cards chosen can be
      // tapped) or takes it out again; once the cards chosen are exactly one
      // capture, it is played.
      const control = cardButton(card, () => {
        if (chosen.has(card)) chosen.delete(card);
        else chosen.add(card);
        const complete = choices.find(option => option.length === chosen.size && option.every(other => chosen.has(other)));
        if (complete) {
          play([selected, complete]);
          return;
        }
        showTable();
        tableCards.querySelector(`[data-card="${card}"]`)?.focus();
      }, element);
      control.dataset.card = card;
      control.disabled = !chosen.has(card) && !choices.some(option => option.includes(card) && [...chosen].every(other => option.includes(other)));
      control.setAttribute("aria-pressed", String(chosen.has(card)));
      tableCards.append(control);
    }
    if (!table.length) tableCards.append(element("span", t("cards.empty"), "muted"));
    note.textContent = choices.length > 1 ? t("cards.chooseCapture") : "";
    note.hidden = !note.textContent;
    for (const [card, control] of handControls) control.setAttribute("aria-pressed", String(card === selected));
  }
  const surfaceHeader = element("div", "", "card-surface-heading");
  surfaceHeader.append(element("h2", t(isFishing ? "cards.table" : "cards.trick")));
  if (lead !== null) {
    const mine = lead === seat;
    const leadText = playedCount || taking
      ? (mine ? t("cards.ledByYou") : t("cards.ledBy", { name: players[lead] }))
      : (mine ? t("cards.youLead") : t("cards.theyLead", { name: players[lead] }));
    surfaceHeader.append(element("span", leadText, "card-trick-lead muted"));
  }
  surface.append(surfaceHeader, tableCards, note);
  if (!taking && (table.length || lead !== null || isFishing)) showTable();
  else if (taking && isFishing && table.length) showTable();
  else if (!taking) tableCards.append(element("span", t("cards.empty"), "muted"));
  // Scopa and scopone: a row under the table for the card just played, kept even
  // when empty (a hidden card holds its height) so the table never jumps.
  const playedRow = isFishing ? element("div", "", "card-fan card-capture-played") : null;
  if (playedRow) {
    const spacer = labeledCard(cardFace(0), "\u00a0", element);
    spacer.classList.add("card-capture-spacer");
    spacer.setAttribute("aria-hidden", "true");
    playedRow.append(spacer);
    tableCards.after(playedRow);
  }
  // A deal over: its points item by item, in a table where the cards lay (empty by
  // now), one column per side, each point beside the count it comes from.
  if (breakdown && !taking) {
    const tally = extra?.tally;
    // Tressette counts the cards in thirds: 29 thirds are 9⅔, worth 9 points.
    const thirds = value => `${Math.floor(value / 3) || ""}${["", "⅓", "⅔"][value % 3]}` || "0";
    const rows = isFishing
      ? ["cards", "coins", "settebello", "primiera", "sweeps", "reBello"].slice(0, breakdown[0].length).map((item, index) => {
        // The count behind the point, where there is one: cards, coins, primiera.
        const counted = { cards: 0, coins: 1, primiera: 2 }[item];
        return { item, cells: breakdown.map((line, side) => {
          const count = tally?.[side]?.[counted];
          return [counted !== undefined && count !== undefined ? String(count || "–") : "", line[index]];
        }) };
      })
      : kind === "briscola"
        ? [...(tally ? [{ item: "cardsTaken", cells: tally.map(([count]) => ["", count]) }] : []),
          { item: "points", cells: breakdown.map(([points]) => ["", points]) }]
        : [{ item: "cards", cells: breakdown.map(([points], side) => tally
          ? [thirds(tally[side][1]), points - tally[side][2]] : ["", points]) },
          ...(tally ? [{ item: "lastTrick", cells: tally.map(([, , last]) => ["", last]) }] : []),
          ...(breakdown[0].length === 2 ? [{ item: "accusi", cells: breakdown.map(([, declared]) => ["", declared]) }] : [])];
    const grid = element("table", "", "card-deal-table");
    grid.append(element("caption", t("cards.dealScore")));
    const head = element("tr");
    head.append(element("th", ""), ...breakdown.map((_, side) => {
      const cell = element("th", label(side), teamsMode ? `card-team-${"ab"[side]}` : "");
      cell.scope = "col";
      return cell;
    }));
    const line = (name, cells, classes = "") => {
      const row = element("tr", "", classes);
      const heading = element("th", name);
      heading.scope = "row";
      // An empty count keeps the points in one column down the table.
      row.append(heading, ...cells.map(([count, points]) => {
        const cell = element("td");
        cell.append(element("span", count, "card-deal-count"), element("strong", String(points)));
        return cell;
      }));
      return row;
    };
    grid.append(head, ...rows.map(({ item, cells }) => line(t(`cards.item.${item}`), cells)));
    // Briscola's points are already the total.
    if (kind !== "briscola") grid.append(line(t("cards.item.total"), breakdown.map(points =>
      ["", points.reduce((sum, value) => sum + value, 0)]), "card-deal-total"));
    tableCards.replaceWith(grid);
    playedRow?.remove();
  }
  if (taking && isFishing) {
    // A capture: the table as it was, the cards taken marked where they lie, and
    // the card played under it with its player's name; then they fly to the taker.
    const before = (Array.isArray(previous) ? previous[5] : previous?.table) ?? [];
    const taken = new Set(last.slice(2));
    tableCards.replaceChildren(...before.map(card => {
      const face = cardFace(card);
      if (taken.has(card)) face.classList.add("card-taken");
      return face;
    }));
    playedRow.setAttribute("aria-label", t("cards.captured"));
    const playedCardItem = labeledCard(cardFace(last[1]), players[taker], element, false, teamsMode ? taker % 2 : undefined);
    // A scopa: a note like the declarations' one, beside the card that cleared the table.
    const sweepNote = element("div", "", "card-accusi card-sweep");
    if (sweep) {
      const who = element("span", "", `card-accuso${teamsMode ? ` card-team-${"ab"[taker % 2]}` : ""}`);
      who.append(element("strong", taker === seat ? t("chat.you") : players[taker]));
      sweepNote.append(element("span", t("cards.sweep"), "card-accusi-label"), who);
    }
    playedRow.replaceChildren(...(sweep ? [sweepNote] : []), playedCardItem);
    collectTrick([...tableCards.querySelectorAll(".card-taken"), playedCardItem], seatItems[taker], transition.started, capturePause);
  } else if (taking) {
    tableCards.classList.add("card-trick-taking");
    // The last trick is stored in seat order; the table shows it in play order.
    const trick = last.slice(1);
    tableCards.append(...trick.map((_, index) => playedCard(trick[(lead + index) % trick.length], index)));
    collectTrick(tableCards, seatItems[taker], transition.started, trickPause);
  }

  body.append(surface);
  // The own hand sits right under the table, where the cards go.
  if (shownHand.length || (dealing && seat >= 0)) {
    const own = element("section", "", "card-hand");
    const handCards = element("div", "", "card-fan card-hand-grid");
    // Columns for one row on wide screens, and for two even rows on phones.
    handCards.style.setProperty("--hand-count", shownHand.length);
    handCards.style.setProperty("--hand-half", shownHand.length > 5 ? Math.ceil(shownHand.length / 2) : shownHand.length);
    const legal = playableCards(kind, shownHand, table);
    for (const card of orderedHand(kind, shownHand, trump)) {
      const control = cardButton(card, () => {
        if (!isFishing) {
          play(card);
          return;
        }
        // A card with nothing or only one thing to take is played at once; with a
        // choice, it stays selected while the player taps the table cards to take.
        const options = captureOptions(table, card);
        if (options.length <= 1) {
          play([card, options[0] ?? []]);
          return;
        }
        selected = selected === card ? null : card;
        choices = selected === null ? [] : options;
        chosen = new Set();
        showTable();
      }, element);
      control.disabled = !active || !legal.includes(card);
      control.dataset.card = card;
      if (isFishing) handControls.set(card, control);
      handCards.append(control);
    }
    own.append(element("h2", t("cards.hand")), handCards);
    body.append(own);
  }
  // While a trick is being collected, the cards drawn after the previous trick stay:
  // the new ones show only once it is gone (the row keeps its height meanwhile).
  const shownDraws = taking
    ? (Array.isArray(previous) ? [previous[10], previous[8]] : [previous?.shown, previous?.last])
    : [revealed, last];
  const [drawn, drawnAfter] = shownDraws;
  if (kind === "tressette" && drawnAfter && drawn?.length) {
    const owner = index => (drawnAfter[0] + index) % players.length;
    const reveals = element("div", "", "card-fan");
    reveals.append(...drawn.map((card, index) =>
      labeledCard(cardFace(card), owner(index) === seat ? t("chat.you") : players[owner(index)], element, false,
        teamsMode ? owner(index) % 2 : undefined)));
    const draws = element("div", "", "card-draws");
    draws.append(element("p", t("cards.revealed"), "muted"), reveals);
    // In the row of the stock they came from, above the trick, where they are seen.
    deckInfo.append(draws);
  }
  // Once the stock is empty and its last drawn cards are gone, the row has nothing
  // left to show (briscola keeps it for the trump), so it goes all at once.
  if (!stock && trump === null && !deckInfo.querySelector(".card-draws")) deckInfo.remove();
  if (last && !taking) {
    const summary = element("details", "", "card-last");
    // Every play redraws the table: the panel stays open if the player opened it.
    summary.open = lastTrickOpen;
    summary.addEventListener("toggle", () => { lastTrickOpen = summary.open; });
    const lastKey = isFishing ? (last.length > 2 ? "cards.theyCaptured" : "cards.theyPlayed") : "cards.lastTrick";
    const text = t(lastKey, { name: players[last[0]] });
    if ((!isFishing || last.length > 2) && ownSide >= 0) summary.classList.add(last[0] % 2 === ownSide ? "card-last-ours" : "card-last-theirs");
    // Each card with who played it: in a trick, seat by seat, the winning card
    // marked; in a capture, the card played and then those taken.
    const recent = element("div", "", "card-fan card-last-cards");
    const played = last.slice(1).map((card, index) => {
      if (isFishing) return index === 0 ? labeledCard(cardFace(card), players[last[0]], element, false, teamsMode ? last[0] % 2 : undefined) : cardFace(card);
      const item = labeledCard(cardFace(card), players[index], element, false, teamsMode ? index % 2 : undefined);
      if (index === last[0]) item.classList.add("card-last-winner");
      return item;
    });
    // A capture: the card played, an arrow, then the cards it took.
    if (isFishing && played.length > 1) {
      const arrow = element("span", "→", "card-last-arrow");
      arrow.setAttribute("aria-label", t("cards.took"));
      played.splice(1, 0, arrow);
    }
    recent.append(...played);
    summary.append(element("summary", text), recent);
    body.append(summary);
  }
  if (partner?.length) {
    const openHand = element("section", "", "card-hand card-partner-hand");
    const partnerCards = element("div", "", "card-fan");
    partnerCards.append(...orderedHand(kind, partner, trump).map(cardFace));
    openHand.append(element("h2", t("cards.partnerHand", { name: players[(seat + 2) % 4] })), partnerCards);
    body.append(openHand);
  }
  // New cards since the last screen (a draw, a fresh hand): they fly from the deck.
  const seenKey = `${kind}|${players.join()}|${seat}`;
  const before = lastSeen?.key === seenKey ? lastSeen : null;
  lastSeen = { key: seenKey, hand: [...shownHand], sizes: [...shownSizes] };
  if (before) {
    const fresh = shownHand.filter(card => !before.hand.includes(card));
    const grown = shownSizes.flatMap((size, index) => index !== seat && size > (before.sizes[index] ?? size) ? [index] : []);
    if (fresh.length || grown.length) drawFlight = { key: seenKey, fresh, grown, started: performance.now() };
  }
  if (drawFlight?.key === seenKey && performance.now() - drawFlight.started < drawMs + 12 * drawStagger) {
    const origin = body.contains(pile) ? pile : surface;
    const handNodes = drawFlight.fresh.map(card => body.querySelector(`.card-hand-grid [data-card="${card}"]`)).filter(Boolean);
    flyFromDeck(origin, handNodes, drawFlight.grown.map(index => seatItems[index]).filter(Boolean), drawFlight.started);
  }
  if (breakdown && (kind !== "briscola" || bestOf > 1) && !taking) {
    if (!over) {
      if (seat === hostSeat) body.append(button(t("cards.nextDeal"), "again", () => play("deal"), { disabled: !canPlay, primary: true }));
      else body.append(element("p", t("cards.waitingForDeal"), "muted"));
    }
  }
  return [body];
}

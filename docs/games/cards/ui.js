// Card table interface: hands, tricks, captures, scores and trick pauses. The pieces
// live beside it: faces.js (one card), motion.js (cards in flight), declarations.js
// (accusi), deal-table.js (a deal's points).
import { createCardBack, createSuitIcon, suits } from "../../js/cards/piacentine.js";
import { button } from "../../js/ui/controls.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { bestOfMatch, finished, fishing, matchTarget, orderedHand, playableCards, suit, targets } from "./rules.js";
import { captureChoices } from "./captures.js";
import { stealPiles } from "./piles.js";
import { steal } from "./rubamazzo.js";
import { capturePause, cardsInHands, handSizes, newCapture, trickLength, trickPause } from "./timing.js";
import { asView, canSeePartner, readView } from "./views.js";
import { cardButton, cardFace, cardLabel, labeledCard, trickLeaderFlag } from "./faces.js";
import { collectTrick, flyDrawnCards } from "./motion.js";
import { accusiList } from "./declarations.js";
import { callMeaning, callName, callsFor } from "./parlate.js";
import { dealTable } from "./deal-table.js";
import { seatRound, turnWay } from "../../js/ui/seats.js";
import { t } from "../../js/i18n.js";
import { desktopViewport } from "../../js/ui/layout.js";
import { perPlayerKinds } from "./scoring.js";
import { lowest } from "./traversone.js";
import { playerScores } from "./players.js";

// Whether the player keeps the last trick open, across redraws.
let lastTrickOpen = false;
// On phones, whether the menu of the calls is open, and for which trick (its key).
let callMenuOpen = "";
// Tressette in pairs: the call the player chose for the trick it leads, across redraws,
// until it plays ({ key, suit, call }; key tells the deal and the trick).
let pendingCall = null;
// The drawn cards last flipped face up (tressette for two): a redraw does not flip them again.
let flippedDraws = "";
// The own hand as last shown, and the card just drawn into it: it keeps its dot until the
// next play. A whole hand dealt anew (a deal, scopa's three cards) has none.
let lastHand = { key: "", hand: [], drawn: null };
function justDrawn(key, hand) {
  if (lastHand.key !== key) lastHand = { key, hand, drawn: null };
  else {
    const added = hand.filter(card => !lastHand.hand.includes(card));
    if (added.length || hand.length !== lastHand.hand.length) lastHand = { key, hand, drawn: added.length === 1 && hand.length > 1 ? added[0] : null };
  }
  return lastHand.drawn;
}
// Tressette in pairs: the call of the trick on the table, in the row under it, with
// who said it and what it means; it goes with its trick.
function currentCall([speaker, call], card, { seat, players }, element) {
  const box = element("div", "", "card-calls");
  const line = element("div", "", `card-calls-line card-team-${"ab"[speaker % 2]}`);
  const chip = element("span", "", "card-calls-chip card-calls-now");
  chip.append(createSuitIcon(suits[suit(card)].id), callName(call));
  chip.setAttribute("aria-label", `${callName(call)}, ${suits[suit(card)].name}`);
  line.append(element("span", speaker === seat ? t("chat.you") : players[speaker], "card-calls-name"), chip);
  const meaning = element("p", "", "card-calls-meaning muted");
  meaning.append(meaningText(call, element));
  box.append(line, meaning);
  return box;
}

// What a call means: in full, and short for a phone (the CSS shows one of them).
function meaningText(call, element, prefix = "") {
  const [key, params] = callMeaning(call);
  const node = element("span", "", "card-call-text");
  node.append(element("span", prefix + t(key, params), "card-call-long"),
    element("span", prefix + t(key.replace("callMeaning.", "callMeaningShort."), params), "card-call-short"));
  return node;
}

// A call as the table shows it: who said it, what, and what it means.
function spokenCall([speaker, call], text, element) {
  const line = element("span", "", "card-call");
  line.title = t(...callMeaning(call));
  const meaning = element("span", "", "card-call-meaning muted");
  meaning.append(meaningText(call, element));
  line.append(element("span", text, "muted"), " ", element("strong", `«${callName(call)}»`), " ", meaning);
  return line;
}

export function renderTable(kind, view, { seat, starter = 0, canPlay, players, hostSeat = 0, transition }, play, element) {
  const { turn, totals, breakdown, sizes, hand, table: currentTable, trump, stock, last, number, revealed, extra } = readView(view);
  const accusi = extra?.declared;
  const target = extra?.target ?? targets[kind];
  const bestOf = bestOfMatch(kind) ? extra?.bestOf ?? 1 : 1;
  const partner = canSeePartner(kind, players.length, seat, stock) ? revealed : [];
  // Four seats sit round the table (fourSeats); they play in two teams, unless the
  // game scores each player on their own (traversone: perPlayer, the fewest points win).
  const perPlayer = perPlayerKinds.has(kind);
  const fourSeats = players.length === 4;
  const teamsMode = fourSeats && !perPlayer;
  const label = side => teamsMode ? t("table.team", { team: side }) : players[side];
  const over = finished(kind, totals, breakdown, matchTarget(kind, extra));
  const winner = !over ? null : perPlayer ? lowest(totals) : totals[0] !== totals[1] ? Number(totals[1] > totals[0]) : null;
  const isFishing = fishing(kind);
  const previous = transition?.board;
  // The table before the last move, as this seat saw it (the host's is a whole board).
  const earlier = previous ? asView(kind, previous, Math.max(seat, 0)) : null;
  const finalDiscard = Boolean(transition && isFishing && breakdown && !newCapture(previous, view));
  const table = finalDiscard ? [...earlier.table, last[1]] : currentTable;
  // In scopa a pause may only hold back a new hand: then nothing is being taken.
  const taking = Boolean(transition && last && (!isFishing || newCapture(previous, view)));
  const taker = taking ? last[0] : null;
  const waiting = !taking && turn !== null && turn !== seat;
  const active = canPlay && turn === seat;
  // Scopa: while a pause lasts, the hands as they were (less the card just played),
  // so a fresh hand of three shows only once the last play is over.
  const dealing = Boolean(transition && isFishing && cardsInHands(view) > cardsInHands(previous));
  const mover = dealing ? earlier.turn : null;
  // Briscola and tressette: while a trick is collected, the cards drawn after it wait;
  // they fly from the deck once it is gone.
  const previousHand = earlier && seat >= 0 ? earlier.hand : null;
  const drawing = Boolean(taking && !isFishing && previous && cardsInHands(view) > cardsInHands(previous) - 1);
  const shownSizes = dealing ? handSizes(previous).map((size, index) => index === mover ? size - 1 : size)
    : drawing ? sizes.map(size => size - 1) : sizes;
  const shownHand = dealing && seat >= 0
    ? previousHand.filter(card => !table.includes(card) && !(last ?? []).includes(card))
    : drawing && previousHand ? hand.filter(card => previousHand.includes(card)) : hand;
  // The stock as it was until the drawn cards leave it: they leave once the trick is gone,
  // and in scopa a new hand's cards once the last play is over.
  const shownStock = drawing || dealing ? earlier.stock : stock;
  const leadTurn = taking ? earlier?.turn : turn;
  const playedCount = taking && previous ? trickLength(previous) : table.length;
  const lead = !isFishing && Number.isInteger(leadTurn)
    ? (leadTurn - playedCount + players.length) % players.length : null;
  // A scopa: a capture that clears the table before the deal's last card (in asso
  // pigliatutto not an ace's, which takes all: the count of scope says it).
  const sweepTotal = value => (value?.extra?.sweeps ?? [0, 0]).reduce((sum, count) => sum + count, 0);
  const takesAll = kind === "asso-pigliatutto" && taking && earlier && sweepTotal(readView(view)) === sweepTotal(earlier)
    && last[1] % 10 === 0 && !table.length;
  const sweep = taking && isFishing && !table.length && !breakdown && !takesAll && kind !== "rubamazzo" && kind !== "scopa-dassi";
  // Rubamazzo: the last move stole the other side's pile.
  const stealing = taking && kind === "rubamazzo" && extra?.stolen > 0;
  const takeKey = sweep ? `cards.${taker === seat ? "you" : "they"}Sweep`
    : stealing ? `cards.${taker === seat ? "you" : "they"}Steal`
    : takesAll ? `cards.${taker === seat ? "you" : "they"}TakeAll`
    : `cards.${taker === seat ? "you" : "they"}Take${isFishing ? "Cards" : "Trick"}`;
  const statusText = finalDiscard ? t("cards.theyPlayed", { name: players[last[0]] }) : taking ? t(takeKey, { name: players[taker] })
    : over ? (winner === null ? t("play.tie") : perPlayer
      ? (winner === seat ? t("cards.youWinLowest") : t("cards.winsLowest", { name: label(winner) }))
      : winText(seat < 0 ? seat : seat % 2, winner, t("cards.wins", { name: label(winner) })))
    : turn === null ? t("cards.dealComplete") : waiting ? t("cards.theirTurn", { name: players[turn] }) : t("cards.yourTurn");
  const status = element("p", statusText,
    `game-status${taking ? " card-trick-result" : waiting ? " waiting-turn" : active ? " your-turn" : ""}`);
  status.setAttribute("role", "status");
  // The lit seat says whose turn it is, and who takes; the deal's points have their
  // own table: the line is only for screen readers, and shows at the end of the game.
  if (!over || taking) status.classList.add("game-status-quiet");
  const ownSide = seat < 0 ? seat : perPlayer ? seat : seat % 2;
  // Each for themselves, a trick taken is no win: only the match's end is colored.
  colorResult(status, ownSide, taking ? (perPlayer ? null : taker % 2) : winner);
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const body = element("div", "", "card-table-content");
  const matchHeader = element("div", "", "seat-strip card-match-header");
  // The seats in playing order from your own. In pairs they sit round the table
  // (card-cross in felt.css): you at the bottom, the next at your right, your partner
  // across, the last at your left; face to face, the other across. Each: the name,
  // the flag in a slot of its own (so nothing moves), the hand size.
  const own = seat >= 0 ? seat : 0;
  const order = players.map((_, step) => (own + step) % players.length);
  const { round, items } = seatRound(order.map(index => {
    const player = players[index];
    const team = index % 2;
    // The flag: who leads the trick, or in scopa, who began the deal (the opener
    // moves one seat each deal, from the game's starter).
    const flagged = isFishing ? index === (starter + number - 1) % players.length : index === lead;
    return {
      // Your own seat just says "You": the names of the others need the room.
      name: index === seat ? t("chat.you") : player,
      title: index === seat ? t("table.you", { name: player }) : player,
      ...(teamsMode ? { mark: "AB"[team], markLabel: t("table.team", { team }) } : {}),
      flag: flagged ? trickLeaderFlag(element, isFishing ? "cards.dealOpener" : "cards.trickLeader") : null,
      count: shownSizes[index], countLabel: t("cards.count", { count: shownSizes[index] }),
      active: !taking && index === turn && index !== taker,
      // Each side in its color, as in the match line: the two players of a game for two too.
      // Each for themselves: no side, no color.
      className: perPlayer ? "seat-solo" : `${teamsMode ? "seat-team " : ""}card-team-${"ab"[team]}`,
    };
  }), fourSeats ? "↺" : "⇄");
  // By seat, for the cards that fly to a taker or from the deck.
  const seatItems = [];
  order.forEach((index, position) => {
    const item = items[position];
    seatItems[index] = item;
    item.querySelector(".seat-count").classList.add("seat-count-cards");
    if (index === taker) {
      item.classList.add("seat-taker");
      if (!perPlayer) colorResult(item, ownSide, taker % 2);
    }
  });
  if (fourSeats) {
    round.classList.add("card-seats-cross");
    round.append(...turnWay(false, t("table.anticlockwise")));
  }
  const showingResults = breakdown && !taking && !finalDiscard;
  if (showingResults) body.classList.add("card-deal-results");
  matchHeader.append(status);
  // The match so far, always in sight above the players: points of the deals already
  // played, never those of the deal in progress (0 – 0 at the start). Every game has
  // it, a briscola of a single deal too ("smazzata singola"), so all look alike.
  {
    const line = element("p", "", "card-match-score");
    line.append(element("span", t("cards.match"), "card-match-score-label"));
    // "Squadra A – Squadra B  13 – 2": the names, then the score; the two sides in
    // their colors, the two players of a game for two too.
    const name = index => element("span", ownSide === index && !teamsMode ? t("chat.you") : label(index),
      `card-match-side card-match-name card-team-${"ab"[index]}`);
    const captured = extra?.captured ?? extra?.tally?.map(side => side[0]);
    // Each for themselves: every player's points, from your own seat round the table.
    const score = perPlayer ? playerScores({ totals, captured, seat, players, order }, element)
      : element("strong", "", "card-match-points");
    if (!perPlayer) totals.forEach((value, side) => {
      if (side) score.append(" – ");
      score.append(element("span", String(value), "card-match-total"));
      if (captured) score.append(element("span", ` (${captured[side]})`, "card-match-captured"));
    });
    // The deal under way (the round), in sight with the score.
    if (!perPlayer) line.append(name(0), element("span", "–", "card-match-dash"), name(1));
    const goal = element("span", "", "card-match-goal");
    goal.append(element("span", t("cards.deal", { number }), "card-match-deal"),
      element("span", bestOfMatch(kind) ? t("option.bestOf.value", { count: bestOf }) : target === 0 ? t("option.target.0") : t("cards.matchTarget", { points: target }), "card-match-target"));
    line.append(score, goal);
    matchHeader.prepend(line);
  }
  body.append(matchHeader);
  // The deck as it lies on a real table: in briscola the trump card face up and
  // sideways under the stock, until it is drawn as the last card.
  // Games that deal every card have no stock, and so no place for one.
  const stockless = kind === "scopone" || kind === "traversone" || (kind === "tressette" && players.length === 4);
  const deckInfo = element("div", "", `card-deck-info card-deck-${kind}${stockless ? " card-deck-none" : ""}`);
  const pile = element("div", "", "card-pile");
  pile.setAttribute("aria-hidden", "true");
  // Once drawn, the trump card is in a hand and no longer on the deck: the empty spot
  // stays, so the last cards drawn still fly from where the deck was.
  if (trump !== null && shownStock) {
    const face = cardFace(trump);
    face.classList.add("card-pile-trump");
    pile.append(face);
  }
  // The cards left in the stock, written on its back.
  if (shownStock) pile.append(createCardBack(), element("span", String(shownStock), "card-pile-count"));
  // The stock gone: its place stays, dashed, so the row (and the page) never jumps.
  else if (trump === null) pile.append(element("span", "", "card-pile-empty"));
  deckInfo.append(pile);
  const deckText = element("div", "", "card-deck-text");
  if (trump !== null) {
    const trumpLine = element("p", "", "card-trump-line");
    trumpLine.append(element("span", t("cards.trump")), element("strong", suits[suit(trump)].name, `card-suit-${suits[suit(trump)].id}`));
    trumpLine.setAttribute("aria-label", `${t("cards.trump")}: ${cardLabel(trump)}`);
    deckText.append(trumpLine);
  }
  // The stock's count is on the deck (the deal is in the match line above): said here
  // for screen readers.
  deckText.append(element("p", t("cards.stockLeft", { stock: shownStock }), "sr-only"));
  deckInfo.append(deckText);
  body.append(deckInfo);
  // Rubamazzo: the two piles by the stock, as they were until a capture is over.
  let piles = null;
  const pileFacts = taking ? earlier?.extra : extra;
  const robbed = stealing ? 1 - taker % 2 : null;
  function renderPiles() {
    if (kind !== "rubamazzo" || showingResults) return;
    const canSteal = selected !== null && choices.includes(steal);
    const next = stealPiles({ tops: pileFacts?.tops, counts: pileFacts?.captured, first: Math.max(seat, 0) % 2,
      label: side => side === ownSide && !teamsMode ? t("chat.you") : label(side), robbed,
      onSteal: canSteal ? () => play([selected, steal]) : null }, element);
    if (piles) piles.replaceWith(next);
    else deckInfo.append(next);
    piles = next;
  }
  // Declarations, shown for a few seconds from when this page first sees them; the
  // deal's summary keeps their points.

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
  // A trick keeps a place for each seat: the own seat first, then the others in the
  // order they play after it, whoever leads; the leader's place has the flag.
  const places = order;
  function playedCard(card, ownerSeat) {
    if (lead === null) return cardFace(card);
    const face = card === undefined ? element("span", "", "card-trick-empty") : cardFace(card);
    const item = labeledCard(face, players[ownerSeat], element, ownerSeat === lead, teamsMode ? ownerSeat % 2 : undefined);
    return item;
  }
  // Two rows of five places; of seven from ten cards on, so that the card played has a
  // place too (thirteen cards at most can lie there: four equal ones dealt, then one of
  // each other value).
  function tablePlaces(count) {
    const wide = count >= 10;
    tableCards.classList.add("card-table-slots");
    tableCards.classList.toggle("card-table-slots-wide", wide);
    return wide ? 14 : 10;
  }
  function showTable() {
    tableCards.replaceChildren();
    if (lead !== null) {
      // The table is in play order: the card of seat s is the (s - lead)-th played.
      for (const owner of places) tableCards.append(playedCard(table[(owner - lead + players.length) % players.length], owner));
      return;
    }
    // The fishing games: the table's places, the empty ones dashed.
    const slots = isFishing;
    const placeCount = slots ? tablePlaces(table.length) : 0;
    // An empty table (after a scopa) keeps one card's height: the table never shrinks.
    if (!table.length && !slots) {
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
    if (slots) {
      for (let index = table.length; index < placeCount; index += 1) {
        const slot = element("span", "", "card-table-slot");
        slot.setAttribute("aria-hidden", "true");
        tableCards.append(slot);
      }
      if (!table.length) tableCards.setAttribute("aria-label", t("cards.empty"));
    } else if (!table.length) tableCards.append(element("span", t("cards.empty"), "muted"));
    note.textContent = choices.length > 1 ? t(choices.includes(steal) ? "cards.chooseSteal" : "cards.chooseCapture") : "";
    renderPiles();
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

  surface.append(surfaceHeader);
  if (fourSeats && !showingResults) {
    surface.classList.add("card-team-table");
    const cross = element("div", "", "card-cross");
    if (isFishing) {
      cross.classList.add("card-cross-fishing");
      const center = element("div", "", "card-fishing-center");
      center.append(tableCards);
      cross.append(round, center);
    } else cross.append(round, tableCards);
    surface.append(cross);
  } else {
    if (!fourSeats && !showingResults) {
      surface.classList.add("card-duel");
      surface.append(round);
    }
    surface.append(tableCards);
  }
  surface.append(note);
  // Tressette: under the trick, one row of notes, there from the deal's first card
  // (saying when it is empty), so the table never jumps: the trick's call on the
  // left, the declarations (accusi) on the right; on phones the declarations wrap below.
  const withCalls = extra?.parlate === true;
  const withAccusi = accusi !== undefined;
  // The call of the trick on the table; once that trick is taken, it stays until the
  // next one is led (the leader's card is in the last trick, by seat).
  const shownCall = table.length && !taking ? (extra?.call ? [extra.call, table[0]] : null)
    : extra?.lastCall && last ? [extra.lastCall, last[1 + extra.lastCall[0]]] : null;
  const callsBox = !withCalls || breakdown ? null : shownCall
    ? currentCall(shownCall[0], shownCall[1], { seat, players }, element)
    : element("span", t("cards.noCalls"), "card-calls muted");
  const remaining = sizes.reduce((sum, size) => sum + size, stock + table.length);
  const trick = (40 - remaining) / players.length - Number(taking);
  const accusiBox = !withAccusi || breakdown ? null
    : accusiList({ accusi, number, seat, players, teamsMode, trick }, element);
  // The trick's call on the table; the declarations under it, off the table.
  let callNotes = null;
  if (callsBox) {
    const notes = element("div", "", "card-notes");
    notes.append(callsBox);
    callNotes = notes;
  }
  renderPiles();
  if (!taking && (table.length || lead !== null || isFishing)) showTable();
  else if (taking && isFishing && table.length) showTable();
  else if (!taking) tableCards.append(element("span", t("cards.empty"), "muted"));
  // A deal over: its points, in a table where the cards lay (empty by now).
  if (showingResults) {
    tableCards.replaceWith(dealTable(kind, { breakdown, tally: extra?.tally, won: extra?.won, sweepCards: extra?.sweepCards, declared: extra?.declared, last, players, seat,
      label: side => side === ownSide && !teamsMode ? t("chat.you") : label(side), teamsMode }, element));
  }
  if (taking && isFishing) {
    // A capture: the table as it was, the cards taken marked where they lie, and
    // the card played at bottom right; then they fly to the taker.
    const before = earlier?.table ?? [];
    const taken = new Set(last.slice(2));
    tableCards.replaceChildren(...before.map(card => {
      const face = cardFace(card);
      if (!taken.has(card)) return face;
      // A card taken lies on its empty place: as it flies off, the place shows.
      face.classList.add("card-taken");
      const place = element("span", "", "card-table-slot card-table-slot-taken");
      place.append(face);
      return place;
    }));
    const placeCount = tablePlaces(before.length);
    for (let index = before.length; index < placeCount; index += 1) {
      const slot = element("span", "", "card-table-slot");
      slot.setAttribute("aria-hidden", "true");
      tableCards.append(slot);
    }
    const playedFace = cardFace(last[1]);
    playedFace.classList.add("card-taken");
    const playedCardItem = element("div", "", "card-capture-card");
    playedCardItem.append(playedFace);
    playedCardItem.style.gridColumn = String(placeCount / 2);
    playedCardItem.style.gridRow = "2";
    const free = tableCards.querySelector(".card-table-slot:last-child");
    if (free) free.replaceWith(playedCardItem);
    else tableCards.append(playedCardItem);
    // Rubamazzo: a pile stolen flies to the taker too, from its place by the stock.
    const stolenPile = piles?.querySelector(".card-steal-top.card-taken");
    collectTrick([...tableCards.querySelectorAll(":scope > .card-table-slot > .card-taken"), playedCardItem,
      ...(stolenPile ? [stolenPile] : [])], seatItems[taker], transition.started, capturePause);
  } else if (taking) {
    tableCards.classList.add("card-trick-taking");
    // The last trick is stored in seat order, each card in its seat's place.
    const trick = last.slice(1, 1 + players.length);
    tableCards.append(...places.map(owner => playedCard(trick[owner], owner)));
    collectTrick(tableCards, seatItems[taker], transition.started, trickPause);
  }

  body.append(surface);
  if (callNotes) body.append(callNotes);
  if (isFishing && !showingResults && kind !== "rubamazzo" && kind !== "scopa-dassi") {
    const sweeps = extra?.sweeps ?? [0, 0];
    const count = sweeps[0] + sweeps[1];
    const counter = element("details", "", "card-accusi-list card-accusi-row card-sweeps-counter");
    if (sweep) counter.classList.add("card-sweeps-new");
    const title = `${t("cards.item.sweeps")} (${count})`;
    const toggle = element("summary", "", "card-accusi-toggle");
    toggle.title = title;
    toggle.setAttribute("aria-label", title);
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(icon.namespaceURI, "path");
    path.setAttribute("d", "m19 3-8 9m-3-2 6 5-5 7-7-6 6-6Zm-3 6 4 4m-1-7 4 4");
    icon.append(path);
    const badge = element("span", String(count), "card-accusi-count");
    badge.setAttribute("aria-hidden", "true");
    toggle.append(icon, badge);
    const panel = element("div", "", "card-accusi-panel");
    panel.append(element("strong", t("cards.item.sweeps"), "card-sweeps-title"));
    sweeps.forEach((value, side) => {
      const row = element("div", "", `card-sweeps-side card-team-${"ab"[side]}${side === ownSide ? " card-sweeps-own" : ""}`);
      row.append(element("span", side === ownSide && !teamsMode ? t("chat.you") : label(side), "card-sweeps-name"),
        element("strong", String(value), "card-sweeps-value"));
      panel.append(row);
    });
    counter.append(toggle, panel);
    deckInfo.append(counter);
  }
  // The declarations in the stock's row, at its right: no row of their own.
  if (accusiBox) {
    accusiBox.classList.add("card-accusi-row");
    deckInfo.append(accusiBox);
  }
  // The own hand sits right under the table, where the cards go.
  // Tressette in pairs: the choice of a call, under the hand when the player leads.
  const callControls = element("div", "", "card-call-controls");
  // A player's hand panel stays while the hand is empty too (scopa's three cards played,
  // before the next three): it does not come and go between hands. With the partner's
  // cards shown, their own panel is made below.
  if (shownHand.length || (seat >= 0 && !showingResults && !partner?.length)) {
    const own = element("section", "", "card-hand");
    const handCards = element("div", "", "card-fan card-hand-grid");
    // Columns for one row on wide screens, and for two even rows on phones.
    handCards.style.setProperty("--hand-count", shownHand.length);
    handCards.style.setProperty("--hand-half", shownHand.length > 5 ? Math.ceil(shownHand.length / 2) : shownHand.length);
    // The cards keep the size of a whole hand as it empties (ten in tressette and
    // scopone, three in briscola and scopa): columns are sized for the full hand.
    const fullHand = Math.max(shownHand.length, kind === "tressette" || kind === "scopone" || kind === "traversone" ? 10 : 3);
    handCards.style.setProperty("--hand-full", fullHand);
    handCards.style.setProperty("--hand-full-half", fullHand > 5 ? Math.ceil(fullHand / 2) : fullHand);
    const legal = playableCards(kind, shownHand, table);
    const drawnCard = isFishing ? null : justDrawn(`${kind}|${players.join()}|${seat}|${number}`, shownHand);
    // Tressette in pairs: leading a trick, the player may first choose a call from those
    // true of its hand; then only the cards of that suit can be played.
    const speaking = active && kind === "tressette" && extra?.parlate === true && !table.length && !taking && seat >= 0;
    const callKey = `${number}|${shownHand.length}`;
    if (!speaking || pendingCall?.key !== callKey) pendingCall = null;
    const controls = [];
    const allowed = card => active && legal.includes(card) && (!pendingCall || suit(card) === pendingCall.suit);
    for (const card of orderedHand(kind, shownHand, trump)) {
      const control = cardButton(card, () => {
        if (!isFishing) {
          const chosenCall = pendingCall;
          pendingCall = null;
          play(chosenCall && suit(card) === chosenCall.suit ? [card, chosenCall.call] : card);
          return;
        }
        // A card with nothing or only one thing to take is played at once; with a
        // choice, it stays selected while the player taps the table cards to take.
        const options = captureChoices(kind, table, card, extra?.tops, seat % 2, extra?.sumCaptures);
        if (options.length <= 1) {
          play([card, options[0] ?? []]);
          return;
        }
        selected = selected === card ? null : card;
        choices = selected === null ? [] : options;
        chosen = new Set();
        showTable();
      }, element);
      control.disabled = !allowed(card);
      controls.push([card, control]);
      control.dataset.card = card;
      if (isFishing) handControls.set(card, control);
      if (card === drawnCard) {
        control.classList.add("card-just-drawn");
        control.setAttribute("aria-description", t("cards.justDrawn"));
      }
      handCards.append(control);
    }
    // An empty hand: an unseen card keeps the panel as tall as with cards in it.
    if (!shownHand.length) {
      handCards.classList.add("card-hand-keep");
      handCards.style.setProperty("--hand-count", 1);
      handCards.style.setProperty("--hand-half", 1);
      handCards.setAttribute("aria-hidden", "true");
      const ghost = element("div", "", "card-action");
      ghost.append(cardFace(0));
      handCards.append(ghost);
    }
    own.append(element("h2", t("cards.hand")), handCards);
    if (speaking) {
      // A row of chips: mute, then each call true of the hand, its suit by its color;
      // under them what the chosen call means.
      const picker = element("div", "", "card-call-picker");
      picker.setAttribute("role", "group");
      picker.setAttribute("aria-label", t("cards.speak"));
      const meaning = element("p", "", "card-call-chosen muted");
      const menu = desktopViewport.matches ? null : element("details", "", "card-call-menu");
      const chips = [];
      const current = element("strong", "", "card-call-current");
      const choose = chosen => {
        pendingCall = chosen;
        for (const [value, chip] of chips) chip.setAttribute("aria-pressed", String(value === chosen?.call && chip.dataset.suit === String(chosen?.suit)));
        chips[0][1].setAttribute("aria-pressed", String(!chosen));
        meaning.replaceChildren(...chosen ? [meaningText(chosen.call, element, `${suits[chosen.suit].name}: `)] : []);
        for (const [card, control] of controls) control.disabled = !allowed(card);
        current.replaceChildren(...chosen ? [createSuitIcon(suits[chosen.suit].id), callName(chosen.call)] : [t("cards.mute")]);
      };
      const chip = (label, value, cardSuit) => {
        const node = element("button", "", "card-call-chip");
        node.type = "button";
        if (cardSuit !== undefined) {
          node.dataset.suit = cardSuit;
          node.title = `${suits[cardSuit].name}: ${t(...callMeaning(value))}`;
          node.append(createSuitIcon(suits[cardSuit].id));
        }
        node.append(label);
        node.onclick = () => {
          choose(value === null || (pendingCall?.call === value && pendingCall.suit === cardSuit)
            ? null : { key: callKey, suit: cardSuit, call: value });
          if (menu) menu.open = false;
        };
        chips.push([value, node]);
        return node;
      };
      picker.append(element("span", t("cards.speak"), "card-call-label"), chip(t("cards.mute"), null));
      const groups = element("div", "", "card-call-groups");
      // The calls grouped by suit, each call with the suit's pip (the suit's name is
      // for screen readers and in the tooltip).
      for (let cardSuit = 0; cardSuit < 4; cardSuit++) {
        const calls = callsFor(shownHand, cardSuit);
        if (!calls.length) continue;
        const group = element("span", "", "card-call-group");
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", suits[cardSuit].name);
        for (const option of calls) group.append(chip(callName(option), option, cardSuit));
        groups.append(group);
      }
      picker.append(groups);
      // On a phone the calls open from a button in the middle of the felt, empty while the
      // player leads; the button tells the choice, and the calls' box what it means.
      if (menu) {
        const head = element("summary", "", "card-call-open");
        head.append(element("span", t("cards.speak")), current);
        menu.open = callMenuOpen === callKey;
        menu.addEventListener("toggle", () => { callMenuOpen = menu.open ? callKey : ""; });
        menu.append(head, picker);
        surface.append(menu);
        callNotes?.append(meaning);
      } else callControls.append(picker, meaning);
      choose(pendingCall);
    }
    body.append(own);
  }
  // While a trick is being collected, the cards drawn after the previous trick stay:
  // the new ones show only once it is gone (the row keeps its height meanwhile).
  const shownDraws = taking
    ? [earlier?.revealed, earlier?.last]
    : [revealed, last];
  const [drawn, shownLast] = shownDraws;
  const duelTable = surface.classList.contains("card-duel");
  if (kind === "tressette" && shownLast && drawn?.length && duelTable) {
    // Face to face, on the table: your drawn card at its left, the other's at its right.
    const owner = index => (shownLast[0] + index) % players.length;
    // New drawn cards come face down and turn over; seen once, they just lie face up.
    const drawKey = `${number}:${drawn.join(",")}`;
    const flip = drawKey !== flippedDraws;
    flippedDraws = drawKey;
    for (const [index, card] of drawn.entries()) {
      const mine = owner(index) === Math.max(seat, 0);
      let face = cardFace(card);
      if (flip) {
        const flipper = element("div", "", "card-flip");
        const back = createCardBack();
        back.classList.add("card-flip-back");
        face.classList.add("card-flip-front");
        flipper.append(face, back);
        flipper.style.animationDelay = `${450 + index * 250}ms`;
        face = flipper;
      }
      const item = labeledCard(face, mine ? t("chat.you") : players[owner(index)], element);
      item.classList.add("card-duel-draw", mine ? "card-duel-draw-own" : "card-duel-draw-other");
      item.title = t("cards.revealed");
      surface.append(item);
    }
  } else if (kind === "tressette" && shownLast && drawn?.length) {
    const owner = index => (shownLast[0] + index) % players.length;
    const reveals = element("div", "", "card-fan");
    reveals.append(...drawn.map((card, index) =>
      labeledCard(cardFace(card), owner(index) === seat ? t("chat.you") : players[owner(index)], element, false,
        teamsMode ? owner(index) % 2 : undefined)));
    const draws = element("div", "", "card-draws");
    draws.append(element("p", t("cards.revealed"), "muted"), reveals);
    // In the row of the stock they came from, above the trick, where they are seen.
    deckInfo.append(draws);
  }
  if (callControls.childElementCount) body.append(callControls);
  if (!showingResults && shownLast) {
    const summary = element("details", "", "card-last");
    // Every play redraws the table: the panel stays open if the player opened it.
    summary.open = lastTrickOpen;
    summary.addEventListener("toggle", () => { lastTrickOpen = summary.open; });
    const stole = kind === "rubamazzo" && (taking ? earlier?.extra : extra)?.stolen > 0;
    const lastKey = stole ? "cards.theyStole" : isFishing ? (shownLast.length > 2 ? "cards.theyCaptured" : "cards.theyPlayed") : "cards.lastTrick";
    const text = t(lastKey, { name: players[shownLast[0]] });
    if ((!isFishing || shownLast.length > 2) && ownSide >= 0) summary.classList.add((perPlayer ? shownLast[0] : shownLast[0] % 2) === ownSide ? "card-last-ours" : "card-last-theirs");
    // Each card with who played it: in a trick, in the order played, the leader's
    // flagged and the winning card marked; in a capture, the card played and then
    // those taken.
    const recent = element("div", "", "card-fan card-last-cards");
    const trickLead = isFishing ? null : shownLast[1 + players.length] ?? null;
    const order = isFishing ? shownLast.slice(1).map((_, index) => index)
      : players.map((_, offset) => trickLead === null ? offset : (trickLead + offset) % players.length);
    const played = order.map(index => {
      const card = shownLast[1 + index];
      if (isFishing) return index === 0 ? labeledCard(cardFace(card), players[shownLast[0]], element, false, teamsMode ? shownLast[0] % 2 : undefined) : cardFace(card);
      const item = labeledCard(cardFace(card), players[index], element, index === trickLead, teamsMode ? index % 2 : undefined);
      if (index === shownLast[0]) item.classList.add("card-last-winner");
      return item;
    });
    // A capture: the card played, an arrow, then the cards it took.
    if (isFishing && played.length > 1) {
      const arrow = element("span", "→", "card-last-arrow");
      arrow.setAttribute("aria-label", t("cards.took"));
      played.splice(1, 0, arrow);
    }
    recent.append(...played);
    const panel = element("div", "", "card-last-body");
    panel.dataset.title = text;
    panel.append(recent);
    // The summary is a round button, on phones at the bottom left of the screen (the
    // chat's is at the right), on wider screens at the table's lower left corner; the
    // panel opens above it. Two small cards for an icon.
    const head = element("summary", "");
    head.setAttribute("aria-label", text);
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    icon.classList.add("card-last-icon");
    icon.innerHTML = '<rect x="3.5" y="5" width="10" height="14" rx="1.6" transform="rotate(-12 8.5 12)" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="10" y="4" width="10" height="14" rx="1.6" transform="rotate(10 15 11)" fill="currentColor" fill-opacity=".25" stroke="currentColor" stroke-width="1.8"/>';
    head.append(icon, element("span", text, "card-last-text"));
    summary.append(head, panel);
    const lastCall = isFishing ? null : (taking ? earlier?.extra : extra)?.lastCall;
    if (lastCall) panel.append(spokenCall(lastCall, t("cards.lastCall", { name: lastCall[0] === seat ? t("chat.you") : players[lastCall[0]] }), element));
    // In the stock's column on wider screens, by the table's lower left corner.
    deckInfo.append(summary);
  } else if (!showingResults) {
    body.append(element("div", t("cards.item.lastTrick") + " —", "card-last muted"));
  }
  if (partner?.length) {
    const openHand = element("section", "", "card-hand card-partner-hand");
    const partnerCards = element("div", "", "card-fan");
    partnerCards.append(...orderedHand(kind, partner, trump).map(cardFace));
    const partnerName = element("h2", t("cards.partnerHand", { name: players[(seat + 2) % 4] }), `card-team-${"ab"[seat % 2]}`);
    openHand.append(partnerName, partnerCards);
    // Beside the own cards, smaller, under the partner's name: one hand panel, not two.
    // With the own hand already played out, its panel stays, empty, to hold them.
    let own = body.querySelector(".card-hand:not(.card-partner-hand)");
    if (!own) {
      own = element("section", "", "card-hand card-hand-out");
      // An unseen card keeps the panel as tall as with cards in it.
      const keep = element("div", "", "card-fan card-hand-grid card-hand-keep");
      keep.style.setProperty("--hand-count", 1);
      keep.setAttribute("aria-hidden", "true");
      const ghost = element("div", "", "card-action");
      ghost.append(cardFace(partner[0]));
      keep.append(ghost);
      own.append(keep);
      body.append(own);
    }
    own.append(openHand);
  }
  // New cards since the last screen (a draw, a fresh hand): they fly from the deck.
  // A deal nobody has played in yet (last is null) flies in whole on the table's first
  // screen too: the first hand of a match.
  flyDrawnCards({ key: `${kind}|${players.join()}|${seat}`, hand: shownHand, sizes: shownSizes, seat, seatItems,
    origin: body.contains(pile) ? pile : surface, body, stock, fresh: !last && !breakdown });
  if (breakdown && (kind !== "briscola" || bestOf > 1) && !taking && !finalDiscard) {
    if (!over) {
      if (seat === hostSeat) body.append(button(t("cards.nextDeal"), "again", () => play("deal"), { disabled: !canPlay, primary: true }));
      else body.append(element("p", t("cards.waitingForDeal"), "muted"));
    }
  }
  return [body];
}

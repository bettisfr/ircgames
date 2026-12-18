// Card table interface: hands, tricks, captures, scores and trick pauses. The pieces
// live beside it: faces.js (one card), motion.js (cards in flight), declarations.js
// (accusi), deal-table.js (a deal's points).
import { createCardBack, createSuitIcon, suits } from "../../js/cards/piacentine.js";
import { button } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";
import { captureOptions, finished, fishing, matchTarget, orderedHand, playableCards, suit, targets } from "./rules.js";
import { capturePause, cardsInHands, handSizes, newCapture, trickLength, trickPause } from "./timing.js";
import { asView, canSeePartner, readView } from "./views.js";
import { cardButton, cardFace, cardLabel, labeledCard, trickLeaderFlag } from "./faces.js";
import { collectTrick, flyDrawnCards } from "./motion.js";
import { accusiList } from "./declarations.js";
import { callMeaning, callName, callsFor } from "./parlate.js";
import { dealTable } from "./deal-table.js";
import { seatRound } from "../../js/ui/seats.js";
import { t } from "../../js/i18n.js";

// Whether the player keeps the last trick open, across redraws.
let lastTrickOpen = false;
// Tressette in pairs: the call the player chose for the trick it leads, across redraws,
// until it plays ({ key, suit, call }; key tells the deal and the trick).
let pendingCall = null;
// Tressette in pairs: the call of the trick on the table, in the row under it, with
// who said it and what it means; it goes with its trick.
function currentCall([speaker, call], card, { seat, players }, element) {
  const box = element("div", "", "card-calls");
  const line = element("div", "", `card-calls-line card-team-${"ab"[speaker % 2]}`);
  const chip = element("span", "", "card-calls-chip card-calls-now");
  chip.append(createSuitIcon(suits[suit(card)].id), callName(call));
  chip.setAttribute("aria-label", `${callName(call)}, ${suits[suit(card)].name}`);
  line.append(element("span", speaker === seat ? t("chat.you") : players[speaker], "card-calls-name"), chip);
  box.append(line, element("p", t(...callMeaning(call)), "card-calls-meaning muted"));
  return box;
}

// A call as the table shows it: who said it, what, and what it means.
function spokenCall([speaker, call], text, element) {
  const line = element("span", "", "card-call");
  line.title = t(...callMeaning(call));
  line.append(element("span", text, "muted"), " ", element("strong", `«${callName(call)}»`), " ",
    element("span", t(...callMeaning(call)), "card-call-meaning muted"));
  return line;
}

export function renderTable(kind, view, { seat, starter = 0, canPlay, players, hostSeat = 0, transition }, play, element) {
  const { turn, totals, breakdown, sizes, hand, table, trump, stock, last, number, revealed, extra } = readView(view);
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
  // The table before the last move, as this seat saw it (the host's is a whole board).
  const earlier = previous ? asView(kind, previous, Math.max(seat, 0)) : null;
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
  // The stock as it was until the drawn cards leave it: they leave once the trick is gone.
  const shownStock = drawing ? earlier.stock : stock;
  const leadTurn = taking ? earlier?.turn : turn;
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
  if (!over && !breakdown) status.classList.add("game-status-quiet");
  const ownSide = seat < 0 ? seat : seat % 2;
  colorResult(status, ownSide, taking ? taker % 2 : winner);
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const body = element("div", "", "card-table-content");
  const matchHeader = element("div", "", "seat-strip card-match-header");
  // The seats as round a table, in playing order, you at the bottom left. In pairs:
  // the next player at your right, your partner across, the last at your left, play
  // going round anticlockwise as the arrow in the middle says. Face to face: you on
  // the left, the other player on the right, taking turns. Each line: the name, the
  // flag in a slot of its own (so nothing moves), the hand size.
  const own = seat >= 0 ? seat : 0;
  const order = (teamsMode ? [3, 2, 0, 1] : [0, 1]).map(step => (own + step) % players.length);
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
      className: teamsMode ? `seat-team card-team-${"ab"[team]}` : "",
    };
  }), teamsMode ? "↺" : "⇄");
  // By seat, for the cards that fly to a taker or from the deck.
  const seatItems = [];
  order.forEach((index, position) => {
    const item = items[position];
    seatItems[index] = item;
    item.querySelector(".seat-count").classList.add("seat-count-cards");
    if (index === taker) {
      item.classList.add("seat-taker");
      colorResult(item, ownSide, taker % 2);
    }
  });
  matchHeader.append(round, status);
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
  // Once drawn, the trump card is in a hand and no longer on the deck: the empty spot
  // stays, so the last cards drawn still fly from where the deck was.
  if (trump !== null && shownStock) {
    const face = cardFace(trump);
    face.classList.add("card-pile-trump");
    pile.append(face);
  }
  if (shownStock) pile.append(createCardBack());
  if (pile.children.length || trump !== null) deckInfo.append(pile);
  const deckText = element("div", "", "card-deck-text");
  if (trump !== null) {
    const trumpLine = element("p", "", "card-trump-line");
    trumpLine.append(element("span", t("cards.trump")), element("strong", suits[suit(trump)].name, `card-suit-${suits[suit(trump)].id}`));
    trumpLine.setAttribute("aria-label", `${t("cards.trump")}: ${cardLabel(trump)}`);
    deckText.append(trumpLine);
  }
  // A briscola of a single deal has no deal number worth showing.
  const single = kind === "briscola" && bestOf === 1;
  deckText.append(element("p", single ? t("cards.stockOnly", { stock: shownStock }) : t("cards.stock", { number, stock: shownStock }), "muted"));
  deckInfo.append(deckText);
  body.append(deckInfo);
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
  const firstPlace = seat >= 0 ? seat : 0;
  const places = players.map((_, place) => (firstPlace + place) % players.length);
  function playedCard(card, ownerSeat) {
    if (lead === null) return cardFace(card);
    const face = card === undefined ? element("span", "", "card-trick-empty") : cardFace(card);
    const item = labeledCard(face, players[ownerSeat], element, ownerSeat === lead, teamsMode ? ownerSeat % 2 : undefined);
    return item;
  }
  function showTable() {
    tableCards.replaceChildren();
    if (lead !== null) {
      // The table is in play order: the card of seat s is the (s - lead)-th played.
      for (const owner of places) tableCards.append(playedCard(table[(owner - lead + players.length) % players.length], owner));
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
  const accusiBox = !withAccusi || breakdown ? null
    : accusiList({ accusi, number, seat, players, teamsMode }, element) ?? element("span", t("cards.noAccusi"), "card-accusi-list muted");
  if (callsBox || accusiBox) {
    const notes = element("div", "", "card-notes");
    notes.append(...[callsBox, accusiBox].filter(Boolean));
    surface.append(notes);
  }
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
  // A deal over: its points, in a table where the cards lay (empty by now).
  if (breakdown && !taking) {
    tableCards.replaceWith(dealTable(kind, { breakdown, tally: extra?.tally, label, teamsMode }, element));
    playedRow?.remove();
  }
  if (taking && isFishing) {
    // A capture: the table as it was, the cards taken marked where they lie, and
    // the card played under it with its player's name; then they fly to the taker.
    const before = earlier?.table ?? [];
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
    // The last trick is stored in seat order, each card in its seat's place.
    const trick = last.slice(1, 1 + players.length);
    tableCards.append(...places.map(owner => playedCard(trick[owner], owner)));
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
    // The cards keep the size of a whole hand as it empties (ten in tressette and
    // scopone, three in briscola and scopa): columns are sized for the full hand.
    const fullHand = Math.max(shownHand.length, kind === "tressette" || kind === "scopone" ? 10 : 3);
    handCards.style.setProperty("--hand-full", fullHand);
    handCards.style.setProperty("--hand-full-half", fullHand > 5 ? Math.ceil(fullHand / 2) : fullHand);
    const legal = playableCards(kind, shownHand, table);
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
      control.disabled = !allowed(card);
      controls.push([card, control]);
      control.dataset.card = card;
      if (isFishing) handControls.set(card, control);
      handCards.append(control);
    }
    own.append(element("h2", t("cards.hand")), handCards);
    if (speaking) {
      // A row of chips: mute, then each call true of the hand, its suit by its color;
      // under them what the chosen call means.
      const picker = element("div", "", "card-call-picker");
      picker.setAttribute("role", "group");
      picker.setAttribute("aria-label", t("cards.speak"));
      const meaning = element("p", "", "card-call-chosen muted");
      const chips = [];
      const choose = chosen => {
        pendingCall = chosen;
        for (const [value, chip] of chips) chip.setAttribute("aria-pressed", String(value === chosen?.call && chip.dataset.suit === String(chosen?.suit)));
        chips[0][1].setAttribute("aria-pressed", String(!chosen));
        meaning.textContent = chosen ? `${suits[chosen.suit].name}: ${t(...callMeaning(chosen.call))}` : "";
        for (const [card, control] of controls) control.disabled = !allowed(card);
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
        node.onclick = () => choose(value === null || (pendingCall?.call === value && pendingCall.suit === cardSuit)
          ? null : { key: callKey, suit: cardSuit, call: value });
        chips.push([value, node]);
        return node;
      };
      picker.append(element("span", t("cards.speak"), "card-call-label"), chip(t("cards.mute"), null));
      // The calls grouped by suit, each call with the suit's pip (the suit's name is
      // for screen readers and in the tooltip).
      for (let cardSuit = 0; cardSuit < 4; cardSuit++) {
        const calls = callsFor(shownHand, cardSuit);
        if (!calls.length) continue;
        const group = element("span", "", "card-call-group");
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", suits[cardSuit].name);
        for (const option of calls) group.append(chip(callName(option), option, cardSuit));
        picker.append(group);
      }
      own.append(picker, meaning);
      choose(pendingCall);
    }
    body.append(own);
  }
  // While a trick is being collected, the cards drawn after the previous trick stay:
  // the new ones show only once it is gone (the row keeps its height meanwhile).
  const shownDraws = taking
    ? [earlier?.revealed, earlier?.last]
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
  if (!shownStock && trump === null && !deckInfo.querySelector(".card-draws")) deckInfo.remove();
  if (last && !taking) {
    const summary = element("details", "", "card-last");
    // Every play redraws the table: the panel stays open if the player opened it.
    summary.open = lastTrickOpen;
    summary.addEventListener("toggle", () => { lastTrickOpen = summary.open; });
    const lastKey = isFishing ? (last.length > 2 ? "cards.theyCaptured" : "cards.theyPlayed") : "cards.lastTrick";
    const text = t(lastKey, { name: players[last[0]] });
    if ((!isFishing || last.length > 2) && ownSide >= 0) summary.classList.add(last[0] % 2 === ownSide ? "card-last-ours" : "card-last-theirs");
    // Each card with who played it: in a trick, in the order played, the leader's
    // flagged and the winning card marked; in a capture, the card played and then
    // those taken.
    const recent = element("div", "", "card-fan card-last-cards");
    const trickLead = isFishing ? null : last[1 + players.length] ?? null;
    const order = isFishing ? last.slice(1).map((_, index) => index)
      : players.map((_, offset) => trickLead === null ? offset : (trickLead + offset) % players.length);
    const played = order.map(index => {
      const card = last[1 + index];
      if (isFishing) return index === 0 ? labeledCard(cardFace(card), players[last[0]], element, false, teamsMode ? last[0] % 2 : undefined) : cardFace(card);
      const item = labeledCard(cardFace(card), players[index], element, index === trickLead, teamsMode ? index % 2 : undefined);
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
    const lastCall = isFishing ? null : extra?.lastCall;
    if (lastCall) summary.append(spokenCall(lastCall, t("cards.lastCall", { name: lastCall[0] === seat ? t("chat.you") : players[lastCall[0]] }), element));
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
  // A deal nobody has played in yet (last is null) flies in whole on the table's first
  // screen too: the first hand of a match.
  flyDrawnCards({ key: `${kind}|${players.join()}|${seat}`, hand: shownHand, sizes: shownSizes, seat, seatItems,
    origin: body.contains(pile) ? pile : surface, body, fresh: !last && !breakdown });
  if (breakdown && (kind !== "briscola" || bestOf > 1) && !taking) {
    if (!over) {
      if (seat === hostSeat) body.append(button(t("cards.nextDeal"), "again", () => play("deal"), { disabled: !canPlay, primary: true }));
      else body.append(element("p", t("cards.waitingForDeal"), "muted"));
    }
  }
  return [body];
}
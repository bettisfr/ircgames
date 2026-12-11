// Card table interface: hands, tricks, captures, scores and trick pauses.
import { createCardBack, createCardFace, suits } from "../../js/cards/piacentine.js?v=i18n-cache";
import { button } from "../../js/ui/controls.js?v=i18n-cache";
import { colorResult } from "../../js/ui/result.js?v=i18n-cache";
import { captureOptions, finished, fishing, orderedHand, playableCards, rank, suit, targets } from "./rules.js?v=i18n-cache";
import { canSeePartner } from "./views.js?v=i18n-cache";
import { t } from "../../js/i18n.js?v=i18n-cache";

const trickPause = 1700;
const trickHold = 1050 / trickPause;
function cardLabel(card) {
  return t("cards.card", { rank: t("cards.rank", { rank: rank(card) }), suit: suits[suit(card)].name });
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

function trickLeaderFlag(element) {
  const flag = element("span", "", "card-lead-flag");
  flag.setAttribute("role", "img");
  flag.setAttribute("aria-label", t("cards.trickLeader"));
  flag.title = t("cards.trickLeader");
  return flag;
}

function labeledCard(face, owner, element, leader = false) {
  const item = element("figure", "", "card-played");
  const caption = element("figcaption", "", "muted");
  if (leader) caption.append(trickLeaderFlag(element));
  caption.append(element("span", owner));
  item.append(caption, face);
  return item;
}

function trickLength(board) {
  return Array.isArray(board) ? board[5].length : board.table.length;
}

function trickPauseDuration(_action, previous, next) {
  const seats = Array.isArray(next) ? next[3].length : next.hands.length;
  return trickLength(previous) === seats - 1 && trickLength(next) === 0 ? trickPause : 0;
}

function capturePauseDuration(_action, previous, next) {
  const before = Array.isArray(previous) ? previous[8] : previous.last;
  const after = Array.isArray(next) ? next[8] : next.last;
  return after?.length > 2 && before?.[1] !== after[1] ? trickPause : 0;
}

function collectTrick(cards, target, started) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  requestAnimationFrame(() => {
    if (!cards.isConnected) return;
    const winner = target.getBoundingClientRect();
    const elapsed = performance.now() - started;
    for (const card of cards.children) {
      const position = card.getBoundingClientRect();
      const x = winner.x + (winner.width - position.width) / 2 - position.x;
      const y = winner.y + (winner.height - position.height) / 2 - position.y;
      const animation = card.animate([
        { transform: "none", opacity: 1, offset: 0 },
        { transform: "none", opacity: 1, offset: trickHold, easing: "ease-in-out" },
        { transform: `translate(${x}px, ${y}px) scale(.25)`, opacity: 0, offset: 1 },
      ], { duration: trickPause, fill: "both" });
      animation.currentTime = elapsed;
    }
  });
}


export const moveAnimationMs = kind => fishing(kind) ? capturePauseDuration : trickPauseDuration;

export function renderTable(kind, view, { seat, canPlay, players, hostSeat = 0, transition }, play, element) {
  const [turn, totals, breakdown, sizes, hand, table, trump, stock, last, number, revealed] = view;
  const partner = canSeePartner(kind, players.length, seat, stock) ? revealed : [];
  const teamsMode = players.length === 4;
  const label = side => teamsMode ? t("table.team", { team: side }) : players[side];
  const over = finished(kind, totals, breakdown);
  const winner = over && totals[0] !== totals[1] ? Number(totals[1] > totals[0]) : null;
  const taking = transition && last;
  const taker = taking ? last[0] : null;
  const waiting = !taking && turn !== null && turn !== seat;
  const active = canPlay && turn === seat;
  const isFishing = fishing(kind);
  const previous = transition?.board;
  const leadTurn = taking ? (Array.isArray(previous) ? previous[0] : previous?.turn) : turn;
  const playedCount = taking && previous ? trickLength(previous) : table.length;
  const lead = !isFishing && Number.isInteger(leadTurn)
    ? (leadTurn - playedCount + players.length) % players.length : null;
  const takeKey = `cards.${taker === seat ? "you" : "they"}Take${isFishing ? "Cards" : "Trick"}`;
  const statusText = taking ? t(takeKey, { name: players[taker] })
    : over ? (winner === null ? t("play.tie") : t("cards.wins", { name: label(winner) }))
    : turn === null ? t("cards.dealComplete") : waiting ? t("cards.theirTurn", { name: players[turn] }) : t("cards.yourTurn");
  const status = element("p", statusText,
    `game-status${taking ? " card-trick-result" : waiting ? " waiting-turn" : active ? " your-turn" : ""}`);
  status.setAttribute("role", "status");
  const ownSide = seat < 0 ? seat : seat % 2;
  colorResult(status, ownSide, taking ? taker % 2 : winner);
  if (waiting) {
    const hourglass = element("span", "", "hourglass");
    hourglass.setAttribute("aria-hidden", "true");
    status.prepend(hourglass);
  }

  const body = element("div", "", "card-table-content");
  const matchHeader = element("div", "", "card-match-header");
  const seats = element("ul", "", "card-seats");
  sizes.forEach((size, index) => {
    const item = element("li");
    if (index === taker) {
      item.classList.add("card-seat-taker");
      colorResult(item, ownSide, taker % 2);
    } else if (!taking && index === turn) {
      item.classList.add("card-seat-active");
      item.setAttribute("aria-current", "true");
    }
    const player = players[index];
    const name = element("strong", index === seat ? t("table.you", { name: player }) : player);
    const heading = element("div", "", "card-seat-heading");
    const dot = element("span", "", "card-turn-dot");
    dot.setAttribute("aria-hidden", "true");
    heading.append(dot, name);
    if (index === lead) heading.append(trickLeaderFlag(element));
    const detail = t("cards.count", { count: size });
    item.append(heading, element("span", teamsMode ? `${t("table.team", { team: index % 2 })} · ${detail}` : detail, "muted"));
    seats.append(item);
  });
  matchHeader.append(seats, status);
  // Games of several deals keep the running score in sight; between deals the full
  // scoreboard below takes over.
  if (kind !== "briscola" && !breakdown) {
    const line = element("p", "", "card-score-line");
    line.append(element("span", t("cards.score"), "muted"));
    totals.forEach((value, side) => {
      const entry = element("span", "", "card-score-entry");
      entry.append(element("span", label(side)), element("strong", String(value)));
      line.append(entry);
    });
    line.append(element("span", t("cards.scoreTarget", { points: targets[kind] }), "muted"));
    matchHeader.append(line);
  }
  body.append(matchHeader);
  if (breakdown && !taking) {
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
  const deckInfo = element("div", "", "card-deck-info");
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
    trumpLine.append(element("span", t("cards.trump")), element("strong", suits[suit(trump)].name));
    trumpLine.setAttribute("aria-label", `${t("cards.trump")}: ${cardLabel(trump)}`);
    deckText.append(trumpLine);
  }
  deckText.append(element("p", t("cards.stock", { number, stock }), "muted"));
  deckInfo.append(deckText);
  body.append(deckInfo);

  const surface = element("div", "", "card-surface");
  const tableCards = element("div", "", "card-fan");
  tableCards.setAttribute("aria-label", t(isFishing ? "cards.tableCards" : "cards.currentTrick"));
  if (lead !== null) {
    tableCards.classList.add("card-trick-grid");
    tableCards.style.setProperty("--trick-seats", players.length);
  }
  const note = element("p", "", "card-capture-note");
  note.setAttribute("aria-live", "polite");
  const capture = button(t("cards.capture"), "play", () => play([selected, [...chosen]]), { primary: true });
  capture.hidden = true;
  let selected = null;
  let choices = [];
  let chosen = new Set();
  const handControls = new Map();
  function playedCard(card, index) {
    if (lead === null) return cardFace(card);
    const owner = players[(lead + index) % players.length];
    const face = card === undefined ? element("span", "", "card-trick-empty") : cardFace(card);
    return labeledCard(face, owner, element, index === 0);
  }
  function showTable() {
    tableCards.replaceChildren();
    if (lead !== null) {
      players.forEach((_, index) => tableCards.append(playedCard(table[index], index)));
      return;
    }
    for (const [index, card] of table.entries()) {
      if (!choices.length) {
        tableCards.append(playedCard(card, index));
        continue;
      }
      const control = cardButton(card, () => {
        if (chosen.has(card)) chosen.delete(card);
        else chosen.add(card);
        showTable();
        tableCards.querySelector(`[data-card="${card}"]`)?.focus();
      }, element);
      control.dataset.card = card;
      control.disabled = !chosen.has(card) && !choices.some(option => option.includes(card) && [...chosen].every(other => option.includes(other)));
      control.setAttribute("aria-pressed", String(chosen.has(card)));
      tableCards.append(control);
    }
    capture.hidden = !choices.length;
    capture.disabled = !choices.some(option => option.length === chosen.size && option.every(card => chosen.has(card)));
    note.textContent = choices.length ? t("cards.chooseCapture") : "";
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
  surface.append(surfaceHeader, tableCards, note, capture);
  if (!taking && (table.length || lead !== null)) showTable();
  else if (taking && isFishing && table.length) showTable();
  else if (!taking) tableCards.append(element("span", t("cards.empty"), "muted"));
  if (taking) {
    const collected = isFishing && table.length ? element("div", "", "card-fan") : tableCards;
    if (collected !== tableCards) {
      collected.setAttribute("aria-label", t("cards.captured"));
      tableCards.after(collected);
    }
    collected.classList.add("card-trick-taking");
    collected.append(...last.slice(1).map(playedCard));
    collectTrick(collected, seats.children[taker], transition.started);
  }

  body.append(surface);
  // The own hand sits right under the table, where the cards go.
  if (hand.length) {
    const own = element("section", "", "card-hand");
    const handCards = element("div", "", "card-fan card-hand-grid");
    const legal = playableCards(kind, hand, table);
    for (const card of orderedHand(kind, hand, trump)) {
      const control = cardButton(card, () => {
        if (!isFishing) {
          play(card);
          return;
        }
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
      if (isFishing) handControls.set(card, control);
      handCards.append(control);
    }
    own.append(element("h2", t("cards.hand")), handCards);
    body.append(own);
  }
  if (last && !taking) {
    const summary = element("details", "", "card-last");
    const lastKey = isFishing ? (last.length > 2 ? "cards.theyCaptured" : "cards.theyPlayed") : "cards.lastTrick";
    const text = t(lastKey, { name: players[last[0]] });
    if ((!isFishing || last.length > 2) && ownSide >= 0) summary.classList.add(last[0] % 2 === ownSide ? "card-last-ours" : "card-last-theirs");
    const recent = element("div", "", "card-fan");
    recent.append(...last.slice(1).map(cardFace));
    summary.append(element("summary", text), recent);
    body.append(summary);
    if (kind === "tressette" && revealed.length) {
      const reveals = element("div", "", "card-fan");
      reveals.append(...revealed.map((card, index) =>
        labeledCard(cardFace(card), players[(last[0] + index) % players.length], element)));
      const draws = element("div", "", "card-draws");
      draws.append(element("p", t("cards.revealed"), "muted"), reveals);
      body.append(draws);
    }
  }
  if (partner?.length) {
    const openHand = element("section", "", "card-hand card-partner-hand");
    const partnerCards = element("div", "", "card-fan");
    partnerCards.append(...orderedHand(kind, partner, trump).map(cardFace));
    openHand.append(element("h2", t("cards.partnerHand", { name: players[(seat + 2) % 4] })), partnerCards);
    body.append(openHand);
  }
  if (breakdown && kind !== "briscola" && !taking) {
    if (over && isFishing) {
      const results = element("ul", "", "card-breakdown");
      breakdown.forEach((line, side) => results.append(element("li",
        t("cards.breakdown", { side: label(side), cards: line[0], coins: line[1], settebello: line[2], primiera: line[3], sweeps: line[4] }))));
      const detail = element("details", "", "card-last");
      detail.append(element("summary", t("cards.finalBreakdown")), results);
      body.append(detail);
    } else if (!over) {
      body.append(element("p", t("cards.target", { points: targets[kind] }), "muted"));
      if (seat === hostSeat) body.append(button(t("cards.nextDeal"), "again", () => play("deal"), { disabled: !canPlay, primary: true }));
      else body.append(element("p", t("cards.waitingForDeal"), "muted"));
    }
  }
  return [body];
}

import { createCardBack, createCardFace, suits } from "../../js/cards/piacentine.js?v=card-games";
import { button } from "../../js/ui/controls.js";
import { colorResult } from "../../js/ui/result.js";
import { applyCardMove, captureOptions, finished, fishing, orderedHand, playableCards, rank, startDeal, suit, targets } from "./rules.js?v=tressette-order";

const duel = { label: "1vs1", seats: 2 };
const teams = { label: "2vs2", seats: 4 };
const trickPause = 1700;
const trickHold = 1050 / trickPause;
const names = ["Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Fante", "Cavallo", "Re"];
const isCard = card => Number.isInteger(card) && card >= 0 && card < 40;
const cards = value => Array.isArray(value) && value.length <= 40 && value.every(isCard);
const points = value => Number.isSafeInteger(value) && value >= 0;
const scores = value => Array.isArray(value) && value.length === 2 && value.every(points);
const scoreDetails = value => value === null || (Array.isArray(value) && value.length === 2
  && value.every(line => Array.isArray(line) && (line.length === 1 || line.length === 5) && line.every(points)));
const seatIndex = (value, count) => Number.isInteger(value) && value >= 0 && value < count;
const lastPlay = (value, count) => value === null || (Array.isArray(value) && value.length >= 2
  && seatIndex(value[0], count) && cards(value.slice(1)));

function validBoard(board, count) {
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

function canSeePartner(kind, seats, seat, stock) {
  return kind === "briscola" && seats === 4 && seatIndex(seat, seats) && stock === 0;
}

function privateView(kind, board, seat) {
  const revealed = canSeePartner(kind, board.hands.length, seat, board.stock.length)
    ? board.hands[(seat + 2) % 4] : board.shown;
  return [board.turn, board.scores, board.breakdown, board.hands.map(hand => hand.length),
    board.hands[seat] ?? [], board.table, board.trump, board.stock.length,
    board.last, board.number, revealed];
}

function validView(kind, view, seat, count) {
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

function cardLabel(card) {
  return `${names[rank(card) - 1]} of ${suits[suit(card)].name}`;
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
  flag.setAttribute("aria-label", "Trick leader");
  flag.title = "Trick leader";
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

function renderTable(kind, view, { seat, canPlay, players, hostSeat = 0, transition }, play, element) {
  const [turn, totals, breakdown, sizes, hand, table, trump, stock, last, number, revealed] = view;
  const partner = canSeePartner(kind, players.length, seat, stock) ? revealed : [];
  const teamsMode = players.length === 4;
  const label = side => teamsMode ? `Team ${side ? "B" : "A"}` : players[side];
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
  const takingText = taker === seat ? "You take" : `${players[taker]} takes`;
  const statusText = taking ? `${takingText} ${isFishing ? "the cards" : "the trick"}`
    : over ? (winner === null ? "Draw" : `${label(winner)} wins`)
    : turn === null ? "Deal complete" : waiting ? `${players[turn]}’s turn` : "Your turn";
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
    const name = element("strong", index === seat ? `${player} (you)` : player);
    const heading = element("div", "", "card-seat-heading");
    const dot = element("span", "", "card-turn-dot");
    dot.setAttribute("aria-hidden", "true");
    heading.append(dot, name);
    if (index === lead) heading.append(trickLeaderFlag(element));
    const detail = `${size} ${size === 1 ? "card" : "cards"}`;
    item.append(heading, element("span", teamsMode ? `Team ${index % 2 ? "B" : "A"} · ${detail}` : detail, "muted"));
    seats.append(item);
  });
  matchHeader.append(seats, status);
  body.append(matchHeader);
  if (breakdown && !taking) {
    const scoreboard = element("section", "", "card-scoreboard");
    const score = element("ul", "", "card-score");
    totals.forEach((value, side) => {
      const item = element("li");
      item.append(element("span", label(side)), element("strong", String(value)));
      score.append(item);
    });
    scoreboard.append(element("h2", "Total score"), score);
    body.append(scoreboard);
  }
  const stockCount = element("div", "", "card-stock");
  if (stock) stockCount.append(createCardBack());
  stockCount.append(element("p", `Deal ${number} · ${stock} in stock`, "muted"));
  const deckInfo = element("div", "", "card-deck-info");
  deckInfo.append(stockCount);
  if (trump !== null) {
    const trumpPanel = element("div", "", "card-trump");
    const trumpLabel = element("div", "", "card-trump-label");
    trumpLabel.append(element("span", "Trump suit", "muted"), element("strong", suits[suit(trump)].name));
    trumpPanel.append(cardFace(trump), trumpLabel);
    deckInfo.append(trumpPanel);
  }
  body.append(deckInfo);

  const surface = element("div", "", "card-surface");
  const tableCards = element("div", "", "card-fan");
  tableCards.setAttribute("aria-label", isFishing ? "Table cards" : "Current trick");
  if (lead !== null) {
    tableCards.classList.add("card-trick-grid");
    tableCards.style.setProperty("--trick-seats", players.length);
  }
  const note = element("p", "", "card-capture-note");
  note.setAttribute("aria-live", "polite");
  const capture = button("Capture", "play", () => play([selected, [...chosen]]), { primary: true });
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
    note.textContent = choices.length ? "Choose which cards to capture." : "";
    for (const [card, control] of handControls) control.setAttribute("aria-pressed", String(card === selected));
  }
  const surfaceHeader = element("div", "", "card-surface-heading");
  surfaceHeader.append(element("h2", isFishing ? "Table" : "Trick"));
  if (lead !== null) {
    const leader = lead === seat ? "You" : players[lead];
    surfaceHeader.append(element("span", playedCount || taking ? `Led by ${lead === seat ? "you" : leader}`
      : `${leader} ${lead === seat ? "lead" : "leads"}`, "card-trick-lead muted"));
  }
  surface.append(surfaceHeader, tableCards, note, capture);
  if (!taking && (table.length || lead !== null)) showTable();
  else if (taking && isFishing && table.length) showTable();
  else if (!taking) tableCards.append(element("span", "No cards on the table.", "muted"));
  if (taking) {
    const collected = isFishing && table.length ? element("div", "", "card-fan") : tableCards;
    if (collected !== tableCards) {
      collected.setAttribute("aria-label", "Captured cards");
      tableCards.after(collected);
    }
    collected.classList.add("card-trick-taking");
    collected.append(...last.slice(1).map(playedCard));
    collectTrick(collected, seats.children[taker], transition.started);
  }

  body.append(surface);
  if (last && !taking) {
    const summary = element("details", "", "card-last");
    const text = isFishing ? (last.length > 2 ? `${players[last[0]]} captured` : `${players[last[0]]} played`) : `${players[last[0]]} took the last trick`;
    if (!isFishing || last.length > 2) colorResult(summary, ownSide, last[0] % 2);
    const recent = element("div", "", "card-fan");
    recent.append(...last.slice(1).map(cardFace));
    summary.append(element("summary", text), recent);
    body.append(summary);
    if (kind === "tressette" && revealed.length) {
      const reveals = element("div", "", "card-fan");
      reveals.append(...revealed.map((card, index) =>
        labeledCard(cardFace(card), players[(last[0] + index) % players.length], element)));
      const draws = element("div", "", "card-draws");
      draws.append(element("p", "Revealed draws", "muted"), reveals);
      body.append(draws);
    }
  }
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
    own.append(element("h2", "Your hand"), handCards);
    body.append(own);
  }
  if (partner?.length) {
    const openHand = element("section", "", "card-hand card-partner-hand");
    const partnerCards = element("div", "", "card-fan");
    partnerCards.append(...orderedHand(kind, partner, trump).map(cardFace));
    openHand.append(element("h2", `Partner’s hand · ${players[(seat + 2) % 4]}`), partnerCards);
    body.append(openHand);
  }
  if (breakdown && kind !== "briscola" && !taking) {
    if (over && isFishing) {
      const results = element("ul", "", "card-breakdown");
      breakdown.forEach((line, side) => results.append(element("li",
        `${label(side)} · Cards ${line[0]} · Denari ${line[1]} · Settebello ${line[2]} · Primiera ${line[3]} · Scope ${line[4]}`)));
      const detail = element("details", "", "card-last");
      detail.append(element("summary", "Final deal breakdown"), results);
      body.append(detail);
    } else if (!over) {
      body.append(element("p", `Target: ${targets[kind]} points`, "muted"));
      if (seat === hostSeat) body.append(button("Next deal", "again", () => play("deal"), { disabled: !canPlay, primary: true }));
      else body.append(element("p", "Waiting for the host to deal.", "muted"));
    }
  }
  return [body];
}

function cardGame(kind, title, modes) {
  return {
    title, category: "card", modes, privateHands: true,
    moveAnimationMs: fishing(kind) ? capturePauseDuration : trickPauseDuration,
    initial: (count, starter) => startDeal(kind, count, starter),
    restart: (board, starter) => startDeal(kind, board.hands.length, starter),
    validState: validBoard,
    validView: (view, seat, count) => validView(kind, view, seat, count),
    privateView: (board, seat) => privateView(kind, board, seat),
    finished: board => Array.isArray(board) ? finished(kind, board[1], board[2]) : finished(kind, board.scores, board.breakdown),
    view: (board, seat) => Array.isArray(board) ? board : privateView(kind, board, seat),
    turn: board => Array.isArray(board) ? board[0] : board.turn,
    render: (view, options, play, element) => renderTable(kind, view, options, play, element),
    action: (board, seat, move, _starter, hostSeat) => applyCardMove(kind, board, seat, move, hostSeat),
  };
}

export const briscola = cardGame("briscola", "Briscola", { duel, teams });
export const tressette = cardGame("tressette", "Tressette", { duel, teams });
export const scopa = cardGame("scopa", "Scopa", { duel });
export const scopone = cardGame("scopone", "Scopone scientifico", { teams });

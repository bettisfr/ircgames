// The table of Scala 40, Ramino and Burraco, made as the Italian card tables: the match
// line, the blue felt with the players' tags on its edges, and the hand under it. On the
// felt, each side's melds lie in front of it (the others at the top, yours at the
// bottom) with the stock, the discards and the pozzetti between them. Everything is
// where it is on a real table and is tapped there; the hand's buttons are only those
// that can be used now.
import { t } from "../../js/i18n.js";
import { encodeCards } from "../../js/cards/french-deck.js";
import { createFrenchBack } from "../../js/cards/french.js";
import { button as controlButton } from "../../js/ui/controls.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { seatRound, turnWay } from "../../js/ui/seats.js";
import { playerScores } from "../cards/players.js";
import { droppedCards, frenchCardFace, frenchCardLabel, frenchHand } from "../french/hand-ui.js";
import { meldItem, shortCard } from "../french/melds-ui.js";
import { attachToMeld, meldPoints, meldReadings, substituteWild } from "../french/melds.js";
import { burracoBonus, isBurraco, isBurracoMeld, isCleanMeld, kindRules, mayTakeDiscard, meldOwner } from "./rules.js";
import { fitMelds } from "./fit.js";
import { flyCards, hideFlying, leaveFrom } from "./motion.js";
import { asView } from "./views.js";

let sortBy = "suit";
// The hand as last shown, to mark the cards a draw brought in.
let shown = { key: "", hand: [], fresh: [] };

// The cards chosen and the melds set aside, kept while the hand and the turn stay the
// same: the table is drawn again whenever anything arrives.
let choice = { key: "", selected: [], groups: [], start: null };

function freshCards(key, view) {
  const added = view.hand.filter(card => !shown.hand.includes(card));
  if (shown.key !== key) shown = { key, hand: view.hand, fresh: [] };
  else if (added.length) shown = { key, hand: view.hand, fresh: added };
  else shown = { key, hand: view.hand, fresh: view.phase === "play" ? shown.fresh : [] };
  return shown.fresh.filter(card => view.hand.includes(card));
}

export function render(kind, board, { seat, canPlay, players, hostSeat }, play, element) {
  const view = asView(kind, board, seat);
  const burraco = isBurraco(kind);
  const four = players.length === 4;
  const teams = burraco && four;
  const solo = four && !burraco;
  const own = Math.max(seat, 0);
  const ownSide = meldOwner(kind, own);
  const active = canPlay && view.turn === seat;
  const playing = active && view.phase === "play";
  // In Scala 40 the discard is offered only to a player who can use it now.
  const mayTake = active && view.phase === "draw" && mayTakeDiscard(kind, view, seat);
  // Scala 40 and Ramino, the stock empty: what drawing does then (Burraco's hand ends first).
  const stockEmpty = view.phase === "draw" && !view.stock && !burraco
    ? t(view.discardCount > 1 ? "french.reshuffle" : "french.lastDraw") : null;
  const rules = kindRules[kind].turn;
  const goal = kindRules[kind].target ?? kindRules[kind].limit;
  // Play goes clockwise, as with French cards in Italy: after you, the player at your
  // left. inTurn: the seats as they play, from yours; order: as they sit, from yours to
  // the right, across and to the left (the tags' places).
  const inTurn = players.map((_, step) => (own + step) % players.length);
  const order = [inTurn[0], ...inTurn.slice(1).reverse()];
  const playerName = index => index === seat ? t("chat.you") : players[index];
  const sideName = side => teams ? t("table.team", { team: side }) : playerName(side);
  const sideClass = side => solo ? "" : ` card-team-${"ab"[side]}`;

  const body = element("div", "", "card-table-content rummy-table");
  body.append(matchLine());
  if (view.over) body.append(...results());
  else {
    const felt = element("section", "", `card-surface card-team-table rummy-felt${four ? " rummy-felt-four" : ""}${teams ? " rummy-felt-teams" : ""}${burraco ? "" : " rummy-felt-roomy"}`);
    felt.setAttribute("aria-label", t("cards.table"));
    const hand = element("div", "", "rummy-hand");
    body.append(felt, hand);
    turnParts(felt, hand);
    flyCards(body, { key: `${kind}/${players.join()}/${view.number}/${seat}`, view, seat, order });
    hideFlying(body);
  }
  return [body];

  function matchLine() {
    const line = element("p", "", "card-match-score");
    line.append(element("span", t("cards.match"), "card-match-score-label"));
    if (solo) line.append(playerScores({ totals: view.scores, seat, players, order: inTurn }, element));
    else {
      const name = side => element("span", sideName(side), `card-match-side card-match-name${sideClass(side)}`);
      const score = element("strong", "", "card-match-points");
      score.append(element("span", String(view.scores[0]), "card-match-total"), " – ", element("span", String(view.scores[1]), "card-match-total"));
      line.append(name(0), element("span", "–", "card-match-dash"), name(1), score);
    }
    const target = element("span", "", "card-match-goal");
    target.append(element("span", t("cards.deal", { number: view.number }), "card-match-deal"),
      element("span", t("cards.matchTarget", { points: goal }), "card-match-target"));
    line.append(target);
    return line;
  }

  function seatTags() {
    const { round, items } = seatRound(order.map(index => ({
      name: playerName(index), title: index === seat ? t("table.you", { name: players[index] }) : players[index],
      count: view.out[index] ? "–" : view.sizes[index],
      countLabel: view.out[index] ? t("french.out") : t("cards.count", { count: view.sizes[index] }),
      active: index === view.turn,
      className: `${solo ? "seat-solo" : "seat-team"}${sideClass(index % 2)}${view.out[index] ? " rummy-out" : ""}`,
    })), "");
    for (const item of items) item.querySelector(".seat-count").classList.add("seat-count-cards");
    round.classList.add("card-seats-cross");
    if (four) round.append(...turnWay(true, t("table.clockwise")));
    return round;
  }

  // The stock, the discards and the pozzetti: tapped to draw; with one card chosen, the
  // discards take it; a card taken that must be used goes back there.
  function pileRow({ discarding, returning, onDiscard }) {
    const row = element("div", "", "rummy-piles");
    const drawing = active && view.phase === "draw";
    const taking = drawing && mayTake;
    const spot = (tag, name, classes) => {
      const node = element(tag, "", `rummy-pile ${classes}`);
      node.setAttribute("aria-label", name);
      node.title = name;
      if (tag === "button") node.type = "button";
      return node;
    };
    const counted = (node, count) => { node.append(element("span", String(count), "rummy-pile-count")); return node; };
    const empty = () => element("span", "", "rummy-pile-empty");

    const stock = spot("button", `${stockEmpty ?? t("french.drawStock")} · ${t("french.stock", { count: view.stock })}`, "rummy-stock");
    stock.disabled = !drawing;
    stock.onclick = () => play("stock");
    counted(stock, view.stock).prepend(view.stock ? createFrenchBack(view.stockRed) : empty());

    const label = taking ? t("french.takePile") : drawing && view.discard.length ? t("french.noTake") : returning ? t("french.returnHere") : discarding ? t("french.discardHere") : t("french.discards");
    const discards = spot("button", `${label} · ${t("french.discardsCount", { count: view.discardCount })}`, "rummy-discards");
    discards.disabled = !taking && !discarding && !returning;
    discards.onclick = () => taking ? play("pile") : onDiscard();
    // Burraco: the whole pile is open, as it is taken whole.
    const cards = element("span", "", "rummy-discard-cards");
    if (view.discard.length) for (const card of view.discard) {
      const slot = element("span", "", "rummy-discard-card");
      slot.append(frenchCardFace(card));
      cards.append(slot);
    } else cards.append(empty());
    discards.append(cards);
    if (view.discardCount) counted(discards, view.discardCount);
    if (playing) {
      discards.ondragover = event => { event.preventDefault(); discards.classList.add("rummy-drop"); };
      discards.ondragleave = () => discards.classList.remove("rummy-drop");
      discards.ondrop = event => {
        event.preventDefault();
        discards.classList.remove("rummy-drop");
        const dropped = droppedCards(event);
        if (dropped?.length === 1) onDiscard(dropped[0]);
      };
      // A disabled button takes no drop.
      if (discards.disabled) { discards.disabled = false; discards.setAttribute("aria-disabled", "true"); discards.onclick = null; }
    }
    row.append(stock, discards);
    if (view.pozzetti) {
      const reserve = spot("div", t("french.pozzetti", { count: view.pozzetti.left }), "rummy-pozzetti");
      reserve.setAttribute("role", "img");
      for (const red of view.pozzetti.red) reserve.append(createFrenchBack(red));
      if (!view.pozzetti.left) reserve.append(empty());
      reserve.append(element("span", t("french.pozzettiShort"), "rummy-pile-label"));
      row.append(reserve);
    }
    return row;
  }

  function meldBadge(meld) {
    if (!burraco || !isBurracoMeld(meld)) return undefined;
    return isCleanMeld(meld) ? { text: t("french.cleanBurraco"), className: "french-burraco-clean" }
      : { text: t("french.dirtyBurraco"), className: "french-burraco-dirty" };
  }

  // A side's melds, under its name; pending: the melds set aside, not laid yet.
  function zone(side, item, pending = []) {
    const melds = view.melds.map((meld, index) => ({ meld, index })).filter(({ meld }) => meld.owner === side);
    const section = element("section", "", `rummy-zone${side === ownSide ? " rummy-zone-own" : ""}${sideClass(side)}${melds.length + pending.length > (solo ? 2 : 5) ? " rummy-zone-many" : ""}`);
    section.setAttribute("aria-label", `${t("french.melds")} · ${sideName(side)}`);
    const heading = element("p", "", "rummy-zone-heading");
    if (melds.length || pending.length || view.pozzetti?.taken[side] || (solo && view.out[side])) heading.append(element("strong", sideName(side), "rummy-zone-name"));
    if (burraco && melds.length) {
      heading.append(element("span", t("french.points", { count: melds.reduce((sum, { meld }) => sum + meldPoints(meld, rules.scheme) + burracoBonus(meld), 0) })));
    }
    if (view.pozzetti?.taken[side]) heading.append(element("span", `✓ ${t("french.pozzettoTaken")}`));
    if (view.out[side] && solo) heading.append(element("span", t("french.out")));
    const list = element("ul", "", "french-meld-list");
    list.append(...melds.map(({ meld, index }) => item(meld, index)));
    for (const meld of pending) {
      const node = meldItem(meld, { owner: sideName(side) }, element);
      node.classList.add("french-meld-pending");
      list.append(node);
    }
    section.append(heading, list);
    return section;
  }

  function turnParts(felt, handPlace) {
    const deal = `${kind}/${players.join()}/${view.number}/${seat}`;
    const fresh = freshCards(deal, view);
    const turnKey = `${deal}/${view.turn}/${view.phase}/${view.hand.join()}`;
    if (choice.key !== turnKey) choice = { key: turnKey, selected: [], groups: [], start: null };
    const { selected, groups } = choice;
    const mustUse = kind === "scala-40" && view.taken !== null && view.hand.includes(view.taken);
    const send = move => { selected.length = 0; groups.length = 0; play(move); };
    const action = (label, run, primary = false) => {
      const control = element("button", t(label), `french-action${primary ? " primary" : ""}`);
      control.type = "button";
      control.onclick = run;
      return control;
    };
    // Where these cards may go on a meld: its ends, or its wild card's place.
    function places(meld, cards) {
      if (!cards.length) return [];
      const found = (meld.type === "run" ? ["low", "high"] : ["set"]).flatMap(at => {
        const grown = attachToMeld(meld, cards, rules.meld, { at: at === "set" ? undefined : at });
        if (!grown) return [];
        const wild = grown.cards.findIndex((card, index) => grown.wild[index] && cards.includes(card));
        return [{ at, as: wild >= 0 && at !== "set" ? grown.represents[wild] : undefined }];
      });
      if (cards.length === 1 && (rules.substitute || (burraco && meld.type === "run")) && substituteWild(meld, cards[0], rules.meld)) found.push({ at: "wild" });
      return found;
    }
    function attach(index, at, cards) {
      const text = encodeCards(cards);
      if (at === "wild") send(burraco ? ["a", index, text] : ["w", index, text]);
      else send(["a", index, text, ...(at === "set" ? [] : [at[0]])]);
    }
    function redraw() {
      const queued = groups.flatMap(group => group.cards);
      // A joker at an end of a run may stand for the card before it or the one after.
      const readings = meldReadings(selected, rules.meld);
      const wilds = meld => meld.wild.filter(Boolean).length;
      const runs = readings.filter(meld => meld.type === "run" && readings[0].type === "run" && wilds(meld) === wilds(readings[0]));
      const chosen = runs.find(meld => meld.start === choice.start) ?? readings[0] ?? null;
      const proposed = [...groups, ...(chosen ? [chosen] : [])];
      const points = proposed.reduce((sum, meld) => sum + meldPoints(meld, rules.scheme), 0);
      const opening = !view.opened[seat] && rules.openingPoints > 0;
      const mayAttach = playing && !groups.length && (view.opened[seat] || rules.attachBeforeOpening);
      const mayDiscard = playing && !groups.length && selected.length === 1 && !mustUse && selected[0] !== view.taken;
      const discard = (card = selected[0]) => {
        if (mustUse) { if (card === view.taken) send("back"); }
        else if (!groups.length && card !== view.taken) {
          leaveFrom(card, handPlace.querySelector(`button[data-card="${card}"] > .french-face`));
          send(["d", encodeCards([card])]);
        }
      };

      const item = (meld, index) => {
        const open = mayAttach && (!burraco || meld.owner === ownSide);
        return meldItem(meld, {
          owner: sideName(meld.owner), badge: meldBadge(meld), ends: open ? places(meld, selected) : [],
          onAttach: at => attach(index, at, selected),
          onDrop: open ? (at, cards) => {
            const possible = places(meld, cards);
            const where = (possible.find(place => place.at === at) ?? possible[0])?.at;
            if (where) attach(index, where, cards);
          } : undefined,
        }, element);
      };
      // The others' melds at the top, from the left round to the right; yours at the
      // bottom, with the player at your right beside you.
      const sides = solo ? [order[3], order[2], order[0], order[1]] : [1 - ownSide, ownSide];
      const zones = sides.map(side => zone(side, item, side === ownSide ? groups : []));
      const layout = element("div", "", "card-cross rummy-board");
      const half = zones.length / 2;
      const top = element("div", "", "rummy-side");
      const bottom = element("div", "", "rummy-side");
      top.append(...zones.slice(0, half));
      bottom.append(...zones.slice(half));
      layout.append(seatTags(), top, pileRow({ discarding: mayDiscard, returning: playing && mustUse, onDiscard: card => mustUse && card === undefined ? send("back") : discard(card) }), bottom);
      felt.replaceChildren(layout);
      fitMelds(layout);

      const actions = [];
      if (playing && runs.length > 1) {
        const options = element("div", "", "french-wild-choice");
        const buttons = element("div", "", "french-sort");
        buttons.setAttribute("role", "group");
        buttons.setAttribute("aria-label", t("french.wildChoice"));
        for (const meld of [...runs].sort((a, b) => a.start - b.start)) {
          const option = element("button", meld.represents.filter((_, index) => meld.wild[index]).map(shortCard).join(" "), "french-sort-option");
          option.type = "button";
          option.setAttribute("aria-pressed", String(meld === chosen));
          option.onclick = () => { choice.start = meld.start; redraw(); };
          buttons.append(option);
        }
        options.append(element("span", t("french.wildChoice")), buttons);
        actions.push(options);
      }
      const mayLay = playing && proposed.length && (!selected.length || chosen);
      if (mayLay && opening && chosen && points < rules.openingPoints) actions.push(action("french.queue", () => { groups.push(chosen); selected.length = 0; redraw(); }));
      if (mayLay && !(opening && points < rules.openingPoints)) actions.push(action("french.lay", () => send(["m", ...proposed.map(meld => encodeCards(meld.cards))]), true));
      if (mayDiscard) actions.push(action("french.discard", () => discard(), true));
      if (playing && mustUse) actions.push(action("french.returnPile", () => send("back")));
      if (selected.length || groups.length) actions.push(action("french.clear", () => { selected.length = 0; groups.length = 0; redraw(); }));
      const attachable = mayAttach && view.melds.some(meld => (!burraco || meld.owner === ownSide) && places(meld, selected).length);
      const hint = seat < 0 || view.turn !== seat ? t("cards.theirTurn", { name: players[view.turn] })
        : view.phase === "draw" ? stockEmpty ?? t(mayTake || !view.discard.length ? "french.drawTurn" : "french.drawStockOnly")
          : proposed.length && opening ? t("french.opening", { points, needed: rules.openingPoints })
            : mustUse ? t("french.usePile", { card: frenchCardLabel(view.taken) })
              : selected.length > 1 && !chosen && !attachable ? t("french.noMeld") : t("french.playTurn");
      if (seat < 0) return;
      handPlace.replaceChildren(frenchHand({
        cards: view.hand.filter(card => !queued.includes(card)), selected, fresh, sortBy, disabled: !playing, active, draggable: playing, hint, actions,
        onToggle: card => {
          const index = selected.indexOf(card);
          if (index >= 0) selected.splice(index, 1); else selected.push(card);
          redraw();
          handPlace.querySelector(`[data-card="${card}"]`)?.focus({ preventScroll: true });
        },
        onSort: by => { sortBy = by; redraw(); },
      }, element));
      hideFlying(body);
    }
    redraw();
  }

  // The hand over: its points in a table in the felt's place, and the cards left.
  function results() {
    body.classList.add("card-deal-results");
    const { closer, tally, penalties, double, hands } = view.summary;
    const text = view.champion !== null ? winText(teams || view.champion === seat || view.scores.length === 2 ? (seat < 0 ? -1 : ownSide) : -1, view.champion, t("cards.wins", { name: sideName(view.champion) }))
      : closer === null ? t("french.stockOut") : closer === seat ? t("french.youClosed") : t("french.closed", { name: playerName(closer) });
    const status = element("p", text, "game-status rummy-outcome");
    status.setAttribute("role", "status");
    if (view.champion !== null) colorResult(status, seat < 0 ? -1 : ownSide, view.champion);
    const surface = element("section", "", "card-surface");
    const table = element("table", "", "card-deal-table");
    const caption = element("caption", t("cards.dealScore"));
    const head = element("tr");
    head.append(element("th"));
    view.scores.forEach((_, side) => {
      const cell = element("th", sideName(side), sideClass(side).trim());
      cell.scope = "col";
      head.append(cell);
    });
    table.append(caption, head);
    const row = (key, values, total = false) => {
      const line = element("tr", "", total ? "card-deal-total" : "");
      const name = element("th", t(key));
      name.scope = "row";
      line.append(name, ...values.map(value => element("td", String(value ?? "–"))));
      table.append(line);
    };
    if (tally) {
      const column = field => tally.map(line => line[field]);
      row("french.row.melds", column("points"));
      row("french.row.clean", tally.map(line => 200 * line.clean));
      row("french.row.dirty", tally.map(line => 100 * line.dirty));
      row("french.row.close", column("close"));
      row("french.row.pozzetto", column("pozzetto"));
      row("french.row.cardsLeft", tally.map(line => line.hand ? -line.hand : 0));
      row("french.row.hand", column("total"));
    } else row("french.row.cardsLeft", penalties);
    row("french.row.match", view.scores, true);
    surface.append(table);
    if (double) surface.append(element("p", t("french.inHand"), "muted"));
    const left = element("section", "", "card-hand rummy-left");
    left.append(element("h3", t("french.leftCards")));
    inTurn.filter(index => hands[index].length).forEach(index => {
      const line = element("div", "", "rummy-left-row");
      const cards = element("div", "", "french-meld-cards");
      for (const card of hands[index]) {
        const slot = element("span", "", "french-meld-card");
        slot.append(frenchCardFace(card));
        cards.append(slot);
      }
      line.append(element("strong", playerName(index), sideClass(index % 2).trim()), cards);
      left.append(line);
    });
    const nodes = [status, surface];
    if (hands.some(cards => cards.length)) nodes.push(left);
    if (view.champion === null) {
      if (seat === hostSeat) {
        const next = controlButton(t("french.nextHand"), "again", () => play("deal"), { disabled: !canPlay, primary: true });
        next.classList.add("rummy-next");
        nodes.push(next);
      } else nodes.push(element("p", t("french.waitHand"), "muted rummy-wait"));
    }
    return nodes;
  }
}

import { t } from "../../js/i18n.js";
import { encodeCards } from "../../js/cards/french-deck.js";
import { seatRound } from "../../js/ui/seats.js";
import { frenchCardFace, frenchHand } from "../french/hand-ui.js";
import { meldArea } from "../french/melds-ui.js";
import { analyzeMeld, attachToMeld, meldPoints, substituteWild } from "../french/melds.js";
import { isBurraco, kindRules, meldOwner } from "./rules.js";
import { asView } from "./views.js";

let sortBy = "suit";

export function render(kind, board, { seat, canPlay, players, hostSeat }, play, element) {
  const view = asView(kind, board, seat);
  const active = canPlay && view.turn === seat;
  const playing = active && view.phase === "play";
  const rules = kindRules[kind].turn;
  const content = element("section", "", "french-table");
  const selected = [];
  const groups = [];
  const action = (label, fn, disabled = false) => {
    const button = element("button", t(label));
    button.type = "button";
    button.disabled = disabled;
    button.onclick = fn;
    return button;
  };
  const sideName = side => isBurraco(kind) && players.length === 4 ? `${players[side]} / ${players[side + 2]}` : players[side];
  const strip = element("div", "", "seat-strip board-seat-strip");
  strip.append(seatRound(players.map((name, index) => ({ name, count: view.sizes[index], active: view.turn === index,
    mark: isBurraco(kind) && players.length === 4 ? "AB"[index % 2] : undefined,
    countLabel: t("cards.count", { count: view.sizes[index] }),
  })), players.length === 4 ? "↺" : "⇄").round);
  const status = view.champion !== null ? t("french.winner", { name: sideName(view.champion) })
    : view.over ? t("french.handOver") : view.turn === seat ? t(view.phase === "draw" ? "french.drawTurn" : "french.playTurn")
      : t("cards.theirTurn", { name: players[view.turn] });
  const score = element("div", "", "french-score");
  view.scores.forEach((value, side) => score.append(element("span", `${sideName(side)} · ${value}`)));
  const draw = element("div", "", "french-draw");
  const stock = action("french.drawStock", () => play("stock"), !active || view.phase !== "draw");
  stock.append(element("span", ` (${view.stock})`));
  const pile = action("french.takePile", () => play("pile"), !active || view.phase !== "draw" || !view.discard.length);
  pile.append(element("span", ` (${view.discardCount})`));
  if (view.discard.length) pile.append(frenchCardFace(view.discard.at(-1)));
  draw.append(stock, pile);
  if (view.pozzetti) draw.append(element("span", t("french.pozzetti", { count: view.pozzetti.left })));
  if (view.over && view.champion === null && seat === hostSeat) draw.append(action("french.nextHand", () => play("deal"), !canPlay));
  if (view.summary) {
    const results = element("section", "", "french-results");
    const values = view.summary.tally?.map(line => line.total) ?? view.summary.penalties;
    values.forEach((value, i) => results.append(element("p", `${sideName(i)} · ${value ?? "–"}`)));
    view.summary.hands.forEach((cards, i) => {
      const row = element("div", "", "french-revealed");
      row.append(element("strong", players[i]));
      cards.forEach(card => row.append(frenchCardFace(card)));
      results.append(row);
    });
    content.append(results);
  }
  const interactive = element("div", "", "french-interactive");
  const redraw = () => {
    const chosenMeld = analyzeMeld(selected, rules.meld);
    const queued = groups.flatMap(group => group.cards);
    const proposed = [...groups, ...(chosenMeld ? [chosenMeld] : [])];
    const points = proposed.reduce((sum, meld) => sum + meldPoints(meld, rules.scheme), 0);
    const allowAttach = playing && !groups.length && (view.opened[seat] || rules.attachBeforeOpening);
    const belongs = meld => !isBurraco(kind) || meld.owner === meldOwner(kind, seat);
    const send = move => { selected.length = 0; groups.length = 0; play(move); };
    const melds = meldArea({ melds: view.melds, players: view.scores.map((_, side) => sideName(side)),
      canAttach: index => allowAttach && belongs(view.melds[index]),
      onAttach: (index, at, cards) => {
        const moving = cards ?? selected;
        if (!moving.length) return;
        const meld = view.melds[index];
        if (attachToMeld(meld, moving, rules.meld, { at: at ?? undefined })) send(["a", index, encodeCards(moving), ...(at ? [at[0]] : [])]);
        else if (rules.substitute && moving.length === 1 && substituteWild(meld, moving[0], rules.meld)) send(["w", index, encodeCards(moving)]);
      },
    }, element);
    const controls = element("div", "", "french-actions");
    controls.append(action("french.queue", () => { groups.push(chosenMeld); selected.length = 0; redraw(); }, !playing || !chosenMeld),
      action("french.lay", () => send(["m", ...proposed.map(meld => encodeCards(meld.cards))]), !playing || !proposed.length
        || (selected.length > 0 && !chosenMeld) || (!view.opened[seat] && points < rules.openingPoints)),
      action("french.discard", () => send(["d", encodeCards(selected)]), !playing || Boolean(groups.length) || selected.length !== 1),
      action("french.clear", () => { selected.length = 0; groups.length = 0; redraw(); }, !selected.length && !groups.length));
    if (kind === "scala-40" && view.taken !== null && view.hand.includes(view.taken)) controls.append(action("french.returnPile", () => send("back"), !playing));
    const hand = frenchHand({ cards: view.hand.filter(card => !queued.includes(card)), selected, sortBy,
      disabled: !playing, draggable: playing, onToggle: card => {
        const index = selected.indexOf(card);
        if (index >= 0) selected.splice(index, 1); else selected.push(card);
        redraw();
      }, onSort: by => { sortBy = by; redraw(); },
    }, element);
    const pending = element("div", "", "french-queued");
    if (groups.length) groups.forEach(group => group.cards.forEach(card => pending.append(frenchCardFace(card))));
    if (proposed.length) pending.append(element("span", t("french.meldPoints", { points })));
    interactive.replaceChildren(melds, pending, hand, controls);
  };
  redraw();
  content.prepend(score, draw);
  content.append(interactive);
  return [strip, element("p", status, "game-status"), content];
}

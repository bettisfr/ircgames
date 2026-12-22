import { t } from "../../js/i18n.js";
import { seatRound } from "../../js/ui/seats.js";
import { createFrenchBack } from "../../js/cards/french.js";
import { frenchCardFace, frenchHand } from "../french/hand-ui.js";
import { bettingBar, chipPile } from "../french/betting-ui.js";
import { legalActions, potTotal } from "../french/betting.js";
import { asView, MAX_EXCHANGE } from "./engine.js";

let sortBy = "suit";

export function render(variant, board, { seat, canPlay, players }, play, element) {
  const view = asView(variant, board, seat);
  const active = canPlay && view.turn === seat;
  const selected = [];
  const strip = element("div", "", "seat-strip board-seat-strip");
  strip.append(seatRound(players.map((name, other) => ({ name, count: view.bet.stacks[other], active: view.turn === other,
    flag: view.dealer === other ? element("span", "D") : null,
  })), players.length === 4 ? "↺" : "⇄").round);
  const content = element("section", "", "french-table poker-table");
  const opponents = element("div", "", "poker-opponents");
  players.forEach((name, other) => {
    if (other === seat) return;
    const player = element("section", "", "poker-opponent");
    player.append(element("strong", name), element("span", view.bet.folded[other] ? t("poker.folded") : `${view.bet.bets[other]}`));
    const row = element("div", "", "french-revealed");
    const shown = view.result?.shown[other];
    if (shown) shown.forEach(card => row.append(frenchCardFace(card)));
    else if (!view.bet.folded[other]) for (let n = 0; n < view.counts[other]; n++) row.append(createFrenchBack());
    player.append(row);
    opponents.append(player);
  });
  const community = element("div", "", "poker-community");
  view.community.forEach(card => community.append(frenchCardFace(card)));
  const table = element("div", "", "poker-center");
  table.append(community, chipPile(potTotal(view.bet), t("poker.pot"), element));
  const status = view.phase === "over" ? t("french.handOver") : view.turn === seat ? t("cards.yourTurn") : t("cards.theirTurn", { name: players[view.turn] });
  if (view.result) {
    const result = element("div", "", "french-score");
    view.result.won.forEach((value, index) => { if (value) result.append(element("strong", `${players[index]} +${value}`)); });
    table.append(result);
  }
  const own = element("div", "", "poker-own");
  const redraw = () => {
    const exchange = active && view.phase === "draw";
    own.replaceChildren(frenchHand({ cards: view.cards, selected, sortBy, disabled: !exchange,
      onToggle: card => {
        const i = selected.indexOf(card);
        if (i !== -1) selected.splice(i, 1); else if (selected.length < MAX_EXCHANGE) selected.push(card);
        redraw();
      }, onSort: by => { sortBy = by; redraw(); },
    }, element));
    if (exchange || (active && view.phase === "over")) {
      const button = element("button", t(exchange ? "poker.exchange" : "french.nextHand"));
      button.onclick = () => play(exchange ? { type: "draw", cards: [...selected] } : "deal");
      own.append(button);
    }
  };
  redraw();
  content.append(opponents, table, own);
  if (view.phase === "bet" && seat >= 0) content.append(bettingBar({ legal: active ? legalActions(view.bet, seat) : {},
    stack: view.bet.stacks[seat], pot: potTotal(view.bet), step: view.bet.blinds.small || view.bet.blinds.ante || 1,
    disabled: !active, onAction: play,
  }, element));
  return [strip, element("p", status, "game-status"), content];
}

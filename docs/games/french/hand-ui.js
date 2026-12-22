// The hand in the French card games: one card's face and name, and a hand where many
// cards can be chosen at once (to meld, to change in a draw), sorted by suit or rank.
// element is js/ui/controls.js's element(tag, text, classes).
import { createFrenchCardById } from "../../js/cards/french.js";
import { isJoker, rankOf, sortCards, suitOf } from "../../js/cards/french-deck.js";
import { t } from "../../js/i18n.js";

// The French card drag type: a JSON list of card ids, for the melds on the table.
export const DRAG_TYPE = "application/x-ircgames-cards";

// A card by suit and rank (a set's wild card may have no suit: then its rank alone).
export const frenchCardName = ({ suit, rank }) => suit === null ? t("french.rank", { rank })
  : t("french.card", { rank: t("french.rank", { rank }), suit: t("french.suit", { suit }) });
export const frenchCardLabel = id => isJoker(id) ? t("french.joker") : frenchCardName({ suit: suitOf(id), rank: rankOf(id) });

export function frenchCardFace(id, label = frenchCardLabel(id)) {
  const face = createFrenchCardById(id);
  face.classList.add("french-face");
  face.setAttribute("aria-label", label);
  return face;
}

// The hand: cards, the ids held; selected, those chosen; fresh, those just drawn;
// sortBy "suit" or "rank"; active, whether it is this player's turn; hint, what to do now; actions, the buttons for it;
// onToggle(card) when a card is chosen or let go, onSort(by) when the order changes.
// Chosen cards may be dragged (all of them, or the one dragged if it is not chosen).
export function frenchHand({ cards, selected = [], fresh = [], sortBy = "suit", disabled = false, active = !disabled, hint = "", actions = [],
  onToggle, onSort, draggable = false }, element) {
  const section = element("section", "", "card-hand french-hand");
  section.setAttribute("aria-label", t("french.hand"));
  const tools = element("div", "", "french-hand-tools");
  const sorting = element("div", "", "french-sort");
  sorting.setAttribute("role", "group");
  sorting.setAttribute("aria-label", t("french.sort"));
  for (const [by, key] of [["suit", "french.bySuit"], ["rank", "french.byRank"]]) {
    const option = element("button", t(key), "french-sort-option");
    option.type = "button";
    option.setAttribute("aria-pressed", String(sortBy === by));
    option.onclick = () => onSort?.(by);
    sorting.append(option);
  }
  const note = element("p", hint, `french-hint${active ? " french-hint-active" : ""}`);
  note.setAttribute("role", "status");
  const buttons = element("div", "", "french-actions");
  buttons.append(...actions);
  tools.append(sorting, note, buttons);

  const row = element("div", "", "french-hand-cards");
  for (const card of sortCards(cards, sortBy, { aceHigh: true })) {
    const chosen = selected.includes(card);
    const control = element("button", "", `card-action french-card-action${fresh.includes(card) ? " french-card-fresh" : ""}`);
    control.type = "button";
    control.dataset.card = card;
    control.setAttribute("aria-pressed", String(chosen));
    control.setAttribute("aria-label", frenchCardLabel(card));
    control.disabled = disabled;
    control.append(frenchCardFace(card));
    control.onclick = () => onToggle?.(card);
    if (draggable && !control.disabled) {
      control.draggable = true;
      control.ondragstart = event => {
        const moving = chosen ? selected : [card];
        event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(moving));
        event.dataTransfer.setData("text/plain", moving.join(","));
        event.dataTransfer.effectAllowed = "move";
      };
    }
    row.append(control);
  }
  section.append(tools, row);
  return section;
}

// The cards a drop carries, or null.
export function droppedCards(event) {
  try {
    const cards = JSON.parse(event.dataTransfer.getData(DRAG_TYPE) || "null");
    return Array.isArray(cards) && cards.length && cards.every(Number.isInteger) ? cards : null;
  } catch {
    return null;
  }
}

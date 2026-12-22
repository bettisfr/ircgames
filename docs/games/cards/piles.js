// Rubamazzo: each side's pile by the stock, face up, its top card in sight and its size
// on it; an empty pile is a dashed place. When the card chosen can steal, the other
// side's pile is a button.
import { createCardBack } from "../../js/cards/piacentine.js";
import { t } from "../../js/i18n.js";
import { cardFace, cardLabel } from "./faces.js";

// tops and counts per side; first: the side shown first (the player's own); label(side)
// its name; robbed: the side whose pile is being stolen (it is marked, then flies);
// onSteal: what stealing the other side's pile does, if the card chosen can.
export function stealPiles({ tops, counts, first, label, robbed = null, onSteal = null }, element) {
  const box = element("div", "", "card-steal-piles");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", t("cards.piles"));
  for (const side of [first, 1 - first]) {
    const count = counts?.[side] ?? 0;
    const top = tops?.[side] ?? null;
    const pile = element("figure", "", `card-steal-pile card-team-${"ab"[side]}`);
    const stack = element("div", "", "card-steal-stack");
    if (count && top !== null) {
      // A second card under the top one, a little offset, for a pile of more than one.
      if (count > 1) stack.append(createCardBack());
      const face = cardFace(top);
      face.classList.add("card-steal-top");
      if (side === robbed) face.classList.add("card-taken");
      stack.append(face, element("span", String(count), "card-steal-count"));
    } else stack.append(element("span", "", "card-steal-empty"));
    const name = label(side);
    const described = count && top !== null
      ? t("cards.pileTop", { name, count, card: cardLabel(top) }) : t("cards.pileEmpty", { name });
    if (onSteal && side !== first) {
      const control = element("button", "", "card-steal-button");
      control.type = "button";
      control.setAttribute("aria-label", `${t("cards.stealPile", { name })}: ${described}`);
      control.onclick = onSteal;
      control.append(stack);
      pile.append(control);
    } else {
      stack.setAttribute("role", "img");
      stack.setAttribute("aria-label", described);
      pile.append(stack);
    }
    pile.append(element("figcaption", name, "card-steal-name"));
    box.append(pile);
  }
  return box;
}

// One card as the page shows it: a face, a button, a face captioned with its player.
import { createCardFace, suits } from "../../js/cards/piacentine.js";
import { rank, suit } from "./rules.js";
import { t } from "../../js/i18n.js";

export function cardLabel(card) {
  return t("cards.card", { rank: t("cards.rank", { rank: rank(card) }), suit: suits[suit(card)].name });
}

export function cardFace(card) {
  const face = createCardFace(suits[suit(card)].id, rank(card));
  face.setAttribute("role", "img");
  face.setAttribute("aria-label", cardLabel(card));
  return face;
}

export function cardButton(card, onClick, element) {
  const control = element("button", "", "card-action");
  control.type = "button";
  control.setAttribute("aria-label", cardLabel(card));
  control.append(cardFace(card));
  control.onclick = onClick;
  return control;
}

export function trickLeaderFlag(element, key = "cards.trickLeader") {
  const flag = element("span", "", "card-lead-flag");
  flag.setAttribute("role", "img");
  flag.setAttribute("aria-label", t(key));
  flag.title = t(key);
  return flag;
}

// team: 0 or 1 in games played in pairs, coloring the caption with the team's color.
export function labeledCard(face, owner, element, leader = false, team = undefined) {
  const item = element("figure", "", `card-played${team === undefined ? "" : ` card-team-${"ab"[team]}`}`);
  const caption = element("figcaption", "", "muted");
  if (leader) caption.append(trickLeaderFlag(element));
  caption.append(element("span", owner));
  item.append(caption, face);
  return item;
}

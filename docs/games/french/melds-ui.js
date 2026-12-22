// A meld on the table (rummy games): a run or set as a row of cards, a wild card marked
// with the card it stands for. When it can take the cards chosen in the hand, a button
// shows where; a card dragged onto it lands there too.
// element is js/ui/controls.js's element(tag, text, classes).
import { t } from "../../js/i18n.js";
import { droppedCards, frenchCardFace, frenchCardLabel, frenchCardName } from "./hand-ui.js";

const shortRanks = [null, "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const suitSymbols = ["♥", "♦", "♣", "♠"];
// "9♠": a card in the least room.
export const shortCard = ({ suit, rank }) => `${shortRanks[rank]}${suit === null ? "" : suitSymbols[suit]}`;

// owner: the name of whose meld it is; badge: { text, className } for a meld worth
// telling apart (a burraco); ends: where the cards chosen may go now, each { at, as }:
// at "low" or "high" (a run), "set", or "wild" (in the place of its wild card), and as,
// the card a wild one would stand for there, which its button then says;
// onAttach(at): one of those tapped; onDrop(at, cards), if cards may be dropped: at
// "low" or "high" for a run, by the half they fall on, else null.
export function meldItem(meld, { owner, badge, ends = [], onAttach, onDrop }, element) {
  const item = element("li", "", `french-meld french-meld-${meld.type}${ends.length ? " french-meld-open" : ""}`);
  const kind = t(meld.type === "run" ? "french.run" : "french.set");
  item.setAttribute("aria-label", [kind, owner && t("french.meldOf", { name: owner }), badge?.text].filter(Boolean).join(" · "));
  const row = element("div", "", "french-meld-cards");
  meld.cards.forEach((card, position) => {
    const wild = meld.wild[position];
    const as = meld.represents[position];
    const label = wild ? t("french.wildAs", { card: frenchCardLabel(card), as: frenchCardName(as) }) : frenchCardLabel(card);
    const slot = element("span", "", `french-meld-card${wild ? " french-meld-wild" : ""}`);
    slot.append(frenchCardFace(card, label));
    if (wild) {
      const tag = element("span", shortCard(as),
        `french-wild-tag${as.suit !== null && as.suit < 2 ? " french-wild-red" : ""}`);
      tag.setAttribute("aria-hidden", "true");
      slot.append(tag);
    }
    row.append(slot);
  });
  if (badge) {
    item.classList.add(badge.className);
    row.append(element("span", badge.text, "french-meld-badge"));
  }
  const target = (at, key, sign = "+") => {
    const end = ends.find(item => item.at === at);
    if (!end) return [];
    const control = element("button", end.as ? shortCard(end.as) : sign, `french-attach french-attach-${at}${end.as ? " french-attach-as" : ""}`);
    control.type = "button";
    const name = end.as ? `${t(key)} · ${t("french.wildAs", { card: t("french.joker"), as: frenchCardName(end.as) })}` : t(key);
    control.setAttribute("aria-label", name);
    control.title = name;
    control.onclick = () => onAttach(at);
    return [control];
  };
  item.append(...target("low", "french.attachLow"), row, ...target("high", "french.attachHigh"),
    ...target("set", "french.attach"), ...target("wild", "french.takeWild", "⇄"));
  if (!onDrop) return item;
  // On a run, the half under the pointer says the end, and that side lights up.
  const half = event => {
    if (meld.type !== "run") return null;
    const box = row.getBoundingClientRect();
    return event.clientX < box.left + box.width / 2 ? "low" : "high";
  };
  const light = at => {
    item.classList.toggle("french-meld-drop", at !== undefined);
    item.classList.toggle("french-meld-drop-low", at === "low");
    item.classList.toggle("french-meld-drop-high", at === "high");
  };
  item.ondragover = event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    light(half(event));
  };
  item.ondragenter = event => { event.preventDefault(); light(half(event)); };
  // Passing from a card to the next one is not leaving the meld.
  item.ondragleave = event => { if (!item.contains(event.relatedTarget)) light(); };
  item.ondrop = event => {
    event.preventDefault();
    light();
    const cards = droppedCards(event);
    if (cards) onDrop(half(event), cards);
  };
  return item;
}

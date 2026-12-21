// The melds on the table (rummy games): each run or set as a row of cards, a wild card
// marked with the card it stands for, its owner's name; when cards may be attached, a
// meld takes them by a tap (the cards chosen in the hand) or a drop, and a run says at
// which end. element is js/ui/controls.js's element(tag, text, classes).
import { t } from "../../js/i18n.js";
import { droppedCards, frenchCardFace, frenchCardLabel, frenchCardName } from "./hand-ui.js";

const shortRank = rank => [null, "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][rank];
const suitSymbols = ["♥", "♦", "♣", "♠"];

// melds: as on the table (melds.js, each with its owner); players: names by seat;
// canAttach(index): whether the cards chosen may go on this meld now; onAttach(index,
// at, cards): at "low" or "high" for a run (null for a set), cards those dropped, or
// null for those chosen in the hand.
export function meldArea({ melds, players = [], canAttach = () => false, onAttach }, element) {
  const section = element("section", "", "french-melds");
  section.setAttribute("aria-label", t("french.melds"));
  if (!melds.length) {
    section.append(element("p", t("french.noMelds"), "french-melds-empty muted"));
    return section;
  }
  const list = element("ul", "", "french-meld-list");
  melds.forEach((meld, index) => list.append(meldItem(meld, index, { players, open: Boolean(onAttach) && canAttach(index), onAttach }, element)));
  section.append(list);
  return section;
}

function meldItem(meld, index, { players, open, onAttach }, element) {
  const item = element("li", "", `french-meld french-meld-${meld.type}`);
  item.dataset.index = index;
  const owner = players[meld.owner];
  const kind = t(meld.type === "run" ? "french.run" : "french.set");
  item.setAttribute("aria-label", owner ? `${kind} · ${t("french.meldOf", { name: owner })}` : kind);
  if (owner) item.append(element("span", owner, `french-meld-owner card-team-${"ab"[meld.owner % 2]}`));
  const row = element("div", "", "french-meld-cards");
  row.style.setProperty("--french-count", meld.cards.length);
  meld.cards.forEach((card, position) => {
    const wild = meld.wild[position];
    const as = meld.represents[position];
    const label = wild ? t("french.wildAs", { card: frenchCardLabel(card), as: frenchCardName(as) }) : frenchCardLabel(card);
    const slot = element("span", "", `french-meld-card${wild ? " french-meld-wild" : ""}`);
    slot.append(frenchCardFace(card, label));
    if (wild) {
      const tag = element("span", `${shortRank(as.rank)}${as.suit === null ? "" : suitSymbols[as.suit]}`,
        `french-wild-tag${as.suit !== null && as.suit < 2 ? " french-wild-red" : ""}`);
      tag.setAttribute("aria-hidden", "true");
      slot.append(tag);
    }
    row.append(slot);
  });
  if (!open) {
    item.append(row);
    return item;
  }
  item.classList.add("french-meld-open");
  // A set takes cards anywhere; a run at either end: a button at each.
  const target = (at, key) => {
    const control = element("button", "+", `french-attach french-attach-${at ?? "set"}`);
    control.type = "button";
    control.setAttribute("aria-label", t(key));
    control.title = t(key);
    control.onclick = () => onAttach(index, at, null);
    return control;
  };
  if (meld.type === "run") item.append(target("low", "french.attachLow"), row, target("high", "french.attachHigh"));
  else item.append(row, target(null, "french.attach"));
  item.ondragover = event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    item.classList.add("french-meld-drop");
  };
  item.ondragleave = () => item.classList.remove("french-meld-drop");
  item.ondrop = event => {
    event.preventDefault();
    item.classList.remove("french-meld-drop");
    const cards = droppedCards(event);
    if (!cards) return;
    // On a run, the half where the cards fall says the end.
    const box = row.getBoundingClientRect();
    const at = meld.type === "run" ? (event.clientX < box.left + box.width / 2 ? "low" : "high") : null;
    onAttach(index, at, cards);
  };
  return item;
}

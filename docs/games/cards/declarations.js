// Accusi: the deal's declarations, in the row of notes under the table; each glows for
// a few seconds from when this tab first sees it (kept across reloads).
import { suits } from "../../js/cards/piacentine.js";
import { t } from "../../js/i18n.js";

const declarationMs = 6000;
const seenKey = "ircgames-accusi-seen";
const declarationSeen = new Map((() => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(seenKey) || "[]");
    return Array.isArray(stored) ? stored.filter(([key, time]) => typeof key === "string" && Number.isFinite(time)) : [];
  } catch {
    return [];
  }
})());
function rememberSeen(key, time) {
  declarationSeen.set(key, time);
  try {
    sessionStorage.setItem(seenKey, JSON.stringify([...declarationSeen].slice(-40)));
  } catch {
    // Without storage a reload shows the declaration again.
  }
}

const accusoText = ([type, value, points, missing]) => `${type === 0
  ? t("cards.napoletana", { suit: suits[value].name })
  : t("cards.sameRank", { rank: value, count: points, missing: suits[missing]?.name })} (${points})`;

// Every declaration of the deal, for as long as it lasts: one entry per player who
// declared, for the row of notes under the table; null if none.
// A declaration made in the last few seconds glows for a while, so it is noticed.
export function accusiList({ accusi, number, seat, players, teamsMode }, element) {
  const now = Date.now();
  const made = (accusi ?? []).map((list, index) => [index, list ?? []]).filter(([, list]) => list.length);
  if (!made.length) return null;
  const box = element("div", "", "card-accusi-list");
  box.append(element("span", t("cards.accusi"), "card-accusi-label"));
  for (const [index, list] of made) {
    const entry = element("span", "", `card-accuso${teamsMode ? ` card-team-${"ab"[index % 2]}` : ""}`);
    entry.append(element("strong", index === seat ? t("chat.you") : players[index]), " ", list.map(accusoText).join(", "));
    const seen = list.map(item => {
      const key = `${number}:${index}:${JSON.stringify(item)}`;
      if (!declarationSeen.has(key)) rememberSeen(key, now);
      return declarationSeen.get(key);
    });
    const age = now - Math.max(...seen);
    if (age < declarationMs) {
      entry.classList.add("card-accuso-new");
      entry.style.animationDelay = `-${age}ms`;
    }
    box.append(entry);
  }
  return box;
}

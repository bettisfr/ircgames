// Accusi: the deal's declarations, in the row of notes under the table; each glows for
// a few seconds from when this tab first sees it (kept across reloads).
import { suits } from "../../js/cards/piacentine.js";
import { t } from "../../js/i18n.js";

const declarationMs = 6000;
let panelState;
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
// declared. Keep the summary visible even before the first declaration.
// A declaration made in the last few seconds glows for a while, so it is noticed.
export function accusiList({ accusi, number, seat, players, teamsMode, trick }, element) {
  const now = Date.now();
  const made = (accusi ?? []).map((list, index) => [index, list ?? []]).filter(([, list]) => list.length);
  const count = made.reduce((total, [, list]) => total + list.length, 0);
  const deal = JSON.stringify([players, number, seat]);
  const box = element("details", "", "card-accusi-list");
  const previous = panelState?.deal === deal ? panelState : null;
  const announced = previous ? count > previous.count : trick === 0 && count > 0;
  const autoTrick = announced ? trick : previous?.autoTrick;
  const expired = autoTrick !== undefined && autoTrick !== trick;
  box.open = announced || (!expired && Boolean(previous?.box.open));
  panelState = { deal, count, box, autoTrick: expired ? undefined : autoTrick };
  box.append(element("summary", `${t("cards.accusi")} (${count})`));
  if (!count) box.append(element("p", t("cards.noAccusi"), "muted"));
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

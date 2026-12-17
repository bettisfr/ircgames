// Accusi: each declaration shows for a few seconds from when this tab first sees it
// (kept across reloads), so one made later in the deal shows alone.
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

// The note of the declarations still fresh, or null; it removes itself once faded.
export function declarationsNote({ accusi, number, seat, players, teamsMode }, element) {
  const now = Date.now();
  const seenAt = (index, item) => declarationSeen.get(`${number}:${index}:${JSON.stringify(item)}`);
  const fresh = (accusi ?? []).map((list, index) => [index, (list ?? []).filter(item => {
    const key = `${number}:${index}:${JSON.stringify(item)}`;
    if (!declarationSeen.has(key)) rememberSeen(key, now);
    return now - declarationSeen.get(key) < declarationMs;
  })]).filter(([, list]) => list.length);
  if (!fresh.length) return null;
  const line = element("div", "", "card-accusi");
  const firstSeen = Math.min(...fresh.flatMap(([index, list]) => list.map(item => seenAt(index, item))));
  line.style.animationDelay = `-${Math.round(now - firstSeen)}ms`;
  line.append(element("span", t("cards.accusi"), "card-accusi-label"));
  for (const [index, list] of fresh) {
    const entry = element("span", "", `card-accuso${teamsMode ? ` card-team-${"ab"[index % 2]}` : ""}`);
    entry.append(element("strong", index === seat ? t("chat.you") : players[index]), " ",
      list.map(([type, value, points, missing]) => `${type === 0
        ? t("cards.napoletana", { suit: suits[value].name })
        : t("cards.sameRank", { rank: value, count: points, missing: suits[missing]?.name })} (${points})`).join(", "));
    line.append(entry);
  }
  // Redraw once it has faded, so it leaves the page even if nothing else happens.
  setTimeout(() => { if (line.isConnected) line.remove(); }, declarationMs - (now - firstSeen));
  return line;
}

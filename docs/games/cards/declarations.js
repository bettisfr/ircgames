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

export const accusoText = ([type, value, points, missing]) => `${type === 0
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
  const box = element("details", "", "card-accusi-list card-sweeps-counter");
  const previous = panelState?.deal === deal ? panelState : null;
  const announced = previous ? count > previous.count : trick === 0 && count > 0;
  const autoTrick = announced ? trick : previous?.autoTrick;
  const expired = autoTrick !== undefined && autoTrick !== trick;
  box.open = announced || (!expired && Boolean(previous?.box.open));
  panelState = { deal, count, box, autoTrick: expired ? undefined : autoTrick };
  const label = `${t("cards.accusi")} (${count})`;
  const summary = element("summary", "", "card-accusi-toggle");
  summary.setAttribute("aria-label", label);
  summary.title = label;
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const drawing = document.createElementNS(icon.namespaceURI, "path");
  drawing.setAttribute("d", "M5 18H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h6M9 20H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M12 8h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Zm3.5 4-2 3 2 3 2-3-2-3Z");
  icon.append(drawing);
  const badge = element("span", String(count), "card-accusi-count");
  badge.setAttribute("aria-hidden", "true");
  summary.append(icon, badge);
  box.append(summary);
  const panel = element("div", "", "card-accusi-panel");
  box.append(panel);
  panel.append(element("strong", t("cards.accusi"), "card-sweeps-title"));
  if (!count) panel.append(element("p", t("cards.noAccusi"), "muted"));
  for (const [index, list] of made) {
    const entry = element("div", "", `card-sweeps-side card-accusi-side card-team-${"ab"[index % 2]}${index === seat ? " card-sweeps-own" : ""}`);
    const details = element("div", "", "card-accusi-description");
    details.append(element("span", index === seat ? t("chat.you") : players[index], "card-sweeps-name"),
      ...list.map(item => element("span", accusoText(item), "card-accusi-detail")));
    entry.append(details, element("strong", String(list.reduce((sum, item) => sum + item[2], 0)), "card-sweeps-value"));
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
    panel.append(entry);
  }
  return box;
}

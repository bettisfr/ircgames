// The match line of a card game scored per player (traversone): each player's points,
// from your own seat round the table, the cards each has taken this deal beside them.
// The fewest points lead (they win): that player's points are marked.
import { t } from "../../js/i18n.js";
import { lowest } from "./traversone.js";

export function playerScores({ totals, captured, seat, players, order }, element) {
  const list = element("span", "", "card-match-points card-match-players");
  const ahead = totals.some(Boolean) ? lowest(totals) : null;
  for (const index of order ?? totals.keys()) {
    const item = element("span", "", `card-match-player${index === seat ? " card-match-own" : ""}${index === ahead ? " card-match-ahead" : ""}`);
    const name = element("span", index === seat ? t("chat.you") : players[index], "card-match-name");
    name.title = players[index];
    item.append(name, element("span", String(totals[index]), "card-match-total"));
    if (captured) item.append(element("span", `(${captured[index]})`, "card-match-captured"));
    list.append(item);
  }
  return list;
}

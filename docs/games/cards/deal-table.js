// A deal over: its points item by item, in a table where the cards lay, one column
// per side, each point beside the count it comes from.
import { bestOfMatch, fishing } from "./rules.js";
import { t } from "../../js/i18n.js";
import { cardFace, cardLabel } from "./faces.js";
import { accusoText } from "./declarations.js";
import { perPlayerKinds, sideOf } from "./scoring.js";
import { dealRows } from "./traversone.js";

export function dealTable(kind, { breakdown, tally, won, sweepCards, declared, last, players, seat, label, teamsMode }, element) {
  const isFishing = fishing(kind);
  // Tressette counts the cards in thirds: 29 thirds are 9⅔, worth 9 points.
  const thirds = value => `${Math.floor(value / 3) || ""}${["", "⅓", "⅔"][value % 3]}` || "0";
  // A side's color: two sides (players or teams); each player for themselves has none.
  const sideClass = side => breakdown.length === 2 ? `card-team-${"ab"[side]}` : "card-player";
  const rows = perPlayerKinds.has(kind) ? dealRows(breakdown, tally)
    : isFishing
    ? ["cards", "coins", "settebello", "primiera", "sweeps", "reBello"].slice(0, breakdown[0].length).map((item, index) => {
      // The count behind the point, where there is one: cards, coins, primiera.
      const counted = { cards: 0, coins: 1, primiera: 2 }[item];
      return { item, cells: breakdown.map((line, side) => {
        const count = tally?.[side]?.[counted];
        return [counted !== undefined && count !== undefined ? String(count || "–") : "", line[index]];
      }) };
    })
    : kind === "briscola"
      ? [{ item: "points", cells: breakdown.map(([points]) => ["", points]) }]
      : [{ item: "cards", cells: breakdown.map(([points], side) => tally
        ? [thirds(tally[side][1]), points - tally[side][2]] : ["", points]) },
        ...(tally ? [{ item: "lastTrick", cells: tally.map(([, , last]) => ["", last]) }] : []),
        ...(breakdown[0].length === 2 ? [{ item: "accusi", cells: breakdown.map(([, declared]) => ["", declared]) }] : [])];
  const grid = element("table", "", `card-deal-table${breakdown.length > 2 ? " card-deal-players" : ""}`);
  grid.append(element("caption", t("cards.dealScore")));
  const head = element("tr");
  head.append(element("th", ""), ...breakdown.map((_, side) => {
    const cell = element("th", label(side), sideClass(side));
    cell.scope = "col";
    return cell;
  }));
  const showDetails = (item, side, points, trigger) => {
    const dialog = element("dialog", "", "card-points-dialog");
    const title = element("h2", `${t(`cards.item.${item}`)} · ${label(side)} `);
    title.append(element("span", String(points), `card-points-title-score ${sideClass(side)}`));
    title.id = "card-points-title";
    dialog.setAttribute("aria-labelledby", title.id);
    dialog.append(title);
    let cards = [...(won?.[side] ?? [])];
    const prime = [16, 12, 13, 14, 15, 18, 21, 10, 10, 10];
    const values = kind === "briscola" ? [11, 0, 10, 0, 0, 0, 0, 2, 3, 4] : [1, 1 / 3, 1 / 3, 0, 0, 0, 0, 1 / 3, 1 / 3, 1 / 3];
    if (item === "coins") cards = cards.filter(card => Math.floor(card / 10) === 0);
    if (item === "settebello" || item === "reBello") cards = cards.filter(card => card === (item === "settebello" ? 6 : 9));
    if (item === "primiera") cards = [0, 1, 2, 3].flatMap(suit => {
      const suited = cards.filter(card => Math.floor(card / 10) === suit);
      return suited.length ? [suited.reduce((a, b) => prime[a % 10] >= prime[b % 10] ? a : b)] : [];
    });
    if (item === "points" || (item === "cards" && !isFishing)) cards = cards.filter(card => values[card % 10]);
    // Sweeps: one row each, the card played and the cards it swept.
    const sweeps = item === "sweeps" && sweepCards ? sweepCards[side].map((sweep, index) => ({
      title: t("cards.detail.sweep", { number: index + 1 }), cards: sweep, played: true })) : null;
    // Declarations: one row each, who made it and what it is, then its cards.
    const groups = sweeps ?? (item !== "accusi" ? null : (declared ?? []).flatMap((list, index) => index % 2 !== side ? [] : (list ?? []).map(accuso => {
      const [type, value, count, missing] = accuso;
      return {
        title: `${index === seat ? t("chat.you") : players?.[index] ?? label(side)} · ${accusoText(accuso)}`,
        cards: type === 0 ? [value * 10, value * 10 + 1, value * 10 + 2] : [0, 1, 2, 3].filter(suit => count === 4 || suit !== missing).map(suit => suit * 10 + value - 1),
      };
    })));
    if (groups) cards = [];
    if (item === "sweeps") cards = [];
    if (item === "lastTrick") cards = last && sideOf(last[0], breakdown.length) === side ? last.slice(1, 1 + (players?.length ?? (teamsMode ? 4 : 2))) : [];
    if (item === "cappotto") cards = [];
    const fan = element("div", "", "card-points-cards");
    cards.forEach((card, index) => {
      const figure = element("figure");
      const face = cardFace(card);
      face.setAttribute("aria-label", cardLabel(card));
      const value = item === "primiera" ? prime[card % 10] : item === "points" || (item === "cards" && !isFishing) ? values[card % 10] : null;
      figure.append(face);
      if (item === "lastTrick") figure.append(element("figcaption", index === seat ? t("chat.you") : players?.[index] ?? label(index % 2), "card-points-player"));
      if (value !== null) figure.append(element("figcaption", value === 1 / 3 ? "⅓" : String(value)));
      fan.append(figure);
    });
    if (groups) {
      for (const group of groups) {
        const row = element("div", "", "card-points-group");
        const cardsRow = element("div", "", "card-points-cards");
        cardsRow.append(...group.cards.flatMap((card, index) => {
          const figure = element("figure");
          const face = cardFace(card);
          face.setAttribute("aria-label", cardLabel(card));
          figure.append(face);
          // A sweep: the card played, an arrow, the cards it took.
          if (!group.played || index !== 0) return [figure];
          const arrow = element("span", "→", "card-points-arrow");
          arrow.setAttribute("aria-label", t("cards.took"));
          return [figure, arrow];
        }));
        row.append(element("p", group.title, "card-points-group-title"), cardsRow);
        dialog.append(row);
      }
    } else dialog.append(fan);
    if (["total", "primiera", "cappotto"].includes(item) || (item === "sweeps" && !sweeps)) {
      dialog.append(element("p", t(`cards.detail.${item}`, { points })));
    }
    const close = element("button", "×", "card-points-close");
    close.setAttribute("aria-label", t("cards.detail.close"));
    close.onclick = () => dialog.close();
    dialog.append(close);
    dialog.addEventListener("close", () => { dialog.remove(); if (trigger.isConnected) trigger.focus(); });
    document.body.append(dialog);
    dialog.showModal();
  };
  const line = (name, cells, classes = "", item) => {
    const row = element("tr", "", classes);
    const heading = element("th", name);
    heading.scope = "row";
    // An empty count keeps the points in one column down the table.
    row.append(heading, ...cells.map(([count, points], side) => {
      const cell = element("td");
      if (count) cell.append(element("span", count, "card-deal-count"));
      const value = element("strong", String(points));
      if (won) {
        const button = element("button", "", "card-points-button");
        button.type = "button";
        button.setAttribute("aria-label", `${name} · ${label(side)}: ${points}`);
        button.append(value);
        button.onclick = () => showDetails(item, side, points, button);
        cell.append(button);
      } else cell.append(value);
      return cell;
    }));
    return row;
  };
  grid.append(head, ...rows.map(({ item, cells }) => line(t(`cards.item.${item}`), cells, "", item)));
  // Briscola's points are already the total, and rubamazzo's and scopa d'assi's the
  // deal won: no total row for a best-of match.
  if (!bestOfMatch(kind)) grid.append(line(t("cards.item.total"), breakdown.map(points =>
    ["", points.reduce((sum, value) => sum + value, 0)]), "card-deal-total", "total"));
  return grid;
}

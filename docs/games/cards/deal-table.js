// A deal over: its points item by item, in a table where the cards lay, one column
// per side, each point beside the count it comes from.
import { fishing } from "./rules.js";
import { t } from "../../js/i18n.js";

export function dealTable(kind, { breakdown, tally, label, teamsMode }, element) {
  const isFishing = fishing(kind);
  // Tressette counts the cards in thirds: 29 thirds are 9⅔, worth 9 points.
  const thirds = value => `${Math.floor(value / 3) || ""}${["", "⅓", "⅔"][value % 3]}` || "0";
  const rows = isFishing
    ? ["cards", "coins", "settebello", "primiera", "sweeps", "reBello"].slice(0, breakdown[0].length).map((item, index) => {
      // The count behind the point, where there is one: cards, coins, primiera.
      const counted = { cards: 0, coins: 1, primiera: 2 }[item];
      return { item, cells: breakdown.map((line, side) => {
        const count = tally?.[side]?.[counted];
        return [counted !== undefined && count !== undefined ? String(count || "–") : "", line[index]];
      }) };
    })
    : kind === "briscola"
      ? [...(tally ? [{ item: "cardsTaken", cells: tally.map(([count]) => ["", count]) }] : []),
        { item: "points", cells: breakdown.map(([points]) => ["", points]) }]
      : [{ item: "cards", cells: breakdown.map(([points], side) => tally
        ? [thirds(tally[side][1]), points - tally[side][2]] : ["", points]) },
        ...(tally ? [{ item: "lastTrick", cells: tally.map(([, , last]) => ["", last]) }] : []),
        ...(breakdown[0].length === 2 ? [{ item: "accusi", cells: breakdown.map(([, declared]) => ["", declared]) }] : [])];
  const grid = element("table", "", "card-deal-table");
  grid.append(element("caption", t("cards.dealScore")));
  const head = element("tr");
  head.append(element("th", ""), ...breakdown.map((_, side) => {
    const cell = element("th", label(side), teamsMode ? `card-team-${"ab"[side]}` : "");
    cell.scope = "col";
    return cell;
  }));
  const line = (name, cells, classes = "") => {
    const row = element("tr", "", classes);
    const heading = element("th", name);
    heading.scope = "row";
    // An empty count keeps the points in one column down the table.
    row.append(heading, ...cells.map(([count, points]) => {
      const cell = element("td");
      cell.append(element("span", count, "card-deal-count"), element("strong", String(points)));
      return cell;
    }));
    return row;
  };
  grid.append(head, ...rows.map(({ item, cells }) => line(t(`cards.item.${item}`), cells)));
  // Briscola's points are already the total.
  if (kind !== "briscola") grid.append(line(t("cards.item.total"), breakdown.map(points =>
    ["", points.reduce((sum, value) => sum + value, 0)]), "card-deal-total"));
  return grid;
}

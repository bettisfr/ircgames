import { t } from "../../js/i18n.js";
import { colorResult, winText } from "../../js/ui/result.js";
import { button, labelWithIcon } from "../../js/ui/controls.js";
import { seatRound } from "../../js/ui/seats.js";
import { fleet, fleetShip, navalMarker } from "./piece.js";
import { lastShip, placement, randomFleet, revealedFleet, shipMarks, turnShip } from "./rules.js";

const shipName = mark => t(`naval.${fleet[shipMarks.indexOf(mark.toUpperCase())].id}`);
const shipCells = (grid, mark) => [...grid].flatMap((value, i) => value.toUpperCase() === mark ? [i] : []);
const coordinate = i => `${String.fromCharCode(65 + i % 10)}${Math.floor(i / 10) + 1}`;

function boardGrid(grid, target, element, fleetGrid = grid) {
  const wrap = element("section", "", `naval-grid-wrap ${target ? "naval-target" : "naval-own"}`);
  const label = t(target ? "naval.target" : "naval.own");
  wrap.append(element("h2", label));
  const frame = element("div", "", "naval-frame");
  const board = element("div", "", "naval-grid");
  board.setAttribute("role", "group");
  board.setAttribute("aria-label", label);
  for (let i = 0; i < 10; i++) {
    const column = element("span", String.fromCharCode(65 + i), "naval-column-coord");
    const row = element("span", String(i + 1), "naval-row-coord");
    column.style.gridColumn = i + 2;
    row.style.gridRow = i + 2;
    frame.append(column, row);
  }
  const controls = [];
  [...grid].forEach((value, i) => {
    const control = element("button", "", "naval-cell");
    control.type = "button";
    control.dataset.cell = String(i);
    control.disabled = true;
    control.style.gridColumn = i % 10 + 1;
    control.style.gridRow = Math.floor(i / 10) + 1;
    const ship = /[A-Ea-e]/.test(value);
    const hit = value === "x" || /[a-e]/.test(value) || (target && ship);
    const miss = value === "-";
    const caption = ship ? `${shipName(value)}${hit ? `, ${t(target ? "naval.sunk" : "naval.hit")}` : ""}` : t(hit ? "naval.hit" : miss ? "naval.miss" : target ? "naval.unknown" : "naval.water");
    control.setAttribute("aria-label", `${coordinate(i)}: ${caption}`);
    if (ship) control.classList.add("naval-ship-cell");
    if (hit || miss) {
      const marker = navalMarker(hit);
      marker.removeAttribute("aria-label");
      marker.setAttribute("aria-hidden", "true");
      control.append(marker);
    }
    controls.push(control);
    board.append(control);
  });
  for (const mark of shipMarks) {
    const cells = shipCells(fleetGrid, mark);
    if (!cells.length) continue;
    const vertical = cells[1] - cells[0] === 10;
    const afloat = target && !grid.includes(mark);
    const sunk = target ? !afloat : cells.every(i => grid[i] === mark.toLowerCase());
    const ship = element("span", "", `naval-ship-overlay${vertical ? " naval-ship-vertical" : ""}${afloat ? " naval-ship-revealed" : ""}`);
    ship.style.gridColumn = `${cells[0] % 10 + 1} / span ${vertical ? 1 : cells.length}`;
    ship.style.gridRow = `${Math.floor(cells[0] / 10) + 1} / span ${vertical ? cells.length : 1}`;
    ship.style.setProperty("--ship-size", cells.length);
    ship.setAttribute("aria-hidden", "true");
    ship.append(fleetShip(fleet[shipMarks.indexOf(mark)].id, sunk));
    board.append(ship);
  }
  frame.append(board);
  wrap.append(frame);
  return { wrap, board, controls };
}

let vertical = false;
export function render(view, { seat, canPlay, players }, play, element) {
  const active = view.active === seat;
  const placing = view.phase === "place";
  const finished = view.winner !== null;
  const placed = [...shipMarks].filter(mark => view.own.includes(mark)).length;
  const ship = fleet[placed];
  const message = finished ? winText(seat, view.winner, t("cards.wins", { name: players[view.winner] }))
    : placing ? active ? ship ? t("naval.place", { ship: shipName(shipMarks[placed]), size: ship.size }) : t("naval.confirmHint")
      : t("naval.waitPlace", { name: players[view.active] })
    : active ? t("naval.fire") : t("naval.waitFire", { name: players[view.active] });
  const status = element("p", message, `game-status${finished ? "" : active ? " your-turn" : " waiting-turn"}`);
  status.setAttribute("role", "status");
  // While firing, the lit player says whose turn it is: the line is for screen readers.
  if (!finished && !placing) status.classList.add("game-status-quiet");
  colorResult(status, seat, view.winner);
  // The players, with the ships each has afloat once the shooting starts.
  const mine = seat === 1 ? 1 : 0;
  const strip = element("div", "", "seat-strip board-seat-strip naval-seats");
  const { round, items } = seatRound([mine, 1 - mine].map(index => {
    const afloat = [...shipMarks].filter(mark => index === mine ? view.own.includes(mark) : !view.enemy.toUpperCase().includes(mark)).length;
    return { name: index === seat ? t("chat.you") : players[index], title: players[index], active: !finished && view.active === index,
      ...(placing ? {} : { count: t("naval.afloat", { count: afloat }), countLabel: t("naval.afloat", { count: afloat }) }) };
  }), "⇄");
  // "5 ships afloat": on small screens the number alone.
  if (!placing) for (const item of items) {
    const count = item.querySelector(".seat-count");
    const [number, ...words] = count.textContent.split(" ");
    count.replaceChildren(number, element("span", words.join(" "), "naval-afloat-words"));
  }
  strip.append(round, status);
  const boards = element("div", "", `naval-grids${placing ? " naval-placing" : ""}`);
  const own = boardGrid(view.own, false, element);
  const target = boardGrid(view.enemy, true, element, finished ? revealedFleet(view) ?? view.enemy : view.enemy);
  if (!placing) boards.append(target.wrap);
  boards.append(own.wrap);
  if (!placing) {
    target.controls.forEach((control, i) => {
      control.disabled = !canPlay || !active || finished || view.enemy[i] !== ".";
      control.onclick = () => play(i);
    });
  }
  const nodes = [strip, boards];
  if (placing && active) {
    const tools = element("div", "", "naval-tools");
    const rotate = element("button", "", "naval-rotate");
    rotate.type = "button";
    rotate.disabled = !canPlay || !ship;
    // The last ship placed can be turned; once the fleet is complete, any of them.
    const turnable = ship ? lastShip(view.own) : [...view.own].flatMap((value, i) => value === "." ? [] : [i]);
    const turned = i => turnShip(view.own, view.own[i]);
    // The preferred orientation first, the other one when the ship does not fit that way.
    const orientation = start => [vertical, !vertical].find(v => placement(view.own, start, v) !== null);
    function updatePlacement() {
      labelWithIcon(rotate, t(vertical ? "naval.vertical" : "naval.horizontal"), "again");
      rotate.title = t("naval.rotate");
      rotate.setAttribute("aria-pressed", String(vertical));
      own.controls.forEach((control, i) => {
        const flip = turnable.includes(i);
        const v = orientation(i);
        control.disabled = !canPlay || (flip ? turned(i) === null : !ship || v === undefined);
        control.onclick = () => {
          if (flip && ship) { const [first, second] = turnable; vertical = second - first !== 10; play("flip"); }
          else if (flip) play(["fleet", turned(i)]);
          else { vertical = orientation(i) ?? vertical; play([i, vertical]); }
        };
        if (flip) control.title = t("naval.flip");
      });
    }
    let hovered = null;
    function mark(cells, cls) { for (const i of cells) own.controls[i].classList.add(cls); }
    function preview(start) {
      hovered = start;
      own.controls.forEach(control => control.classList.remove("naval-preview", "naval-preview-invalid"));
      if (start === null || !canPlay) return;
      if (turnable.includes(start)) {
        const flipped = turned(start);
        if (flipped) mark(shipCells(flipped, view.own[start]), "naval-preview");
        return;
      }
      if (!ship) return;
      const v = orientation(start);
      const cells = [];
      for (let k = 0; k < ship.size; k++) {
        const row = Math.floor(start / 10) + ((v ?? vertical) ? k : 0), column = start % 10 + ((v ?? vertical) ? 0 : k);
        if (row > 9 || column > 9) break;
        cells.push(row * 10 + column);
      }
      mark(cells, v === undefined ? "naval-preview-invalid" : "naval-preview");
    }
    const cellAt = event => {
      const box = own.board.getBoundingClientRect();
      const column = Math.floor((event.clientX - box.left) / box.width * 10);
      const row = Math.floor((event.clientY - box.top) / box.height * 10);
      return column >= 0 && column < 10 && row >= 0 && row < 10 ? row * 10 + column : null;
    };
    own.board.addEventListener("pointermove", event => {
      const start = cellAt(event);
      if (start !== hovered) preview(start);
    });
    // A finger shows the ship under it, drags it about and leaves it where it is lifted.
    let pressed = null;
    let dragged = false;
    own.board.addEventListener("pointerdown", event => {
      dragged = false;
      pressed = event.pointerType === "mouse" ? null : cellAt(event);
      if (pressed !== null) preview(pressed);
    });
    own.board.addEventListener("pointerup", event => {
      if (pressed === null) return;
      const end = cellAt(event);
      dragged = end !== pressed;
      pressed = null;
      if (dragged && end !== null && !turnable.includes(end) && !own.controls[end].disabled) own.controls[end].onclick();
    });
    own.board.addEventListener("pointercancel", () => { pressed = null; preview(null); });
    // The click that follows a drag belongs to the cell where it began.
    own.board.addEventListener("click", event => { if (dragged) { dragged = false; event.stopPropagation(); event.preventDefault(); } }, true);
    own.board.addEventListener("pointerleave", () => preview(null));
    own.board.addEventListener("focusin", event => preview(Number(event.target.dataset.cell)));
    own.board.addEventListener("focusout", () => preview(null));
    const turn = () => { vertical = !vertical; updatePlacement(); preview(hovered); };
    rotate.onclick = turn;
    // Right click (a long press on touch screens) or R turns the ship about to be placed.
    own.board.addEventListener("contextmenu", event => { event.preventDefault(); if (canPlay && ship) turn(); });
    own.board.addEventListener("keydown", event => {
      if (event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey && !event.altKey && canPlay && ship) turn();
    });
    updatePlacement();
    const random = button(t("naval.random"), "refresh", () => play(["fleet", randomFleet()]), { disabled: !canPlay });
    random.classList.add("naval-random");
    const undo = button(t("naval.undo"), "back", () => play("undo"), { disabled: !canPlay || placed === 0 });
    undo.classList.add("naval-undo");
    const confirm = button(t("naval.confirm"), "save", () => play("confirm"), { disabled: !canPlay || placed !== fleet.length, primary: true });
    confirm.classList.add("naval-confirm");
    tools.append(rotate, random, undo, confirm);
    nodes.push(tools);
    const touch = matchMedia("(pointer: coarse)").matches;
    nodes.push(element("p", t(!ship ? touch ? "naval.touchTurnAny" : "naval.turnAnyHint"
      : touch ? placed ? "naval.touchTurn" : "naval.touchPlace" : placed ? "naval.flipHint" : "naval.turnHint"), "naval-hint"));
  }
  return nodes;
}

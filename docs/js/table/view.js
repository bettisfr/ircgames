import { seatRound } from "../ui/seats.js";
import { botLevels } from "./bots.js";
import { gamePreview } from "../game-art.js";
import { button, element, labelWithIcon } from "../ui/controls.js";
import { modeLabel, t } from "../i18n.js";

export const seatArrivalMs = 1800;
const teamName = team => t("table.team", { team });

function openTeamSeats(players, team) {
  return players.filter((player, seat) => !player && seat % 2 === team).length;
}

function teamButtons(players, choose, ready) {
  const controls = element("div", "", "room-team-actions");
  [0, 1].forEach(team => {
    const vacancies = openTeamSeats(players, team);
    const name = teamName(team);
    const join = button(t("table.joinTeam", { team: name }), "enter", () => choose(team), { disabled: !ready || !vacancies });
    const open = t("table.seatsOpen", { count: vacancies });
    join.setAttribute("aria-label", `${t("table.joinTeam", { team: name })}, ${open}`);
    const option = element("div", "", "room-team-option");
    option.append(join, element("span", vacancies ? open : t("table.full"), "muted"));
    controls.append(option);
  });
  return controls;
}

// How to play, with the table's own rules filled in (such as the points to win).
function rulesSummary(gameId, game, options) {
  const rules = element("section", "", "table-rules");
  const chosen = game.chooseOptions(options) ?? {};
  let text = t(`rules.${gameId}`, chosen);
  // A single deal: the game's own sentence for it (traversone's lowest score wins), if any.
  const single = t(`rules.${gameId}.singleDeal`);
  if (chosen.target === 0) text = text.replace(/[^.!?]+[.!?]$/, ` ${single.startsWith("rules.") ? t("rules.singleDeal") : single}`);
  rules.append(element("h2", t("table.rules")), element("p", text, "muted"));
  return rules;
}

// The invitation to a table with open seats: a link that seats a friend directly.
function inviteBox(invite, commands) {
  const box = element("section", "", "table-invite");
  const copy = button(t("table.invite"), "link", commands.invite, { primary: true });
  box.append(copy);
  if (invite.status === "manual") {
    const field = element("input", "", "table-invite-link");
    field.readOnly = true;
    field.value = invite.url;
    field.setAttribute("aria-label", t("table.inviteManual"));
    field.onfocus = () => field.select();
    box.append(element("p", t("table.inviteManual"), "muted"), field);
  } else {
    const hint = element("p", t(invite.status === "copied" ? "table.inviteCopied" : "table.inviteHint"), "muted");
    hint.setAttribute("role", "status");
    box.append(hint);
  }
  return box;
}

// Whether the player at this screen has to move now.
export function myTurn({ page, state, nick, game }) {
  if (page !== "room" || !state?.board || state.remote) return false;
  const seat = state.players.indexOf(nick);
  if (seat < 0) return false;
  const view = game.view(state.board, seat);
  return !game.finished(view) && game.turn(view, state.starter ?? 0) === seat;
}

// How long ago a table was opened, from its creation time in seconds.
function openedAgo(created, now) {
  const minutes = Math.max(0, Math.floor((now / 1000 - created) / 60));
  if (minutes < 1) return t("table.openedNow");
  return minutes < 60 ? t("table.openedMinutes", { count: minutes }) : t("table.openedHours", { count: Math.floor(minutes / 60) });
}

// A game option's value in words, from the dictionary when it has them (a number
// such as a points target is shown as it is).
function optionValue(id, value) {
  const key = `option.${id}.${value}`;
  const text = t(key);
  return text === key ? String(value) : text;
}

// The rules a table plays by, in one line ("Points to win: 31 · Declarations: …"):
// those of its mode only.
export function optionsSummary(game, options, mode) {
  if (!options || !game.options.length) return "";
  return game.options
    .filter(option => !option.modes || option.modes.includes(mode))
    .map(option => `${t(`option.${option.id}`)}: ${optionValue(option.id, options[option.id])}`).join(" · ");
}

// One row of toggle buttons: a choice among values, the chosen one pressed.
function choiceRow(label, values, chosen, text, choose) {
  const group = element("fieldset", "", "table-option");
  group.append(element("legend", label));
  const choices = element("div", "", "table-option-choices");
  for (const value of values) {
    const choice = element("button", text(value), "table-option-choice");
    choice.type = "button";
    choice.setAttribute("aria-pressed", String(chosen === value));
    choice.onclick = () => choose(value);
    choices.append(choice);
  }
  group.append(choices);
  return group;
}

// The host's choices for a new table, as rows of toggle buttons: only those that
// count in the mode chosen (the calls of tressette only in pairs).
function optionPicker(game, chosen, choose, mode) {
  const box = element("div", "", "table-options");
  for (const option of game.options) {
    if (option.modes && !option.modes.includes(mode)) continue;
    box.append(choiceRow(t(`option.${option.id}`), option.choices, chosen?.[option.id] ?? option.default,
      value => optionValue(option.id, value), value => choose(option.id, value)));
  }
  return box;
}

// A table's rule for an option: what it chose, or the option's default.
const ruleOf = (options, option) => options?.[option.id] ?? option.default;
// The options that count in a mode (tressette's calls only in pairs).
const modeOptions = (game, mode) => game.options.filter(option => !option.modes || option.modes.includes(mode));

// One open table: its name, its facts as badges (the open seats, how long ago it
// opened; for a table with other rules, its mode and the rules that differ from the
// chosen ones), and its way in: a button, or one a team.
function tableRow(channel, candidate, context, chosen) {
  const { game, ready, commands, now } = context;
  const vacancies = candidate.players.filter(player => !player).length;
  const row = element("li");
  const details = element("div", "", "room-details");
  details.append(element("strong", candidate.name ?? candidate.host));
  // The host is named unless the table's name already says it, as the default one does.
  if (candidate.name && !candidate.name.includes(candidate.host)) details.append(element("span", t("table.hostedBy", { host: candidate.host }), "muted"));
  const badges = element("div", "", "room-badges");
  const badge = (text, kind = "") => badges.append(element("span", text, `room-badge${kind ? ` room-badge-${kind}` : ""}`));
  if (chosen && candidate.mode !== chosen.mode) badge(modeLabel(game.modes[candidate.mode]), "mode");
  badge(t("table.seatsOpen", { count: vacancies }), "seats");
  if (candidate.created) badge(openedAgo(candidate.created, now));
  if (chosen) for (const option of modeOptions(game, candidate.mode)) {
    const value = ruleOf(candidate.options, option);
    if (value !== ruleOf(chosen.options, option)) badge(`${t(`option.${option.id}`)}: ${optionValue(option.id, value)}`, "rule");
  }
  details.append(badges);
  row.append(details);
  if (candidate.teamChoice) {
    // One small button a team, with its open seats.
    const teams = element("div", "", "room-teams");
    for (const team of [0, 1]) {
      const open = openTeamSeats(candidate.players, team);
      const join = button(`${teamName(team)} · ${open}`, "enter", () => commands.enter(channel, team),
        { disabled: !ready || !open, primary: true });
      join.setAttribute("aria-label", `${t("table.joinTeamAt", { team: teamName(team), host: candidate.host })}, ${t("table.seatsOpen", { count: open })}`);
      join.title = candidate.players.filter((player, seat) => player && seat % 2 === team).join(", ") || t("table.noPlayersYet");
      teams.append(join);
    }
    row.append(teams);
  } else {
    const enter = button(t("table.enter"), "enter", () => commands.enter(channel), { disabled: !ready, primary: true });
    enter.setAttribute("aria-label", t("table.enterHostedBy", { host: candidate.host }));
    row.append(enter);
  }
  return row;
}

// The open tables of this game: those with the rules chosen above first, the others
// behind a button (each says how its rules differ).
function openTables(context, mode) {
  const { game, gameId, listed, rooms, commands, tableOptions, showOthers } = context;
  const chosen = { mode, options: tableOptions };
  const same = [], others = [];
  for (const [channel, candidate] of rooms) {
    if (candidate.game !== gameId || candidate.board !== null || candidate.players.every(Boolean)) continue;
    const fits = candidate.mode === mode
      && modeOptions(game, mode).every(option => ruleOf(candidate.options, option) === ruleOf(tableOptions, option));
    (fits ? same : others).push([channel, candidate]);
  }
  const section = element("section", "", "table-open");
  section.append(element("h2", t("table.matchingTables", { count: same.length })));
  if (same.length) {
    const list = element("ul", "", "rooms");
    for (const [channel, candidate] of same) list.append(tableRow(channel, candidate, context, null));
    section.append(list);
  } else section.append(element("p", t(listed ? "table.noMatching" : "table.finding"), "muted"));
  if (others.length) {
    const toggle = button(t(showOthers ? "table.hideOthers" : "table.showOthers", { count: others.length }), "people", commands.showOthers);
    toggle.classList.add("table-others-toggle");
    toggle.setAttribute("aria-expanded", String(Boolean(showOthers)));
    section.append(toggle);
    if (showOthers) {
      const list = element("ul", "", "rooms rooms-others");
      for (const [channel, candidate] of others) list.append(tableRow(channel, candidate, context, chosen));
      section.append(list);
    }
  }
  return section;
}

// A game's page: the rules first (the mode, where there are two, and the options),
// which also pick the open tables shown under them, to sit at one in a tap; then a
// new table with those rules, its name and one button to open it.
function lobbyView(screen, actions, context) {
  const { game, gameId, ready, nicknameRejected, commands, nick, tableName, tableOptions, tableMode } = context;
  const artwork = gamePreview(gameId, game);
  artwork.classList.add("game-entry-art");
  const modes = Object.entries(game.modes);
  const mode = game.modes[tableMode] ? tableMode : modes[0][0];
  const rules = element("section", "", "table-pick");
  rules.append(element("h2", t("table.yourRules")));
  if (modes.length > 1) {
    const picker = element("div", "", "table-options");
    picker.append(choiceRow(t("table.mode"), modes.map(([id]) => id), mode, id => modeLabel(game.modes[id]), commands.modeTable));
    rules.append(picker);
  }
  if (game.options.length) rules.append(optionPicker(game, tableOptions, commands.optionTable, mode));
  screen.append(artwork);
  if (modes.length > 1 || game.options.length) screen.append(rules);
  screen.append(openTables(context, mode));
  const create = element("section", "", "table-create");
  create.append(element("h2", t("table.newTable")));
  // The new table's name, prefilled with a default the player can keep.
  const label = element("label", t("table.name"), "table-name-label");
  label.htmlFor = "table-name";
  const field = element("input", "", "table-name-field");
  field.id = "table-name";
  field.maxLength = 32;
  field.autocomplete = "off";
  field.value = tableName ?? t("table.defaultName", { name: nick });
  field.oninput = () => commands.nameTable(field.value);
  const naming = element("div", "", "table-name");
  naming.append(label, field);
  create.append(naming);
  const chosenName = () => field.value.trim() || t("table.defaultName", { name: nick });
  const go = element("div", "", "actions table-create-actions");
  go.append(button(modes.length === 1 ? t("table.create") : t("table.createMode", { mode: modeLabel(game.modes[mode]) }), "create",
    () => commands.create(mode, chosenName(), tableOptions), { disabled: !ready, primary: true }));
  create.append(go);
  if (nicknameRejected) {
    const change = element("a", t("table.chooseNickname"), "text-link");
    change.href = "./#nickname";
    create.append(change);
  }
  screen.append(create, rulesSummary(gameId, game, tableOptions));
}

function waitingRoom(screen, actions, context, seat, hosting) {
  const { game, gameId, state, nick, ready, joined, commands, seatArrivals, requestedTeam, invite } = context;
  const summary = element("div", "", "waiting-summary");
  const heading = element("div", "", "waiting-summary-heading");
  const playerCount = state.players.filter(Boolean).length;
  if (state.name) heading.append(element("h2", state.name));
  const rulesLine = optionsSummary(game, state.options, state.mode);
  if (rulesLine) heading.append(element("p", rulesLine, "waiting-options"));
  heading.append(element("p",
    t("table.players", { mode: modeLabel(game.modes[state.mode]), count: playerCount, seats: state.players.length }), "waiting-count"));
  const artwork = gamePreview(gameId, game);
  artwork.classList.add("waiting-art");
  summary.append(heading, artwork);
  screen.append(summary);
  screen.append(element("h2", t("table.waitingRoom")));
  const starter = state.starter ?? 0;
  // Two teams (four seats): each team in a box of its own, its two seats inside; a
  // mode where each plays for themselves (teams: false) lists the four seats.
  const teams = state.players.length === 4 && game.modes[state.mode]?.teams !== false;
  const lists = teams ? [0, 1].map(() => element("ul", "", "waiting-seats")) : [element("ul", "", "waiting-seats")];
  state.players.forEach((player, index) => {
    const seats = lists[teams ? index % 2 : 0];
    const item = element("li");
    const elapsed = performance.now() - (seatArrivals?.get(index) ?? -Infinity);
    if (player && elapsed < seatArrivalMs) {
      item.classList.add("waiting-seat-arrived");
      item.style.animationDuration = `${seatArrivalMs}ms`;
      item.style.animationDelay = `-${elapsed}ms`;
    }
    const bot = Boolean(((state.bots ?? 0) >> index) & 1);
    // Who sits here, at a glance: you, another player or a bot, or nobody yet.
    item.classList.add(player === nick ? "waiting-seat-mine" : bot ? "waiting-seat-bot" : player ? "waiting-seat-taken" : "waiting-seat-open");
    const token = element("span", "", "waiting-seat-token");
    if (game.mark && game.markForSeat) token.append(game.mark(game.markForSeat(index, starter)));
    // Without a mark (the card games), the player's initial.
    else if (player) token.textContent = [...player][0].toUpperCase();
    const label = element("span", t("table.seat", { number: index + 1 }), "waiting-seat-label");
    if (index === starter && game.firstMark) label.textContent += ` · ${t("table.startsAs", { mark: t(`color.${game.firstMark}`) })}`;
    else if (index === starter) label.textContent += ` · ${t("table.starts")}`;
    const details = element("div", "", "waiting-seat-details");
    details.append(label, element("strong", player === nick ? t("table.you", { name: player })
      : bot ? t("table.botName", { name: player }) : player || t("table.openSeat")));
    item.append(token, details);
    // The host may seat a random bot in a free seat, to try a game alone, and take it out.
    // (Short labels, so the seat keeps its room; the full action is the button's name.)
    const seatButton = (text, name, icon, action) => {
      const control = button(text, icon, action, { disabled: !ready || !joined });
      control.setAttribute("aria-label", name);
      control.title = name;
      return control;
    };
    // A game with stronger bots: the button opens a small menu of levels.
    const levels = botLevels(game);
    if (hosting && !player && levels.length === 1) item.append(seatButton(t("table.bot"), t("table.addBot"), "create", () => commands.addBot(index, "random", t("bot.level.random").toLowerCase())));
    else if (hosting && !player) item.append(botMenu(levels, index, !ready || !joined, level => commands.addBot(index, level, t(`bot.level.${level}`).toLowerCase())));
    else if (hosting && bot) item.append(seatButton("", t("table.removeBot"), "cancel", () => commands.removeBot(index)));
    seats.append(item);
  });
  if (teams) {
    const boxes = element("div", "", "waiting-teams");
    lists.forEach((list, team) => {
      const box = element("section", "", `waiting-team waiting-team-${team ? "b" : "a"}`);
      box.append(element("h3", teamName(team)), list);
      boxes.append(box);
    });
    screen.append(boxes);
  } else screen.append(lists[0]);
  const full = playerCount === state.players.length;
  const teamFull = requestedTeam !== undefined && !openTeamSeats(state.players, requestedTeam);
  const message = hosting
    ? t(full ? "table.readyToStart" : "table.waitingForPlayers")
    : seat >= 0 ? t("table.waitingForHost")
    : full ? t("table.tableFull")
    : state.teamChoice
      ? (teamFull ? t("table.teamFull", { team: teamName(requestedTeam) }) : t("table.chooseTeam"))
      : t("table.claimingSeat");
  const status = element("p", message, "waiting-status muted");
  status.setAttribute("role", "status");
  screen.append(status);
  if (seat >= 0 && !full && invite) screen.append(inviteBox(invite, commands));
  screen.append(rulesSummary(gameId, game, state.options));
  if (hosting) {
    actions.append(button(t("table.start"), "play", commands.start, {
      disabled: !ready || !joined || !full, primary: true,
    }));
  } else if (seat < 0 && state.teamChoice && !full) {
    screen.append(teamButtons(state.players, commands.joinTeam, ready && joined));
  }
  if (seat >= 0 && state.teamMove) {
    const otherTeam = 1 - seat % 2;
    const available = openTeamSeats(state.players, otherTeam);
    const control = button(t("table.switchTeam", { team: teamName(otherTeam) }), "people",
      () => commands.joinTeam(otherTeam), { disabled: !ready || !joined || !available });
    if (!available) control.title = t("table.teamIsFull", { team: teamName(otherTeam) });
    actions.append(control);
  }
}

// The players of a board game, as in the card games: you first, the other player at
// your right, the arrow between; each with their mark and the game's counter (discs,
// pieces taken). The seat to move lights up, so no "your turn" line is needed.
// "+ Bot ▾": a menu of the game's bot levels under the button. It stays open across
// redraws, and closes on a choice, on Escape or on a tap elsewhere.
let openBotMenu = null;
function botMenu(levels, seat, disabled, choose) {
  const wrap = element("div", "", "bot-menu");
  const toggle = button(t("table.bot"), "create", () => {
    openBotMenu = openBotMenu === seat ? null : seat;
    show(openBotMenu === seat);
  }, { disabled });
  toggle.classList.add("bot-menu-toggle");
  toggle.setAttribute("aria-haspopup", "menu");
  toggle.setAttribute("aria-label", t("table.addBot"));
  const menu = element("div", "", "bot-menu-list");
  menu.setAttribute("role", "menu");
  menu.append(...levels.map(id => {
    const option = element("button", t(`bot.level.${id}`), "bot-menu-item");
    option.type = "button";
    option.setAttribute("role", "menuitem");
    option.setAttribute("aria-label", t("table.addBotLevel", { level: t(`bot.level.${id}`) }));
    option.onclick = () => {
      openBotMenu = null;
      choose(id);
    };
    return option;
  }));
  function show(open) {
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) return;
    const close = event => {
      if (event.type === "keydown" ? event.key !== "Escape" : wrap.contains(event.target)) return;
      openBotMenu = null;
      show(false);
      if (event.type === "keydown") toggle.focus();
    };
    // From the next tick, so the tap that opened it does not close it.
    setTimeout(() => {
      document.addEventListener("pointerdown", close, { once: true, capture: true });
      document.addEventListener("keydown", close, { once: true });
    });
  }
  show(!disabled && openBotMenu === seat);
  wrap.append(toggle, menu);
  return wrap;
}

function seatStrip({ game, state, nick, transition }, view, seat, turn, finished) {
  const starter = state.starter ?? 0;
  const own = seat >= 0 ? seat : 0;
  const strip = element("div", "", "seat-strip board-seat-strip");
  const { round } = seatRound([own, 1 - own].map(index => {
    const player = state.players[index];
    const counter = game.seatCounter?.(view, index, { starter, board: transition?.board });
    return {
      name: player === nick ? t("chat.you") : player,
      title: player === nick ? t("table.you", { name: player }) : player,
      mark: game.mark && game.markForSeat ? game.mark(game.markForSeat(index, starter)) : null,
      count: counter?.value, countLabel: counter?.label,
      active: !finished && index === turn,
    };
  }), "⇄");
  strip.append(round);
  return strip;
}

function boardView(screen, actions, context, seat) {
  const { game, state, nick, ready, joined, hostOnline, pending, commands, transition } = context;
  const view = game.view(state.board, seat);
  const canPlay = ready && joined && hostOnline && !pending && !transition;
  const starter = state.starter ?? 0;
  const turn = game.turn(view, starter);
  const finished = game.finished(view);
  if (!game.privateHands) screen.append(seatStrip(context, view, seat, turn, finished));
  const nodes = game.render(view, {
    seat, starter, canPlay, players: state.players, hostSeat: state.players.indexOf(state.host),
    lastMove: state.lastMove, notice: state.gameNotice, transition,
  }, commands.play, element);
  // Whose turn it is shows on the seats; a status line that only says so is kept for
  // screen readers. One that tells of something (check, a pass, the end) stays.
  if (!game.privateHands && !finished) {
    for (const node of nodes) {
      const status = node.matches?.(".game-status") ? node : node.querySelector?.(".game-status");
      if (status?.matches(".your-turn, .waiting-turn") && !status.matches(".game-status-event")) status.classList.add("game-status-quiet");
    }
  }
  // The board never moves: what the status line tells (the end, check, a pass) shows
  // under it, not above.
  const statusAt = game.privateHands ? -1 : nodes.findIndex(node => node.matches?.(".game-status"));
  if (statusAt >= 0 && statusAt + 1 < nodes.length) nodes.splice(statusAt + 1, 0, ...nodes.splice(statusAt, 1));
  screen.append(...nodes);
  if (game.finished(state.board) && seat >= 0 && !transition) {
    const accepted = Boolean((state.rematch ?? 0) & (1 << seat));
    actions.classList.add("rematch-actions");
    actions.append(button(t(accepted ? "table.waitingForOpponent" : "table.playAgain"), accepted ? "wait" : "again",
      commands.rematch, { disabled: accepted || !canPlay, primary: true }));
    if (!accepted && state.rematch) {
      // Who asked: "Your opponent" at two seats, their names at four.
      const askers = state.players.filter((name, index) => state.rematch & (1 << index));
      actions.prepend(element("p", state.players.length === 2
        ? t("table.rematchRequested")
        : t("table.rematchRequestedBy", { names: askers.join(", "), count: askers.length }), "muted rematch-note"));
    }
  }
}

export function renderTable(screen, heading, context) {
  const { gameId, page, state, nick, commands, game } = context;
  const title = element("h1", t(`game.${gameId}`));
  heading.replaceChildren(title);
  heading.classList.toggle("match-heading", page === "room" && state?.board != null);
  screen.replaceChildren();
  const actions = element("div", "", "actions");
  if (page !== "room") {
    lobbyView(screen, actions, context);
  } else {
    if (state) {
      const optionsLabel = game.optionsLabel?.(state.options);
      const size = optionsLabel ? ` · ${optionsLabel}` : "";
      heading.append(element("span", modeLabel(game.modes[state.mode]) + size, "waiting-count"));
    }
    if (state?.board != null && commands.fullscreen) {
      const label = t(context.fullscreen ? "table.exitFullscreen" : "table.fullscreen");
      const full = button("", context.fullscreen ? "shrink" : "expand", commands.fullscreen);
      full.classList.add("match-fullscreen");
      full.title = label;
      full.setAttribute("aria-label", label);
      heading.append(full);
    }
    const leave = button(t("table.leaveShort"), "exit", commands.leave);
    leave.classList.add("match-leave");
    leave.title = t("table.leave");
    leave.setAttribute("aria-label", t("table.leave"));
    heading.append(leave);
    if (!state) screen.append(element("p", t("table.joining")));
    else {
      const seat = state.players.indexOf(nick);
      if (state.board === null) {
        waitingRoom(screen, actions, context, seat, state.host === nick);
      } else {
        if (state.remote) {
          const syncing = element("p", t("table.recovering"), "game-status");
          syncing.setAttribute("role", "status");
          screen.append(syncing);
        } else boardView(screen, actions, context, seat);
      }
    }
  }
  const catalog = element("a", "", "catalog-link");
  catalog.href = "./";
  catalog.setAttribute("aria-label", t("nav.catalogLabel"));
  labelWithIcon(catalog, t("nav.catalog"), "back");
  catalog.title = t("nav.catalogLabel");
  // In its own box, so that a phone may show the arrow alone beside the Leave button.
  catalog.lastChild.replaceWith(element("span", t("nav.catalog"), "catalog-link-text"));
  heading.append(catalog);
  if (actions.childElementCount) screen.append(actions);
}

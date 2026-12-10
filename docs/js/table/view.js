import { gamePreview } from "../game-art.js?v=connect-four-playable";
import { button, element } from "../ui/controls.js";

export const seatArrivalMs = 1800;
const teamNames = ["Team A", "Team B"];

function openTeamSeats(players, team) {
  return players.filter((player, seat) => !player && seat % 2 === team).length;
}

function teamButtons(players, choose, ready, host) {
  const controls = element("div", "", "room-team-actions");
  if (host) controls.classList.add("room-teams-with-roster");
  teamNames.forEach((name, team) => {
    const vacancies = openTeamSeats(players, team);
    const label = `Join ${name}`;
    const join = button(label, "enter", () => choose(team), { disabled: !ready || !vacancies });
    const suffix = vacancies === 1 ? "seat open" : "seats open";
    join.setAttribute("aria-label", `${label}${host ? ` at ${host}’s table` : ""}, ${vacancies} ${suffix}`);
    const option = element("div", "", "room-team-option");
    option.append(join);
    if (host) {
      const roster = players.filter((player, seat) => player && seat % 2 === team);
      option.append(element("p", roster.join(", ") || "No players yet", "room-team-roster"));
    }
    option.append(element("span", vacancies ? `${vacancies} ${suffix}` : "Full", "muted"));
    controls.append(option);
  });
  return controls;
}

function lobbyView(screen, actions, context) {
  const { game, gameId, page, ready, listing, rooms, nicknameRejected, commands } = context;
  const artwork = gamePreview(gameId, game);
  artwork.classList.add("game-entry-art");
  screen.append(artwork);
  if (page === "home") {
    const modes = Object.entries(game.modes);
    for (const [mode, config] of modes) {
      actions.append(button(modes.length === 1 ? "Create" : `Create ${config.label}`, "create",
        () => commands.create(mode), { disabled: !ready, primary: true }));
    }
    actions.append(button("Join", "people", commands.list, { disabled: !ready }));
    if (nicknameRejected) {
      const change = element("a", "Choose another nickname", "text-link");
      change.href = "./#nickname";
      screen.append(change);
    }
    return;
  }
  const list = element("ul", "", "rooms");
  for (const [channel, candidate] of rooms) {
    if (candidate.game !== gameId || candidate.board !== null || candidate.players.every(Boolean)) continue;
    const seats = candidate.players.filter(Boolean).length;
    const vacancies = candidate.players.length - seats;
    const row = element("li");
    const details = element("div", "", "room-details");
    details.append(element("strong", candidate.host),
      element("span", `${game.modes[candidate.mode].label} · ${vacancies} ${vacancies === 1 ? "seat" : "seats"} open`, "muted"));
    row.append(details);
    if (candidate.teamChoice) {
      row.append(teamButtons(candidate.players, team => commands.enter(channel, team), ready, candidate.host));
    } else {
      const enter = button("Enter", "enter", () => commands.enter(channel), { disabled: !ready, primary: true });
      enter.setAttribute("aria-label", `Enter table hosted by ${candidate.host}`);
      row.append(enter);
    }
    list.append(row);
  }
  screen.append(element("h2", "Open tables"));
  if (!list.children.length) {
    screen.append(element("p", listing ? "Finding tables…" : "No open tables.", "muted"));
  }
  screen.append(list);
  actions.append(button("Refresh", "refresh", commands.refresh, { disabled: !ready || listing }),
    button("Back", "back", commands.back));
}

function waitingRoom(screen, title, actions, context, seat, hosting) {
  const { game, gameId, state, nick, ready, joined, commands, seatArrivals, requestedTeam } = context;
  const summary = element("div", "", "waiting-summary");
  const heading = element("div", "", "waiting-summary-heading");
  const playerCount = state.players.filter(Boolean).length;
  heading.append(title, element("p",
    `${game.modes[state.mode].label} · ${playerCount}/${state.players.length} players`, "waiting-count"));
  const artwork = gamePreview(gameId, game);
  artwork.classList.add("waiting-art");
  summary.append(heading, artwork);
  screen.append(summary);
  screen.append(element("h2", "Waiting room"));
  const seats = element("ul", "", "waiting-seats");
  const starter = state.starter ?? 0;
  state.players.forEach((player, index) => {
    const item = element("li");
    const elapsed = performance.now() - (seatArrivals?.get(index) ?? -Infinity);
    if (player && elapsed < seatArrivalMs) {
      item.classList.add("waiting-seat-arrived");
      item.style.animationDuration = `${seatArrivalMs}ms`;
      item.style.animationDelay = `-${elapsed}ms`;
    }
    const token = element("span", "", "waiting-seat-token");
    if (game.mark && game.markForSeat) token.append(game.mark(game.markForSeat(index, starter)));
    const label = element("span", `Seat ${index + 1}`, "waiting-seat-label");
    if (state.players.length === 4) label.textContent += ` · ${teamNames[index % 2]}`;
    if (index === starter && game.firstMark) label.textContent += ` · Starts as ${game.firstMark}`;
    else if (index === starter) label.textContent += " · Starts";
    const details = element("div", "", "waiting-seat-details");
    details.append(label, element("strong", player === nick ? `${player} (you)` : player || "Open seat"));
    item.append(token, details);
    seats.append(item);
  });
  screen.append(seats);
  const full = playerCount === state.players.length;
  const teamFull = requestedTeam !== undefined && !openTeamSeats(state.players, requestedTeam);
  const message = hosting
    ? (full ? "Ready to start." : "Waiting for players to join.")
    : seat >= 0 ? "Waiting for the host to start the game."
    : full ? "The table is full."
    : state.teamChoice
      ? (teamFull ? `${teamNames[requestedTeam]} is full. Choose another team.` : "Choose a team.")
      : "Claiming a seat…";
  const status = element("p", message, "waiting-status muted");
  status.setAttribute("role", "status");
  screen.append(status);
  if (hosting) {
    actions.append(button("Start", "play", commands.start, {
      disabled: !ready || !joined || !full, primary: true,
    }));
  } else if (seat < 0 && state.teamChoice && !full) {
    screen.append(teamButtons(state.players, commands.joinTeam, ready && joined));
  }
  if (seat >= 0 && state.teamMove) {
    const otherTeam = 1 - seat % 2;
    const available = openTeamSeats(state.players, otherTeam);
    const control = button(`Switch to ${teamNames[otherTeam]}`, "people",
      () => commands.joinTeam(otherTeam), { disabled: !ready || !joined || !available });
    if (!available) control.title = `${teamNames[otherTeam]} is full`;
    actions.append(control);
  }
}

function boardView(screen, actions, context, seat) {
  const { game, state, nick, ready, joined, hostOnline, pending, commands, transition } = context;
  const view = game.view(state.board, seat);
  const canPlay = ready && joined && hostOnline && !pending && !transition;
  const starter = state.starter ?? 0;
  const turn = game.turn(view, starter);
  const finished = game.finished(view);
  if (!game.privateHands) {
    const players = element("ul", "", "players");
    state.players.forEach((player, index) => {
      const item = element("li", player === nick ? `${player} (you)` : player);
      if (game.mark && game.markForSeat) item.prepend(game.mark(game.markForSeat(index, starter)));
      if (!finished && index === turn) item.classList.add("current-player");
      players.append(item);
    });
    screen.append(players);
  }
  screen.append(...game.render(view, {
    seat, starter, canPlay, players: state.players, hostSeat: state.players.indexOf(state.host),
    lastMove: state.lastMove, notice: state.gameNotice, transition,
  }, commands.play, element));
  if (game.finished(state.board) && seat >= 0) {
    const accepted = Boolean((state.rematch ?? 0) & (1 << seat));
    actions.append(button(accepted ? "Waiting for opponent" : "Play again", accepted ? "wait" : "again",
      commands.rematch, { disabled: accepted || !canPlay, primary: true }));
    if (!accepted && state.rematch) screen.append(element("p", "Your opponent wants a rematch.", "muted"));
  }
}

export function renderTable(screen, context) {
  const { game, page, state, nick, commands } = context;
  const title = element("h1", game.title);
  screen.replaceChildren(title);
  const actions = element("div", "", "actions");
  if (page !== "room") {
    lobbyView(screen, actions, context);
  } else {
    if (!state) screen.append(element("p", "Joining table…"));
    else {
      const seat = state.players.indexOf(nick);
      const seats = state.players.filter(Boolean).length;
      if (state.board === null) {
        waitingRoom(screen, title, actions, context, seat, state.host === nick);
      } else {
        if (game.privateHands) {
          const heading = element("div", "", "card-match-heading");
          heading.append(title, element("span", game.modes[state.mode].label, "waiting-count"));
          screen.append(heading);
        } else {
          screen.append(element("p", `${game.modes[state.mode].label} · ${seats}/${state.players.length} players`, "muted"));
        }
        if (state.remote) {
          const syncing = element("p", "Recovering the game…", "game-status");
          syncing.setAttribute("role", "status");
          screen.append(syncing);
        } else boardView(screen, actions, context, seat);
      }
    }
    actions.append(button("Leave table", "exit", commands.leave));
  }
  screen.append(actions);
}

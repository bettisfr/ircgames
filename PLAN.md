# IRC Games

Build a browser-based platform for multiplayer turn-based games, including tic-tac-toe, chess, checkers, Othello, Connect Four, Briscola, Tressette and Scopa. Games can offer 1v1 and 2v2 modes. The static frontend is designed for GitHub Pages at `https://<user>.github.io/ircgames/` and manages IRC connections in the background.

The catalog offers tic-tac-toe, chess, Italian checkers, Othello, 19×19 Go, Connect Four, Domino, Nine Men's Morris and Battleship in 1v1. Briscola and Tressette support 1v1 and 2v2, Scopa supports 1v1, and Scopone scientifico supports 2v2.

## Player experience

- Choose a game, then select **Create** or **Join**.
- **Create** opens a table and assigns the host the first seat. If the game offers multiple modes, the host chooses a mode.
- **Join** lists open tables that match the selected game, with the mode, host and occupied seats.
- The waiting room shows seats, teams and status. **Start** becomes available to the host when every seat is filled. It is disabled if a player leaves before the game starts.
- The table coordinator confirms seat assignments. If two players request the last seat, only one receives confirmation.

## Architecture

- The interface has two responsive layouts: compact below `70rem`, desktop from `70rem`. Components scale fluidly within each layout; JavaScript observes the shared breakpoint in `docs/js/ui/layout.js`.
- The platform shares its catalog, lobby, tables, seats, teams, start flow and reconnection behavior across games.
- Each game declares its modes and seat layouts, validates and applies actions, provides a view for each player, and determines when play ends. Each title supplies its own game interface.
- A public IRC lobby is used for discovery. A browser asks about open tables for a selected game, and hosts reply directly. Each table uses a temporary IRC channel. Updates carry a revision so clients can recognize stale actions.
- The IRC topic can hold a public table summary and a compact snapshot such as the tic-tac-toe board, subject to server limits. Availability after everyone leaves depends on the network. IRC history is another option to evaluate.
- The host's browser coordinates the prototype. Reconnection distinguishes a player's seat from their IRC presence. Host transfer remains an open design question.
- For games with hidden information, the host keeps the full state and sends each player their own view over IRC direct messages. The topic contains table metadata and the revision used to request the latest view. Domino and Battleship also send guest moves directly to the host.

## Implementation plan

1. Test direct WebSocket connections and temporary IRC channels locally. Before deployment, verify that the chosen public IRC network permits the lobby and table traffic and offers an approved `wss://` endpoint. If needed, host a WebSocket gateway separately.
2. Test the public lobby and a 1v1 tic-tac-toe table in two browsers. Verify discovery, seating, leaving, rejoining and starting.
3. Complete tic-tac-toe and verify valid turns, wins, draws and recovery after a reload.
4. Verify that Othello, chess, Italian checkers, Go and Connect Four reuse the lobby and table with their own rules and interfaces. Recover large board states after a browser reload.
5. Verify the four card games use the shared table, including four-seat seating, team scoring, private hand delivery and reconnecting to a deal.

## Planned games

Agreed on 2026-12-20. Implement the games in the order listed within each group; no priority between groups has been set.

### Board and tile games

1. [x] Domino
2. [x] Mulino (Nine Men's Morris)
3. [x] Battaglia navale (Battleship)

### Italian-deck card games

1. [ ] Rubamazzo
2. [ ] Asso pigliatutto
3. [ ] Traversone

### French-deck card games

1. [ ] Scala 40
2. [ ] Ramino
3. [ ] Burraco
4. [ ] Texas Hold’em
5. [ ] Poker classico

Build shared French-deck support, including jokers and distinct copies of cards for games using multiple decks. Reuse hand ordering and combination controls across Scala 40, Ramino and Burraco, and betting controls across the two poker games. Define the exact rules and variants before implementing each title.

See the [README](README.md) for the local setup and acceptance test.

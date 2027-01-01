# IRC Games

A browser-based multiplayer game platform with IRC handling table messages. The [game catalog](https://bettisfr.github.io/ircgames/) offers tic-tac-toe, chess, Italian checkers, Othello, 19×19 Go, Connect Four, Domino, Nine Men's Morris and Battleship. Keep the suggested nickname or choose your own, pick a game, then select **Invite friends**: the table opens with a QR code to scan and a link to send, and either brings a friend straight to it. There is no public list of tables. Once both seats are taken, the host can select **Start**. Seated players can chat, and a rematch starts when both select **Play again**.

The catalog also offers Briscola, Tressette, Rubamazzo, Asso pigliatutto and Scopa d'assi in 1vs1 and 2vs2, Scopa in 1vs1, Scopone scientifico in 2vs2, and Traversone for four individual players. When joining a four-player team table, choose **Join Team A** or **Join Team B**. Seats 1 and 3 form Team A, and seats 2 and 4 form Team B. Before the game starts, any seated player can switch teams if the other side has an open seat.

Scala 40 and Ramino have two- or four-player individual tables. Burraco has two-player and team tables.

**Play alone**, on each game's page, starts a match at once against bots of the level you pick, without an IRC server. An unfinished match stays in the browser and can be resumed.

The site can be installed as an app from the browser's menu. The installed app opens without a network, and there you can play alone against the bots.

## Public test

For a short end-to-end test, open the catalog in both browsers and select the game. GitHub Pages serves the frontend and the [Ergo testnet](https://testnet.ergo.chat/) automatically carries the game and chat traffic. The testnet logs traffic and is intended for testing. A production IRC network is still to be selected.

The host starts the first game as X in tic-tac-toe, White in chess and Italian checkers, Black in Othello and Go, and Red in Connect Four. The starting seat alternates in each rematch. Both browsers show the active player and highlight the latest move. The theme and the language (English or Italian) can be changed from the settings in the page header and are stored in the browser. The tab title shows when it is your move.

## Board-game rules

- **Chess** uses [chess.js](https://github.com/jhlywa/chess.js) for legal moves, castling, en passant and promotion, with checkmate and draw rules described by [FIDE](https://handbook.fide.com/chapter/E012023). It covers common insufficient-material draws. General dead-position detection, clocks, resignation and draws by agreement are outside this prototype.
- **Italian checkers** uses [FID rules](https://www.fid.it/regolamenti/capo1.htm), including compulsory capture, capture priority and promotion. Tournament clocks are outside this prototype.
- **Othello** follows the [World Othello Federation rules](https://www.worldothello.org/about/about-othello/othello-rules/official-rules/english). The game passes automatically when a player has no legal placement.
- **Go** uses a 19×19 board with positional superko, area scoring, 7.5 komi for White, and two consecutive passes to score the board as played. Suicide is forbidden in this variant of the [Tromp–Taylor rules](https://tromp.github.io/go.html).
- **Connect Four** uses a seven-column, six-row board. Drop a disc into a column and connect four horizontally, vertically or diagonally to win.
- **Domino** uses a double-six set, seven tiles per player and a single round. Match either end, draw when no tile fits and pass when the stock runs out. Empty your hand to win, or have fewer remaining pips when both players pass. The winner scores the difference in remaining pips.
- **Nine Men's Morris** uses nine pieces per player. Place them on the 24 points, then move along the lines. A player with three pieces may fly to any empty point. Forming a mill allows one capture, outside existing enemy mills when possible. Reduce the opponent to two pieces or block all their moves to win. Fifty consecutive moves without a capture in the moving phase end in a draw.
- **Battleship** uses two 10×10 grids and five ships of lengths 5, 4, 3, 3 and 2. Ships may touch and cannot overlap. Each player places and confirms their own fleet, then the players alternate individual shots. Sink all five opposing ships to win.

## Card-game rules

- **Briscola** uses three-card hands, a face-up trump card and a single 120-point deal. In 2vs2, partners can see one another's remaining cards once the stock runs out. [Briscola rules](https://www.briscola.it/giocatori-briscola.cfm)
- **Tressette** plays to 21 points with follow-suit play, the last-trick point and no declarations. In 1vs1, players draw and show replacement cards after each trick until the stock is empty. [Partnership rules](https://www.pagat.com/tressette/tressette.html) and [two-player rules](https://www.pagat.com/tressette/spizzichino.html)
- **Traversone** uses Tressette’s trick-taking rules, with four individual players, ten cards each and no declarations. Players try to score the fewest points. Taking all card points and the last trick gives the taker zero and each opponent eleven points.
- **Scopa** plays to 11 points with three-card hands and four cards on the table at the start. **Scopone scientifico** uses the same scoring with ten cards per player and an empty starting table. [Scopa rules](https://www.pagat.com/fishing/scopa.html) and [Scopone rules](https://www.pagat.com/fishing/scopone.html)
- **Rubamazzo** deals three cards each and four to the table. A card takes one table card of the same value, with no sums, or steals the other side's whole pile when the pile's top card has the same value. When both are possible, the player chooses; a card that can take or steal cannot be laid down. The card played goes face up on top of the side's pile, and partners share one pile. The cards left on the table go to the side that took last, and the side with more cards wins the deal. A tied deal counts for nobody. A match is one deal or the best of 3 or 5. [Rubamazzo](https://it.wikipedia.org/wiki/Rubamazzo)
- **Asso pigliatutto** plays for two or in pairs, with captures of equal value by default or optional sums as in Scopa. An ace takes every card on the table, and that sweep is not a scopa. With an ace on the table, an ace takes only an ace, which counts as a scopa if it clears the table. An ace played to an empty table stays there, and a starting table with an ace is dealt again. [Asso pigliatutto and Scopa d'assi](https://www.pagat.com/fishing/scopa.html)
- **Scopa d'assi** is the simple fishing game: a card takes one table card of the same value (no sums), and an ace takes every card on the table. Taking is compulsory when a card can take. The side with more cards wins the deal (20 – 20: nobody); a match is one deal or the best of 3 or 5, as in Rubamazzo. [Scopa d'assi](https://it.wikipedia.org/wiki/Scopa_d%27assi)

The host's browser deals the deck and validates moves. For card games, Domino and Battleship, the IRC channel topic carries table metadata, and the host sends each player a separate view by direct message. Each view reveals only the information available to that player. Domino and Battleship also send guest moves directly to the host. The host's browser holds the full state, and the IRC server can read the traffic.

## Repository layout

- `docs/` is the static GitHub Pages source. It contains the catalog, game page and [artwork preview](https://bettisfr.github.io/ircgames/artwork.html).
- `docs/games/index.js` is the shared registry. Each game adapts its rules and metadata to the contract in `docs/games/define.js`. The catalog, artwork preview and play page use `docs/games/web.js` to attach the DOM renderers.
- `docs/js/protocol/messages.js` defines every `ig1` message the frontend sends or accepts.
- `docs/js/table/core.js` runs the table workflow without a page: seats, moves, rematches and reconnection. `docs/js/table/sync/` holds the two ways a table reaches its guests: public boards and private player views. `docs/js/table/app.js` connects the workflow to the page.
- `docs/js/table/solo.js` runs a match against bots over `docs/js/transport/local.js`, a connection that stays on the device.
- `docs/sw.js` is the service worker: network first, and a saved copy of the site when the network cannot be reached. New data files or workers for the bots go in its `botFiles` list.
- `docs/js/transport/` and `docs/js/ui/` hold IRC messaging and shared controls.
- `tests/` holds rules, protocol, table workflow and browser tests. The table tests run several players on an in-memory IRC network with a virtual clock.

## Embedding the game engine

Import `games` from `docs/games/index.js` to validate turns and play locally, or pass that registry to `createTable` from `docs/js/table/core.js` for IRC multiplayer. Neither loads any page code: a client supplies the connection, storage and UI callbacks. The web pages add each game's drawing from `docs/games/web.js`.

## Local setup

1. Run `npm run irc:local` to start the local development IRC-over-WebSocket server on `127.0.0.1:8765`.
2. From the project root, run `python -m http.server 8080 --bind 127.0.0.1 --directory docs` and open `http://localhost:8080/`. The local preview defaults to the local IRC listener.
3. With Playwright and Chromium installed, run `python tests/tris_e2e.py`. Set `IRCGAMES_TEST_URL` to use a different URL or `IRCGAMES_CHROMIUM` to use a specific Chromium executable.

An existing Ergo server may also expose a WebSocket listener at `127.0.0.1:8765` using `websocket: true` under its `server.listeners` configuration.

The frontend is static. To test a different IRC network, open the catalog once with `?irc=wss://…` and configure the IRC server to accept connections from the site's origin. The frontend stores that endpoint for the browser tab and removes the parameter from the address.

Run `npm test` (or `node --test tests/*.test.mjs`) for the rules, protocol, transport and table workflow tests.

For browser tests without a public IRC network, run `npm install`, `npx playwright-core install chromium-headless-shell` and `npm run test:e2e`. The script serves `docs/`, starts a minimal IRC server on a free local port, and plays every game in Chromium pages, including a guest reload during a match. Add game ids to test only those, for example `npm run test:e2e -- go scopone`, and set `IRCGAMES_CHROMIUM` to use another Chromium executable. Run `python tests/board_multiplayer.py` for two-browser checks of chess, Italian checkers, Othello, Go and Connect Four on the Ergo testnet. Set `IRCGAMES_TEST_CHECKOUT=1` to load the checkout in the test browser while keeping the real IRC connection.

## Prototype design

Tables are reached only by invitation: the link, which `docs/js/ui/qr.js` also draws as a QR code, carries the table's random identifier. Each table uses a temporary channel, whose topic holds seats, revision and any board state that fits. For larger states, the host sends moves as compact updates and supplies a chunked snapshot when a guest reconnects. The host's browser validates moves.

The acceptance test supports both a local IRC server and the public test setup through `IRCGAMES_TEST_URL`. On a shared network, follow the network's policies for table traffic. The prototype uses session nicknames and allows table members to write the topic so the host can reconnect. The game waits for the host to return after a disconnect.

## License

IRC Games is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. See [LICENSE](LICENSE).

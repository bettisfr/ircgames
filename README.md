# IRC Games

A browser-based multiplayer game platform with IRC handling lobby and table messages. Open the [game catalog](https://bettisfr.github.io/ircgames/), choose a nickname and select **Tic-tac-toe**, the first 1v1 game. Choose **Create** in one browser and **Join** in another browser or private window. Once both seats are taken, the host can select **Start**. Seated players can chat, and a rematch starts when both select **Play again**.

## Public test

For a short end-to-end test, open the catalog in both browsers and select the game. GitHub Pages serves the frontend and the [Ergo testnet](https://testnet.ergo.chat/) automatically carries the game and chat traffic. The testnet logs traffic and is intended for testing. A production IRC network is still to be selected.

The host starts the first game as X. In each rematch the other player starts as X. Both browsers show the active player and highlight the latest move. The theme can be changed from the catalog or game page and is stored in the browser.

## Local setup

1. Start an IRC server with a WebSocket listener at `127.0.0.1:8765`. For Ergo, add this entry under `server.listeners` in the local configuration:

   ```yaml
   "127.0.0.1:8765":
       websocket: true
   ```

2. From the project root, run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/?irc=ws://127.0.0.1:8765/` to use the local IRC listener.
3. With Playwright and Chromium installed, run `python tests/tris_e2e.py`. Set `IRCGAMES_TEST_URL` to use a different URL or `IRCGAMES_CHROMIUM` to use a specific Chromium executable.

The frontend is static. To test a different IRC network, open the catalog once with `?irc=wss://…` and configure the IRC server to accept connections from the site's origin. The frontend stores that endpoint for the browser tab and removes the parameter from the address.

## Prototype design

Browsers join the public IRC channel `#ircgames-lobby`. Selecting **Join** asks for open tables for the chosen game. Hosts reply directly with their table details. Each table uses a temporary channel, whose topic holds the public board, seats and revision. The host's browser validates moves. Guests recover the board from the topic when reconnecting.

The acceptance test supports both a local IRC server and the public test setup through `IRCGAMES_TEST_URL`. On a shared network, follow the network's policies for lobby and table traffic. The prototype uses session nicknames and allows table members to write the topic so the host can reconnect. The game waits for the host to return after a disconnect.

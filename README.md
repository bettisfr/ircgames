# IRC Games

A browser-based multiplayer game platform with IRC handling lobby and table messages. Open the [game catalog](https://bettisfr.github.io/ircgames/) and select **Tic-tac-toe**, the first 1v1 game. Choose **Create** in one browser and **Join** in another browser or private window. Once both seats are taken, the host can select **Start**.

## Local setup

1. Start an IRC server with a WebSocket listener at `127.0.0.1:8765`. For Ergo, add this entry under `server.listeners` in the local configuration:

   ```yaml
   "127.0.0.1:8765":
       websocket: true
   ```

2. From the project root, run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`.
3. With Playwright and Chromium installed, run `python tests/tris_e2e.py`. Set `IRCGAMES_TEST_URL` to use a different URL or `IRCGAMES_CHROMIUM` to use a specific Chromium executable.

The frontend is static. For an HTTPS deployment, supply a secure IRC endpoint with `?irc=wss://…` and configure the IRC server to accept connections from the site's origin.

## Prototype design

Browsers join the public IRC channel `#ircgames-lobby`. Selecting **Join** asks for open tables for the chosen game. Hosts reply directly with their table details. Each table uses a temporary channel, whose topic holds the public board, seats and revision. The host's browser validates moves. Guests recover the board from the topic when reconnecting.

The test runs against a local IRC server. On a shared network, use the public lobby with the network operators' permission. The prototype uses session nicknames and allows table members to write the topic so the host can reconnect. The game waits for the host to return after a disconnect. Open use on a shared network requires stronger player identity and write permissions.

import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, playTurn, seat } from "./support/world.mjs";
import { games } from "../docs/games/index.js";
import { captureOptions, fishing, playableCards } from "../docs/games/cards/rules.js";
import { markForSeat as trisMark, result as trisResult } from "../docs/games/tris/rules.js";

// States compared as they travel over IRC, where undefined fields disappear.
const sameState = (actual, expected) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), JSON.parse(JSON.stringify(expected)));

test("an invited guest joins the table, takes the seat, and both players finish a game", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  assert.deepEqual(host.state.players, ["hostess", "visitor"]);
  assert.deepEqual(guest.state.players, ["hostess", "visitor"]);

  host.table.commands.start();
  world.run(100);
  for (const cell of [0, 3, 1, 4, 2]) playTurn(world, [host, guest], () => cell);
  assert.equal(host.state.board, "XXXOO....");
  sameState(guest.state, host.state);
  assert.equal(host.view.game.finished(guest.state.board), true);
  assert.equal(host.table.matchInProgress(), false);
});

test("the host rejects a move out of turn and a move against an old revision", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.commands.start();
  world.run(100);
  guest.table.commands.play(4);
  world.run(3000);
  assert.equal(host.state.board, ".........", "the host moves first");
  assert.equal(guest.view.pending, false);

  host.table.commands.play(0);
  world.run(100);
  const room = [...world.channels.keys()][0];
  const { rev } = host.state;
  guest.sendRaw(`PRIVMSG ${room} :ig1 move ${rev - 1} 4`);
  world.run(100);
  assert.equal(host.state.rev, rev, "a move made against an older board is ignored");
  guest.sendRaw(`PRIVMSG ${room} :ig1 move ${rev} 4`);
  world.run(100);
  assert.equal(host.state.board, "X...O....");
  sameState(guest.state, host.state);
});

for (const gameId of ["domino", "battleship"]) {
  test(`${gameId}: private moves and views stay off the channel and recover after reload`, () => {
    const world = createWorld();
    let host = world.player("hostess", { game: gameId, drawSeat: () => 1 });
    let guest = world.player("visitor", { game: gameId });
    const outsider = world.player("outsider", { game: gameId });
    seat(world, [host, guest]);
    host.table.commands.start();
    world.run(100);
    const game = host.view.game;
    const { room } = host.view;
    const { rev } = host.state;
    const move = game.botMoves(guest.state.board, 1, 1)[0];
    const payload = JSON.stringify(move);
    guest.sendRaw(`PRIVMSG ${room} :ig1 move ${rev} ${payload}`);
    guest.sendRaw(`PRIVMSG hostess :ig1 privateMove #ircgames-ffffffffffffffff ${rev} ${payload}`);
    guest.sendRaw(`PRIVMSG hostess :ig1 privateMove ${room} ${rev - 1} ${payload}`);
    outsider.sendRaw(`PRIVMSG hostess :ig1 privateMove ${room} ${rev} ${payload}`);
    world.run(100);
    assert.equal(host.state.rev, rev);
    world.log.length = 0;
    guest.table.commands.play(move);
    world.run(100);
    assert.equal(host.state.rev, rev + 1);
    assert.equal(guest.state.rev, host.state.rev);
    sameState(guest.state.board, game.privateView(host.state.board, 1));
    assert.ok(world.log.some(line => line.includes(`PRIVMSG hostess :ig1 privateMove ${room} ${rev}`)));
    assert.ok(world.log.filter(line => line.includes(`TOPIC ${room} :`)).every(line => {
      const metadata = JSON.parse(line.split(" :")[1]);
      return metadata.remote && !Object.hasOwn(metadata, "board") && !Object.hasOwn(metadata, "lastMove");
    }));
    assert.ok(!world.log.some(line => line.includes(`PRIVMSG ${room} :ig1`)));
    guest = guest.reload();
    world.run(3000);
    sameState(guest.state.board, game.privateView(host.state.board, 1));
    const board = host.state.board;
    host = host.reload();
    world.run(3000);
    sameState(host.state.board, board);
    sameState(guest.state.board, game.privateView(board, 1));
  });
}

test("a rematch needs both players and alternates the first seat", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.commands.start();
  world.run(100);
  for (const cell of [0, 3, 1, 4, 2]) playTurn(world, [host, guest], () => cell);
  host.table.commands.rematch();
  world.run(100);
  assert.equal(guest.state.rematch, 1);
  assert.equal(guest.state.board, "XXXOO....");
  guest.table.commands.rematch();
  world.run(100);
  for (const player of [host, guest]) {
    assert.equal(player.state.round, 1);
    assert.equal(player.state.starter, 1);
    assert.equal(player.state.board, ".........");
  }
});

test("only one of two guests racing for the last seat gets it", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const first = world.player("first");
  const second = world.player("second");
  world.run(100);
  host.table.commands.create("duel");
  world.run(100);
  const channel = host.view.room;
  first.table.commands.enter(channel);
  second.table.commands.enter(channel);
  world.run(1000);
  assert.equal(host.state.players.filter(Boolean).length, 2);
  assert.equal(first.state.players[1], second.state.players[1]);
  assert.ok(["first", "second"].includes(host.state.players[1]));
});

test("a guest leaving the waiting room frees the seat, and table chat reaches seated players only", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const guest = world.player("visitor");
  const outsider = world.player("outsider");
  seat(world, [host, guest]);
  guest.table.chatPeers().forEach(peer => guest.table.sendChat(peer, "ciao"));
  outsider.table.sendChat("hostess", "spam");
  world.run(100);
  assert.deepEqual(host.chat, [["visitor", "ciao"]]);

  guest.table.commands.leave();
  world.run(100);
  assert.deepEqual(host.state.players, ["hostess", null]);
  assert.equal(guest.saved, null);
  assert.equal(guest.view.page, "home");
});

test("a guest reloading during a match recovers the board from the topic", () => {
  const world = createWorld();
  const host = world.player("hostess");
  let guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.commands.start();
  world.run(100);
  for (const cell of [4, 0]) playTurn(world, [host, guest], () => cell);
  guest = guest.reload();
  world.run(2000);
  sameState(guest.state, host.state);
  playTurn(world, [host, guest], () => 8);
  assert.equal(guest.state.board, "O...X...X");
});

test("Go boards too large for the topic arrive as steps and as a chunked snapshot after a reload", () => {
  const world = createWorld();
  const host = world.player("hostess", { game: "go" });
  let guest = world.player("visitor", { game: "go" });
  seat(world, [host, guest], { options: { size: 19 } });
  host.table.commands.start();
  world.run(100);
  const topic = JSON.parse(world.channels.get([...world.channels.keys()][0]).topic);
  assert.equal(topic.remote, true, "a 19×19 board does not fit in the topic");
  for (const point of [60, 61, 62]) playTurn(world, [host, guest], () => point);
  sameState(guest.state, host.state);

  guest = guest.reload();
  world.run(200);
  assert.equal(guest.state.remote, true);
  world.run(30_000);
  assert.equal(guest.state.remote, undefined);
  sameState(guest.state, host.state);
});

test("guests wait while the host is away and continue once the host reloads", () => {
  const world = createWorld();
  let host = world.player("hostess");
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.commands.start();
  world.run(100);
  playTurn(world, [host, guest], () => 4);
  host.table.dispose();
  world.run(10_000);
  assert.equal(guest.view.hostOnline, false);
  assert.equal(guest.notice, "hostDisconnected");
  host = world.player("hostess", { saved: host.saved });
  world.run(2000);
  assert.equal(guest.view.hostOnline, true);
  assert.equal(host.state.board, "....X....");
  playTurn(world, [host, guest], () => 0);
  assert.equal(host.state.board, "O...X....");
  sameState(guest.state, host.state);
});

test("Scopone seats two teams, keeps hands private, and restores a guest's hand after a reload", () => {
  const world = createWorld();
  const [host, ...guests] = ["hostess", "beta", "gamma", "delta"].map(nick => world.player(nick, { game: "scopone" }));
  seat(world, [host, ...guests], { teams: [1, 0, 1] });
  assert.deepEqual(host.state.players, ["hostess", "beta", "gamma", "delta"]);
  host.table.commands.start();
  world.run(100);
  const board = host.state.board;
  guests.forEach((guest, index) => {
    const view = guest.state.board;
    assert.ok(Array.isArray(view), "guests hold a view, not the deck");
    assert.deepEqual(view[4], board.hands[index + 1]);
    assert.ok(!JSON.stringify(view).includes(JSON.stringify(board.hands[(index + 2) % 4])));
  });
  const topic = [...world.channels.values()].find(channel => channel.topic?.includes("scopone")).topic;
  assert.equal(JSON.parse(topic).board, undefined);

  const players = [host, ...guests];
  const choose = (view, turn, mover) => {
    const hand = Array.isArray(view) ? view[4] : view.hands[turn];
    const table = Array.isArray(view) ? view[5] : view.table;
    const card = playableCards("scopone", hand, table)[0];
    return fishing("scopone") ? [card, captureOptions(table, card)[0] ?? []] : card;
  };
  for (let move = 0; move < 4; move++) playTurn(world, players, choose);
  const revBefore = host.state.rev;
  players[2] = players[2].reload();
  world.run(5000);
  assert.equal(players[2].state.rev, revBefore);
  assert.deepEqual(players[2].state.board[4], host.state.board.hands[2]);
});

test("a nickname already in use stops reconnecting", () => {
  const world = createWorld();
  world.player("hostess");
  const twin = world.player("hostess");
  world.run(30_000);
  assert.equal(twin.view.nicknameRejected, true);
  assert.equal(twin.notice, "nicknameInUse");
  assert.equal(twin.connection.state, "offline");
});

test("a dropped connection reconnects with backoff and rejoins the table", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.commands.start();
  world.run(100);
  guest.drop();
  world.run(10);
  assert.equal(guest.connection.label, "disconnected");
  world.run(5000);
  assert.equal(guest.connection.label, "connected");
  assert.equal(guest.view.joined, true);
  playTurn(world, [host, guest], () => 4);
  sameState(guest.state, host.state);
});

test("an invited guest who comes while the host is away is seated once the host is back", () => {
  const world = createWorld();
  let host = world.player("hostess");
  const guest = world.player("visitor");
  world.run(100);
  host.table.commands.create("duel");
  world.run(100);
  const { room } = host.view;
  // The host's phone is in another app, sending the link: its page loses the connection.
  host.table.dispose();
  world.run(100);
  guest.table.commands.enter(room);
  world.run(500);
  assert.equal(guest.notice, "tableExpired");
  assert.ok(world.log.includes(`visitor > MODE ${room} -t`), "the host will not be the channel's operator");
  host = world.player("hostess", { saved: host.saved });
  world.run(1000);
  assert.deepEqual(host.state.players, ["hostess", "visitor"]);
  sameState(guest.state, host.state);
  assert.equal(guest.notice, "");
});

test("a guest who leaves the waiting room while the host is away frees the seat", () => {
  const world = createWorld();
  let host = world.player("hostess");
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.dispose();
  world.run(100);
  guest.table.commands.leave();
  world.run(100);
  host = world.player("hostess", { saved: host.saved });
  world.run(1000);
  assert.deepEqual(host.state.players, ["hostess", null]);
});

test("a host whose name is still held by a lost connection gets it back", () => {
  const world = createWorld();
  let host = world.player("hostess");
  const guest = world.player("visitor");
  world.run(100);
  host.table.commands.create("duel");
  world.run(100);
  const ghost = host;
  host = world.player("hostess", { saved: host.saved });
  world.run(20_000);
  assert.equal(host.notice, "reconnecting");
  assert.equal(host.view.nicknameRejected, false);
  ghost.table.dispose();
  world.run(10_000);
  assert.equal(host.connection.state, "online");
  guest.table.commands.enter(host.view.room);
  world.run(500);
  assert.deepEqual(host.state.players, ["hostess", "visitor"]);
});

test("coming back to the page reconnects at once", () => {
  const world = createWorld();
  const host = world.player("hostess");
  world.run(100);
  host.drop();
  world.run(1);
  assert.equal(host.connection.label, "disconnected");
  host.table.wake();
  world.run(1);
  assert.equal(host.connection.label, "connected");
});

test("The first game's opener is drawn, so the host does not always begin", () => {
  const world = createWorld();
  const host = world.player("hostess", { drawSeat: count => count - 1 });
  const guest = world.player("visitor");
  seat(world, [host, guest]);
  host.table.commands.start();
  world.run(100);
  assert.equal(host.state.starter, 1);
  sameState(guest.state, host.state);
});

// Plays one whole match in every game: the host alone, every other seat a random bot.
for (const [gameId, mode] of [["tris"], ["connect-four"], ["othello"], ["checkers"], ["chess"], ["go"], ["domino"], ["mill"], ["battleship"],
  ["briscola", "teams"], ["tressette", "duel"], ["scopa"], ["scopone"], ["traversone"]]) {
  test(`${gameId}: the host plays a whole match against random bots`, () => {
    const world = createWorld();
    const host = world.player("hostess", { game: gameId });
    seat(world, [host], { mode });
    const seats = host.state.players.length;
    for (let index = 1; index < seats; index++) host.table.commands.addBot(index);
    world.run(100);
    assert.equal(host.state.players.filter(Boolean).length, seats);
    assert.ok(host.state.players.slice(1).every(player => /^random-\d$/.test(player)));
    if (gameId === "go") assert.equal(host.state.options.size, 9);
    host.table.commands.start();
    world.run(100);
    const game = host.view.game;
    const context = () => ({ seat: 0, starter: host.state.starter ?? 0, hostSeat: 0 });
    for (let step = 0; step < 4000 && !game.finished(host.state.board); step++) {
      const board = host.state.board;
      if (board.breakdown) host.table.commands.play("deal");
      else if (game.turn(board, host.state.starter ?? 0) === 0) {
        const moves = game.botMoves(game.view(board, 0), 0, host.state.starter ?? 0).filter(move => game.action(board, move, context()) !== null);
        // At Go the host passes after a while, and the bot then passes too. At checkers
        // random kings may go round for ever: after a long while the host resigns.
        host.table.commands.play(gameId === "go" && step > 60 ? "pass"
          : gameId === "checkers" && step > 2000 ? "resign" : moves[step % moves.length]);
      }
      world.run(3000);
    }
    assert.ok(game.finished(host.state.board), `${gameId} reached its end`);
    // A rematch needs only the host: the bots always agree.
    host.table.commands.rematch();
    world.run(100);
    assert.equal(host.state.round, 1);
    assert.equal(game.finished(host.state.board), false);
  });
}

test("the host may seat the perfect tris bot: guests see its level, and it never loses", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const guest = world.player("watcher");
  seat(world, [host]);
  host.table.commands.addBot(1, "nonsense");
  world.run(100);
  assert.deepEqual(host.state.players, ["hostess", null]);
  host.table.commands.addBot(1, "perfect");
  world.run(100);
  assert.deepEqual(host.state.botLevels, [null, "perfect"]);
  guest.table.commands.enter(host.view.room);
  world.run(500);
  assert.deepEqual(guest.state.botLevels, [null, "perfect"]);
  host.table.commands.start();
  world.run(100);
  const game = host.view.game;
  // Several matches, each one starting in turn: the host always plays the first free
  // cell, and never wins.
  for (let match = 0; match < 6; match++) {
    for (let step = 0; step < 20 && !game.finished(host.state.board); step++) {
      const board = host.state.board;
      if (game.turn(board, host.state.starter ?? 0) === 0) host.table.commands.play(board.indexOf("."));
      world.run(3000);
    }
    assert.ok(game.finished(host.state.board));
    assert.notEqual(trisResult(host.state.board), trisMark(0, host.state.starter ?? 0), "the bot lost");
    host.table.commands.rematch();
    world.run(100);
  }
  assert.deepEqual(host.state.botLevels, [null, "perfect"]);
});

test("a bot's seat can be emptied again, and nobody on IRC can move for a bot", () => {
  const world = createWorld();
  const host = world.player("hostess");
  const impostor = world.player("random-2");
  seat(world, [host]);
  host.table.commands.addBot(1);
  world.run(100);
  assert.deepEqual(host.state.players, ["hostess", "random-2"]);
  host.table.commands.removeBot(1);
  world.run(100);
  assert.deepEqual(host.state.players, ["hostess", null]);
  assert.equal(host.state.bots, undefined);
  host.table.commands.addBot(1);
  world.run(100);
  host.table.commands.start();
  world.run(100);
  impostor.table.commands.enter(host.view.room);
  world.run(500);
  host.table.commands.play(0);
  world.run(10);
  // Before the bot's pause is over, someone named like it tries a move.
  impostor.table.commands.play(8);
  world.run(100);
  assert.equal(host.state.board[8], ".");
  world.run(2000);
  assert.equal(host.state.board.replaceAll(".", "").length, 2, "the bot played its own move");
});

test("a Go bot with no legal point left passes instead of waiting forever", () => {
  // Every point the bot may try is refused, as when all are suicides or repeats.
  const go = games.go;
  games.go = { ...go, botMoves: () => [0] };
  try {
    const world = createWorld();
    const host = world.player("hostess", { game: "go" });
    seat(world, [host]);
    host.table.commands.addBot(1);
    world.run(100);
    host.table.commands.start();
    world.run(100);
    host.table.commands.play(0);
    world.run(3000);
    assert.equal(host.state.lastMove, "pass");
    assert.equal(host.state.board.passes, 1);
  } finally {
    games.go = go;
  }
});

test("a bot that answers later plays its move, and its answer is dropped once the host has left", async () => {
  const saved = games.tris;
  // A level whose answer the test releases by hand.
  let release;
  games.tris = { ...saved, botLevels: { ...saved.botLevels, later: ({ moves }) => new Promise(resolve => { release = () => resolve(moves.at(-1)); }) } };
  const tris = games.tris;
  try {
    const world = createWorld();
    const host = world.player("hostess");
    seat(world, [host], { starter: 0 });
    host.table.commands.addBot(1, "later");
    world.run(100);
    host.table.commands.start();
    world.run(100);
    const starter = host.state.starter ?? 0;
    if (tris.turn(host.state.board, starter) === 0) {
      host.table.commands.play(0);
      world.run(100);
    }
    world.run(3000);
    // The bot is thinking: nothing yet.
    const before = host.state.rev;
    assert.equal(typeof release, "function");
    release();
    await new Promise(resolve => setImmediate(resolve));
    world.run(10);
    assert.equal(host.state.rev, before + 1, "the late move was played");

    // Now the table moves on while the bot thinks: its answer is dropped.
    release = null;
    const free = host.state.board.indexOf(".");
    host.table.commands.play(free);
    world.run(3000);
    assert.equal(typeof release, "function");
    // The host leaves while the bot thinks: its answer comes to no table, and is dropped.
    host.table.commands.leave();
    world.run(10);
    assert.equal(host.state, null);
    release();
    await new Promise(resolve => setImmediate(resolve));
    world.run(10);
    assert.equal(host.state, null, "a late answer after leaving is dropped");
  } finally {
    games.tris = saved;
  }
});

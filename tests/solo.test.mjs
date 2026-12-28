// Every game against bots only, over the connection that stays on the device.
import test from "node:test";
import assert from "node:assert/strict";
import { games } from "../docs/games/index.js";
import { createTable } from "../docs/js/table/core.js";
import { seatBots } from "../docs/js/table/solo.js";
import { connectLocal } from "../docs/js/transport/local.js";

function alone(game, saved = null) {
  let time = 0, sequence = 0, tasks = [];
  const add = (callback, ms = 0, every) => { tasks.push({ id: ++sequence, at: time + ms, callback, every }); return sequence; };
  const remove = id => { tasks = tasks.filter(task => task.id !== id); };
  const record = { saved, notices: [] };
  record.table = createTable({
    games, nick: "anna", endpoint: "local", requestedGame: game, saved,
    connect: (endpoint, nick, receive, disconnected) => connectLocal(endpoint, nick, receive, disconnected, add),
    storage: { save: entry => { record.saved = structuredClone(entry); }, clear: () => { record.saved = null; } },
    ui: { changed() {}, notice: code => record.notices.push(code), connection() {}, chat() {}, chatCleared() {} },
    timers: { setTimeout: add, clearTimeout: remove, setInterval: (callback, ms) => add(callback, ms, ms), clearInterval: remove },
    now: () => time, drawSeat: null,
  });
  record.run = async ms => {
    const until = time + ms;
    for (;;) {
      await null;
      const next = tasks.reduce((first, task) => !first || task.at < first.at ? task : first, null);
      if (!next || next.at > until) break;
      time = next.at;
      if (next.every) next.at += next.every; else remove(next.id);
      next.callback();
    }
    time = until;
  };
  record.table.start();
  return record;
}

// The player's move: the first of those the game proposes that the rules accept.
function move({ table }) {
  const { state, game } = table.view();
  const seat = 0;
  const context = { seat, starter: state.starter ?? 0, hostSeat: 0 };
  const action = (game.botMoves(game.view(state.board, seat), seat, context.starter) ?? [])
    .find(candidate => game.action(state.board, candidate, context) !== null) ?? game.botFallback;
  assert.notEqual(action, undefined);
  table.commands.play(action);
}

for (const [id, game] of Object.entries(games)) for (const mode of Object.keys(game.modes)) {
  test(`${id} ${mode}: the bots answer, and the match can be taken up again`, async () => {
    let player = alone(id);
    seatBots(player.table, { mode, options: {}, level: "random", label: "random" });
    const turnAfterMove = async () => {
      for (let step = 0; step < 60; step++) {
        const { state } = player.table.view();
        if (game.finished(state.board)) return false;
        if (game.turn(state.board, state.starter ?? 0) === 0) return true;
        await player.run(1000);
      }
      assert.fail("the bots stopped");
    };
    for (let turn = 0; turn < 3 && await turnAfterMove(); turn++) {
      await player.run(10_000);
      const { rev } = player.table.view().state;
      move(player);
      assert.ok(player.table.view().state.rev > rev);
    }
    const board = JSON.parse(JSON.stringify(player.table.view().state.board));
    player.table.dispose();
    player = alone(id, player.saved);
    assert.deepEqual(player.table.view().state.board, board);
    await turnAfterMove();
    assert.deepEqual(player.notices.filter(Boolean), []);
  });
}

test("a match played alone ends and starts again at once", async () => {
  const player = alone("tris");
  seatBots(player.table, { mode: Object.keys(games.tris.modes)[0], options: {}, level: "easy", label: "easy" });
  for (let step = 0; step < 40 && !games.tris.finished(player.table.view().state.board); step++) {
    const { state } = player.table.view();
    if (games.tris.turn(state.board, state.starter ?? 0) === 0) move(player);
    await player.run(3000);
  }
  assert.ok(games.tris.finished(player.table.view().state.board));
  player.table.commands.rematch();
  assert.equal(player.table.view().state.round, 1);
  assert.ok(!games.tris.finished(player.table.view().state.board));
});

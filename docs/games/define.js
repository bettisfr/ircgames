// The contract between the platform and a game. Rules keep their own
// signatures in each game's rules.js; a game's index.js adapts them here.
//
// Required
//   title, category ("board" | "card"), modes: { [mode]: { label, seats: 2 | 4, teams } }
//                      four seats play in two teams (seats 0 and 2, 1 and 3) unless
//                      teams is false (each for themselves, as in traversone)
//   initial({ seats, starter, options })     → board
//   action(board, move, { seat, starter, hostSeat }) → next board, or null if illegal
//   finished(board)                          → boolean (also called with a player's view)
//   validState(board, seats)                 → boolean, for boards received over IRC
//   turn(view, starter)                      → seat to play, or null
// Required when privateHands is true
//   privateView(board, seat)                 → what one player may see
//   validView(view, seat, seats)             → boolean, for views received over IRC
// Optional, with defaults
//   privateHands       false: the whole board is public and travels in the topic
//   privateActions     false: send guest actions directly to the host when true
//   restart(board, { seats, starter, options }) → initial({ seats, starter, options })
//   options            [{ id, choices: [values], default }]: rules the host picks when
//                      opening a table; they reach initial and restart as { id: value }
//   view(board, seat)  → board
//   validLastMove(board, move) → true
//   moveNotice(before, after, notice) → notice
//   botMoves(view, seat, starter) → the moves a bot in this seat may try, from what the
//                      seat sees (view(board, seat)); the table keeps those the rules
//                      accept and lets the bot's policy pick one (js/table/bots.js)
//   botMemory(board, seat) → what a player in this seat has seen played so far and may
//                      remember (public facts only, never another seat's hand), handed
//                      to the bot's policy as memory; for card games, the cards played
//   botSpeech(view, move, { level, pick }) → the move a bot chose, with what it says
//                      added if the game lets it speak (tressette's calls), else move
//   botFallback        the move a bot makes when the rules accept none of those, such as a pass
//   botLevels          { id: policy } bots stronger than the random one, that the host may
//                      seat instead; a policy is as in js/table/bots.js. A "random" entry
//                      replaces the plain random bot (Go's knows when to pass)
//   moveAnimationMs    a number or (move, before, after) → milliseconds; 0
//   dealAnimationMs(board) → milliseconds the first position of a match takes to show
//                      (a hand dealt), during which no bot plays
//   optionsLabel(options) → a short label for the chosen options beside the mode, such as "9×9"
//   markForSeat(seat, starter), firstMark  identify each seat’s playing side
//
// How a game looks on the page (render, mark, preview, seatCounter) is not part of
// it: games/web.js adds each game's ui.js, so the rules load without any DOM.

const required = ["initial", "action", "finished", "validState", "turn"];
const requiredForPrivateHands = ["privateView", "validView"];

export function defineGame(spec) {
  const fail = reason => {
    throw new TypeError(`Game ${JSON.stringify(spec.title ?? "")}: ${reason}`);
  };
  if (typeof spec.title !== "string" || !spec.title) fail("title is required");
  if (spec.category !== "board" && spec.category !== "card") fail("category must be board or card");
  if (spec.privateActions && !spec.privateHands) fail("private actions require private state");
  const modes = Object.values(spec.modes ?? {});
  if (!modes.length || !modes.every(mode => typeof mode.label === "string" && (mode.seats === 2 || mode.seats === 4))) {
    fail("modes need a label and 2 or 4 seats");
  }
  for (const name of [...required, ...(spec.privateHands ? requiredForPrivateHands : [])]) {
    if (typeof spec[name] !== "function") fail(`${name} must be a function`);
  }
  const animation = spec.moveAnimationMs ?? 0;
  const options = spec.options ?? [];
  if (!Array.isArray(options) || !options.every(option => typeof option.id === "string"
      && Array.isArray(option.choices) && option.choices.includes(option.default))) {
    fail("options need an id, choices and a default among them");
  }
  return Object.freeze({
    privateHands: false,
    restart: (board, context) => spec.initial(context),
    view: board => board,
    validLastMove: () => true,
    moveNotice: (before, after, notice) => notice,
    ...spec,
    options,
    moveAnimationMs: typeof animation === "function" ? animation : () => animation,
    // The chosen options, each one a known choice or its default.
    chooseOptions: chosen => options.length
      ? Object.fromEntries(options.map(option => [option.id,
        option.choices.includes(chosen?.[option.id]) ? chosen[option.id] : option.default]))
      : undefined,
    validOptions: value => value === undefined || (options.length > 0 && value !== null && typeof value === "object"
      && Object.keys(value).length === options.length
      && options.every(option => option.choices.includes(value[option.id]))),
  });
}

// The contract between the platform and a game. Rules keep their own
// signatures in each game's rules.js; a game's index.js adapts them here.
//
// Required
//   title, category ("board" | "card"), modes: { [mode]: { label, seats: 2 | 4 } }
//   initial({ seats, starter, options })     → board
//   action(board, move, { seat, starter, hostSeat }) → next board, or null if illegal
//   finished(board)                          → boolean (also called with a player's view)
//   validState(board, seats)                 → boolean, for boards received over IRC
//   turn(view, starter)                      → seat to play, or null
//   render(view, options, play, element)     → DOM nodes
// Required when privateHands is true
//   privateView(board, seat)                 → what one player may see
//   validView(view, seat, seats)             → boolean, for views received over IRC
// Optional, with defaults
//   privateHands       false: the whole board is public and travels in the topic
//   restart(board, { seats, starter, options }) → initial({ seats, starter, options })
//   options            [{ id, choices: [values], default }]: rules the host picks when
//                      opening a table; they reach initial and restart as { id: value }
//   view(board, seat)  → board
//   validLastMove(board, move) → true
//   moveNotice(before, after, notice) → notice
//   seatCounter(view, seat, { starter, board }) → { value, label } or null: a number shown
//                      beside the player's name, such as discs or pieces taken; board is
//                      what is on screen, the one before the move while it is animated
//   botMoves(board, seat, starter) → the moves a seat may try, for the random bot; the
//                      table keeps those the rules accept and plays one of them at random
//   botFallback        the move a bot makes when the rules accept none of those, such as a pass
//   moveAnimationMs    a number or (move, before, after) → milliseconds; 0
//   mark(index), markForSeat(seat, starter), firstMark, preview()  for seat tokens and artwork

const required = ["initial", "action", "finished", "validState", "turn", "render"];
const requiredForPrivateHands = ["privateView", "validView"];

export function defineGame(spec) {
  const fail = reason => {
    throw new TypeError(`Game ${JSON.stringify(spec.title ?? "")}: ${reason}`);
  };
  if (typeof spec.title !== "string" || !spec.title) fail("title is required");
  if (spec.category !== "board" && spec.category !== "card") fail("category must be board or card");
  const modes = Object.values(spec.modes ?? {});
  if (!modes.length || !modes.every(mode => typeof mode.label === "string" && (mode.seats === 2 || mode.seats === 4))) {
    fail("modes need a label and 2 or 4 seats");
  }
  for (const name of [...required, ...(spec.privateHands ? requiredForPrivateHands : [])]) {
    if (typeof spec[name] !== "function") fail(`${name} must be a function`);
  }
  if ((typeof spec.mark === "function") !== (typeof spec.markForSeat === "function")) {
    fail("mark and markForSeat come together");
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

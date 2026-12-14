// Helpers for the bots the games offer (see js/table/bots.js for what a policy is).

// A policy that now and then plays any move at random instead, as a beginner slips:
// one move in every `every`.
export const withSlips = (policy, every) => args =>
  args.pick(every) === 0 ? args.moves[args.pick(args.moves.length)] : policy(args);

import { dealFlightMs, moveAnimationMs } from "./timing.js";
import { defineGame } from "../define.js";
import { accusiModes, applyCardMove, briscolaMatches, cardRules, fishing, finished, matchTarget, playableCards, scopaTargets, startDeal, tressetteTargets } from "./rules.js";
import { asView, isView, privateView, readView, validBoard, validView } from "./views.js";
import * as briscolaBots from "./briscola-bot.js";
import { expertPolicy as briscolaExpert } from "./briscola-net.js";
import { cardNetPolicy } from "./card-net.js";
import * as tressetteBots from "./tressette-bot.js";
import * as scopaBots from "./scopa-bot.js";
import * as traversoneBots from "./traversone-bot.js";
import { expertPolicy as traversoneExpert } from "./traversone-net.js";
import { traversoneTargets } from "./traversone.js";
import { emptyScores } from "./scoring.js";
import { searchExpert } from "./experts.js";
import { botCall } from "./parlate.js";
import { captureChoices } from "./captures.js";
import { applyAsso, startAsso } from "./asso.js";
import { applyRubamazzo, startRubamazzo } from "./rubamazzo.js";
import { applyScopaDassi, startScopaDassi } from "./scopa-dassi.js";
import { pairsPolicy } from "./pairs-net.js";
import * as rubamazzoBots from "./rubamazzo-bot.js";
import * as scopaDassiBots from "./scopa-dassi-bot.js";

const duel = { label: "1vs1", seats: 2 };
const teams = { label: "2vs2", seats: 4 };

// Guests only ever hold a view (an array); the host holds the whole board.
// The bots each game offers beyond the random one.
const briscolaTeams = searchExpert("briscola", 4000);
const tressetteDuel = cardNetPolicy("tressette"), tressetteTeams = pairsPolicy("tressette");
const levels = {
  // The expert: for two players briscola-net.js's network; for four, strong's search
  // with card-net.js's network playing the deals out (briscola-expert.js), up to four
  // seconds a move, in a worker (experts.js).
  briscola: { easy: briscolaBots.easyPolicy, medium: briscolaBots.mediumPolicy, strong: briscolaBots.strongPolicy,
    expert: context => readView(context.view).sizes.length === 2 ? briscolaExpert(context) : briscolaTeams(context) },
  // Tressette's experts are networks too: for two card-net.js's, for four pairs-net.js's.
  tressette: { easy: tressetteBots.easyPolicy, medium: tressetteBots.mediumPolicy, strong: tressetteBots.strongPolicy,
    expert: context => (readView(context.view).sizes.length === 2 ? tressetteDuel : tressetteTeams)(context) },
  // Scopa's expert searches as strong does, with the network playing the deals out
  // (scopa-expert.js), in a worker (experts.js), a second a move. Scopone's is a network
  // alone (pairs-net.js), which answers at once and wins more than it did searching.
  scopa: { easy: scopaBots.easyPolicy, medium: scopaBots.mediumPolicy, strong: scopaBots.strongPolicy,
    expert: searchExpert("scopa", 1000) },
  scopone: { easy: scopaBots.easyPolicy, medium: scopaBots.mediumPolicy, strong: scopaBots.strongPolicy,
    expert: pairsPolicy("scopone") },
  // Rubamazzo and asso pigliatutto have no expert: neither strong with more time nor
  // networks trained for them (rl/fishing.py) won clearly more games (docs/bots.html).
  rubamazzo: { easy: rubamazzoBots.easyPolicy, medium: rubamazzoBots.mediumPolicy, strong: rubamazzoBots.strongPolicy },
  "asso-pigliatutto": { easy: scopaBots.assoBots.easyPolicy, medium: scopaBots.assoBots.mediumPolicy,
    strong: scopaBots.assoBots.strongPolicy },
  "scopa-dassi": { easy: scopaDassiBots.easyPolicy, medium: scopaDassiBots.mediumPolicy,
    strong: scopaDassiBots.strongPolicy },
  traversone: { easy: traversoneBots.easyPolicy, medium: traversoneBots.mediumPolicy, strong: traversoneBots.strongPolicy,
    // A network too (traversone-net.js), which answers at once.
    expert: traversoneExpert },
};

// Games with rules of their own (rubamazzo.js, asso.js): how a deal starts and a move applies.
const ownRules = {
  rubamazzo: { start: startRubamazzo, apply: applyRubamazzo },
  "asso-pigliatutto": { start: startAsso, apply: applyAsso },
  "scopa-dassi": { start: startScopaDassi, apply: applyScopaDassi },
};
const begin = (kind, seats, starter, chosen) => ownRules[kind]
  ? ownRules[kind].start(seats, starter, [0, 0], 1, cardRules(kind, chosen))
  : startDeal(kind, seats, starter, emptyScores(kind, seats), 1, cardRules(kind, chosen));

function cardGame(kind, title, modes, options) {
  return defineGame({
    botLevels: levels[kind],
    title, category: "card", modes, privateHands: true, options,
    moveAnimationMs: moveAnimationMs(kind),
    // The first hand of a match, as it flies in.
    dealAnimationMs: board => dealFlightMs(board),
    initial: ({ seats, starter, options: chosen }) => begin(kind, seats, starter, chosen),
    restart: (board, { starter, options: chosen }) => begin(kind, board.hands.length, starter, chosen),
    action: (board, move, { seat, hostSeat }) => (ownRules[kind]?.apply ?? ((...args) => applyCardMove(kind, ...args)))(board, seat, move, hostSeat),
    validState: (board, count) => validBoard(board, count, kind),
    validView: (view, seat, seats) => validView(kind, view, seat, seats),
    privateView: (board, seat) => privateView(kind, board, seat),
    finished: board => {
      const { totals, breakdown, extra } = asView(kind, board);
      return finished(kind, totals, breakdown, matchTarget(kind, extra));
    },
    view: (board, seat) => isView(board) ? board : privateView(kind, board, seat),
    turn: board => asView(kind, board).turn,
    // What every player has seen go: the cards each side has taken. The host's board
    // has them; a guest's view does not, and a guest never runs a bot.
    botMemory: board => isView(board) ? null : {
      won: board.won.map(cards => [...cards]),
      sweeps: [...board.sweeps], lastCapture: board.lastCapture, opening: board.opening,
      // Tressette: the suits each seat has shown it lacks, and the cards each drew face up.
      ...(board.voids ? { voids: [...board.voids], drawn: board.drawn.map(cards => [...cards]) } : {}),
      // Scopone, and tressette in pairs: the cards each seat played, in order.
      ...(board.plays ? { plays: board.plays.map(cards => [...cards]) } : {}),
      // Tressette: what each seat has declared (null until its first card).
      ...(board.accusi ? { accusi: board.accusi.map(list => list && list.map(item => [...item])) } : {}),
      // Briscola: the tricks so far, in play order, each with its leader first.
      ...(board.tricks ? { tricks: board.tricks.map(trick => [...trick]) } : {}),
    },
    // Tressette in pairs: a bot that leads a trick says something of its suit (parlate.js).
    ...(kind === "tressette" ? {
      botSpeech: (view, move, { level, pick }) => {
        const { hand, table, extra, sizes } = asView(kind, view);
        if (!Number.isInteger(move) || sizes.length !== 4 || !extra?.parlate || table.length) return move;
        const call = botCall(hand, move, level, pick);
        return call ? [move, call] : move;
      },
    } : {}),
    // A card the rules let this seat play; in the fishing games, with each capture it
    // could make. From the bot's own view: its hand and the table (and the piles' tops),
    // never the other hands.
    botMoves: (view, seat) => {
      const { breakdown, hand, table, extra } = asView(kind, view);
      return breakdown ? [] : playableCards(kind, hand, table).flatMap(card => {
        if (!fishing(kind)) return [card];
        const options = captureChoices(kind, table, card, extra?.tops, seat % 2, extra?.sumCaptures);
        return options.length ? options.map(option => [card, option]) : [[card, []]];
      });
    },
  });
}

export const briscola = cardGame("briscola", "Briscola", { duel, teams }, [
  { id: "bestOf", choices: briscolaMatches, default: 3 },
]);
// Choices the host makes when opening a tressette table.
const tressetteOptions = [
  { id: "target", choices: tressetteTargets, default: 21 },
  { id: "accusi", choices: accusiModes, default: "always" },
  // In pairs only: the leader of a trick may declare about its suit (parlate.js).
  { id: "parlate", choices: [true, false], default: true, modes: ["teams"] },
];
export const tressette = cardGame("tressette", "Tressette", { duel, teams }, tressetteOptions);
// Scopa and scopone: the points to reach, and whether the king of coins scores.
const scopaOptions = [
  { id: "target", choices: scopaTargets, default: 11 },
  { id: "reBello", choices: [true, false], default: true },
];
export const scopa = cardGame("scopa", "Scopa", { duel }, scopaOptions);
export const scopone = cardGame("scopone", "Scopone scientifico", { teams }, scopaOptions);
// Rubamazzo: one deal, or the best of three or five, as briscola.
export const rubamazzo = cardGame("rubamazzo", "Rubamazzo", { duel, teams }, [
  { id: "bestOf", choices: briscolaMatches, default: 3 },
]);
export const assoPigliatutto = cardGame("asso-pigliatutto", "Asso pigliatutto", { duel, teams }, [...scopaOptions,
  { id: "sumCaptures", choices: [false, true], default: false },
]);
// Scopa d'assi: equal value only, an ace takes the whole table, more cards win the deal.
export const scopaDassi = cardGame("scopa-dassi", "Scopa d'assi", { duel, teams }, [
  { id: "bestOf", choices: briscolaMatches, default: 3 },
]);
// Traversone: four players each for themselves (traversone.js); only the points to reach.
export const traversone = cardGame("traversone", "Traversone", { solo: { label: "4 players", seats: 4, teams: false } }, [
  { id: "target", choices: traversoneTargets, default: 21 },
]);

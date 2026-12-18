// Tressette in pairs: what the player who leads a trick may say about the suit it
// leads, before laying the card. The table of standard declarations of a tournament
// rulebook (Pro Loco Filiano, 2008), with its precise declarations and its lisci.
// The pieces are the three, the two and the ace; the lisci the other cards (the king
// down to the four); a suit's length counts the card led. Only what is true of the
// hand can be said, so no one can lie.
//
// A call is a string: a name of the standard table ("busso", "ribusso"...), a request
// ("chiedo:<piece>"), a precise declaration of pieces and length
// ("pezzi:<pieces>:<length>"), or about lisci ("liscio", "lisce:<length>", "volo").

const suitOf = card => Math.floor(card / 10);
const rankOf = card => card % 10 + 1;

// The suit as the leader holds it: its pieces (a string of "3", "2" and "A", in that
// order), its length, whether the king is among them.
export function suitHolding(hand, cardSuit) {
  const cards = hand.filter(card => suitOf(card) === cardSuit);
  const ranks = cards.map(rankOf);
  const pieces = ["3", "2", "A"].filter(piece => ranks.includes({ 3: 3, 2: 2, A: 1 }[piece])).join("");
  return { pieces, length: cards.length, king: ranks.includes(10) };
}

// The standard table: each name, the pieces it needs (exactly those), and the length.
const standard = {
  tre: ["3", length => length === 3],
  due: ["2", length => length === 3],
  asso: ["A", length => length === 3],
  busso: ["3", length => length >= 4],
  ribusso: ["2", (length, king) => length >= 4 || (length === 3 && king)],
  venticinque: ["A", length => length >= 4],
  bussoLungo: ["3", length => length >= 5],
  ribussoLungo: ["2", length => length >= 5],
  conoscere: ["32", length => length === 3],
  secco25: ["32", length => length === 2],
  secco29: ["3A", length => length === 2],
  secco28: ["2A", length => length === 2],
};
// With two pieces, the third may be asked of the partner. "Chiedo la migliore" is not
// here: the rulebook allows it also on a guess about the partner, which says nothing sure.
const missing = { "2A": "3", "3A": "2", "32": "A" };

// Whether call is true of hand, for the suit of the card led.
export function callTrue(call, hand, card) {
  if (typeof call !== "string" || !hand.includes(card)) return false;
  const { pieces, length, king } = suitHolding(hand, suitOf(card));
  if (Object.hasOwn(standard, call)) {
    const [needed, fits] = standard[call];
    return pieces === needed && fits(length, king);
  }
  if (call === "volo") return length === 1;
  if (call === "liscio") return !pieces && length === 2;
  const [type, value, count] = call.split(":");
  if (type === "chiedo") return call.split(":").length === 2 && missing[pieces] === value;
  if (type === "lisce") return call.split(":").length === 2 && !pieces && length >= 3 && String(length) === value;
  if (type === "pezzi") return call.split(":").length === 3 && pieces.length > 0 && value === pieces
    && length >= 2 && String(length) === count;
  return false;
}

// Every call true of hand for a suit, in the order the menu shows them.
export function callsFor(hand, cardSuit) {
  const card = hand.find(other => suitOf(other) === cardSuit);
  if (card === undefined) return [];
  const { pieces, length } = suitHolding(hand, cardSuit);
  const candidates = [...Object.keys(standard), ...(missing[pieces] ? [`chiedo:${missing[pieces]}`] : []),
    ...(pieces && length >= 2 ? [`pezzi:${pieces}:${length}`] : []), "liscio", `lisce:${length}`, "volo"];
  const calls = candidates.filter(call => callTrue(call, hand, card));
  // A precise declaration that says just what a name of the table says ("Tre terzo" is
  // "Ho il tre") is left out; one that says more ("Tre quarto" against "Busso", which is
  // at least fourth) stays, and the leader chooses how much to tell.
  return calls.some(call => exact.includes(call)) ? calls.filter(call => !call.startsWith("pezzi:")) : calls;
}
const exact = ["tre", "due", "asso", "conoscere", "secco25", "secco29", "secco28"];

export const validCall = call => typeof call === "string" && call.length <= 16 && /^[a-zA-Z0-9:]+$/.test(call);

// A call as it is said at the table, in Italian whatever the page's language, as the
// game's other terms (napoletana, accusi).
const names = { tre: "Ho il tre", due: "Ho il due", asso: "Ho l'asso", busso: "Busso", ribusso: "Ribusso",
  venticinque: "Voglio il 25", bussoLungo: "Busso lungo", ribussoLungo: "Ribusso lungo", conoscere: "Mi faccio conoscere",
  secco25: "25 secco", secco29: "29 secco", secco28: "28 secco", liscio: "Liscio", volo: "Volo" };
const pieceNames = { 3: "Tre", 2: "Due", A: "Asso", 32: "25", "3A": "29", "2A": "28", "32A": "Napoli" };
const asked = { 3: "il tre", 2: "il due", A: "l'asso" };
const ordinals = ["", "", "second", "terz", "quart", "quint", "sest", "settim", "ottav", "non", "decim"];
export function callName(call) {
  if (Object.hasOwn(names, call)) return names[call];
  const [type, value, count] = call.split(":");
  // A call from another page might be none of these: then it shows as it came.
  if (type === "chiedo" && Object.hasOwn(asked, value)) return `Chiedo ${asked[value]}`;
  if (type === "lisce" && ordinals[value]) return `${ordinals[value][0].toUpperCase()}${ordinals[value].slice(1)}a`;
  if (type === "pezzi" && Object.hasOwn(pieceNames, value) && ordinals[count]) return `${pieceNames[value]} ${ordinals[count]}${value === "32A" ? "a" : "o"}`;
  return call;
}

// What a call means, as the key of its explanation (i18n.js) and its parameters.
export function callMeaning(call) {
  if (Object.hasOwn(names, call)) return [`cards.callMeaning.${call}`, {}];
  const [type, value, count] = call.split(":");
  if (type === "chiedo") return ["cards.callMeaning.chiedo", { piece: value }];
  if (type === "lisce") return ["cards.callMeaning.lisce", { count: Number(value) }];
  return ["cards.callMeaning.pezzi", { count: Number(count) }];
}

// What a bot says leading card: the random bot any true call or none; the others the
// call that tells the partner most, from the table's names first; the easy bot only
// half the time. A string, or null for mute.
const preference = ["secco25", "secco29", "secco28", "conoscere", "tre", "due", "asso", "bussoLungo", "ribussoLungo",
  "busso", "ribusso", "venticinque", "chiedo", "pezzi", "volo", "liscio", "lisce"];
const rankOfCall = call => {
  const index = preference.indexOf(call.split(":")[0]);
  return index < 0 ? preference.indexOf(call) : index;
};
export function botCall(hand, card, level, pick) {
  const calls = callsFor(hand, suitOf(card));
  if (!calls.length) return null;
  if (level === "random") {
    const index = pick(calls.length + 1);
    return index < calls.length ? calls[index] : null;
  }
  if (level === "easy" && pick(2)) return null;
  return [...calls].sort((a, b) => rankOfCall(a) - rankOfCall(b))[0];
}

// What a call tells of the suit's pieces the speaker held when it spoke: a string of
// "3", "2" and "A" (exactly those), or null when it does not say (volo).
export function piecesTold(call) {
  if (Object.hasOwn(standard, call)) return standard[call][0];
  if (call === "liscio") return "";
  const [type, value] = call.split(":");
  if (type === "lisce") return "";
  if (type === "pezzi") return value;
  if (type === "chiedo") return Object.keys(missing).find(pieces => missing[pieces] === value) ?? null;
  return null;
}

// What a call tells of the suit's length when it was said, the card led included:
// [true, n] for exactly n, [false, n] for at least n; null when it does not say.
const lengths = { tre: [true, 3], due: [true, 3], asso: [true, 3], conoscere: [true, 3], secco25: [true, 2],
  secco29: [true, 2], secco28: [true, 2], busso: [false, 4], venticinque: [false, 4], ribusso: [false, 3],
  bussoLungo: [false, 5], ribussoLungo: [false, 5], liscio: [true, 2], volo: [true, 1] };
export function lengthTold(call) {
  if (Object.hasOwn(lengths, call)) return lengths[call];
  const [type, value, count] = call.split(":");
  if (type === "lisce") return [true, Number(value)];
  if (type === "pezzi") return [true, Number(count)];
  return null;
}

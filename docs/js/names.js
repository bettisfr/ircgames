// Readable nicknames such as "volpe-astuta42" or "clever-fox42", in the
// interface language. The two digits keep collisions on a shared IRC network rare.
// Every name fits the nickname pattern: lowercase ASCII, hyphens, at most 16 characters.
import { language } from "./i18n.js?v=i18n-cache";

const italian = {
  animals: [["volpe", "f"], ["lince", "f"], ["lontra", "f"], ["civetta", "f"], ["lepre", "f"], ["gazza", "f"],
    ["gufo", "m"], ["lupo", "m"], ["orso", "m"], ["airone", "m"], ["tasso", "m"], ["falco", "m"]],
  adjectives: [["astuto", "astuta"], ["saggio", "saggia"], ["rapido", "rapida"], ["calmo", "calma"],
    ["fiero", "fiera"], ["audace", "audace"], ["felice", "felice"], ["veloce", "veloce"]],
};
const english = {
  animals: ["fox", "lynx", "otter", "owl", "hare", "magpie", "wolf", "bear", "heron", "badger", "falcon", "crane"],
  adjectives: ["clever", "wise", "swift", "calm", "proud", "bold", "happy", "lucky"],
};

export function readableName(random = Math.random, lang = language()) {
  const pick = list => list[Math.floor(random() * list.length)];
  const number = String(Math.floor(random() * 90) + 10);
  if (lang === "it") {
    const [animal, gender] = pick(italian.animals);
    const adjective = pick(italian.adjectives)[gender === "m" ? 0 : 1];
    return `${animal}-${adjective}${number}`;
  }
  return `${pick(english.adjectives)}-${pick(english.animals)}${number}`;
}

export const testing = { italian, english };

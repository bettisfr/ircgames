// The bots' report (bots.html, in Italian): how each level of each game thinks, and how it
// does against the level below. The scores are bot-results.js, written by rl/bench_report.mjs.
import { webGames as games } from "../games/web.js";
import { gamePreview } from "./game-art.js";
import { element } from "./ui/controls.js";
import { oracles, results, updated } from "./bot-results.js";

const levelNames = { random: "Casuale", easy: "Facile", medium: "Medio", strong: "Forte", expert: "Esperto", perfect: "Perfetto", oracle: "Oracolo" };
const RULES = "Regole", SEARCH = "Ricerca", MONTE = "Monte Carlo", NET = "Rete neurale", BOTH = "Ricerca + rete", SOLVER = "Soluzione esatta", ENGINE = "Stockfish";
const slipping = "Gioca come il Medio, ma una mossa su tre è a caso.";
const thumbs = text => [RULES, text];
const imagined = (text = "Immagina molte distribuzioni delle carte coperte, le gioca fino in fondo e sceglie la carta che rende di più. Circa 0,25 s.") => [MONTE, text];

// [id, name, seats, { level: [type, how it thinks] }], levels from the weakest.
const report = [
  ["tris", "Tris", [2], {
    easy: thumbs("Chiude un tris se può, blocca quello avversario due volte su tre, poi gioca a caso."),
    perfect: [SOLVER, "Esamina tutta la partita: non perde mai."] }],
  ["connect-four", "Forza quattro", [2], {
    easy: [SEARCH, "Guarda 2 mosse avanti; una su quattro è a caso."],
    medium: [SEARCH, "Guarda 3 mosse avanti."],
    strong: [SEARCH, "Va più a fondo che può in 0,7 s."],
    perfect: [SOLVER, "Risolutore completo con un libro di aperture: gioca sempre la mossa migliore."] }],
  ["othello", "Othello", [2], {
    easy: [SEARCH, "Guarda 1 mossa avanti; una su cinque è a caso."],
    medium: [SEARCH, "Guarda 2 mosse avanti."],
    strong: [SEARCH, "Va più a fondo che può in 0,9 s, con il finale esatto."] }],
  ["checkers", "Dama italiana", [2], {
    easy: [SEARCH, "Guarda 2 mosse avanti; una su quattro è a caso."],
    medium: [SEARCH, "Guarda 4 mosse avanti."],
    strong: [SEARCH, "Va più a fondo che può in 0,9 s."] }],
  ["chess", "Scacchi", [2], {
    easy: [ENGINE, "Abilità 0 su 20, 3 mosse avanti."],
    medium: [ENGINE, "Abilità 6 su 20, 0,3 s a mossa."],
    strong: [ENGINE, "Abilità massima, 1 s a mossa."],
    expert: [ENGINE, "Abilità massima, 3 s a mossa."] }],
  ["go", "Go", [2], {
    easy: thumbs("Cattura, salva le sue pietre e sta lontano dall’atari; una mossa su cinque è a caso."),
    medium: [MONTE, "Prova molte partite simulate per 0,5 s."],
    strong: [MONTE, "Come il Medio, ma per 1,8 s (il doppio sul 19×19)."] }],
  ["mill", "Mulino", [2], {
    easy: [SEARCH, "Guarda 1 mossa avanti; una su quattro è a caso."],
    medium: [SEARCH, "Guarda 3 mosse avanti."],
    strong: [SEARCH, "Guarda fino a 6 mosse avanti, in 0,75 s al massimo."],
    expert: [SEARCH, "Va più a fondo che può in 0,8 s, di solito oltre 10 mosse. Con 8 pedine o meno in tutto gioca il finale esatto."] }],
  ["domino", "Domino", [2], {
    easy: thumbs("Scarica le tessere più pesanti; una mossa su tre è a caso."),
    medium: thumbs("Corre a finire le tessere: lascia numeri che l’altro probabilmente non ha e che lui può coprire."),
    strong: [MONTE, "Immagina le tessere coperte, tenendo conto dei numeri su cui l’altro ha dovuto pescare, e gioca ogni caso fino in fondo. Al massimo 0,25 s."] }],
  ["battleship", "Battaglia navale", [2], {
    easy: thumbs("Spara dove capita e, se ha colpito, lì accanto; un colpo su quattro è comunque a caso."),
    medium: thumbs("Cerca a scacchiera, insiste attorno a un colpo a segno e segue la linea quando ne ha due di fila."),
    strong: ["Calcolo", "Conta tutti i modi in cui le navi rimaste possono ancora stare e spara nella casella più probabile."],
    expert: ["Calcolo", "Spara come il Forte, ma nasconde meglio le sue navi: prova più flotte e sceglie quella nei punti dove è meno probabile cercarla. Una volta su quattro le mette a caso, per non essere prevedibile."] }],
  ["briscola", "Briscola", [2, 4], {
    easy: thumbs(slipping), medium: thumbs("Regole pratiche su carichi, briscole e punti in tavola."), strong: imagined(),
    expert: [NET, "In due: rete addestrata giocando contro sé stessa, risposta immediata e finale esatto. In quattro: ricerca guidata dalla rete, fino a 4 s."] }],
  ["tressette", "Tressette", [2, 4], {
    easy: thumbs(slipping), medium: thumbs("Regole pratiche; in quattro ascolta le parlate del compagno."),
    strong: imagined(),
    expert: [NET, "Rete addestrata giocando contro sé stessa, una per due e una per quattro giocatori. In quattro ricorda chi ha giocato ogni carta. Risposta immediata."] }],
  ["scopa", "Scopa", [2], {
    easy: thumbs(slipping), medium: thumbs("Regole pratiche su prese, scope, denari e primiera."), strong: imagined(),
    expert: [BOTH, "Come il Forte, ma le partite immaginate le gioca la rete. Fino a 1 s."] }],
  ["scopone", "Scopone scientifico", [4], {
    easy: thumbs(slipping), medium: thumbs("Le regole pratiche della Scopa."), strong: imagined(),
    expert: [NET, "Rete addestrata giocando contro sé stessa, che ricorda chi ha giocato ogni carta. Risposta immediata."] }],
  ["rubamazzo", "Rubamazzo", [2, 4], {
    easy: thumbs(slipping), medium: thumbs("Regole pratiche su prese e mazzi da rubare."), strong: imagined() }],
  ["asso-pigliatutto", "Asso pigliatutto", [2, 4], {
    easy: thumbs(slipping), medium: thumbs("Le regole pratiche della Scopa, con l’asso che prende tutto."), strong: imagined() }],
  ["scopa-dassi", "Scopa d'assi", [2, 4], {
    easy: thumbs(slipping), medium: thumbs("Prende la carta di pari valore e l'asso tutto il tavolo; evita di lasciare un tavolo che un asso può spazzare."), strong: imagined("Immagina le carte coperte, gioca ogni smazzata fino in fondo e sceglie la mossa che prende più carte. Circa 0,25 s.") }],
  ["traversone", "Traversone", [4], {
    easy: thumbs(slipping), medium: thumbs("Regole pratiche per evitare le prese che costano."), strong: imagined(),
    expert: [NET, "Rete addestrata giocando contro sé stessa. Risposta immediata."] }],
  ["scala-40", "Scala 40", [2, 4], {
    easy: thumbs(slipping),
    medium: thumbs("Cala appena può, attacca e scarta la carta più alta. Pesca sempre dal mazzo."),
    strong: ["Pianificazione", "Per ogni scarto possibile cerca le calate migliori e tiene le carte che più facilmente si completano. Prende lo scarto quando gli serve e recupera i jolly."] }],
  ["ramino", "Ramino", [2, 4], {
    easy: thumbs(slipping),
    medium: thumbs("Cala appena può, attacca e scarta la carta più alta. Pesca dal mazzo o dagli scarti a caso."),
    strong: ["Pianificazione", "Come alla Scala 40: per ogni scarto possibile cerca le calate migliori e tiene le carte che più facilmente si completano. Prende lo scarto solo quando gli serve."] }],
  ["burraco", "Burraco", [2, 4], {
    easy: thumbs(slipping),
    medium: thumbs("Regole pratiche per pescare, calare, attaccare e scartare."),
    strong: ["Pianificazione", "Dà un valore in punti a ogni calata, contando i burrachi puliti e sporchi, il pozzetto e la chiusura. Raccoglie gli scarti solo se conviene, tiene jolly e pinelle e non regala carte utili agli avversari."] }],
];

const number = value => value.toLocaleString("it-IT");
const percent = value => `${number(value)}%`;
const find = (id, seats, level) => results.find(row => row.game === id && row.seats === seats && row.a === level);
// 1 when it clearly beats the level below, -1 when it clearly loses to it, 0 when the margin holds 50%.
const verdict = ({ score, margin }) => score - margin > 50 ? 1 : score + margin < 50 ? -1 : 0;
// With a wide margin, no clear winner only means too few games.
const words = row => verdict(row) > 0 ? "" : verdict(row) < 0 ? "peggiore" : row.margin > 6 ? "incerto" : "alla pari";
// The Oracle is no level: its own colour, whatever its score.
const tone = row => row.a === "oracle" ? "is-oracle" : ({ "": "is-good", peggiore: "is-bad", incerto: "is-unsure", "alla pari": "is-even" })[words(row)];
const value = (row, text) => element("span", text, `bots-value ${tone(row)}`);

function track(row) {
  const line = element("span", "", `track ${tone(row)}`);
  line.setAttribute("aria-hidden", "true");
  const from = Math.max(0, row.score - row.margin), to = Math.min(100, row.score + row.margin);
  const range = element("i"), dot = element("b");
  range.style.left = `${from}%`;
  range.style.width = `${to - from}%`;
  dot.style.left = `${row.score}%`;
  line.append(range, dot);
  line.title = details(row);
  return line;
}
const details = row => `${percent(row.score)} contro ${levelNames[row.b]}, margine ±${number(row.margin)}, ${number(row.games)} partite`;

// All the steps in one table.
// Card games have the Oracle too: a bot that sees every hand, for reference only.
// Those not measured yet are planned, but for the ones being measured now.
const measuring = [];
const columns = ["easy", "medium", "strong", "top"];
const part = id => games[id].category === "card" ? "card" : "board";
const variants = report.flatMap(([id, name, seats, levels]) => seats.map(count => ({ id, name, count, levels, many: seats.length > 1 })));
for (const { id, name, count, levels, many } of variants) {
  const line = element("tr");
  const head = element("th");
  head.scope = "row";
  const link = element("a", name);
  link.href = `#gioco-${id}`;
  head.append(link);
  if (many) head.append(element("small", `${count} giocatori`));
  line.append(head);
  for (const column of columns) {
    const level = column === "top" ? (levels.perfect ? "perfect" : "expert") : column;
    const cell = element("td");
    const row = find(id, count, level);
    if (!levels[level]) cell.append(element("span", "–", "bots-none"));
    else if (!row) cell.append(element("small", "in misura"));
    else {
      cell.append(value(row, percent(row.score)), track(row));
      const usual = { easy: "random", medium: "easy", strong: "medium", expert: "strong", perfect: "strong" }[level];
      const notes = [row.b === usual ? "" : `su ${levelNames[row.b]}`, words(row)].filter(Boolean);
      if (notes.length) cell.append(element("small", notes.join(" · ")));
    }
    line.append(cell);
  }
  if (part(id) === "card") {
    const cell = element("td", "", "bots-oracle");
    const row = oracles.find(({ game, seats: players }) => game === id && players === count);
    if (row) cell.append(value(row, percent(row.score)), track(row));
    else cell.append(element("small", measuring.includes(`${id} ${count}`) ? "in calcolo" : "in programma", "bots-pending"));
    line.append(cell);
  }
  document.querySelector(`#steps-${part(id)} tbody`).append(line);
}

// The steps that do not climb.
const place = row => {
  const [, name, seats] = report.find(([id]) => id === row.game);
  return `${name}${seats.length > 1 ? ` in ${row.seats === 2 ? "due" : "quattro"}` : ""}`;
};
const flat = results.filter(row => verdict(row) < 1).sort((x, y) => x.score - y.score);
for (const row of flat) document.querySelector(`#review-${part(row.game)}`).append(element("li",
  `${place(row)}: ${levelNames[row.a]} ${{ peggiore: "peggio del", incerto: "non ancora distinguibile dal", "alla pari": "alla pari col" }[words(row)]} ${levelNames[row.b]}, ${percent(row.score)} ±${number(row.margin)} su ${number(row.games)} partite.`));
for (const id of ["board", "card"]) {
  const review = document.querySelector(`#review-${id}`);
  if (!review.childElementCount) review.append(element("li", "Nessuno: ogni livello batte quello sotto."));
}

const expected = variants.reduce((total, { levels }) => total + Object.keys(levels).length, 0);
document.querySelector("#progress").textContent = `Aggiornato al ${updated}: ${results.length} confronti su ${expected}`
  + (results.length < expected ? "; gli altri sono in misura." : ".");
for (const id of ["board", "card"]) {
  const own = results.filter(row => part(row.game) === id);
  document.querySelector(`#climbing-${id}`).textContent = `In ${own.filter(row => verdict(row) > 0).length} confronti su ${own.length} il livello sopra è chiaramente più forte.`;
}

// One panel a game, from its strongest level.
for (const [id, name, seats, levels] of report) {
  const panel = element("article", "", "panel bots-game");
  panel.id = `gioco-${id}`;
  const header = element("header");
  const cover = element("div", "", "bots-cover");
  cover.append(gamePreview(id, games[id]));
  header.append(cover, element("h3", name));
  const rows = element("ol", "", "bots-levels");
  for (const [level, [type, text]] of Object.entries(levels).reverse()) {
    const item = element("li");
    const how = element("div"), scores = element("div");
    const line = element("p");
    line.append(element("span", type, "bots-type"), text);
    how.append(line);
    const found = seats.map(count => find(id, count, level));
    const timed = found.filter(row => row?.ms !== undefined);
    if (timed.length) how.append(element("span", `Tempo misurato: ${number(Math.max(...timed.map(row => row.ms))).replace(/^0$/, "meno di 1")} ms a mossa in media.`, "bots-time"));
    found.forEach((row, index) => {
      const score = element("div", "", "bots-score");
      const table = seats.length > 1 ? `${seats[index]} giocatori · ` : "";
      if (row) score.append(track(row), value(row, `${percent(row.score)} ±${number(row.margin)}`),
        element("small", `${table}contro ${levelNames[row.b]} · ${number(row.games)} partite${words(row) && ` · ${words(row)}`}`));
      else score.append(element("small", `${table}in misura`));
      scores.append(score);
    });
    item.append(element("strong", levelNames[level]), how, scores);
    rows.append(item);
  }
  panel.append(header, rows);
  document.querySelector(`#games-${part(id)}`).append(panel);
}

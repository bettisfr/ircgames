// Chess bots: Stockfish (vendor/stockfish), asked over UCI. In the browser it runs in a
// Web Worker, loaded the first time a bot has to move, so the page never waits for it;
// a test may give it another engine with the same two calls. Its "Skill Level" and the
// time it may think make the levels; any failure leaves the table to a random move.
//
//   engine: { post(line), listen(line => …) }

const workerUrl = new URL("./vendor/stockfish/stockfish-19-lite-single.js", import.meta.url);

function browserEngine() {
  const worker = new Worker(workerUrl);
  return {
    post: line => worker.postMessage(line),
    listen: callback => {
      worker.onmessage = event => callback(String(event.data));
      worker.onerror = () => callback("error");
    },
  };
}

// One engine for the page, its requests one after the other.
export function stockfish(createEngine = browserEngine) {
  let engine = null;
  let waiting = null; // { until(line), resolve, reject }
  let queue = Promise.resolve();
  function expect(until) {
    return new Promise((resolve, reject) => { waiting = { until, resolve, reject }; });
  }
  function start() {
    engine = createEngine();
    engine.listen(line => {
      if (line === "error") {
        waiting?.reject(new Error("The chess engine failed"));
        waiting = null;
        engine = null;
        return;
      }
      if (waiting?.until(line)) {
        const { resolve } = waiting;
        waiting = null;
        resolve(line);
      }
    });
    engine.post("uci");
    return expect(line => line === "uciok");
  }
  // The engine's move (as from-to and promotion, "e7e8q") in this position.
  return function bestMove(fen, { skill, depth, movetime }) {
    const task = queue.then(async () => {
      if (!engine) await start();
      engine.post(`setoption name Skill Level value ${skill}`);
      engine.post("isready");
      await expect(line => line === "readyok");
      engine.post(`position fen ${fen}`);
      engine.post(depth ? `go depth ${depth}` : `go movetime ${movetime}`);
      const line = await expect(text => text.startsWith("bestmove"));
      return line.split(" ")[1];
    });
    queue = task.catch(() => {});
    return task;
  };
}

const levels = {
  // Skill 0 looking three moves ahead: it blunders now and then, as a beginner does.
  easy: { skill: 0, depth: 3 },
  medium: { skill: 6, movetime: 300 },
  strong: { skill: 20, movetime: 1000 },
  // At full strength, thinking three times as long.
  expert: { skill: 20, movetime: 3000 },
};

// The policies for each level, sharing one engine.
export function chessLevels(createEngine) {
  const bestMove = stockfish(createEngine);
  return Object.fromEntries(Object.entries(levels).map(([id, settings]) =>
    [id, ({ view }) => bestMove(view.fen, settings)]));
}

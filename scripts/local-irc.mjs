import { startIrc } from "../tests/e2e/ircd.mjs";

const irc = await startIrc(8765, { recordLog: false });
console.log(`IRC locale in ascolto su ws://127.0.0.1:${irc.port}/ (PID ${process.pid})`);

// Starts a server and, if it stops before it says it's ready, starts it again, up to a number of attempts:
//   node scripts/start-until-ready.mjs <ready text> <attempts> -- <command> [arguments...]
// The server's output passes straight through, so whatever waits for the ready text still sees it. Once the server is
// ready it isn't started again: this exits when the server does, with its exit code, and passes on a request to stop.
// The WordPress browser tests start Playground's server through it, since a first start downloads WordPress.
import { spawn } from "node:child_process";

const [ready, attemptsText, separator, command, ...args] = process.argv.slice(2);
const attempts = Number(attemptsText);
if (!ready || !Number.isInteger(attempts) || attempts < 1 || separator !== "--" || !command) {
  console.error("Usage: node scripts/start-until-ready.mjs <ready text> <attempts> -- <command> [arguments...]");
  process.exit(2);
}

/** @type {import("node:child_process").ChildProcess | null} */
let server = null;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (server) server.kill(signal);
    else process.exit(1);
  });
}

/**
 * One start. Resolves when the server stops: whether it said it was ready, and its exit code.
 * @returns {Promise<{ wasReady: boolean; code: number }>}
 */
function start() {
  return new Promise((resolve) => {
    let wasReady = false;
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    server = child;
    /**
     * @param {import("node:stream").Readable} from
     * @param {NodeJS.WriteStream} to
     */
    const pass = (from, to) => {
      // The end of the last chunk, so ready text split across two chunks is still seen.
      let tail = "";
      from.on("data", (chunk) => {
        to.write(chunk);
        const text = tail + chunk.toString();
        if (text.includes(ready)) wasReady = true;
        tail = text.slice(-ready.length);
      });
    };
    pass(/** @type {import("node:stream").Readable} */ (child.stdout), process.stdout);
    pass(/** @type {import("node:stream").Readable} */ (child.stderr), process.stderr);
    child.on("error", (error) => {
      console.error(error.message);
      resolve({ wasReady, code: 1 });
    });
    child.on("close", (code, signal) => resolve({ wasReady, code: code ?? (signal ? 1 : 0) }));
  });
}

for (let attempt = 1; ; attempt++) {
  const { wasReady, code } = await start();
  if (wasReady || attempt >= attempts) process.exit(code);
  console.error(`The server stopped before it was ready (exit code ${code}). Starting it again: ${attempt + 1} of ${attempts}.`);
}

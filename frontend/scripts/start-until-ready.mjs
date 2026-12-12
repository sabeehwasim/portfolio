// Starts a server and, if it stops before it says it's ready, starts it again, up to a number of attempts:
//   node scripts/start-until-ready.mjs <ready text> <attempts> -- <command> [arguments...]
// The server's output passes straight through, so whatever waits for the ready text still sees it. Once the server is
// ready it isn't started again: this exits when the server does, with its exit code. A request to stop goes on to the
// server and is final: a server stopped while it starts isn't started again.
// The WordPress browser tests start Playground's server through it, since a first start downloads WordPress.
import { spawn } from "node:child_process";
import { constants } from "node:os";

/**
 * @typedef {object} StartOptions
 * @property {string} ready text the server prints once it's ready
 * @property {number} attempts how many times to start it, at most
 * @property {string} command
 * @property {string[]} args
 * @property {(text: string | Buffer, stream: "stdout" | "stderr") => void} [write] where the server's output goes
 */

/**
 * @param {StartOptions} options
 * @returns {{ done: Promise<number>; stop: (signal?: NodeJS.Signals) => void }} `done` gives the exit code: the
 *   server's, or 128 plus the signal's number once stopped
 */
export function startUntilReady({ ready, attempts, command, args, write = (text, stream) => process[stream].write(text) }) {
  /** @type {NodeJS.Signals | null} */
  let stopping = null;
  /** @type {import("node:child_process").ChildProcess | null} */
  let server = null;

  /** One start. Resolves when the server stops: whether it said it was ready, and its exit code. */
  const start = () =>
    /** @type {Promise<{ wasReady: boolean; code: number }>} */ (
      new Promise((resolve) => {
        let wasReady = false;
        const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
        server = child;
        /**
         * @param {import("node:stream").Readable | null} from
         * @param {"stdout" | "stderr"} to
         */
        const pass = (from, to) => {
          // The end of the last chunk, so ready text split across two chunks is still seen.
          let tail = "";
          from?.on("data", (chunk) => {
            write(chunk, to);
            const text = tail + chunk.toString();
            if (text.includes(ready)) wasReady = true;
            tail = text.slice(-ready.length);
          });
        };
        pass(child.stdout, "stdout");
        pass(child.stderr, "stderr");
        child.on("error", (error) => {
          write(`${error.message}\n`, "stderr");
          resolve({ wasReady, code: 1 });
        });
        child.on("close", (code, signal) => resolve({ wasReady, code: code ?? (signal ? 1 : 0) }));
      })
    );

  const stopped = () => 128 + (constants.signals[stopping ?? "SIGTERM"] ?? 15);
  const done = (async () => {
    for (let attempt = 1; ; attempt++) {
      if (stopping) return stopped();
      const { wasReady, code } = await start();
      server = null;
      if (stopping) return stopped();
      if (wasReady || attempt >= attempts) return code;
      write(`The server stopped before it was ready (exit code ${code}). Starting it again: ${attempt + 1} of ${attempts}.\n`, "stderr");
    }
  })();

  return {
    done,
    stop: (signal = "SIGTERM") => {
      stopping = signal;
      server?.kill(signal);
    },
  };
}

if (import.meta.main) {
  const [ready, attemptsText, separator, command, ...args] = process.argv.slice(2);
  const attempts = Number(attemptsText);
  if (!ready || !Number.isInteger(attempts) || attempts < 1 || separator !== "--" || !command) {
    console.error("Usage: node scripts/start-until-ready.mjs <ready text> <attempts> -- <command> [arguments...]");
    process.exit(2);
  }
  const run = startUntilReady({ ready, attempts, command, args });
  for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) process.on(signal, () => run.stop(signal));
  // exitCode rather than exit(), so output still on its way through a pipe isn't cut off.
  process.exitCode = await run.done;
}

/**
 * The team chat's alert: one message to a Discord webhook. It waits for Discord to confirm (`wait=true`), gives up
 * after 5 seconds and pings nobody, whatever the text says. Failures are logged by status alone, never with the
 * webhook's address, which is its password.
 */

export type AlertResult = { sent: true; at: Date } | { sent: false; reason: "timeout" | "failed" };

const TIMEOUT_MS = 5000;

export async function sendAlert(
  url: string,
  text: string,
  opts: { fetchImpl?: typeof fetch; now?: () => Date } = {},
): Promise<AlertResult> {
  const fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = opts.now ?? (() => new Date());
  try {
    const target = new URL(url);
    target.searchParams.set("wait", "true");
    const response = await fetchImpl(target, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => {});
    if (!response.ok) {
      console.warn(`Forms: the chat answered ${response.status}`);
      return { sent: false, reason: "failed" };
    }
    return { sent: true, at: now() };
  } catch (error) {
    const timeout = error instanceof DOMException && error.name === "TimeoutError";
    console.warn(timeout ? "Forms: the chat didn't answer in time" : "Forms: the chat couldn't be reached");
    return { sent: false, reason: timeout ? "timeout" : "failed" };
  }
}

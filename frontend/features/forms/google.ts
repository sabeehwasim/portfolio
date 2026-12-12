import { sign } from "node:crypto";
import { readPrivateKey } from "./config";
import { HEADER } from "./request";

/**
 * A small Google Sheets client with its own sign-in: a service account's RS256 JWT, exchanged for an access token
 * and kept until five minutes before it expires. Every request gives up after 8 seconds. Failures are logged by
 * status alone: never a body, a token or the key.
 */

export type GoogleConfig = { email: string; privateKey: string; sheetId: string; tab: string };

export type SheetsClient = {
  /** Adds one row under the table, as raw text (never a formula), and says which row it landed on. */
  appendRow(row: string[]): Promise<{ row: number }>;
  /** Writes the header into A1:H1 unless it's already there; checked once per client. */
  ensureHeader(): Promise<void>;
  /** Clears every row under the header and says how many held something. */
  clearRows(): Promise<number>;
};

/** Google's answer, by status; 0 when Google didn't answer in time, or at all. */
export class SheetsError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(status === 0 ? "Google Sheets didn't answer" : `Google Sheets answered ${status}`);
    this.name = "SheetsError";
    this.status = status;
  }
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const SHEETS_URL = "https://sheets.googleapis.com/v4/spreadsheets";
const TIMEOUT_MS = 8000;
const TOKEN_SECONDS = 3600;
const RENEW_EARLY_MS = 5 * 60_000;
const JSON_HEADERS = { "content-type": "application/json" };

const base64url = (text: string) => Buffer.from(text).toString("base64url");

/** The service account's signed request for a token, good for an hour from `now`. */
export function signJwt(config: GoogleConfig, now: Date): string {
  const iat = Math.floor(now.getTime() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({ iss: config.email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + TOKEN_SECONDS }),
  );
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), readPrivateKey(config.privateKey));
  return `${header}.${claims}.${signature.toString("base64url")}`;
}

/** "Returns" as it is; a name with anything else in it quoted, as A1 notation wants. */
function tabReference(tab: string): string {
  return /^[A-Za-z0-9_]+$/.test(tab) ? tab : `'${tab.replace(/'/g, "''")}'`;
}

export function createSheetsClient(
  config: GoogleConfig,
  opts: { fetchImpl?: typeof fetch; now?: () => Date } = {},
): SheetsClient {
  const fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = opts.now ?? (() => new Date());
  const tab = tabReference(config.tab);
  const values = (cells: string) => `values/${encodeURIComponent(`${tab}!${cells}`)}`;
  let token: { value: string; renewAt: number } | null = null;
  let header: Promise<void> | null = null;

  /** One request with the timeout; no answer is a SheetsError with status 0. */
  async function send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw failed(0);
    }
  }

  function failed(status: number): SheetsError {
    console.warn(status === 0 ? "Forms: Google didn't answer" : `Forms: Google answered ${status}`);
    return new SheetsError(status);
  }

  async function accessToken(): Promise<string> {
    const at = now();
    if (token && at.getTime() < token.renewAt) return token.value;
    const response = await send(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: signJwt(config, at),
      }).toString(),
    });
    if (!response.ok) throw failed(response.status);
    const body = (await response.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;
    if (typeof body?.access_token !== "string") throw failed(502);
    const seconds = typeof body.expires_in === "number" ? body.expires_in : TOKEN_SECONDS;
    token = { value: body.access_token, renewAt: at.getTime() + seconds * 1000 - RENEW_EARLY_MS };
    return token.value;
  }

  /** A Sheets API call. A 401 means the token went bad early: one fresh token and one more try. */
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const authorization = `Bearer ${await accessToken()}`;
      const response = await send(`${SHEETS_URL}/${encodeURIComponent(config.sheetId)}/${path}`, {
        ...init,
        headers: { ...init.headers, authorization },
      });
      if (response.status === 401 && attempt === 1) {
        token = null;
        continue;
      }
      if (!response.ok) throw failed(response.status);
      return (await response.json().catch(() => {
        throw failed(502);
      })) as T;
    }
  }

  return {
    async appendRow(row) {
      const answer = await call<{ updates?: { updatedRange?: unknown } }>(
        `${values("A:H")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&includeValuesInResponse=true`,
        { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ values: [row] }) },
      );
      // "Returns!A14:H14": the row number follows the last "!", as the tab's own name may hold one.
      const range = answer.updates?.updatedRange;
      const number = typeof range === "string" ? /^\$?[A-Z]+\$?(\d+)/.exec(range.slice(range.lastIndexOf("!") + 1)) : null;
      if (!number) throw failed(502);
      return { row: Number(number[1]) };
    },

    ensureHeader() {
      header ??= (async () => {
        const answer = await call<{ values?: unknown[][] }>(values("A1:H1"));
        const first = answer.values?.[0] ?? [];
        if (first.length === HEADER.length && HEADER.every((name, i) => first[i] === name)) return;
        await call(`${values("A1:H1")}?valueInputOption=RAW`, {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ values: [HEADER] }),
        });
      })().catch((error: unknown) => {
        // A check that failed is tried again next time.
        header = null;
        throw error;
      });
      return header;
    },

    async clearRows() {
      // The clear's own answer names the range down to the bottom of the grid, however few rows were filled, so the
      // filled rows are counted first.
      const answer = await call<{ values?: unknown[][] }>(values("A2:H"));
      const filled = answer.values?.length ?? 0;
      if (filled > 0) await call(`${values("A2:H")}:clear`, { method: "POST", headers: JSON_HEADERS, body: "{}" });
      return filled;
    },
  };
}

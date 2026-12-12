// @vitest-environment node
import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type GoogleConfig, SheetsError, createSheetsClient, signJwt } from "@/features/forms/google";
import { HEADER } from "@/features/forms/request";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

const CONFIG: GoogleConfig = {
  email: "returns@dotwell-demo.iam.gserviceaccount.com",
  privateKey,
  sheetId: "sheet-123",
  tab: "Returns",
};
const NOW = new Date("2026-12-12T17:42:00Z");
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEET = "/v4/spreadsheets/sheet-123";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Call = { url: URL; init: RequestInit };

/** Google as the client meets it: a token endpoint that hands out token-1, token-2…, and the Sheets API. */
function fakeGoogle(sheets: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetchImpl = vi.fn<typeof fetch>(async (input, init = {}) => {
    const call = { url: new URL(String(input)), init };
    calls.push(call);
    if (call.url.href === TOKEN_URL) {
      tokens += 1;
      return json({ access_token: `token-${tokens}`, expires_in: 3599, token_type: "Bearer" });
    }
    return sheets(call);
  });
  return {
    fetchImpl,
    tokens: () => tokens,
    tokenCalls: () => calls.filter((call) => call.url.href === TOKEN_URL),
    sheetCalls: () => calls.filter((call) => call.url.href !== TOKEN_URL),
  };
}

const method = (call: Call) => call.init.method ?? "GET";
const bearer = (call: Call) => new Headers(call.init.headers).get("authorization");
const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

/** Everything written to the console while a test runs. */
function consoleOutput() {
  const lines: string[] = [];
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  }
  return () => lines.join("\n");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("signJwt", () => {
  it("signs an RS256 JWT Google accepts", () => {
    const [header, claims, signature] = signJwt(CONFIG, NOW).split(".");
    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    const iat = NOW.getTime() / 1000;
    expect(decode(claims)).toEqual({
      iss: CONFIG.email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    });
    expect(verify("sha256", Buffer.from(`${header}.${claims}`), publicKey, Buffer.from(signature, "base64url"))).toBe(
      true,
    );
  });

  it("reads a private key however it was pasted", () => {
    const expected = signJwt(CONFIG, NOW);
    const escaped = privateKey.replace(/\n/g, "\\n");
    const pasted = [
      escaped,
      privateKey.replace(/\n/g, "\r\n"),
      `"${escaped}"`,
      `'${privateKey}'`,
      `  ${privateKey.trimEnd()}  `,
      privateKey.replace(/\n/g, " "),
    ];
    for (const key of pasted) expect(signJwt({ ...CONFIG, privateKey: key }, NOW)).toBe(expected);
  });
});

describe("createSheetsClient", () => {
  it("appends raw values and reads the row number", async () => {
    const google = fakeGoogle(() => json({ updates: { updatedRange: "Returns!A14:H14", updatedRows: 1 } }));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });
    // RAW keeps a typed formula as text; the form has no free text, but the row is sent the same way regardless.
    const row = ["2026-12-12 17:42", "RT-7K2M9Q", "DW-10482", "=SUM(1)", "1", "Arrived damaged", "Damaged", "A refund"];

    expect(await client.appendRow(row)).toEqual({ row: 14 });
    const [call] = google.sheetCalls();
    expect(method(call)).toBe("POST");
    expect(call.url.pathname).toBe(`${SHEET}/values/Returns!A%3AH:append`);
    expect(Object.fromEntries(call.url.searchParams)).toEqual({
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      includeValuesInResponse: "true",
    });
    expect(bearer(call)).toBe("Bearer token-1");
    expect(JSON.parse(String(call.init.body))).toEqual({ values: [row] });

    const [token] = google.tokenCalls();
    const form = new URLSearchParams(String(token.init.body));
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    expect(form.get("assertion")).toBe(signJwt(CONFIG, NOW));
  });

  it("quotes a tab name that has spaces in it", async () => {
    const google = fakeGoogle(() => json({ updates: { updatedRange: "'Dotwell returns'!A3:H3" } }));
    const client = createSheetsClient({ ...CONFIG, tab: "Dotwell returns" }, { fetchImpl: google.fetchImpl });

    expect(await client.appendRow(["a"])).toEqual({ row: 3 });
    expect(google.sheetCalls()[0].url.pathname).toBe(`${SHEET}/values/'Dotwell%20returns'!A%3AH:append`);
  });

  it("checks the header once per client and writes it when it's wrong", async () => {
    const google = fakeGoogle((call) =>
      method(call) === "PUT" ? json({ updatedRange: "Returns!A1:H1" }) : json({ values: [["Received", "Ref"]] }),
    );
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });
    await client.ensureHeader();
    await client.ensureHeader();

    const calls = google.sheetCalls();
    expect(calls.map((call) => [method(call), call.url.pathname])).toEqual([
      ["GET", `${SHEET}/values/Returns!A1%3AH1`],
      ["PUT", `${SHEET}/values/Returns!A1%3AH1`],
    ]);
    expect(calls[1].url.searchParams.get("valueInputOption")).toBe("RAW");
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ values: [HEADER] });
  });

  it("leaves a right header alone, and checks again after a check that failed", async () => {
    const answers = [json({}, 503), json({ values: [HEADER] })];
    const google = fakeGoogle(() => answers.shift() ?? json({}, 500));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(client.ensureHeader()).rejects.toMatchObject({ status: 503 });
    await client.ensureHeader();
    await client.ensureHeader();
    expect(google.sheetCalls().map(method)).toEqual(["GET", "GET"]);
  });

  it("reuses a token until five minutes before it expires", async () => {
    let now = NOW;
    const google = fakeGoogle(() => json({ updates: { updatedRange: "Returns!A2:H2" } }));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => now });

    await client.appendRow(["a"]);
    now = new Date(NOW.getTime() + 54 * 60_000);
    await client.appendRow(["b"]);
    expect(google.tokens()).toBe(1);
    // The token lasts 59 minutes 59 seconds; from 54:59 on, a new one is fetched.
    now = new Date(NOW.getTime() + 55 * 60_000);
    await client.appendRow(["c"]);
    expect(google.tokens()).toBe(2);
    expect(google.sheetCalls().map(bearer)).toEqual(["Bearer token-1", "Bearer token-1", "Bearer token-2"]);
  });

  it("fetches a fresh token once after a 401", async () => {
    const answers = [json({ error: { code: 401 } }, 401), json({ updates: { updatedRange: "Returns!A3:H3" } })];
    const google = fakeGoogle(() => answers.shift() ?? json({}, 500));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });

    expect(await client.appendRow(["a"])).toEqual({ row: 3 });
    expect(google.sheetCalls().map(bearer)).toEqual(["Bearer token-1", "Bearer token-2"]);
  });

  it("a second 401 is a SheetsError", async () => {
    const google = fakeGoogle(() => json({ error: { code: 401 } }, 401));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(client.appendRow(["a"])).rejects.toMatchObject({ name: "SheetsError", status: 401 });
    expect(google.tokens()).toBe(2);
    expect(google.sheetCalls()).toHaveLength(2);
  });

  it("a failure is a SheetsError with the status, and nothing logged carries the key or the body", async () => {
    const output = consoleOutput();
    const body = JSON.stringify({ error: { message: "No permission for this-is-the-body" } });
    const google = fakeGoogle(() => new Response(body, { status: 403 }));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });

    const error = await client.appendRow(["a"]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SheetsError);
    expect(error).toMatchObject({ status: 403 });
    expect(String(error)).not.toContain("this-is-the-body");
    expect(output()).toContain("403");
    for (const secret of ["this-is-the-body", privateKey.split("\n")[1], "token-1"]) {
      expect(output()).not.toContain(secret);
    }
  });

  it("a refused sign-in is a SheetsError with Google's status", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchImpl = vi.fn<typeof fetch>(async () => json({ error: "invalid_grant" }, 400));
    const client = createSheetsClient(CONFIG, { fetchImpl, now: () => NOW });

    await expect(client.appendRow(["a"])).rejects.toMatchObject({ name: "SheetsError", status: 400 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("gives up after 8 seconds, with no answer as status 0", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const timer = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
    const fetchImpl = vi.fn<typeof fetch>(
      (input, init) =>
        new Promise((resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const client = createSheetsClient(CONFIG, { fetchImpl, now: () => NOW });

    const appending = client.appendRow(["a"]);
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    timer.abort(new DOMException("The operation timed out.", "TimeoutError"));
    await expect(appending).rejects.toMatchObject({ name: "SheetsError", status: 0 });
    expect(timeout).toHaveBeenCalledWith(8000);
  });

  it("clears the rows under the header and counts the ones that held a request", async () => {
    // The clear answers with the range it cleared, which runs to the bottom of the grid: 999 rows on a new sheet,
    // however few were filled. So the rows are counted before they're cleared.
    const google = fakeGoogle((call) =>
      method(call) === "POST"
        ? json({ spreadsheetId: "sheet-123", clearedRange: "Returns!A2:H1000" })
        : json({ range: "Returns!A2:H1000", values: [["a"], ["b"], ["c"]] }),
    );
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });

    expect(await client.clearRows()).toBe(3);
    expect(google.sheetCalls().map((call) => [method(call), call.url.pathname])).toEqual([
      ["GET", `${SHEET}/values/Returns!A2%3AH`],
      ["POST", `${SHEET}/values/Returns!A2%3AH:clear`],
    ]);
  });

  it("leaves an empty sheet alone and counts 0", async () => {
    const google = fakeGoogle(() => json({ range: "Returns!A2:H1000" }));
    const client = createSheetsClient(CONFIG, { fetchImpl: google.fetchImpl, now: () => NOW });

    expect(await client.clearRows()).toBe(0);
    expect(google.sheetCalls().map(method)).toEqual(["GET"]);
  });
});

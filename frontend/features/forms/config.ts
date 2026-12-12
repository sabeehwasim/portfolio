import { type DeploymentEnv, deploymentEnv } from "@/lib/env";
import type { GoogleConfig } from "./google";

/** What the returns form reads. Only the tab has a default. */
export const FORMS_VARIABLES = [
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_PRIVATE_KEY",
  "FORMS_SHEET_ID",
  "FORMS_SHEET_TAB",
  "FORMS_ALERT_WEBHOOK_URL",
] as const;
const REQUIRED = FORMS_VARIABLES.filter((name) => name !== "FORMS_SHEET_TAB");
export const DEFAULT_TAB = "Returns";

export type FormsMode =
  | { mode: "live"; google: GoogleConfig; webhook: string }
  | { mode: "test" }
  | { mode: "closed"; missing: string[] };

/**
 * Live with a sheet and a chat; test mode, with stand-ins, when nothing is set outside production; closed otherwise,
 * naming what's missing (names only: the values are secrets).
 */
export function formsMode(
  env: Record<string, string | undefined> = process.env,
  deployment: DeploymentEnv = deploymentEnv(env),
): FormsMode {
  const value = (name: (typeof FORMS_VARIABLES)[number]) => env[name]?.trim() ?? "";
  const missing = REQUIRED.filter((name) => value(name) === "");
  if (missing.length === 0) {
    return {
      mode: "live",
      google: {
        email: value("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
        privateKey: readPrivateKey(value("GOOGLE_PRIVATE_KEY")),
        sheetId: value("FORMS_SHEET_ID"),
        tab: value("FORMS_SHEET_TAB") || DEFAULT_TAB,
      },
      webhook: value("FORMS_ALERT_WEBHOOK_URL"),
    };
  }
  if (deployment !== "production" && FORMS_VARIABLES.every((name) => value(name) === "")) return { mode: "test" };
  return { mode: "closed", missing };
}

const PEM = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/;

/**
 * The service account's key as a PEM, however it was pasted: with `\n` escapes (as in the JSON key file), real
 * newlines, CRLF, surrounding quotes, or with its line breaks flattened to spaces. The base64 between the markers is
 * collected and wrapped again at 64 characters. Anything else is passed on trimmed, for the sign-in to refuse.
 */
export function readPrivateKey(raw: string): string {
  let key = raw.trim();
  const quote = key[0];
  if (key.length >= 2 && (quote === '"' || quote === "'") && key.endsWith(quote)) key = key.slice(1, -1);
  const pem = PEM.exec(key);
  if (!pem) return key;
  // Base64 has no backslashes, so any backslash before an r or n is an escaped line break.
  const body = pem[2].replace(/(\\+[rn])+/g, "").replace(/\s+/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${pem[1]}-----\n${lines.join("\n")}\n-----END ${pem[1]}-----\n`;
}

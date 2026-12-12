"use server";

import { cookies, headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db/client";
import { checkRateLimit, clientIp, hashClientKey, networkKey } from "@/lib/rate-limit";
import { emailKey, signupCookie } from "./email-key";
import { LANDING_LIMIT, SIGNUP_COOKIE, SIGNUP_COOKIE_MAX_AGE } from "./limits";
import {
  BAKES,
  type FieldErrors,
  type FieldName,
  JARS,
  SIGNUP_LIMITS,
  type SignupReceipt,
  checkSignup,
  maskEmail,
} from "./signup";
import { saveSignup } from "./store";

/** What the visitor sent, as text the form can show again. */
export type SentValues = Record<FieldName, string>;

export type WaitlistState =
  | { status: "idle" }
  | { status: "saved"; receipt: SignupReceipt; again: boolean }
  | { status: "invalid"; errors: FieldErrors; values: SentValues }
  | { status: "limited"; message: string; values: SentValues }
  | { status: "closed"; values: SentValues };

const FIELDS: FieldName[] = ["firstName", "email", "jar", "bakes", "note"];

/**
 * The visitor's entries, for a refused sign-up's form to show again (a page drawn without JavaScript has nothing else
 * to fill it from): text cut to the form's own limits, and a choice only if the form offers it.
 */
function sentValues(form: FormData): SentValues {
  const text = (name: FieldName) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const choice = (name: "jar" | "bakes", options: object) => (Object.hasOwn(options, text(name)) ? text(name) : "");
  return {
    firstName: text("firstName").slice(0, SIGNUP_LIMITS.firstName),
    email: text("email").slice(0, SIGNUP_LIMITS.email),
    jar: choice("jar", JARS),
    bakes: choice("bakes", BAKES),
    note: text("note").slice(0, SIGNUP_LIMITS.note),
  };
}

function limitedMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `That's a lot of sign-ups from your network. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/**
 * The waitlist form's action. The fields are checked again here, whatever the browser did. Nothing stored ever comes
 * back: whether the email was on the list already or not, the answer is built from what was sent and the browser is
 * given the same cookie, so nobody can test an address. Only a browser that sent this email before is told it's
 * already on the list, and that comes from its own cookie.
 */
export async function joinWaitlist(_previous: WaitlistState, form: FormData): Promise<WaitlistState> {
  const values = sentValues(form);
  const checked = checkSignup(Object.fromEntries(FIELDS.map((name) => [name, form.get(name) ?? undefined])));
  if (!checked.ok) return { status: "invalid", errors: checked.errors, values };
  const { data } = checked;
  const sent: SignupReceipt = {
    firstName: data.firstName,
    emailMasked: maskEmail(data.email),
    jar: data.jar,
    bakes: data.bakes,
    note: data.note,
  };
  // People never see this field; bots fill it in. They get the usual answer and nothing is kept.
  if (String(form.get("website") ?? "").trim() !== "") return { status: "saved", receipt: sent, again: false };

  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    console.error("Landing demo: SESSION_SECRET isn't set, so sign-ups are refused.");
    return { status: "closed", values };
  }
  try {
    const db = getDb();
    const clientKey = hashClientKey(networkKey(clientIp(await headers())), secret);
    const limit = await checkRateLimit(db, { ...LANDING_LIMIT, clientKey });
    if (!limit.allowed) return { status: "limited", message: limitedMessage(limit.retryAfterSeconds), values };

    const key = emailKey(data.email, secret);
    const result = await saveSignup(db, data, key);
    if (result.status === "full") {
      console.error("Landing demo: the waitlist table is full, so sign-ups are refused until the nightly purge.");
      return { status: "closed", values };
    }
    // Saved or already there, the answer and the cookie are the same. Read the cookie before setting it.
    const token = signupCookie(key, secret);
    const jar = await cookies();
    const again = jar.get(SIGNUP_COOKIE)?.value === token;
    jar.set(SIGNUP_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/landing",
      maxAge: SIGNUP_COOKIE_MAX_AGE,
    });
    return { status: "saved", receipt: sent, again };
  } catch (error) {
    unstable_rethrow(error);
    // The class name only: a failed query's message carries the sign-up's values.
    console.error("Landing demo: a sign-up's database call failed", error instanceof Error ? error.name : typeof error);
    return { status: "closed", values };
  }
}

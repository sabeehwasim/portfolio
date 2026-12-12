"use server";

import { cookies, headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db/client";
import { checkRateLimit, clientIp, hashClientKey, networkKey } from "@/lib/rate-limit";
import { emailKey } from "./email-key";
import { LANDING_LIMIT, SIGNUP_COOKIE, SIGNUP_COOKIE_MAX_AGE } from "./limits";
import { type FieldErrors, type FieldName, type SignupReceipt, checkSignup, maskEmail } from "./signup";
import { saveSignup } from "./store";

export type WaitlistState =
  | { status: "idle" }
  | { status: "saved"; receipt: SignupReceipt; again: boolean }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "limited"; message: string }
  | { status: "closed" };

const FIELDS: FieldName[] = ["firstName", "email", "jar", "bakes", "note"];

function limitedMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `That's a lot of sign-ups from your network. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/**
 * The waitlist form's action. The fields are checked again here, whatever the browser did. Nothing about another
 * visitor's sign-up ever comes back: a repeat email from another browser gets the same answer as a first sign-up,
 * built from what was sent, and only the browser that signed up is told it's already on the list.
 */
export async function joinWaitlist(_previous: WaitlistState, form: FormData): Promise<WaitlistState> {
  const checked = checkSignup(Object.fromEntries(FIELDS.map((name) => [name, form.get(name) ?? undefined])));
  if (!checked.ok) return { status: "invalid", errors: checked.errors };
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
    return { status: "closed" };
  }
  try {
    const db = getDb();
    const clientKey = hashClientKey(networkKey(clientIp(await headers())), secret);
    const limit = await checkRateLimit(db, { ...LANDING_LIMIT, clientKey });
    if (!limit.allowed) return { status: "limited", message: limitedMessage(limit.retryAfterSeconds) };

    const result = await saveSignup(db, data, emailKey(data.email, secret));
    if (result.status === "full") {
      console.error("Landing demo: the waitlist table is full, so sign-ups are refused until the nightly purge.");
      return { status: "closed" };
    }
    const jar = await cookies();
    if (result.status === "saved") {
      jar.set(SIGNUP_COOKIE, result.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/landing",
        maxAge: SIGNUP_COOKIE_MAX_AGE,
      });
      return { status: "saved", receipt: result.receipt, again: false };
    }
    if (jar.get(SIGNUP_COOKIE)?.value === result.id) return { status: "saved", receipt: result.receipt, again: true };
    return { status: "saved", receipt: sent, again: false };
  } catch (error) {
    unstable_rethrow(error);
    // The class name only: a failed query's message carries the sign-up's values.
    console.error("Landing demo: a sign-up's database call failed", error instanceof Error ? error.name : typeof error);
    return { status: "closed" };
  }
}

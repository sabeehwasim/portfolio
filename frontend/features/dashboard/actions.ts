"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { deploymentEnv } from "@/lib/env";
import { openCopy, resetCopy } from "./copies";
import { visitorKey } from "./limits";
import { DEMO_COOKIE, demoCookieOptions, sessionSecret, signSandboxId, verifySandboxCookie } from "./session";

/** What the start, expired and reset forms show: nothing yet, or the busy message. */
export type OpenState = { status: "idle" } | { status: "busy" };

// Server actions are public POST endpoints: each one checks the cookie, the limits and the storage itself.
// They take no arguments, which still fits the (previous state, form data) call that useActionState makes.

/** Opens the visitor's live copy, or makes one, then shows Today. Busy when the limits or storage say no. */
export async function openDemoAction(): Promise<OpenState> {
  return switchCopy(openCopy);
}

/** Swaps the visitor's copy for a fresh one, under the same hourly limit as opening. */
export async function resetDemoAction(): Promise<OpenState> {
  return switchCopy(resetCopy);
}

async function switchCopy(make: typeof openCopy): Promise<OpenState> {
  const jar = await cookies();
  const secret = sessionSecret();
  const result = await make(getDb(), {
    currentId: verifySandboxCookie(jar.get(DEMO_COOKIE)?.value, secret),
    visitorKey: visitorKey(await headers(), secret),
    now: new Date(),
  });
  if (result.status === "busy") return { status: "busy" };
  jar.set(DEMO_COOKIE, signSandboxId(result.sandboxId, secret), demoCookieOptions(deploymentEnv()));
  redirect("/dashboard/demo");
}

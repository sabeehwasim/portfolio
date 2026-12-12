// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { landingSignups } from "@/db/schema";
import { emailKey } from "@/features/landing/email-key";
import type { SignupInput } from "@/features/landing/signup";
import { WAITLIST_CAPACITY, saveSignup } from "@/features/landing/store";
import { createTestDb } from "../../helpers/test-db";

const MAYA: SignupInput = { firstName: "Maya", email: "maya@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" };
const KEY = emailKey(MAYA.email, "e2e-only-secret");

describe("saveSignup", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("saves a sign-up without the address", async () => {
    expect(await saveSignup(db, MAYA, KEY)).toEqual({ status: "saved" });
    const rows = await db.select().from(landingSignups);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("maya@example.com");
  });

  it("reports a second sign-up with the same key as existing, and leaves the first one as it was", async () => {
    expect(await saveSignup(db, MAYA, KEY)).toEqual({ status: "saved" });
    expect(await saveSignup(db, { ...MAYA, firstName: "Sam", note: null }, KEY)).toEqual({ status: "exists" });
    const rows = await db.select().from(landingSignups);
    expect(rows.map((row) => [row.firstName, row.note])).toEqual([["Maya", "Peak alerts"]]);
  });

  it("takes no more once the waitlist is full", async () => {
    await db.insert(landingSignups).values(
      Array.from({ length: WAITLIST_CAPACITY }, (_, n) => ({
        firstName: "Filler",
        emailKey: `key-${n}`,
        emailMasked: "f•••@example.com",
        jar: "regular",
        bakes: "monthly",
      })),
    );
    expect(await saveSignup(db, MAYA, KEY)).toEqual({ status: "full" });
  });
});

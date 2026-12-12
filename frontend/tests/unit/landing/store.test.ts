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

  it("saves a sign-up and gives back what was stored, without the address", async () => {
    const result = await saveSignup(db, MAYA, KEY);
    expect(result).toEqual({
      status: "saved",
      id: expect.any(String),
      receipt: { firstName: "Maya", emailMasked: "m•••@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" },
    });
    const rows = await db.select().from(landingSignups);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("maya@example.com");
  });

  it("reports a second sign-up with the same key as existing, with the stored row", async () => {
    const first = await saveSignup(db, MAYA, KEY);
    const second = await saveSignup(db, { ...MAYA, firstName: "Sam", note: null }, KEY);
    expect(first.status).toBe("saved");
    expect(second).toEqual({
      status: "exists",
      id: first.status === "saved" ? first.id : "",
      receipt: { firstName: "Maya", emailMasked: "m•••@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" },
    });
    expect(await db.select().from(landingSignups)).toHaveLength(1);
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

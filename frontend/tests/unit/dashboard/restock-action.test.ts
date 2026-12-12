// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { products } from "@/db/schema";
import { restockAction } from "@/features/dashboard/actions";
import { createSandbox } from "@/features/dashboard/sandbox";
import { signSandboxId } from "@/features/dashboard/session";
import { createTestDb } from "../../helpers/test-db";

const { jar, current } = vi.hoisted(() => ({
  jar: { get: vi.fn(), set: vi.fn() },
  current: { db: undefined as Db | undefined },
}));

vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/db/client")>()),
  getDb: () => current.db,
}));

const SECRET = "unit-test-secret";

let db: Db;
let sandboxId: string;
let productId: number;

beforeEach(async () => {
  db = await createTestDb();
  current.db = db;
  vi.stubEnv("SESSION_SECRET", SECRET);
  sandboxId = await createSandbox(db, new Date());
  jar.get.mockReturnValue({ value: signSandboxId(sandboxId, SECRET) });
  const [first] = await db.select({ id: products.id }).from(products).where(eq(products.sandboxId, sandboxId)).limit(1);
  productId = first.id;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function restock(units: number) {
  const form = new FormData();
  form.set("productId", String(productId));
  form.set("units", String(units));
  return restockAction(null, form);
}

async function setStock(stock: number) {
  await db.update(products).set({ stock }).where(and(eq(products.sandboxId, sandboxId), eq(products.id, productId)));
}

describe("restocking", () => {
  it("a restock can't take stock past 100,000, and the refusal names the room left", async () => {
    await setStock(98_766);
    expect(await restock(1_235)).toEqual({
      status: "invalid",
      message: "Enter at most 1,234 units: stock can't go past 100,000.",
    });
    expect(await restock(1_234)).toMatchObject({ status: "ok" });
    expect(await restock(1)).toEqual({ status: "invalid", message: "Stock is already at 100,000, the most it can be." });
  });
});

/** The Postgres error code (SQLSTATE) under whatever the driver and Drizzle wrapped the error in. */
export function pgErrorCode(error: unknown): string | undefined {
  let current = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** The constraint or index a Postgres error names, under whatever the driver and Drizzle wrapped it in. */
export function pgConstraint(error: unknown): string | undefined {
  let current = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const name = (current as { constraint?: unknown }).constraint;
    if (typeof name === "string" && name !== "") return name;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Another row already has this key. */
export const UNIQUE_VIOLATION = "23505";
/** An exclusion constraint refused the row: here, two appointments for one stylist at once. */
export const EXCLUSION_VIOLATION = "23P01";

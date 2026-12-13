import { randomBytes } from "node:crypto";

let lastIdMs = 0;

/**
 * A time-ordered UUID (version 7): a 48-bit millisecond clock, then random bits. Every key in a demo's
 * tables starts with the copy's id, so a later id puts a new copy's rows at the end of each index, where
 * pages fill up, instead of splitting pages half-empty in the middle (random ids cost a copy up to 50% more).
 */
export function newSandboxId(): string {
  lastIdMs = Math.max(Date.now(), lastIdMs + 1);
  const bytes = randomBytes(16);
  bytes.writeUIntBE(lastIdMs, 0, 6);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { bookingSandboxes, emails } from "@/db/schema";
import type { EmailKind } from "@/db/schema/booking";
import type { EmailDetails } from "../emails/details";

export type EmailSummary = {
  id: number;
  kind: EmailKind;
  toName: string;
  toEmail: string;
  subject: string;
  sentAt: Date;
  /** Sent by the visitor's own actions, after the copy was made (the generated emails are older). */
  fresh: boolean;
};

export type EmailView = EmailSummary & { details: EmailDetails };

const summary = {
  id: emails.id,
  kind: emails.kind,
  toName: emails.toName,
  toEmail: emails.toEmail,
  subject: emails.subject,
  sentAt: emails.sentAt,
  fresh: sql<boolean>`${emails.sentAt} >= ${bookingSandboxes.createdAt}`,
};

const inCopy = (sandboxId: string) => eq(emails.sandboxId, sandboxId);
const withCopy = eq(bookingSandboxes.id, emails.sandboxId);

/** Every email in the copy, newest first. */
export async function listEmails(db: Db, sandboxId: string): Promise<EmailSummary[]> {
  return db
    .select(summary)
    .from(emails)
    .innerJoin(bookingSandboxes, withCopy)
    .where(inCopy(sandboxId))
    .orderBy(desc(emails.sentAt), desc(emails.id));
}

/** One email with what it showed when sent, or null when it isn't in the copy. */
export async function findEmail(db: Db, sandboxId: string, id: number): Promise<EmailView | null> {
  const [row] = await db
    .select({ ...summary, details: emails.details })
    .from(emails)
    .innerJoin(bookingSandboxes, withCopy)
    .where(and(inCopy(sandboxId), eq(emails.id, id)));
  return row ? { ...row, details: row.details as EmailDetails } : null;
}

/** How many emails the visitor's own actions have sent, for the Sent emails link. */
export async function freshEmailCount(db: Db, sandboxId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(emails)
    .innerJoin(bookingSandboxes, withCopy)
    .where(and(inCopy(sandboxId), gte(emails.sentAt, bookingSandboxes.createdAt)));
  return row?.value ?? 0;
}

/** The newest email about one appointment, for its page's "View the … email" link. */
export async function latestEmailFor(
  db: Db,
  sandboxId: string,
  appointmentId: number,
): Promise<{ id: number; kind: EmailKind } | null> {
  const [row] = await db
    .select({ id: emails.id, kind: emails.kind })
    .from(emails)
    .where(and(inCopy(sandboxId), eq(emails.appointmentId, appointmentId)))
    .orderBy(desc(emails.sentAt), desc(emails.id))
    .limit(1);
  return row ?? null;
}

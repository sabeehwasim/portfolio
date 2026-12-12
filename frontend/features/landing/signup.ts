import { z } from "zod";

/** The jars the lid comes in for, as the form offers them. */
export const JARS = {
  regular: "Regular mouth (70 mm)",
  wide: "Wide mouth (86 mm)",
  other: "Something else",
  unsure: "Not sure yet",
} as const;
export type Jar = keyof typeof JARS;

/** How often the visitor bakes, as the form offers it. */
export const BAKES = {
  weekly: "Every week",
  monthly: "A few times a month",
  starting: "I'm just getting started",
} as const;
export type Bakes = keyof typeof BAKES;

export const SIGNUP_LIMITS = { firstName: 60, email: 254, note: 300 } as const;

export type FieldName = "firstName" | "email" | "jar" | "bakes" | "note";
export type FieldErrors = Partial<Record<FieldName, string>>;
export type SignupInput = { firstName: string; email: string; jar: Jar; bakes: Bakes; note: string | null };
/** What a visitor is shown after signing up: the email only as its masked form. */
export type SignupReceipt = { firstName: string; emailMasked: string; jar: Jar; bakes: Bakes; note: string | null };

const MESSAGES = {
  firstName: "Enter your first name.",
  firstNameLong: `Keep your first name to ${SIGNUP_LIMITS.firstName} characters or fewer.`,
  email: "Enter your email address.",
  emailLong: `Keep the email address to ${SIGNUP_LIMITS.email} characters or fewer.`,
  emailShape: "Enter an email address like name@example.com.",
  jar: "Choose your jar.",
  bakes: "Choose how often you bake.",
  noteLong: `Keep the note to ${SIGNUP_LIMITS.note} characters or fewer.`,
} as const;

// Each field's own rule. A pipe stops at the first broken check, so a field reports one problem at a time: empty,
// then too long, then the wrong shape.
const FIELDS = {
  firstName: z
    .string({ error: MESSAGES.firstName })
    .trim()
    .min(1, MESSAGES.firstName)
    .max(SIGNUP_LIMITS.firstName, MESSAGES.firstNameLong),
  email: z
    .string({ error: MESSAGES.email })
    .trim()
    .min(1, MESSAGES.email)
    .max(SIGNUP_LIMITS.email, MESSAGES.emailLong)
    .pipe(z.email(MESSAGES.emailShape)),
  jar: z.enum(Object.keys(JARS) as [Jar, ...Jar[]], { error: MESSAGES.jar }),
  bakes: z.enum(Object.keys(BAKES) as [Bakes, ...Bakes[]], { error: MESSAGES.bakes }),
  note: z
    .string()
    .trim()
    .max(SIGNUP_LIMITS.note, MESSAGES.noteLong)
    .optional()
    .transform((note) => note || null),
};

const SIGNUP = z.object(FIELDS);

/** Checks a whole sign-up, in the browser and again on the server. Text is trimmed; an empty note is no note. */
export function checkSignup(
  values: Partial<Record<FieldName, unknown>>,
): { ok: true; data: SignupInput } | { ok: false; errors: FieldErrors } {
  const result = SIGNUP.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as FieldName;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}

/** The problem with one field, or null: what the form shows when the visitor leaves it. */
export function checkField(name: FieldName, value: unknown): string | null {
  const result = FIELDS[name].safeParse(value);
  return result.success ? null : (result.error.issues[0]?.message ?? null);
}

/** `maya@example.com` as `m•••@example.com`: enough for the visitor to recognise, too little to use. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}

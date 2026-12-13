"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { type BookState, bookAction, type DetailsValues } from "../actions";
import { BUSY_MESSAGE, DEMO_DETAILS_NOTE } from "../copy";
import type { Who } from "../slots";
import { useFeedback } from "./Feedback";
import { DETAILS_KEY } from "./ForgetDetails";
import { fernButton, field } from "./styles";

type Field = keyof DetailsValues;

const FIELDS: { name: Field; label: string; type?: string; autoComplete: string; required?: boolean }[] = [
  { name: "name", label: "Name", autoComplete: "name", required: true },
  { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
  { name: "phone", label: "Phone (optional)", type: "tel", autoComplete: "tel" },
];

/** Where the typed details wait for another try, in this browser tab only. */
const IDLE: BookState = { status: "idle" };

const textOf = (form: FormData, key: Field) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

function savedDetails(): Partial<DetailsValues> | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DETAILS_KEY) ?? "null") as unknown;
    return saved && typeof saved === "object" ? (saved as Partial<DetailsValues>) : null;
  } catch {
    return null;
  }
}

/**
 * Step 4: the customer's details and "Confirm booking". The details are kept in the tab, so when the time was taken
 * meanwhile the page goes back to that day's times and the next try starts filled in. A refused field shows its
 * message under it; everything typed stays.
 */
export function DetailsForm({
  action = bookAction,
  slot,
}: {
  action?: (previous: BookState, form: FormData) => Promise<BookState>;
  slot: { serviceId: number; who: Who; startsAt: string };
}) {
  const router = useRouter();
  const { expire } = useFeedback();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<BookState, FormData>(async (previous, form) => {
    const values: DetailsValues = {
      name: textOf(form, "name"),
      email: textOf(form, "email"),
      phone: textOf(form, "phone"),
      note: textOf(form, "note"),
    };
    try {
      sessionStorage.setItem(DETAILS_KEY, JSON.stringify(values));
    } catch {
      // Storage can be full or blocked; the details then only survive in the form.
    }
    const result = await action(previous, form);
    if (result.status === "taken" || result.status === "unavailable") router.refresh();
    if (result.status === "expired") expire();
    return result;
  }, IDLE);

  // Fills in details from an earlier try in this tab, without overwriting anything typed since.
  useEffect(() => {
    const saved = savedDetails();
    const form = formRef.current;
    if (!saved || !form) return;
    for (const name of ["name", "email", "phone", "note"] as const) {
      const input = form.elements.namedItem(name);
      if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) && input.value === "") {
        input.value = typeof saved[name] === "string" ? saved[name] : "";
      }
    }
  }, []);

  const values = "values" in state ? state.values : null;
  const fieldError = state.status === "invalid" ? state.field : null;
  const general =
    state.status === "busy"
      ? BUSY_MESSAGE
      : state.status === "invalid" && state.field === null
        ? state.message
        : state.status === "full" || state.status === "unavailable" || state.status === "taken"
          ? state.message
          : null;

  const describe = (name: Field) => (fieldError === name ? `${name}-error` : undefined);
  return (
    <form ref={formRef} action={formAction} noValidate className="space-y-5">
      <p className="rounded-xl bg-fl-fern-soft px-4 py-3 text-[14px] text-fl-ink">{DEMO_DETAILS_NOTE}</p>
      <input type="hidden" name="serviceId" value={slot.serviceId} />
      <input type="hidden" name="who" value={slot.who} />
      <input type="hidden" name="startsAt" value={slot.startsAt} />
      <div className="grid gap-5 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.name}>
            <label htmlFor={`details-${f.name}`} className="block text-[14px] font-semibold">
              {f.label}
            </label>
            <input
              id={`details-${f.name}`}
              name={f.name}
              type={f.type ?? "text"}
              autoComplete={f.autoComplete}
              required={f.required}
              defaultValue={values?.[f.name] ?? ""}
              aria-invalid={fieldError === f.name ? true : undefined}
              aria-describedby={describe(f.name)}
              className={`mt-1.5 ${field}`}
            />
            {fieldError === f.name && state.status === "invalid" && (
              <p id={`${f.name}-error`} className="mt-1.5 text-[13px] font-semibold text-fl-danger">
                {state.message}
              </p>
            )}
          </div>
        ))}
      </div>
      <div>
        <label htmlFor="details-note" className="block text-[14px] font-semibold">
          Note for your stylist (optional)
        </label>
        <textarea
          id="details-note"
          name="note"
          rows={3}
          defaultValue={values?.note ?? ""}
          aria-invalid={fieldError === "note" ? true : undefined}
          aria-describedby={describe("note")}
          className={`mt-1.5 ${field}`}
        />
        {fieldError === "note" && state.status === "invalid" && (
          <p id="note-error" className="mt-1.5 text-[13px] font-semibold text-fl-danger">
            {state.message}
          </p>
        )}
      </div>
      <div role="alert" className="font-semibold text-fl-danger empty:hidden">
        {general}
      </div>
      <button type="submit" disabled={pending} className={`w-full sm:w-auto ${fernButton}`}>
        {pending ? "Booking…" : "Confirm booking"}
      </button>
    </form>
  );
}

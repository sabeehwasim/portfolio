"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useActionState, useEffect, useRef } from "react";
import type { ActionResult } from "../copies";
import { useReport } from "./Feedback";
import { fernButton, textLink } from "./styles";

export type SettingsAction = (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;

/** A refusal to show in the form: under the field it names, or at the top when it names none. */
export type FormProblem = { field?: string; message: string };

type State = { result: ActionResult | null; draft: FormData | null; version: number };

/**
 * A settings form. After a refusal it keeps what was typed (`draft`) and shows the server's message under the field
 * it names, and moves focus there. After a save it goes to `after`, or stays and starts again from the saved values;
 * a confirmation with a link stays under the button, any other is announced.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  after,
  className = "",
  children,
}: {
  action: SettingsAction;
  submitLabel: string;
  pendingLabel: string;
  /** Where to go after a save. */
  after?: string;
  className?: string;
  children: (form: { draft: FormData | null; problem: FormProblem | null }) => ReactNode;
}) {
  const router = useRouter();
  const report = useReport();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<State, FormData>(
    async (previous, form) => {
      const result = await action(previous.result, form);
      const version = previous.version + 1;
      if (result.status === "ok") {
        if (after) {
          report(result);
          router.push(after);
          return { result, draft: form, version: previous.version };
        }
        if (!result.link) report(result);
        return { result, draft: null, version };
      }
      if (result.status !== "invalid") report(result);
      return { result, draft: form, version };
    },
    { result: null, draft: null, version: 0 },
  );

  const { result } = state;
  const problem = result?.status === "invalid" ? { field: result.field, message: result.message } : null;

  useEffect(() => {
    if (result?.status !== "invalid") return;
    const target = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-problem="true"] select:not(:disabled), [data-problem="true"] input:checked',
    );
    target?.focus();
  }, [result]);

  return (
    <form ref={formRef} action={formAction} noValidate className={className}>
      {problem && !problem.field && (
        <p role="alert" className="mb-5 rounded-xl border border-fl-danger/30 bg-fl-danger/5 px-4 py-3 font-semibold text-fl-danger">
          {problem.message}
        </p>
      )}
      <Fragment key={state.version}>{children({ draft: state.draft, problem })}</Fragment>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={fernButton}>
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
      {result?.status === "ok" && result.link && (
        <p role="status" className="mt-4 rounded-xl bg-fl-fern-soft px-4 py-3 font-semibold">
          {result.message}{" "}
          <Link href={result.link.href} className={textLink}>
            {result.link.label}
          </Link>
        </p>
      )}
    </form>
  );
}

/** What a text field shows: what was typed before a refusal, else the saved value. */
export function draftValue(draft: FormData | null, name: string, saved: string): string {
  if (!draft) return saved;
  const value = draft.get(name);
  return typeof value === "string" ? value : "";
}

/** Whether a checkbox is ticked: as it was sent before a refusal, else as saved. */
export function draftChecked(draft: FormData | null, name: string, value: string, saved: boolean): boolean {
  return draft ? draft.getAll(name).includes(value) : saved;
}

/** The attributes that tie a field to its problem message. */
export function problemProps(name: string, problem: FormProblem | null) {
  const bad = problem?.field === name;
  return { "aria-invalid": bad ? true : undefined, "aria-describedby": bad ? `${name}-problem` : undefined };
}

/** The problem message under the field it is about. */
export function FieldProblem({ name, problem }: { name: string; problem: FormProblem | null }) {
  if (problem?.field !== name) return null;
  return (
    <p id={`${name}-problem`} className="mt-1.5 text-[14px] font-semibold text-fl-danger">
      {problem.message}
    </p>
  );
}

/** A field's label, with an optional quiet note beside it. */
export function FieldLabel({ htmlFor, children, note }: { htmlFor: string; children: ReactNode; note?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block font-semibold">
      {children}
      {note && <span className="font-normal text-fl-muted"> {note}</span>}
    </label>
  );
}

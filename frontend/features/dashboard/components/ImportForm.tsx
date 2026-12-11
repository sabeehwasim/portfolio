"use client";

import Link from "next/link";
import { startTransition, useActionState, useId, useLayoutEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { applyImportAction, type ImportState, previewImportAction } from "../actions";
import { BUSY_MESSAGE } from "../copy";
import { FILE_REASONS, IMPORT_MAX_BYTES } from "../csv/limits";
import { useFeedback } from "./Feedback";
import { ImportPreview } from "./ImportPreview";
import { inkButton, outlineButton } from "./styles";

type Action = (previous: ImportState, form: FormData) => Promise<ImportState>;

const SAMPLE_HREF = "/dashboard/demo/inventory/import/sample.csv";

/**
 * The import in three steps: choose a file (or the sample), look at the preview, then apply it or cancel. A file
 * that is missing or over 200 KB is refused here, before it is sent. When the demo is busy or the copy has gone,
 * the page stays where it was and says so. Focus moves to the preview when it opens, and back to the file field
 * when it closes.
 */
export function ImportForm({
  previewAction = previewImportAction,
  applyAction = applyImportAction,
}: {
  previewAction?: Action;
  applyAction?: Action;
}) {
  const { announce, expire } = useFeedback();
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const fileField = useRef<HTMLInputElement>(null);

  async function send(previous: ImportState, form: FormData): Promise<ImportState> {
    const intent = form.get("intent");
    if (intent === "cancel") return { status: "idle" };
    if (intent === "apply") return applyAction(previous, form);
    if (form.get("sample") !== "1") {
      // The field itself says which file was chosen; the form's copy of it is set from that, so the checks here
      // and the file that is sent are the same one.
      const file = fileField.current?.files?.[0];
      if (!file) return { status: "error", message: FILE_REASONS.noFile };
      if (file.size > IMPORT_MAX_BYTES) return { status: "error", message: FILE_REASONS.tooLarge };
      form.set("file", file);
    }
    return previewAction(previous, form);
  }

  const [state, dispatch, pending] = useActionState<ImportState, FormData>(async (previous, form) => {
    const next = await send(previous, form);
    if (next.status === "busy") {
      announce(BUSY_MESSAGE);
      return previous;
    }
    if (next.status === "expired") {
      expire();
      return previous;
    }
    // In a transition, so the confirmation lands in the same commit as the return to step 1.
    if (next.status === "applied") startTransition(() => announce(next.message));
    return next;
  }, { status: "idle" });

  const shown = useRef(state.status);
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = state.status;
    if (state.status === "preview" && was !== "preview") previewHeading.current?.focus();
    else if (state.status !== "preview" && was === "preview") fileField.current?.focus();
  }, [state.status]);

  if (state.status === "preview") {
    const count = state.preview.changes.length + state.preview.newProducts.length;
    return (
      <div>
        <h2
          ref={previewHeading}
          tabIndex={-1}
          className="mb-4 text-[22px] font-bold tracking-[-0.01em] [overflow-wrap:anywhere]"
        >
          {`Preview of ${state.fileName}`}
        </h2>
        <ImportPreview preview={state.preview} />
        <form action={dispatch} className="mt-5 flex flex-wrap items-center gap-3">
          <input type="hidden" name="csv" value={state.csv} />
          {count > 0 ? (
            <SubmitButton
              name="intent"
              value="apply"
              label={`Apply ${count} ${count === 1 ? "change" : "changes"}`}
              pendingLabel="Applying…"
              disabled={pending}
              className={inkButton}
            />
          ) : (
            <p className="font-semibold">Nothing to apply.</p>
          )}
          <button
            type="submit"
            name="intent"
            value="cancel"
            disabled={pending}
            className="rounded-lg px-4 py-2 font-semibold enabled:hover:bg-dw-surface disabled:opacity-60"
          >
            Cancel
          </button>
        </form>
      </div>
    );
  }

  return (
    <ChooseFile
      dispatch={dispatch}
      pending={pending}
      fileField={fileField}
      error={state.status === "error" ? state.message : null}
      applied={state.status === "applied" ? state.message : null}
    />
  );
}

/** Step 1: a file to preview, or the sample, with what the file can hold beside it. */
function ChooseFile({
  dispatch,
  pending,
  fileField,
  error,
  applied,
}: {
  dispatch: (form: FormData) => void;
  pending: boolean;
  fileField: React.RefObject<HTMLInputElement | null>;
  error: string | null;
  applied: string | null;
}) {
  const fileId = useId();
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-[14px] border border-dw-line bg-dw-surface p-5">
        <form action={dispatch}>
          <label htmlFor={fileId} className="block font-semibold">
            Choose a CSV file
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <input
              ref={fileField}
              id={fileId}
              type="file"
              name="file"
              accept=".csv,text/csv"
              className="min-w-0 max-w-full text-[13px] file:mr-3 file:cursor-pointer file:rounded-lg file:border-[1.5px] file:border-dw-ink file:bg-transparent file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-dw-ink hover:file:bg-dw-ink hover:file:text-white"
            />
            <SubmitButton label="Preview" pendingLabel="Reading…" disabled={pending} className={inkButton} />
          </div>
        </form>
        {error && (
          <p role="alert" className="mt-3 font-semibold text-dw-danger">
            {error}
          </p>
        )}
        {applied && (
          <p className="mt-3 font-semibold">
            {`${applied}. `}
            <Link href="/dashboard/demo/inventory" className="text-dw-link underline underline-offset-4">
              Open inventory
            </Link>
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-dw-line pt-5">
          <form action={dispatch}>
            <input type="hidden" name="sample" value="1" />
            <SubmitButton
              label="Try a sample file"
              pendingLabel="Reading the sample…"
              disabled={pending}
              className={outlineButton}
            />
          </form>
          <a href={SAMPLE_HREF} className="text-[13px] font-bold text-dw-link underline underline-offset-4">
            Download the sample file
          </a>
        </div>
      </section>
      <section aria-labelledby={`${fileId}-columns`} className="rounded-[14px] border border-dw-line bg-dw-surface p-5">
        <h2 id={`${fileId}-columns`} className="text-[17px] font-bold">
          What the file can hold
        </h2>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
          <Column name="sku">Required. Matches a product, or adds one.</Column>
          <Column name="stock, reorder_point">Whole numbers from 0 to 100,000.</Column>
          <Column name="price">An amount like 12.50.</Column>
          <Column name="name, variant, category">Needed for a new SKU.</Column>
          <Column name="colour">Optional: a hex colour like #A1B2C3.</Column>
        </dl>
        <p className="mt-3 text-[13px] text-dw-muted">
          Up to 200 KB and 500 rows. An empty cell leaves that value as it is. You see every change before anything is
          applied.
        </p>
      </section>
    </div>
  );
}

function Column({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-semibold whitespace-nowrap">{name}</dt>
      <dd className="text-dw-muted">{children}</dd>
    </>
  );
}

/** A form's submit button that says it is working while its own form is being sent. */
function SubmitButton({
  label,
  pendingLabel,
  disabled,
  className,
  name,
  value,
}: {
  label: string;
  pendingLabel: string;
  disabled: boolean;
  className: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={disabled} className={className}>
      {pending ? pendingLabel : label}
    </button>
  );
}

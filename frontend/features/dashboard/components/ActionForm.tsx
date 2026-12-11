"use client";

import { useActionState } from "react";
import type { ActionResult } from "../copies";
import { BUSY_MESSAGE } from "../copy";
import { useFeedback } from "./Feedback";

/**
 * A one-button form for a change to the visitor's copy, such as "Mark packed". `fields` travel as hidden
 * inputs. The button says it is working until the action answers; the answer is announced, or, if the copy
 * has gone, the expired notice appears.
 */
export function ActionForm({
  action,
  fields,
  label,
  pendingLabel,
  className,
}: {
  action: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
  fields: Record<string, string | number>;
  label: string;
  pendingLabel: string;
  /** For the form, such as its width; the button fills it. */
  className?: string;
}) {
  const { announce, expire } = useFeedback();
  const [, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    if (result.status === "expired") expire();
    else announce(result.status === "busy" ? BUSY_MESSAGE : result.message);
    return result;
  }, null);

  return (
    <form action={formAction} className={className}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg border-[1.5px] border-dw-ink px-3 py-1.5 text-xs font-bold whitespace-nowrap enabled:hover:bg-dw-ink enabled:hover:text-white disabled:cursor-progress disabled:opacity-60"
      >
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import type { ActionResult } from "../copies";
import { useReport } from "./Feedback";

/**
 * A one-button form for a change, such as "Mark done". `fields` travel as hidden inputs. The button says it is
 * working until the action answers; the answer is announced, or, if the copy has gone, the expired notice appears.
 */
export function ActionButton({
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
  className: string;
}) {
  const report = useReport();
  const [, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    report(result);
    return result;
  }, null);
  return (
    <form action={formAction}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={pending} className={className}>
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}

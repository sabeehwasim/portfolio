"use client";

import { useActionState } from "react";
import type { ActionResult } from "../copies";
import { BUSY_MESSAGE } from "../copy";
import { useFeedback } from "./Feedback";
import { fernButton } from "./styles";

/**
 * One button that confirms a choice made on the page, such as a new time. `fields` travel as hidden inputs. A
 * refusal (the time was taken meanwhile, the cut-off passed) shows under the button; the page redraws around it.
 */
export function ConfirmForm({
  action,
  fields,
  label,
  pendingLabel,
}: {
  action: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
  fields: Record<string, string | number>;
  label: string;
  pendingLabel: string;
}) {
  const { announce, expire } = useFeedback();
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    if (result.status === "expired") expire();
    if (result.status === "ok") announce(result.message);
    return result;
  }, null);
  const message = state?.status === "busy" ? BUSY_MESSAGE : state?.status === "invalid" ? state.message : null;
  return (
    <form action={formAction}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={pending} className={fernButton}>
        {pending ? pendingLabel : label}
      </button>
      <p role="alert" className="mt-3 font-semibold text-fl-danger empty:hidden">
        {message}
      </p>
    </form>
  );
}

"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ActionResult } from "../copies";
import { useReport } from "./Feedback";
import { textLink } from "./styles";

/**
 * A one-button form for a change, such as "Mark done". `fields` travel as hidden inputs. The button says it is
 * working until the action answers. A refusal stays under the button, with its link if it has one; anything else
 * is announced, or, if the copy has gone, the expired notice appears.
 */
export function ActionButton({
  action,
  fields,
  label,
  pendingLabel,
  className,
  accessibleLabel,
}: {
  action: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
  fields: Record<string, string | number>;
  label: string;
  pendingLabel: string;
  className: string;
  /** A fuller name for the button when its words alone are ambiguous, such as "Remove Tuesday, December 22". */
  accessibleLabel?: string;
}) {
  const report = useReport();
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    if (result.status !== "invalid") report(result);
    return result;
  }, null);
  return (
    <form action={formAction}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={pending} aria-label={accessibleLabel} className={className}>
        {pending ? pendingLabel : label}
      </button>
      {state?.status === "invalid" && (
        <p role="alert" className="mt-2 max-w-md text-[14px] font-semibold text-fl-danger">
          {state.message}
          {state.link && (
            <>
              {" "}
              <Link href={state.link.href} className={textLink}>
                {state.link.label}
              </Link>
            </>
          )}
        </p>
      )}
    </form>
  );
}

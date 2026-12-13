/** Fernlow's shared class lists. Links styled as buttons use hover:, real buttons also disable while working. */

/** The one main action in a step or dialog, such as Confirm booking. */
export const fernButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-fl-fern px-4 py-2.5 font-semibold whitespace-nowrap text-white hover:bg-fl-fern-deep disabled:cursor-progress disabled:opacity-70";

/** A quieter action beside the main one, such as Change time. */
export const outlineButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-fl-line bg-fl-surface px-4 py-2.5 font-semibold whitespace-nowrap text-fl-ink hover:border-fl-fern hover:text-fl-fern disabled:cursor-progress disabled:opacity-60";

/** An action that removes or cancels something. */
export const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-fl-danger px-4 py-2.5 font-semibold whitespace-nowrap text-white hover:bg-fl-danger/90 disabled:cursor-progress disabled:opacity-70";

/** A white card on the sage page. */
export const panel = "rounded-2xl border border-fl-line bg-fl-surface";

/** Text inputs, selects and text areas. */
export const field =
  "w-full rounded-lg border border-fl-line bg-white px-3 py-2.5 text-[15px] text-fl-ink placeholder:text-fl-muted/70 aria-invalid:border-fl-danger";

/** An inline text link. */
export const textLink = "font-semibold text-fl-fern underline decoration-fl-fern/40 underline-offset-4 hover:decoration-fl-fern";

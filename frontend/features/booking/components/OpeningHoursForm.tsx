"use client";

import { saveOpeningHoursAction } from "../actions";
import type { Span } from "../slots";
import { ActionForm } from "./ActionForm";
import { draftWeek, HoursEditor } from "./HoursEditor";

/** The studio's week: open or closed each day, and its hours. */
export function OpeningHoursForm({ hours }: { hours: (Span | null)[] }) {
  return (
    <ActionForm action={saveOpeningHoursAction} submitLabel="Save opening hours" pendingLabel="Saving…">
      {({ draft, problem }) => <HoursEditor kind="studio" hours={draftWeek(draft, "studio", hours)} error={problem} />}
    </ActionForm>
  );
}

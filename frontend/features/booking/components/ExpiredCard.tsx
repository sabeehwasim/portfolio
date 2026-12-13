"use client";

import { openDemoAction } from "../actions";
import { EXPIRED_TEXT, EXPIRED_TITLE } from "../copy";
import { DoorCard, type OpenAction, OpenDemoForm } from "./OpenDemoForm";

/** The visitor's copy has gone (24 hours passed, or the nightly cleanup ran): one button for a new one. */
export function ExpiredCard({ action = openDemoAction }: { action?: OpenAction }) {
  return (
    <DoorCard title={EXPIRED_TITLE} text={EXPIRED_TEXT}>
      <OpenDemoForm action={action} label="Start a new copy" pendingLabel="Starting…" className="mt-6" />
    </DoorCard>
  );
}

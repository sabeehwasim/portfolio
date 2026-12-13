"use client";

import { openDemoAction } from "../actions";
import { START_TEXT } from "../copy";
import { DoorCard, type OpenAction, OpenDemoForm } from "./OpenDemoForm";

/** A first visit: what the demo is, and one button into it. */
export function StartCard({ action = openDemoAction }: { action?: OpenAction }) {
  return (
    <DoorCard title="Online booking for a hair studio" text={START_TEXT}>
      <OpenDemoForm action={action} label="Open the demo" pendingLabel="Opening…" className="mt-6" />
    </DoorCard>
  );
}

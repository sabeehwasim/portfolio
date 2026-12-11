"use client";

import { openDemoAction } from "../actions";
import { START_TEXT } from "../copy";
import { DoorCard, type OpenAction, OpenDemoForm } from "./OpenDemoForm";

/** A first visit: what the demo is, and one button into it. */
export function StartCard({ action = openDemoAction }: { action?: OpenAction }) {
  return (
    <DoorCard title="Sales, orders and stock on one screen" text={START_TEXT}>
      <OpenDemoForm action={action} label="Open the demo" pendingLabel="Opening…" className="mt-6" />
    </DoorCard>
  );
}

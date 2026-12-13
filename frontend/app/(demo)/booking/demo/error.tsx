"use client";

import { DoorCard } from "@/features/booking/components/OpenDemoForm";
import { fernButton } from "@/features/booking/components/styles";
import { BUSY_MESSAGE } from "@/features/booking/copy";

/**
 * Takes the place of a demo page that failed to load, such as when the database has a bad moment. The demo bar and
 * Fernlow's bar stay, and the error's own words never reach the visitor. "Try again" fetches the page anew.
 */
export default function BookingDemoError({ retry }: { error: unknown; retry: () => void; reset: () => void }) {
  return (
    <DoorCard title="This page didn't load" text={BUSY_MESSAGE}>
      <button type="button" onClick={() => retry()} className={`mt-6 ${fernButton}`}>
        Try again
      </button>
    </DoorCard>
  );
}

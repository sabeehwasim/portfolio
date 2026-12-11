"use client";

import { DoorCard } from "@/features/dashboard/components/OpenDemoForm";
import { inkButton } from "@/features/dashboard/components/styles";
import { BUSY_MESSAGE } from "@/features/dashboard/copy";

/**
 * Takes the place of a demo page that failed to load, such as when the database has a bad moment. The demo bar
 * and Dotwell's bar stay, and the error's own words never reach the visitor. "Try again" fetches the page anew.
 */
export default function DemoError({ retry }: { error: unknown; retry: () => void; reset: () => void }) {
  return (
    <DoorCard title="This page didn't load" text={BUSY_MESSAGE}>
      <button type="button" onClick={() => retry()} className={`mt-6 ${inkButton}`}>
        Try again
      </button>
    </DoorCard>
  );
}

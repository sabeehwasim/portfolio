import type { NightlyJob } from "@/lib/nightly";
import { formsMode } from "./config";
import { sheetsClient } from "./sheets";

/**
 * Each night, empties the demo sheet under its header when a real sheet is connected, and counts the rows it held.
 * Test mode's stand-in lives in the server's own memory and empties when that restarts; a closed demo has nothing to
 * clear. Neither throws, so the cron runs cleanly in production while the project is hidden and unconfigured.
 */
export const clearFormsSheet: NightlyJob = {
  name: "clear-forms-sheet",
  async run() {
    const mode = formsMode();
    if (mode.mode !== "live") return 0;
    return sheetsClient(mode.google).clearRows();
  },
};

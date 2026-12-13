import { unstable_rethrow } from "next/navigation";
import { getDemoContext } from "../demo-session";
import { freshEmailCount } from "../queries/emails";
import { TopBarView } from "./TopBar";

/**
 * The bar with what it needs from the copy. It sits in the layout, outside the demo's error page, so when the
 * database can't answer it shows its logo alone and leaves the explaining to the page below it.
 */
export async function DemoTopBar() {
  const state = await liveState();
  return <TopBarView live={state.live} freshEmails={state.fresh} />;
}

async function liveState(): Promise<{ live: boolean; fresh: number }> {
  try {
    const { session, db } = await getDemoContext();
    if (session.state !== "live" || !db) return { live: false, fresh: 0 };
    return { live: true, fresh: await freshEmailCount(db, session.sandboxId) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Booking demo: the top bar couldn't look up the copy", error);
    return { live: false, fresh: 0 };
  }
}

import { unstable_rethrow } from "next/navigation";
import { getDemoContext } from "../demo-session";
import { countToPack } from "../queries/today";

/**
 * The Orders tab's count of orders waiting to be packed, which the tab's name reads as "Orders 12 orders to
 * pack". Nothing at all when none are. The spaces are plain text, outside the hidden span, because some name
 * calculations drop a span's leading space.
 */
export async function ToPackBadge() {
  const count = await toPackCount();
  if (!count) return null;
  return (
    <>
      {" "}
      <small className="rounded-full bg-dw-page px-[7px] text-xs font-bold text-dw-ink">
        {count} <span className="sr-only">{count === 1 ? "order to pack" : "orders to pack"}</span>
      </small>
    </>
  );
}

/** Orders waiting to be packed; null without a live copy, or when the database can't say (the badge is extra). */
async function toPackCount(): Promise<number | null> {
  try {
    const { session, db } = await getDemoContext();
    if (session.state !== "live" || !db) return null;
    return await countToPack(db, session.sandboxId);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Dashboard demo: the Orders badge couldn't count the orders to pack", error);
    return null;
  }
}

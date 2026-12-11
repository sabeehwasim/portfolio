import { getDemoContext } from "../demo-session";
import { countToPack } from "../queries/today";

/**
 * The Orders tab's count of orders waiting to be packed, which the tab's name reads as "Orders 12 orders to
 * pack". Nothing at all when none are. The spaces are plain text, outside the hidden span, because some name
 * calculations drop a span's leading space.
 */
export async function ToPackBadge() {
  const { session, db } = await getDemoContext();
  if (session.state !== "live" || !db) return null;
  const count = await countToPack(db, session.sandboxId);
  if (count === 0) return null;
  return (
    <>
      {" "}
      <small className="rounded-full bg-dw-page px-[7px] text-xs font-bold text-dw-ink">
        {count} <span className="sr-only">{count === 1 ? "order to pack" : "orders to pack"}</span>
      </small>
    </>
  );
}

"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema/order-statuses";
import { setStatusAction } from "../actions";
import type { ActionResult } from "../copies";
import { STATUS_LABELS } from "../copy";
import { useReport } from "./Feedback";

/** A dot beside each status word. The word carries the meaning; the dot helps an eye scanning down a column. */
const DOTS: Record<OrderStatus, string> = {
  to_pack: "bg-dw-mark shadow-[inset_0_0_0_1px_rgb(17_20_24/0.45)]",
  packed: "bg-dw-link",
  shipped: "bg-dw-link/40",
  delivered: "bg-dw-ok",
  refunded: "bg-dw-danger",
};

/** Space between the button and its menu, and between the menu and the window's edge. */
const GAP = 4;
const EDGE = 8;

/**
 * An order's status as a menu button: it shows the status and offers every status, so a mistake can be undone.
 * The menu is fixed to the window rather than placed in the page, so a table that scrolls sideways can't clip
 * it. Keys follow the usual menu pattern: arrows move and wrap, Home and End jump, Enter or Space picks, and
 * Escape or Tab closes. The new status shows at once and falls back if the change is refused.
 */
export function StatusMenu({
  orderId,
  number,
  status,
  action = setStatusAction,
}: {
  orderId: number;
  number: number;
  status: OrderStatus;
  action?: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
}) {
  const report = useReport();
  const [shown, setShown] = useOptimistic(status);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  // Place the menu under the button, or above it when there's no room below, and keep it there as the page or
  // the table scrolls. Runs before paint, so the menu never shows in the wrong place.
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const box = trigger.current?.getBoundingClientRect();
      if (!box || !menu.current) return;
      const { offsetWidth: width, offsetHeight: height } = menu.current;
      const left = Math.max(EDGE, Math.min(box.left, window.innerWidth - width - EDGE));
      const fitsBelow = box.bottom + GAP + height + EDGE <= window.innerHeight;
      setPlace(
        fitsBelow ? { left, top: box.bottom + GAP } : { left, bottom: window.innerHeight - box.top + GAP },
      );
    };
    position();
    items.current[ORDER_STATUSES.indexOf(shown)]?.focus({ preventScroll: true });
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
    // Focus moves to the current status when the menu opens, not each time the status changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // A press anywhere outside closes the menu and leaves focus wherever the press put it.
  useEffect(() => {
    if (!open) return;
    const pressOutside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", pressOutside);
    return () => document.removeEventListener("pointerdown", pressOutside);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function pick(next: OrderStatus) {
    close();
    if (next === shown) return;
    const form = new FormData();
    form.set("orderId", String(orderId));
    form.set("status", next);
    startTransition(async () => {
      setShown(next);
      report(await action(null, form));
    });
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = items.current.filter((item) => item !== null);
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const moveTo = (index: number) => {
      event.preventDefault();
      list[(index + list.length) % list.length]?.focus({ preventScroll: true });
    };
    if (event.key === "ArrowDown") moveTo(at + 1);
    else if (event.key === "ArrowUp") moveTo(at - 1);
    else if (event.key === "Home") moveTo(0);
    else if (event.key === "End") moveTo(list.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
    // Tab goes back to the button first, so the browser then moves on from there as usual.
    else if (event.key === "Tab") close();
  }

  return (
    <div
      ref={wrapper}
      className="inline-flex"
      onBlur={(event) => {
        // Focus moved somewhere else on the page, as a screen reader can move it: close behind it.
        const to = event.relatedTarget;
        if (to && !event.currentTarget.contains(to)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${STATUS_LABELS[shown]}, status of order #${number}`}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={onTriggerKeyDown}
        className={`inline-flex items-center gap-1.5 rounded-full border border-dw-line bg-dw-surface py-[3px] pr-1.5 pl-2.5 text-[13px] font-semibold whitespace-nowrap hover:border-dw-ink ${pending ? "opacity-70" : ""}`}
      >
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${DOTS[shown]}`} />
        {STATUS_LABELS[shown]}
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 text-dw-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={`Status of order #${number}`}
          onKeyDown={onMenuKeyDown}
          style={{ position: "fixed", ...place }}
          className="z-40 min-w-40 rounded-[10px] border border-dw-line bg-dw-surface p-1 shadow-[0_12px_32px_rgb(17_20_24/0.18)]"
        >
          {ORDER_STATUSES.map((option, index) => (
            <button
              key={option}
              ref={(item) => {
                items.current[index] = item;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={option === shown}
              tabIndex={-1}
              onClick={() => pick(option)}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] font-semibold hover:bg-dw-page focus-visible:bg-dw-page"
            >
              <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${DOTS[option]}`} />
              {STATUS_LABELS[option]}
              {option === shown && (
                <svg aria-hidden="true" viewBox="0 0 16 16" className="ml-auto size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m3.5 8.5 3 3 6-7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { type CSSProperties, type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

const GAP = 4;
const EDGE = 8;

export type ColumnAction = "rename" | "left" | "right" | "delete";

const ITEMS: { action: ColumnAction; label: string }[] = [
  { action: "rename", label: "Rename" },
  { action: "left", label: "Move left" },
  { action: "right", label: "Move right" },
  { action: "delete", label: "Delete column" },
];

/**
 * A column's actions as a menu button. "Move left" and "Move right" are the way to reorder columns without
 * dragging; at the board's ends they stay in the menu, unavailable. The menu is fixed to the window, so the
 * board's sideways scroller can't clip it, and the keys follow the usual menu pattern.
 */
export function ColumnMenu({
  title,
  isFirst,
  isLast,
  onAction,
}: {
  title: string;
  isFirst: boolean;
  isLast: boolean;
  onAction: (action: ColumnAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const unavailable = (action: ColumnAction) => (action === "left" && isFirst) || (action === "right" && isLast);

  // Under the button, or above it when there's no room below, kept in place as the page or the board scrolls.
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const box = trigger.current?.getBoundingClientRect();
      if (!box || !menu.current) return;
      const { offsetWidth: width, offsetHeight: height } = menu.current;
      const left = Math.max(EDGE, Math.min(box.right - width, window.innerWidth - width - EDGE));
      const fitsBelow = box.bottom + GAP + height + EDGE <= window.innerHeight;
      setPlace(fitsBelow ? { left, top: box.bottom + GAP } : { left, bottom: window.innerHeight - box.top + GAP });
    };
    position();
    items.current[0]?.focus({ preventScroll: true });
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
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

  function pick(action: ColumnAction) {
    if (unavailable(action)) return;
    close();
    onAction(action);
    // Moving a column moves its button in the page, which drops focus: put it back once the board has moved.
    if (action === "left" || action === "right") requestAnimationFrame(() => trigger.current?.focus());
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
    } else if (event.key === "Tab") close();
  }

  return (
    <div
      ref={wrapper}
      className="flex"
      onBlur={(event) => {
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
        aria-label={`Actions for ${title}`}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="grid size-8 place-items-center rounded-md text-dw-muted hover:bg-dw-surface hover:text-dw-ink aria-expanded:bg-dw-surface aria-expanded:text-dw-ink"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="currentColor">
          <circle cx="3.5" cy="8" r="1.4" />
          <circle cx="8" cy="8" r="1.4" />
          <circle cx="12.5" cy="8" r="1.4" />
        </svg>
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={`Actions for ${title}`}
          onKeyDown={onMenuKeyDown}
          style={{ position: "fixed", ...place }}
          className="z-40 min-w-44 rounded-[10px] border border-dw-line bg-dw-surface p-1 shadow-[0_12px_32px_rgb(17_20_24/0.18)]"
        >
          {ITEMS.map(({ action, label }, index) => (
            <button
              key={action}
              ref={(item) => {
                items.current[index] = item;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={unavailable(action) || undefined}
              onClick={() => pick(action)}
              className={`flex w-full rounded-md px-2.5 py-2 text-left text-[13px] font-semibold hover:bg-dw-page focus-visible:bg-dw-page aria-disabled:cursor-not-allowed aria-disabled:text-dw-muted aria-disabled:hover:bg-transparent ${action === "delete" ? "text-dw-danger" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

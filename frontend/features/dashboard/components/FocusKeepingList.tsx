"use client";

import { type ReactNode, useEffect, useRef } from "react";

const CONTROLS = "a[href], button:not([disabled]), input:not([type='hidden']), select, textarea";

/**
 * A list whose rows can leave it after an action, such as "Mark packed". When the row holding keyboard focus
 * leaves, focus moves to the same control in the row that takes its place (or in the new last row), and to the
 * panel's heading when the list empties. A keyboard user carries on where they were instead of starting again
 * at the top of the page. Focus that has moved outside the list is left alone.
 */
export function FocusKeepingList({
  children,
  className,
  as: Tag = "ul",
}: {
  children: ReactNode;
  className?: string;
  /** A list of `li` rows, or a table body of `tr` rows. */
  as?: "ul" | "tbody";
}) {
  const listRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const panel = list.closest("section");
    /** The focused control, which row it is in, and which of that row's controls it is. */
    let held: { control: Element; row: number; index: number } | null = null;

    const onFocusIn = (event: FocusEvent) => {
      const control = event.target as Element;
      const row = rowOf(list, control);
      if (!row) return;
      held = {
        control,
        row: Array.prototype.indexOf.call(list.children, row),
        index: Array.from(row.querySelectorAll(CONTROLS)).indexOf(control),
      };
    };
    // Focus going to another element outside the list lets go. Focus going nowhere, as when the focused row
    // is removed or its button is disabled while it works, does not.
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && !list.contains(event.relatedTarget)) held = null;
    };
    const observer = new MutationObserver(() => {
      if (!held || held.control.isConnected || !focusIsLost()) return;
      const rows = list.children;
      if (rows.length === 0) return;
      const row = rows[Math.min(held.row, rows.length - 1)];
      const controls = row.querySelectorAll<HTMLElement>(CONTROLS);
      (controls[held.index] ?? controls[0])?.focus();
    });

    list.addEventListener("focusin", onFocusIn);
    list.addEventListener("focusout", onFocusOut);
    observer.observe(list, { childList: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("focusin", onFocusIn);
      list.removeEventListener("focusout", onFocusOut);
      // The list itself has gone because its last row left, and took focus with it: the heading takes it.
      // When the whole panel has gone, as on leaving the page, there is nothing to do.
      if (held && !held.control.isConnected && focusIsLost() && panel?.isConnected) {
        const heading = panel.querySelector<HTMLElement>("h2");
        if (heading) {
          heading.tabIndex = -1;
          heading.focus();
        }
      }
    };
  }, []);

  return (
    <Tag
      ref={(element: HTMLElement | null) => {
        listRef.current = element;
      }}
      className={className}
    >
      {children}
    </Tag>
  );
}

function focusIsLost(): boolean {
  return !document.activeElement || document.activeElement === document.body;
}

/** The list's own row that holds `element`. */
function rowOf(list: Element, element: Element): Element | null {
  let node: Element | null = element;
  while (node && node.parentElement !== list) node = node.parentElement;
  return node;
}

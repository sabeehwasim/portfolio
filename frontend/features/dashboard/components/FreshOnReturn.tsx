"use client";

import { Fragment, type ReactNode, useEffect, useState } from "react";

/**
 * Starts its contents afresh each time their page is shown again. The router keeps a page that was left with its
 * state, hidden, and cleans up its effects while it is hidden; counting those clean-ups gives the contents a new
 * key, so an old import preview or "Applied" line doesn't come back with the page.
 */
export function FreshOnReturn({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((count) => count + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}

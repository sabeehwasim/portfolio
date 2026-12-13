"use client";

import { useEffect } from "react";

/** Where the details form keeps what was typed, in the tab, for a second try after a time was taken. */
export const DETAILS_KEY = "fernlow-details";

/** Drops the typed details: once a booking is made with them, or the demo data is reset. */
export function forgetDetails(): void {
  try {
    sessionStorage.removeItem(DETAILS_KEY);
  } catch {
    // Storage can be blocked; then nothing was kept.
  }
}

/** On the page that says "You're booked": the next booking in this tab starts empty. */
export function ForgetDetails() {
  useEffect(forgetDetails, []);
  return null;
}

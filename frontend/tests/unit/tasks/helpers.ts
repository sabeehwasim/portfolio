import { screen, within } from "@testing-library/react";
import type { Board } from "@/features/tasks/board";
import { STORAGE_KEY } from "@/features/tasks/storage";

/** jsdom has no modal dialogs: opening one only has to show it, and closing it says so like a browser does. */
export function fakeDialogs() {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}

/** The visitor's local date, as the board reads it. */
export function localDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function counter(prefix = "test") {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

export const stored = (): Board => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Board;

export const columnRegion = (name: string) => screen.getByRole("region", { name });

/** The card titles in a column, top to bottom. */
export const titlesIn = (name: string) =>
  within(screen.getByRole("list", { name }))
    .queryAllByRole("listitem")
    .map((item) => item.querySelector("[data-open-card]")?.textContent);

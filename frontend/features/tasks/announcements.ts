/*
 * What screen readers hear while a card or a column moves: plain sentences that name the column and the position,
 * counted from 1.
 */

export function describePickUp(title: string, columnTitle: string, position: number, total: number): string {
  return `Picked up ${title}. It's in ${columnTitle}, position ${position} of ${total}.`;
}

export function describeOver(columnTitle: string, position: number, total: number): string {
  return `Over ${columnTitle}, position ${position} of ${total}.`;
}

export function describeDrop(title: string, columnTitle: string, position: number, total: number): string {
  return `Dropped ${title} in ${columnTitle}, position ${position} of ${total}.`;
}

export function describeCancel(title: string, columnTitle: string): string {
  return `Move cancelled. ${title} is back in ${columnTitle}.`;
}

export function describeColumnPickUp(title: string, position: number, total: number): string {
  return `Picked up the ${title} column, position ${position} of ${total}.`;
}

export function describeColumnOver(title: string, position: number, total: number): string {
  return `The ${title} column is over position ${position} of ${total}.`;
}

export function describeColumnDrop(title: string, position: number, total: number): string {
  return `Dropped the ${title} column at position ${position} of ${total}.`;
}

export function describeColumnCancel(title: string, position: number): string {
  return `Move cancelled. The ${title} column is back at position ${position}.`;
}

/** Every drag handle's description, so a screen reader says how to move a card or a column when a handle gets focus. */
export const DRAG_INSTRUCTIONS =
  "To pick it up, press Space or Enter. Use the arrow keys to move it, then press Space or Enter to drop it, or Escape to cancel.";

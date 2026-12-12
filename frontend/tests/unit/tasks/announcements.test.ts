import { describe, expect, it } from "vitest";
import {
  DRAG_INSTRUCTIONS,
  describeCancel,
  describeColumnCancel,
  describeColumnDrop,
  describeColumnOver,
  describeColumnPickUp,
  describeDrop,
  describeOver,
  describePickUp,
} from "@/features/tasks/announcements";

describe("what screen readers hear while something moves", () => {
  it("describes a card's move in plain sentences", () => {
    expect(describePickUp("Fix the size chart link", "To do", 4, 4)).toBe(
      "Picked up Fix the size chart link. It's in To do, position 4 of 4.",
    );
    expect(describeOver("Doing", 1, 3)).toBe("Over Doing, position 1 of 3.");
    expect(describeDrop("Fix the size chart link", "Doing", 1, 3)).toBe(
      "Dropped Fix the size chart link in Doing, position 1 of 3.",
    );
    expect(describeCancel("Fix the size chart link", "To do")).toBe(
      "Move cancelled. Fix the size chart link is back in To do.",
    );
  });

  it("describes a column's move the same way", () => {
    expect(describeColumnPickUp("Doing", 3, 4)).toBe("Picked up the Doing column, position 3 of 4.");
    expect(describeColumnOver("Doing", 2, 4)).toBe("The Doing column is over position 2 of 4.");
    expect(describeColumnDrop("Doing", 1, 4)).toBe("Dropped the Doing column at position 1 of 4.");
    expect(describeColumnCancel("Doing", 3)).toBe("Move cancelled. The Doing column is back at position 3.");
  });

  it("tells a screen reader how to move things, once, through each handle's description", () => {
    expect(DRAG_INSTRUCTIONS).toBe(
      "To pick it up, press Space or Enter. Use the arrow keys to move it, then press Space or Enter to drop it, or Escape to cancel.",
    );
  });
});

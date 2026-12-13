/**
 * The stylists' calendar colours. Each is dark enough for white text and is used as a solid edge beside a pale tint
 * of itself, with ink text on the tint. Stored by name, so a colour can be retuned without touching the data.
 */
export const STAFF_COLOURS = {
  fern: { label: "Fern", solid: "#2c6a4c", tint: "#e3efe8" },
  plum: { label: "Plum", solid: "#7a3e6b", tint: "#f2e6ef" },
  ochre: { label: "Ochre", solid: "#8a5d0f", tint: "#f6ecd9" },
  blue: { label: "Blue", solid: "#35589a", tint: "#e5ebf6" },
  clay: { label: "Clay", solid: "#a24b2a", tint: "#f6e6df" },
  teal: { label: "Teal", solid: "#1f6f78", tint: "#e0eff0" },
} as const;

export type StaffColour = keyof typeof STAFF_COLOURS;

export const STAFF_COLOUR_NAMES = Object.keys(STAFF_COLOURS) as StaffColour[];

export function isStaffColour(value: string): value is StaffColour {
  return Object.hasOwn(STAFF_COLOURS, value);
}

/** The palette entry for a stored colour name, falling back to fern for anything unknown. */
export function staffColour(value: string) {
  return isStaffColour(value) ? STAFF_COLOURS[value] : STAFF_COLOURS.fern;
}

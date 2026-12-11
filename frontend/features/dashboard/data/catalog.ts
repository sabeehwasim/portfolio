import { storeDate } from "../time";

export type CatalogEntry = {
  sku: string;
  name: string;
  variant: string;
  category: string;
  priceCents: number;
  /** The swatch that stands in for a product photo. */
  colour: string;
  /** How often orders pick it. Four tiers (50, 20, 10, 5) hold 50%, 30%, 15% and 5% of all picks. */
  weight: number;
};

const BESTSELLER = 50;
const REGULAR = 20;
const STEADY = 10;
const RARE = 5;

/** Dotwell's 40 products. `{year}` in a name becomes the planner year of the copy (see `plannerYear`). */
export const CATALOG: readonly CatalogEntry[] = [
  { sku: "PLN-WEEKLY-SAGE", name: "{year} Weekly Planner", variant: "Sage", category: "Planners", priceCents: 2800, colour: "#8FA98B", weight: BESTSELLER },
  { sku: "PLN-DAILY-NAVY", name: "Undated Daily Planner", variant: "Navy", category: "Planners", priceCents: 2400, colour: "#2B3A5C", weight: REGULAR },
  { sku: "PLN-WALL-KRAFT", name: "Monthly Wall Planner", variant: "Kraft", category: "Planners", priceCents: 1600, colour: "#C49A6C", weight: STEADY },
  { sku: "PLN-DESKPAD-CORAL", name: "Weekly Desk Pad", variant: "Coral", category: "Planners", priceCents: 1200, colour: "#E8806A", weight: REGULAR },
  { sku: "PLN-MEAL-LEMON", name: "Meal Planner Pad", variant: "Lemon", category: "Planners", priceCents: 900, colour: "#F2D46B", weight: STEADY },
  { sku: "PLN-HABIT-LILAC", name: "Habit Tracker Journal", variant: "Lilac", category: "Planners", priceCents: 1800, colour: "#B7A4D6", weight: RARE },
  { sku: "NBK-DOT-A5-BLACK", name: "Dot Grid Notebook A5", variant: "Black", category: "Notebooks", priceCents: 1800, colour: "#24272C", weight: BESTSELLER },
  { sku: "NBK-DOT-A5-CLAY", name: "Dot Grid Notebook A5", variant: "Clay", category: "Notebooks", priceCents: 1800, colour: "#C2654A", weight: BESTSELLER },
  { sku: "NBK-LINED-A5-FOREST", name: "Lined Notebook A5", variant: "Forest", category: "Notebooks", priceCents: 1600, colour: "#2F5D46", weight: REGULAR },
  { sku: "NBK-POCKET-3-KRAFT", name: "Pocket Notebooks, 3 pack", variant: "Kraft", category: "Notebooks", priceCents: 1200, colour: "#B98E5F", weight: BESTSELLER },
  { sku: "NBK-SKETCH-A4-CHARCOAL", name: "Sketchbook A4", variant: "Charcoal", category: "Notebooks", priceCents: 2200, colour: "#3C3F44", weight: STEADY },
  { sku: "NBK-GRID-A5-SKY", name: "Squared Notebook A5", variant: "Sky", category: "Notebooks", priceCents: 1600, colour: "#8CB8D8", weight: STEADY },
  { sku: "NBK-LINEN-OAT", name: "Linen Journal", variant: "Oat", category: "Notebooks", priceCents: 2600, colour: "#D9CDB4", weight: RARE },
  { sku: "NBK-SPIRAL-B5-MUSTARD", name: "Spiral Notebook B5", variant: "Mustard", category: "Notebooks", priceCents: 1100, colour: "#D9A93F", weight: REGULAR },
  { sku: "PEN-GEL-05-BLACK", name: "Gel Pen 0.5", variant: "Black", category: "Pens", priceCents: 350, colour: "#1E1E22", weight: BESTSELLER },
  { sku: "PEN-GEL-05-BLUE", name: "Gel Pen 0.5", variant: "Blue", category: "Pens", priceCents: 350, colour: "#2952A3", weight: REGULAR },
  { sku: "PEN-FINELINER-6", name: "Fineliners, set of 6", variant: "Brights", category: "Pens", priceCents: 1400, colour: "#E25C7A", weight: BESTSELLER },
  { sku: "PEN-BRUSH-BLACK", name: "Brush Pen", variant: "Black", category: "Pens", priceCents: 650, colour: "#2B2B30", weight: REGULAR },
  { sku: "PEN-HIGHLIGHT-5", name: "Highlighters, set of 5", variant: "Pastel", category: "Pens", priceCents: 900, colour: "#F6C1CF", weight: REGULAR },
  { sku: "PEN-FOUNTAIN-TEAL", name: "Fountain Pen", variant: "Teal", category: "Pens", priceCents: 3200, colour: "#2C7A7B", weight: RARE },
  { sku: "PEN-PENCIL-4", name: "Pencils, set of 4", variant: "Natural", category: "Pens", priceCents: 550, colour: "#D8B98A", weight: REGULAR },
  { sku: "PEN-MECH-05-GRAPHITE", name: "Mechanical Pencil 0.5", variant: "Graphite", category: "Pens", priceCents: 800, colour: "#5D6168", weight: STEADY },
  { sku: "WSH-MINT", name: "Washi Tape", variant: "Mint", category: "Washi tape", priceCents: 295, colour: "#A8DCC5", weight: BESTSELLER },
  { sku: "WSH-BLUSH", name: "Washi Tape", variant: "Blush", category: "Washi tape", priceCents: 295, colour: "#F3C6C2", weight: REGULAR },
  { sku: "WSH-GRID", name: "Washi Tape", variant: "Grid", category: "Washi tape", priceCents: 295, colour: "#D5DBE2", weight: STEADY },
  { sku: "WSH-OCHRE", name: "Washi Tape", variant: "Ochre", category: "Washi tape", priceCents: 295, colour: "#CC9A3E", weight: RARE },
  { sku: "WSH-SET-BOTANICAL", name: "Washi Tape, set of 5", variant: "Botanical", category: "Washi tape", priceCents: 1200, colour: "#7FA37A", weight: REGULAR },
  { sku: "WSH-SET-GOLD", name: "Washi Tape, set of 5", variant: "Gold foil", category: "Washi tape", priceCents: 1400, colour: "#D4AF5A", weight: STEADY },
  { sku: "DSK-STICKY-PASTEL", name: "Sticky Notes 3x3", variant: "Pastel", category: "Desk accessories", priceCents: 450, colour: "#F7E08A", weight: BESTSELLER },
  { sku: "DSK-CLIPS-BRASS", name: "Paper Clips Tin", variant: "Brass", category: "Desk accessories", priceCents: 600, colour: "#B8964A", weight: STEADY },
  { sku: "DSK-ORGANISER-OAK", name: "Desk Organiser", variant: "Oak", category: "Desk accessories", priceCents: 3800, colour: "#B48A5A", weight: RARE },
  { sku: "DSK-TRAY-STEEL", name: "Letter Tray", variant: "Steel", category: "Desk accessories", priceCents: 2400, colour: "#8C939B", weight: RARE },
  { sku: "DSK-TABS-RAINBOW", name: "Index Tabs", variant: "Rainbow", category: "Desk accessories", priceCents: 400, colour: "#6FA8DC", weight: REGULAR },
  { sku: "DSK-BOOKMARK-LINEN", name: "Bookmark Set", variant: "Linen", category: "Desk accessories", priceCents: 500, colour: "#E6DCC8", weight: STEADY },
  { sku: "DSK-PENPOT-CLAY", name: "Pen Pot", variant: "Clay", category: "Desk accessories", priceCents: 1500, colour: "#B5573E", weight: STEADY },
  { sku: "GFT-CLASSIC", name: "Stationery Gift Box", variant: "Classic", category: "Gift boxes", priceCents: 4500, colour: "#34456B", weight: REGULAR },
  { sku: "GFT-PLANNER-SAGE", name: "Planner Starter Box", variant: "Sage", category: "Gift boxes", priceCents: 5200, colour: "#7E9A7A", weight: STEADY },
  { sku: "GFT-LETTER-BLUSH", name: "Letter Writing Set", variant: "Blush", category: "Gift boxes", priceCents: 3400, colour: "#E9B4AE", weight: STEADY },
  { sku: "GFT-JOURNAL-FOREST", name: "Journal Gift Box", variant: "Forest", category: "Gift boxes", priceCents: 5800, colour: "#264D3A", weight: RARE },
  { sku: "GFT-WASHI-MIXED", name: "Washi Lover's Box", variant: "Mixed", category: "Gift boxes", priceCents: 3000, colour: "#E0745F", weight: RARE },
];

/** The year a dated planner is named for: New York's current year, or the next one from September on. */
export function plannerYear(now: Date): number {
  const [year, month] = storeDate(now).split("-").map(Number);
  return month >= 9 ? year + 1 : year;
}

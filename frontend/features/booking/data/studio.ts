import type { StaffColour } from "../staff-colours";

/**
 * Fernlow, the demo's hair studio. Everything here is invented. Times are minutes after midnight; weekdays run 0
 * (Monday) to 6 (Sunday). The studio is open every day and every service can be booked with someone on every day.
 */

const h = (hours: number) => hours * 60;

export const STUDIO_NAME = "Fernlow Hair Studio";

export const CATEGORIES = ["Cuts", "Colour", "Styling"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Monday to Wednesday 9 to 6, Thursday and Friday 9 to 8, Saturday 9 to 5, Sunday 10 to 4. */
export const OPENING_HOURS: { opens: number; closes: number }[] = [
  { opens: h(9), closes: h(18) },
  { opens: h(9), closes: h(18) },
  { opens: h(9), closes: h(18) },
  { opens: h(9), closes: h(20) },
  { opens: h(9), closes: h(20) },
  { opens: h(9), closes: h(17) },
  { opens: h(10), closes: h(16) },
];

export type ServiceSeed = {
  name: string;
  category: Category;
  description: string;
  durationMinutes: number;
  priceCents: number;
  /** How often it is booked, relative to the others. */
  weight: number;
};

/** In the order the booking page lists them, ids from 1. */
export const SERVICES: ServiceSeed[] = [
  { name: "Cut and finish", category: "Cuts", description: "A wash, a cut to suit you and a blow-dry finish.",
    durationMinutes: 60, priceCents: 6800, weight: 5 },
  { name: "Short cut", category: "Cuts", description: "A clipper or scissor cut for shorter hair.",
    durationMinutes: 30, priceCents: 3800, weight: 4 },
  { name: "Beard trim", category: "Cuts", description: "Shaped and tidied, finished with a hot towel.",
    durationMinutes: 15, priceCents: 1800, weight: 2 },
  { name: "Kids' cut (under 12)", category: "Cuts", description: "A quick, patient cut for younger clients.",
    durationMinutes: 30, priceCents: 2600, weight: 2 },
  { name: "Full colour", category: "Colour", description: "One all-over colour, from root to tip.",
    durationMinutes: 120, priceCents: 13500, weight: 2 },
  { name: "Highlights", category: "Colour", description: "Foil highlights for brightness and depth.",
    durationMinutes: 150, priceCents: 16500, weight: 1.5 },
  { name: "Gloss and toner", category: "Colour", description: "Refreshes tone and shine between colours.",
    durationMinutes: 45, priceCents: 5800, weight: 1.5 },
  { name: "Blow-dry", category: "Styling", description: "A wash and blow-dry, smooth or with volume.",
    durationMinutes: 45, priceCents: 4200, weight: 3 },
];

export type StaffSeed = {
  name: string;
  title: string;
  colour: StaffColour;
  /** Service ids (1-based positions in SERVICES). */
  services: number[];
  /** Index = weekday; null when they don't work that weekday. */
  hours: ({ starts: number; ends: number } | null)[];
};

/** Ids from 1. Three stylists work on most days, two on Tuesdays. */
export const STAFF: StaffSeed[] = [
  {
    name: "Maya Okafor",
    title: "Owner and senior stylist",
    colour: "fern",
    services: [1, 2, 4, 5, 6, 7, 8],
    hours: [null, { starts: h(9), ends: h(17) }, { starts: h(9), ends: h(17) }, { starts: h(9), ends: h(17) },
      { starts: h(9), ends: h(17) }, { starts: h(9), ends: h(17) }, null],
  },
  {
    name: "Leo Brandt",
    title: "Barber",
    colour: "blue",
    services: [2, 3, 4],
    hours: [{ starts: h(9), ends: h(18) }, null, { starts: h(11), ends: h(18) }, { starts: h(12), ends: h(20) },
      { starts: h(12), ends: h(20) }, null, { starts: h(10), ends: h(16) }],
  },
  {
    name: "Priya Nair",
    title: "Colourist",
    colour: "plum",
    services: [5, 6, 7, 8],
    hours: [{ starts: h(9), ends: h(17) }, null, { starts: h(10), ends: h(18) }, { starts: h(11), ends: h(20) },
      null, { starts: h(9), ends: h(17) }, { starts: h(10), ends: h(16) }],
  },
  {
    name: "Sam Ruiz",
    title: "Stylist",
    colour: "ochre",
    services: [1, 2, 3, 4, 8],
    hours: [{ starts: h(9), ends: h(18) }, { starts: h(9), ends: h(18) }, null, null,
      { starts: h(9), ends: h(17) }, { starts: h(9), ends: h(17) }, { starts: h(10), ends: h(16) }],
  },
];

/** Invented customers: first and last names are paired at random, with an example.com email. */
export const FIRST_NAMES: readonly string[] = [
  "Ada", "Bea", "Carmen", "Dev", "Elise", "Farah", "Gus", "Hattie", "Iris", "Jules",
  "Kai", "Lucia", "Milo", "Nadia", "Oscar", "Pia", "Rafael", "Selma", "Theo", "Uri",
  "Vera", "Wes", "Ximena", "Yusuf", "Zoe", "Arlo", "Bianca", "Cyrus", "Delia", "Emil",
  "Freya", "Gideon", "Hollis", "Ines", "Joel", "Kenji", "Lark", "Mabel", "Nico", "Odette",
];

export const LAST_NAMES: readonly string[] = [
  "Ashby", "Barros", "Cole", "Delgado", "Ekwueme", "Ford", "Galloway", "Haas", "Ito", "Jovanovic",
  "Kerr", "Lam", "Moreau", "Ndiaye", "Olsen", "Pruitt", "Quinlan", "Rossi", "Sato", "Thorne",
  "Ueda", "Varga", "Wilder", "Yilmaz", "Zamora", "Abara", "Bishop", "Castro", "Dunn", "Esposito",
  "Fong", "Greer", "Hale", "Ibsen", "Jaffe", "Kowalski", "Lund", "Mbeki", "Navarro", "Pike",
];

/** Notes a few customers leave for their stylist. */
export const NOTES: readonly string[] = [
  "First visit.",
  "Bringing a reference photo.",
  "Sensitive scalp, gentle products please.",
  "Running from work, may be five minutes late.",
  "Growing it out, just a tidy-up.",
  "Would like to go a little lighter this time.",
];

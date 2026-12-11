/**
 * The sample invoices Dotwell receives from its three suppliers. Amounts are in cents. Every invoice pins the
 * totals it must print, and the generator refuses to write one whose lines add up to anything else.
 */

export type Totals = { subtotal: number; tax: number; fees: number; total: number };

export type ProductLine = { code: string; description: string; quantity: number; unitPrice: number };

export type ProductInvoice = {
  file: string;
  number: string;
  date: string;
  due: string;
  lines: ProductLine[];
  totals: Totals;
};

export type Shipment = { date: string; reference: string; route: string; weightTenths: number; charge: number };

export type FreightInvoice = {
  file: string;
  number: string;
  date: string;
  due: string;
  period: string;
  shipments: Shipment[];
  /** What the invoice prints as its total. HP-88241 prints $10.00 more than it should: the planted mistake. */
  totals: Totals;
};

export const NORTHBEAM: ProductInvoice[] = [
  {
    file: "northbeam-nb-24117.pdf",
    number: "NB-24117",
    date: "December 1, 2026",
    due: "December 31, 2026",
    lines: [
      { code: "MLR-1014", description: "Kraft mailer, 10 x 14 in", quantity: 500, unitPrice: 38 },
      { code: "BOX-0806", description: "Shipping box, 8 x 6 x 4 in", quantity: 300, unitPrice: 72 },
      { code: "TIS-2030", description: "Tissue paper, white, 20 x 30 in", quantity: 1000, unitPrice: 6 },
      { code: "TPE-0248", description: "Paper tape, 2 in x 450 ft", quantity: 24, unitPrice: 650 },
      { code: "LBL-0406", description: "Shipping labels, 4 x 6 in, roll of 250", quantity: 12, unitPrice: 975 },
    ],
    totals: { subtotal: 73_900, tax: 4_896, fees: 3_500, total: 82_296 },
  },
  {
    file: "northbeam-nb-24168.pdf",
    number: "NB-24168",
    date: "December 15, 2026",
    due: "January 14, 2027",
    lines: [
      { code: "MLR-1014", description: "Kraft mailer, 10 x 14 in", quantity: 1000, unitPrice: 36 },
      { code: "MLR-0912", description: "Padded mailer, 9 x 12 in", quantity: 200, unitPrice: 54 },
      { code: "BOX-1208", description: "Shipping box, 12 x 8 x 6 in", quantity: 150, unitPrice: 110 },
      { code: "CRD-0001", description: "Credit: crushed boxes on NB-24117", quantity: 1, unitPrice: -2_160 },
    ],
    totals: { subtotal: 61_140, tax: 4_051, fees: 3_500, total: 68_691 },
  },
];

export const VOGEL: ProductInvoice[] = [
  {
    file: "vogel-re-2026-0412.pdf",
    number: "RE-2026-0412",
    date: "01.12.2026",
    due: "31.12.2026",
    lines: [
      { code: "4711-A5-DOT", description: "Notebook A5, dotted, 96 sheets, linen cover, colour: sage", quantity: 120, unitPrice: 485 },
      { code: "4711-A5-LIN", description: "Notebook A5, lined, 96 sheets, linen cover, colour: navy", quantity: 120, unitPrice: 485 },
      {
        code: "5220-WK27",
        description: "Weekly planner insert 2027, A5, 6-ring punched, recycled paper with soft-touch tab dividers",
        quantity: 80,
        unitPrice: 340,
      },
      { code: "6100-STK", description: "Sticker sheets, monthly tabs, set of 12", quantity: 200, unitPrice: 95 },
    ],
    totals: { subtotal: 162_600, tax: 0, fees: 14_500, total: 177_100 },
  },
  {
    file: "vogel-re-2026-0437.pdf",
    number: "RE-2026-0437",
    date: "15.12.2026",
    due: "14.01.2027",
    lines: [
      { code: "4711-A6-DOT", description: "Pocket notebook A6, dotted, 64 sheets, colour: terracotta", quantity: 250, unitPrice: 290 },
      {
        code: "5220-DAY27",
        description: "Daily planner insert 2027, A5, 6-ring punched, one page per day with hourly schedule and notes column",
        quantity: 60,
        unitPrice: 725,
      },
      { code: "7300-PEN", description: "Gel pen 0.5 mm, black, box of 10", quantity: 40, unitPrice: 680 },
      { code: "4711-A5-DOT", description: "Notebook A5, dotted, 96 sheets, linen cover, colour: sage", quantity: 1200, unitPrice: 460 },
    ],
    totals: { subtotal: 695_200, tax: 0, fees: 19_000, total: 714_200 },
  },
];

const MASPETH = "Brooklyn, NY to Maspeth, NY";
const KEARNY = "Brooklyn, NY to Kearny, NJ";

/** Two pick-ups per working day: a morning parcel run and a heavier afternoon one. `i` counts days across both invoices. */
function shipments(days: Date[], firstIndex: number): Shipment[] {
  return days.flatMap((day, offset) => {
    const i = firstIndex + offset;
    const mm = String(day.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(day.getUTCDate()).padStart(2, "0");
    const date = `${mm}/${dd}/${day.getUTCFullYear()}`;
    const am = 60 + ((i * 5) % 9) * 5;
    const pm = 180 + ((i * 7) % 11) * 15;
    return [
      { date, reference: `PU-${mm}${dd}-A`, route: MASPETH, weightTenths: am, charge: 1_250 + 11 * am },
      { date, reference: `PU-${mm}${dd}-B`, route: KEARNY, weightTenths: pm, charge: 2_400 + 8 * pm },
    ];
  });
}

function weekdays(from: string, to: string, skip: string[] = []): Date[] {
  const days: Date[] = [];
  for (let day = new Date(`${from}T00:00:00Z`); day <= new Date(`${to}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !skip.includes(day.toISOString().slice(0, 10))) days.push(new Date(day));
  }
  return days;
}

const NOVEMBER = weekdays("2026-11-02", "2026-11-30", ["2026-11-26"]);
const DECEMBER = weekdays("2026-12-01", "2026-12-04");

export const HARBOR_PINE: FreightInvoice[] = [
  {
    file: "harbor-pine-hp-88207.pdf",
    number: "HP-88207",
    date: "12/01/2026",
    due: "12/15/2026",
    period: "11/02/2026 to 11/30/2026",
    shipments: shipments(NOVEMBER, 0),
    totals: { subtotal: 130_995, tax: 0, fees: 15_719, total: 146_714 },
  },
  {
    file: "harbor-pine-hp-88241.pdf",
    number: "HP-88241",
    date: "12/05/2026",
    due: "12/19/2026",
    period: "12/01/2026 to 12/04/2026",
    shipments: shipments(DECEMBER, NOVEMBER.length),
    totals: { subtotal: 26_160, tax: 0, fees: 3_139, total: 30_299 },
  },
];

/** Half-up rounding of a cents amount times a rate given in hundred-thousandths (6.625% = 6_625). */
export function percentOf(cents: number, rate: number): number {
  return Math.floor((cents * rate + 50_000) / 100_000);
}

/** The totals each invoice's lines produce. The generator compares these with the pinned ones. */
export function productTotals(invoice: ProductInvoice, taxRate: number, fees: number): Totals {
  const subtotal = invoice.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const tax = percentOf(subtotal, taxRate);
  return { subtotal, tax, fees, total: subtotal + tax + fees };
}

export function freightTotals(invoice: FreightInvoice): Totals {
  const subtotal = invoice.shipments.reduce((sum, shipment) => sum + shipment.charge, 0);
  const fees = percentOf(subtotal, 12_000);
  return { subtotal, tax: 0, fees, total: subtotal + fees };
}

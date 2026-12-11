import { z } from "zod";
import { ORDER_STATUSES } from "@/db/schema/dashboard";

/** The largest id a Postgres integer column holds. Anything above it can't name a row. */
const MAX_ID = 2_147_483_647;

const id = z.coerce.number().int().positive().max(MAX_ID);

const UNITS_MESSAGE = "Enter a whole number of units from 1 to 10,000.";

/** Changing one order's status: what a status button or menu sends. */
export const statusInput = z.object({
  orderId: id,
  status: z.enum(ORDER_STATUSES),
});

/** Adding stock to one product. An empty field reads as 0 and gets the same message. */
export const restockInput = z.object({
  productId: id,
  units: z.coerce
    .number({ error: UNITS_MESSAGE })
    .int({ error: UNITS_MESSAGE })
    .min(1, { error: UNITS_MESSAGE })
    .max(10_000, { error: UNITS_MESSAGE }),
});

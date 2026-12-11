/**
 * The order statuses, in the order an order moves through them. Kept apart from the tables, with no database
 * code, so the browser's code can list them without loading the database library.
 */
export const ORDER_STATUSES = ["to_pack", "packed", "shipped", "delivered", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

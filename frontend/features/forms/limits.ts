/**
 * Return requests: five an hour from one network, then 200 a day from everyone together, counted over the UTC day
 * (a day-long window starts at midnight UTC). The daily cap keeps the demo sheet small between nightly clears.
 */
export const FORMS_NETWORK_LIMIT = { action: "forms-request", limit: 5, windowSeconds: 3600 } as const;
export const FORMS_DAILY_LIMIT = { action: "forms-request", clientKey: "all", limit: 200, windowSeconds: 86_400 } as const;

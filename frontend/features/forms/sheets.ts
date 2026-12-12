import { type GoogleConfig, type SheetsClient, createSheetsClient } from "./google";

let shared: { settings: string; client: SheetsClient } | null = null;

/**
 * The server instance's Sheets client, kept from request to request so its sign-in and its header check are reused.
 * Only different settings make a new one.
 */
export function sheetsClient(config: GoogleConfig): SheetsClient {
  const settings = JSON.stringify([config.email, config.privateKey, config.sheetId, config.tab]);
  if (shared?.settings !== settings) shared = { settings, client: createSheetsClient(config) };
  return shared.client;
}

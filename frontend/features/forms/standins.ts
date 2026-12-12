/**
 * Test mode's sheet and chat: in memory, in this server instance only. Row numbers and the count of rows above
 * yours are this instance's, and both start again empty when it restarts. Only the latest rows are kept, for tests.
 */

const KEEP = 500;
let appended = 0;
let kept: string[][] = [];
let sent: string[] = [];

export const standInSheet = {
  /** Row 1 is the header, so the first request lands on row 2. */
  async appendRow(row: string[]): Promise<{ row: number }> {
    appended += 1;
    kept = [...kept.slice(-(KEEP - 1)), [...row]];
    return { row: appended + 1 };
  },
  /** The rows from other people between the header and this one. */
  rowsBefore(row: number): number {
    return Math.max(0, row - 2);
  },
  rows(): string[][] {
    return kept.map((row) => [...row]);
  },
};

export const standInChat = {
  async send(text: string): Promise<{ sent: true; at: Date }> {
    sent = [...sent.slice(-(KEEP - 1)), text];
    return { sent: true, at: new Date() };
  },
  messages(): string[] {
    return [...sent];
  },
};

export function resetStandIns(): void {
  appended = 0;
  kept = [];
  sent = [];
}

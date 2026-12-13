/**
 * Wall-clock time in one time zone, whatever the server's or the visitor's zone. Dates are `YYYY-MM-DD` strings.
 * Each demo keeps its business on one zone's clock: the dashboard's store and the booking demo's studio.
 */
export type ZonedClock = {
  /** What the zone's clocks read at `instant`, written as milliseconds as if that reading were UTC. */
  wallClockMs(instant: Date): number;
  /** The instant at which the zone's clocks read `msIntoDay` past midnight on `date`. */
  at(date: string, msIntoDay: number): Date;
  /** The zone's calendar date at `instant`. */
  dateOf(instant: Date): string;
};

function dateMs(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function zonedClock(timeZone: string): ZonedClock {
  const wallClock = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  function wallClockMs(instant: Date): number {
    const part: Record<string, number> = {};
    for (const { type, value } of wallClock.formatToParts(instant)) part[type] = Number(value);
    return (
      Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) + instant.getUTCMilliseconds()
    );
  }

  // Finding an instant reads the zone's clock a few times, so the answers are kept; the cache is cleared when it
  // grows, which a long-running server would otherwise let it do without end.
  const found = new Map<string, number>();

  function at(date: string, msIntoDay: number): Date {
    const key = `${date}|${msIntoDay}`;
    const known = found.get(key);
    if (known !== undefined) return new Date(known);
    if (found.size >= 20_000) found.clear();
    const target = dateMs(date) + msIntoDay;
    // Start from the instant the reading would be in UTC, read the zone's clock there and correct by the
    // difference; the second pass settles the days the clocks change.
    let guess = target;
    for (let pass = 0; pass < 3; pass++) guess += target - wallClockMs(new Date(guess));
    found.set(key, guess);
    return new Date(guess);
  }

  return {
    wallClockMs,
    at,
    dateOf: (instant) => new Date(wallClockMs(instant)).toISOString().slice(0, 10),
  };
}

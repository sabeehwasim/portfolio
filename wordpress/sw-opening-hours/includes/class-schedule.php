<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * Whether the business is open at a moment and when that changes, from the week's hours and the special days.
 *
 * Times are wall-clock times on local dates: each range's start and end are built on their date in the site's
 * timezone, never by adding hours, so a clock change moves nothing. No WordPress calls, so it is tested on its own.
 */
final class Schedule
{
    /** The days of the week as the settings store them, Monday first. */
    private const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

    /** @var array */
    private $settings;
    /** @var \DateTimeZone */
    private $timezone;
    /** @var array<string, array> the special days by date */
    private $special = [];

    public function __construct(array $settings, \DateTimeZone $timezone)
    {
        $this->settings = $settings;
        $this->timezone = $timezone;
        foreach ($settings['special'] ?? [] as $day) {
            $this->special[$day['date']] = $day;
        }
    }

    /**
     * Whether it's open at $now; until when if so; when it next opens if not (null when nothing opens in the next
     * 8 days); and today's special day's label when that day is why it's closed.
     *
     * @return array{open: bool, until: ?\DateTimeImmutable, next: ?\DateTimeImmutable, special: ?string}
     */
    public function status(\DateTimeImmutable $now): array
    {
        $now = $now->setTimezone($this->timezone);
        $today = $now->format('Y-m-d');
        $windows = [];
        // From yesterday, whose range may run past midnight into today.
        for ($offset = -1; $offset <= 8; $offset++) {
            $windows = array_merge($windows, $this->windows(self::addDays($today, $offset)));
        }
        foreach (self::merge($windows) as [$start, $end]) {
            if ($start <= $now && $now < $end) {
                return ['open' => true, 'until' => $end, 'next' => null, 'special' => null];
            }
            if ($start > $now) {
                return ['open' => false, 'until' => null, 'next' => $start, 'special' => $this->closedFor($today)];
            }
        }
        return ['open' => false, 'until' => null, 'next' => null, 'special' => $this->closedFor($today)];
    }

    /**
     * The week's hours, Monday first: each day's key, its ranges, whether it is today in the site's timezone, and a
     * special day's label. Today's row has today's real hours: a special day's, with its label, when today is one.
     *
     * @return array<int, array{key: string, ranges: array, today: bool, label: string}>
     */
    public function week(\DateTimeImmutable $now): array
    {
        $date = $now->setTimezone($this->timezone)->format('Y-m-d');
        $today = self::dayOf($date);
        $special = $this->special[$date] ?? null;
        $week = [];
        foreach (self::DAYS as $key) {
            $isToday = $key === $today;
            $week[] = [
                'key' => $key,
                'ranges' => $isToday && $special !== null ? $special['ranges'] : $this->settings['week'][$key] ?? [],
                'today' => $isToday,
                'label' => $isToday && $special !== null ? $special['label'] : '',
            ];
        }
        return $week;
    }

    /** The special days from today until $days days ahead (today is the first of them), in date order. */
    public function upcoming(\DateTimeImmutable $now, int $days = 30): array
    {
        $today = $now->setTimezone($this->timezone)->format('Y-m-d');
        $end = self::addDays($today, $days);
        $upcoming = array_values(array_filter($this->special, function (array $day) use ($today, $end): bool {
            return strcmp($day['date'], $today) >= 0 && strcmp($day['date'], $end) < 0;
        }));
        usort($upcoming, function (array $a, array $b): int {
            return strcmp($a['date'], $b['date']);
        });
        return $upcoming;
    }

    /** The opening windows that start on $date, as [start, end]; the end is on the next day for a range past midnight. */
    private function windows(string $date): array
    {
        $windows = [];
        foreach ($this->rangesOn($date) as [$from, $to]) {
            $endDate = strcmp($to, $from) <= 0 ? self::addDays($date, 1) : $date;
            $windows[] = [
                new \DateTimeImmutable("$date $from", $this->timezone),
                new \DateTimeImmutable("$endDate $to", $this->timezone),
            ];
        }
        return $windows;
    }

    /** $date's special day's ranges when it has one, otherwise its day of the week's. */
    private function rangesOn(string $date): array
    {
        if (isset($this->special[$date])) {
            return $this->special[$date]['ranges'];
        }
        return $this->settings['week'][self::dayOf($date)] ?? [];
    }

    /** Today's special day's label when the special day is closed all day. */
    private function closedFor(string $today): ?string
    {
        $day = $this->special[$today] ?? null;
        return $day !== null && $day['ranges'] === [] ? $day['label'] : null;
    }

    /** Sorts windows by their start and joins those that touch or overlap, so a night that runs on ends once. */
    private static function merge(array $windows): array
    {
        usort($windows, function (array $a, array $b): int {
            return $a[0] <=> $b[0];
        });
        $merged = [];
        foreach ($windows as [$start, $end]) {
            $last = count($merged) - 1;
            if ($last >= 0 && $start <= $merged[$last][1]) {
                if ($end > $merged[$last][1]) {
                    $merged[$last][1] = $end;
                }
            } else {
                $merged[] = [$start, $end];
            }
        }
        return $merged;
    }

    /** 'mon' to 'sun' for a Y-m-d date. */
    private static function dayOf(string $date): string
    {
        return self::DAYS[(int) (new \DateTimeImmutable($date, new \DateTimeZone('UTC')))->format('N') - 1];
    }

    /** The Y-m-d date $days calendar days after $date, or before it when $days is negative. */
    private static function addDays(string $date, int $days): string
    {
        return (new \DateTimeImmutable($date, new \DateTimeZone('UTC')))->modify(sprintf('%+d days', $days))->format('Y-m-d');
    }
}

<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * The open-now line visitors read: "Open now · closes at 17:30", "Closed · opens at 08:00 tomorrow",
 * "Closed today: Stocktake · opens at 09:00 on Thursday". No WordPress calls; the plugin passes translated
 * templates, the site's time format and wp_date for translated day names.
 */
final class Messages
{
    const ENGLISH = [
        'open' => 'Open now · closes at %s',
        'open_day' => 'Open now · closes at %1$s on %2$s',
        'opens' => 'Closed · opens at %s',
        'opens_tomorrow' => 'Closed · opens at %s tomorrow',
        'opens_day' => 'Closed · opens at %1$s on %2$s',
        'special' => 'Closed today: %s',
        'special_tomorrow' => 'Closed today: %1$s · opens at %2$s tomorrow',
        'special_day' => 'Closed today: %1$s · opens at %2$s on %3$s',
        'closed' => 'Closed',
    ];

    /**
     * The line for a Schedule::status() at $now. $format(pattern, at) formats a moment: a time with $timeFormat,
     * a day's name with "l".
     *
     * An opening or closing time today, or within 12 hours (02:00 after a late night), is given alone; a later one
     * names its day, so "closes at 17:30" is never read as today when it means tomorrow.
     */
    public static function status(array $status, \DateTimeImmutable $now, callable $format, string $timeFormat = 'H:i', array $strings = self::ENGLISH): string
    {
        if ($status['open']) {
            $until = $status['until'];
            $time = $format($timeFormat, $until);
            if (self::date($until, $now) === $now->format('Y-m-d') || $until->getTimestamp() - $now->getTimestamp() < 12 * 3600) {
                return sprintf($strings['open'], $time);
            }
            return sprintf($strings['open_day'], $time, $format('l', $until));
        }

        $special = isset($status['special']) && $status['special'] !== '' ? $status['special'] : null;
        $next = $status['next'];
        if ($next === null) {
            return $special === null ? $strings['closed'] : sprintf($strings['special'], $special);
        }
        $time = $format($timeFormat, $next);
        $date = self::date($next, $now);
        $tomorrow = (new \DateTimeImmutable($now->format('Y-m-d'), new \DateTimeZone('UTC')))->modify('+1 day')->format('Y-m-d');
        if ($special !== null) {
            return $date === $tomorrow
                ? sprintf($strings['special_tomorrow'], $special, $time)
                : sprintf($strings['special_day'], $special, $time, $format('l', $next));
        }
        if ($date === $now->format('Y-m-d')) {
            return sprintf($strings['opens'], $time);
        }
        if ($date === $tomorrow) {
            return sprintf($strings['opens_tomorrow'], $time);
        }
        return sprintf($strings['opens_day'], $time, $format('l', $next));
    }

    /** $at's date where $now is, as Y-m-d. */
    private static function date(\DateTimeImmutable $at, \DateTimeImmutable $now): string
    {
        return $at->setTimezone($now->getTimezone())->format('Y-m-d');
    }
}

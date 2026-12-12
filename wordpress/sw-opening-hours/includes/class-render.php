<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * The HTML visitors see, for the blocks and the shortcodes alike: the week's hours with today marked and the
 * special days coming up, and the open-now badge. Everything printed is escaped here.
 */
final class Render
{
    /** @var bool whether a block or shortcode has been shown on this page, so its structured data is printed */
    public static $used = false;

    /**
     * The week, Monday first, then the special days in the next 30 days. The view script asks the hours endpoint for
     * them again, so a cached page moves on to today; data-version says which hours the page has.
     *
     * @param array $atts showSpecialDays and highlightToday, both on unless false
     */
    public static function hours(Schedule $schedule, \DateTimeImmutable $now, array $atts): string
    {
        self::$used = true;
        $special = !isset($atts['showSpecialDays']) || $atts['showSpecialDays'];
        $highlight = !isset($atts['highlightToday']) || $atts['highlightToday'];
        $tables = self::hoursTables($schedule, $now, $special, $highlight);
        return sprintf(
            '<div class="sw-opening-hours" data-special-days="%d" data-highlight-today="%d" data-locale="%s" data-version="%s">%s</div>',
            $special ? 1 : 0,
            $highlight ? 1 : 0,
            esc_attr(determine_locale()),
            esc_attr(self::version($tables)),
            $tables
        );
    }

    /** What hours() shows inside its wrapper, and what the hours endpoint sends: the week, then the special days. */
    public static function hoursTables(Schedule $schedule, \DateTimeImmutable $now, bool $special, bool $highlight): string
    {
        $rows = '';
        foreach ($schedule->week($now) as $i => $day) {
            $today = $highlight && $day['today'];
            $rows .= sprintf(
                '<tr%s><th scope="row">%s%s</th><td>%s</td></tr>',
                $today ? ' class="is-today" aria-current="date"' : '',
                esc_html(self::weekday($i)),
                $today ? ' <span class="sw-opening-hours__today">' . esc_html__('Today', 'sw-opening-hours') . '</span>' : '',
                // Today's special day shows like a row of the special days: its label, then its hours.
                $day['label'] === ''
                    ? esc_html(self::ranges($day['ranges']))
                    : '<span class="sw-opening-hours__label">' . esc_html($day['label']) . '</span><span class="sw-opening-hours__times">' . esc_html(self::ranges($day['ranges'])) . '</span>'
            );
        }
        $html = sprintf(
            '<table class="sw-opening-hours__week"><caption>%s</caption><tbody>%s</tbody></table>',
            esc_html__('Opening hours', 'sw-opening-hours'),
            $rows
        );

        $upcoming = $special ? $schedule->upcoming($now) : [];
        if ($upcoming !== []) {
            $rows = '';
            foreach ($upcoming as $day) {
                $date = new \DateTimeImmutable($day['date'] . ' 12:00', $now->getTimezone());
                $rows .= sprintf(
                    '<tr><th scope="row">%s</th><td>%s<span class="sw-opening-hours__times">%s</span></td></tr>',
                    /* translators: how a special day's date is written: PHP date format, e.g. "Tuesday 15 December" */
                    esc_html(self::format(_x('l j F', 'special day', 'sw-opening-hours'), $date)),
                    $day['label'] === '' ? '' : '<span class="sw-opening-hours__label">' . esc_html($day['label']) . '</span>',
                    esc_html(self::ranges($day['ranges']))
                );
            }
            $html .= sprintf(
                '<table class="sw-opening-hours__special"><caption>%s</caption><tbody>%s</tbody></table>',
                esc_html__('Special days', 'sw-opening-hours'),
                $rows
            );
        }
        return $html;
    }

    /** Which hours a page shows, so the view script replaces them only when they've changed. */
    public static function version(string $tables): string
    {
        return md5($tables);
    }

    /** The open-now badge; the view script refreshes it from the status endpoint. */
    public static function status(Schedule $schedule, \DateTimeImmutable $now): string
    {
        self::$used = true;
        $status = $schedule->status($now);
        return sprintf(
            '<p class="sw-open-now %s" data-locale="%s"><span class="sw-open-now__dot" aria-hidden="true"></span><span class="sw-open-now__text">%s</span></p>',
            $status['open'] ? 'is-open' : 'is-closed',
            esc_attr(determine_locale()),
            esc_html(self::message($status, $now))
        );
    }

    /**
     * [opening_hours special_days="yes|no"]. Like the block, it is wrapped in a block-level element, so a theme's
     * content column holds it.
     */
    public static function hoursShortcode($atts): string
    {
        $atts = shortcode_atts(['special_days' => 'yes'], $atts, 'opening_hours');
        wp_enqueue_style(Plugin::STYLE);
        wp_enqueue_script(Plugin::VIEW_SCRIPT);
        $hours = self::hours(Plugin::schedule(), Plugin::now(), ['showSpecialDays' => strtolower((string) $atts['special_days']) !== 'no']);
        return '<div class="sw-opening-hours-shortcode">' . $hours . '</div>';
    }

    /** [open_now], wrapped like the block. */
    public static function statusShortcode(): string
    {
        wp_enqueue_style(Plugin::STYLE);
        wp_enqueue_script(Plugin::VIEW_SCRIPT);
        return '<div class="sw-open-now-shortcode">' . self::status(Plugin::schedule(), Plugin::now()) . '</div>';
    }

    /** The badge's line for a status, in the site's language and time format. */
    public static function message(array $status, \DateTimeImmutable $now): string
    {
        return Messages::status($status, $now, [self::class, 'format'], self::timeFormat(), self::strings());
    }

    /** Formats a moment with WordPress's translated day and month names. */
    public static function format(string $pattern, \DateTimeImmutable $at): string
    {
        return (string) wp_date($pattern, $at->getTimestamp(), $at->getTimezone());
    }

    /** "09:00–12:30, 13:30–17:00" in the site's time format, or "Closed". */
    private static function ranges(array $ranges): string
    {
        if ($ranges === []) {
            return __('Closed', 'sw-opening-hours');
        }
        $parts = [];
        foreach ($ranges as [$from, $to]) {
            /* translators: an opening time range: 1: opens, 2: closes */
            $parts[] = sprintf(__('%1$s–%2$s', 'sw-opening-hours'), self::time($from), self::time($to));
        }
        return implode(', ', $parts);
    }

    /** An "HH:MM" wall-clock time in the site's time format. */
    private static function time(string $time): string
    {
        $utc = new \DateTimeZone('UTC');
        $at = \DateTimeImmutable::createFromFormat('!H:i', $time, $utc);
        return $at === false ? $time : (string) wp_date(self::timeFormat(), $at->getTimestamp(), $utc);
    }

    private static function timeFormat(): string
    {
        $format = get_option('time_format');
        return is_string($format) && $format !== '' ? $format : 'H:i';
    }

    /** The day's name in the site's language, for Schedule::week()'s index (0 is Monday). */
    private static function weekday(int $index): string
    {
        global $wp_locale;
        return $wp_locale->get_weekday(($index + 1) % 7);
    }

    /** Messages' templates in the site's language. */
    private static function strings(): array
    {
        return [
            /* translators: %s: closing time */
            'open' => __('Open now · closes at %s', 'sw-opening-hours'),
            /* translators: 1: closing time, 2: day of the week */
            'open_day' => __('Open now · closes at %1$s on %2$s', 'sw-opening-hours'),
            /* translators: %s: opening time */
            'opens' => __('Closed · opens at %s', 'sw-opening-hours'),
            /* translators: %s: opening time */
            'opens_tomorrow' => __('Closed · opens at %s tomorrow', 'sw-opening-hours'),
            /* translators: 1: opening time, 2: day of the week */
            'opens_day' => __('Closed · opens at %1$s on %2$s', 'sw-opening-hours'),
            /* translators: %s: the special day's label, such as "Stocktake" */
            'special' => __('Closed today: %s', 'sw-opening-hours'),
            /* translators: 1: the special day's label, 2: opening time */
            'special_tomorrow' => __('Closed today: %1$s · opens at %2$s tomorrow', 'sw-opening-hours'),
            /* translators: 1: the special day's label, 2: opening time, 3: day of the week */
            'special_day' => __('Closed today: %1$s · opens at %2$s on %3$s', 'sw-opening-hours'),
            'closed' => __('Closed', 'sw-opening-hours'),
        ];
    }
}

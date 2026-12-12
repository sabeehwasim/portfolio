<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * The plugin's one option: its defaults, and turning what the settings page posts into what is stored.
 *
 * A mistake is named ("Tuesday: the closing time is the same as the opening time.") and nothing is half-saved: with
 * any mistake the current settings stay. No WordPress calls, so it is tested on its own; the settings page passes
 * translated messages and WordPress's date formatting.
 */
final class Settings
{
    const OPTION = 'sw_opening_hours';

    const DAYS = [
        'mon' => 'Monday',
        'tue' => 'Tuesday',
        'wed' => 'Wednesday',
        'thu' => 'Thursday',
        'fri' => 'Friday',
        'sat' => 'Saturday',
        'sun' => 'Sunday',
    ];

    /** The schema.org types offered for the business, LocalBusiness first. */
    const TYPES = ['LocalBusiness', 'Bakery', 'CafeOrCoffeeShop', 'Restaurant', 'Store', 'BookStore', 'ClothingStore', 'HairSalon'];

    const MAX_SPECIAL = 40;
    const MAX_LABEL = 60;

    /** The parts of the business's address, for search engines: all optional; the street and town make it usable. */
    const ADDRESS = ['street', 'locality', 'region', 'postcode', 'country'];

    /** The mistakes' messages; the settings page passes its translations, with the same keys. */
    const ENGLISH = [
        'days' => self::DAYS,
        'special_day' => 'Special day %d',
        'bad_from' => '%s: the opening time isn\'t a time.',
        'bad_to' => '%s: the closing time isn\'t a time.',
        'same' => '%s: the closing time is the same as the opening time.',
        'order' => '%s: the second opening time must come after the first closing time.',
        'overnight' => '%s: only the second opening time can run past midnight.',
        'no_date' => '%s: choose a date.',
        'bad_date' => '%1$s: %2$s isn\'t a date.',
        'repeated' => '%1$s: %2$s is already listed.',
        'date_format' => 'j F Y',
        'long_label' => '%1$s: keep the label to %2$d characters.',
        'too_many' => 'Keep special days to %d.',
        'bad_type' => 'Choose a business type from the list.',
        'missing' => 'The settings didn\'t arrive. Try again.',
    ];

    /** Open 09:00–17:00 Monday to Friday, closed at the weekend, no special days, the site's title as the name. */
    public static function defaults(): array
    {
        $weekday = [['09:00', '17:00']];
        return [
            'week' => ['mon' => $weekday, 'tue' => $weekday, 'wed' => $weekday, 'thu' => $weekday, 'fri' => $weekday, 'sat' => [], 'sun' => []],
            'special' => [],
            'business_name' => '',
            'business_type' => 'LocalBusiness',
            'address' => array_fill_keys(self::ADDRESS, ''),
            'structured_data' => true,
        ];
    }

    /**
     * What the settings page posted, as the settings to store; or, with any mistake, $current and the mistakes.
     *
     * Special days before $today's date are dropped and the rest sorted by date. $format(pattern, at) formats the
     * date in "already listed" (WordPress passes wp_date, for translated month names).
     *
     * @param mixed $input
     * @return array{value: array, errors: string[]}
     */
    public static function sanitize($input, array $current, \DateTimeImmutable $today, ?callable $format = null, array $strings = self::ENGLISH): array
    {
        if (!is_array($input)) {
            return ['value' => $current, 'errors' => [$strings['missing']]];
        }
        $format = $format ?? function (string $pattern, \DateTimeImmutable $at): string {
            return $at->format($pattern);
        };
        $errors = [];

        $week = [];
        $days = self::arrayAt($input, 'week');
        foreach (array_keys(self::DAYS) as $key) {
            $day = self::arrayAt($days, $key);
            $week[$key] = [];
            if (empty($day['open'])) {
                continue;
            }
            $pairs = [];
            foreach ([0, 1] as $i) {
                $pair = self::arrayAt(self::arrayAt($day, 'ranges'), $i);
                $pairs[] = [self::textAt($pair, 'from'), self::textAt($pair, 'to')];
            }
            $week[$key] = self::ranges($pairs, $strings['days'][$key], $strings, $errors);
        }

        $special = [];
        $listed = [];
        $todayDate = $today->format('Y-m-d');
        $position = 0;
        foreach (self::arrayAt($input, 'special') as $row) {
            $position++;
            $row = is_array($row) ? $row : [];
            $date = trim(self::textAt($row, 'date'));
            $label = self::plainText($row['label'] ?? '');
            $from = self::textAt($row, 'from');
            $to = self::textAt($row, 'to');
            $open = !empty($row['open']);
            if ($date === '' && $label === '' && trim($from) === '' && trim($to) === '' && !$open) {
                continue; // a blank row, as the page adds for new special days
            }
            $subject = sprintf($strings['special_day'], $position);
            if ($date === '') {
                $errors[] = sprintf($strings['no_date'], $subject);
                continue;
            }
            if (!self::isDate($date)) {
                $errors[] = sprintf($strings['bad_date'], $subject, $date);
                continue;
            }
            if (strcmp($date, $todayDate) < 0) {
                continue; // past
            }
            if (isset($listed[$date])) {
                $at = new \DateTimeImmutable($date, $today->getTimezone());
                $errors[] = sprintf($strings['repeated'], $subject, $format($strings['date_format'], $at));
                continue;
            }
            $listed[$date] = true;
            if (preg_match_all('/./su', $label) > self::MAX_LABEL) {
                $errors[] = sprintf($strings['long_label'], $subject, self::MAX_LABEL);
            }
            $ranges = $open ? self::ranges([[$from, $to]], $subject, $strings, $errors) : [];
            $special[] = ['date' => $date, 'label' => $label, 'ranges' => $ranges];
        }
        if (count($special) > self::MAX_SPECIAL) {
            $errors[] = sprintf($strings['too_many'], self::MAX_SPECIAL);
        }
        usort($special, function (array $a, array $b): int {
            return strcmp($a['date'], $b['date']);
        });

        $type = $input['business_type'] ?? null;
        if (!is_string($type) || !in_array($type, self::TYPES, true)) {
            $errors[] = $strings['bad_type'];
        }

        if ($errors !== []) {
            return ['value' => $current, 'errors' => $errors];
        }
        return [
            'value' => [
                'week' => $week,
                'special' => $special,
                'business_name' => self::plainText($input['business_name'] ?? ''),
                'business_type' => $type,
                'address' => self::address($input['address'] ?? null),
                'structured_data' => !empty($input['structured_data']),
            ],
            'errors' => [],
        ];
    }

    /**
     * One day's typed [from, to] pairs as stored ranges, adding any mistakes to $errors under $subject ("Monday",
     * "Special day 2"). A pair after the first with both times blank is left out. Only the last range may run
     * past midnight, and a second range starts after the first ends.
     */
    private static function ranges(array $pairs, string $subject, array $strings, array &$errors): array
    {
        $ranges = [];
        $complete = true;
        foreach ($pairs as $i => [$from, $to]) {
            if ($i > 0 && trim($from) === '' && trim($to) === '') {
                continue;
            }
            $start = self::time($from);
            $end = self::time($to);
            if ($start === null) {
                $errors[] = sprintf($strings['bad_from'], $subject);
            }
            if ($end === null) {
                $errors[] = sprintf($strings['bad_to'], $subject);
            }
            if ($start === null || $end === null) {
                $complete = false;
                continue;
            }
            if ($start === $end) {
                $errors[] = sprintf($strings['same'], $subject);
                $complete = false;
                continue;
            }
            $ranges[] = [$start, $end];
        }
        if ($complete && count($ranges) === 2) {
            [$first, $second] = $ranges;
            if (strcmp($first[1], $first[0]) < 0) {
                $errors[] = sprintf($strings['overnight'], $subject);
            } elseif (strcmp($second[0], $first[1]) <= 0) {
                $errors[] = sprintf($strings['order'], $subject);
            }
        }
        return $ranges;
    }

    /** "9:00" or "09:00" as "09:00"; null when it isn't a time of day. */
    private static function time(string $value): ?string
    {
        if (!preg_match('/^\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/', $value, $match)) {
            return null;
        }
        return sprintf('%02d:%s', (int) $match[1], $match[2]);
    }

    /** Whether $value is a date that exists, written YYYY-MM-DD. */
    private static function isDate(string $value): bool
    {
        return (bool) preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $match)
            && checkdate((int) $match[2], (int) $match[3], (int) $match[1]);
    }

    /** Typed text as one plain line: no tags, no line breaks, control characters or runs of spaces. */
    private static function plainText($value): string
    {
        if (!is_string($value)) {
            return '';
        }
        if (!preg_match('//u', $value)) {
            $value = preg_replace('/[\x80-\xFF]/', '', $value); // not UTF-8: keep the plain ASCII
        }
        $value = preg_replace('/\s+/u', ' ', strip_tags($value));
        return trim(preg_replace('/[\x00-\x1F\x7F]/u', '', $value));
    }

    /** The posted address as plain text, each part; anything missing or of the wrong shape is blank. */
    private static function address($input): array
    {
        $address = [];
        foreach (self::ADDRESS as $part) {
            $address[$part] = is_array($input) ? self::plainText($input[$part] ?? '') : '';
        }
        return $address;
    }

    private static function arrayAt(array $array, $key): array
    {
        return isset($array[$key]) && is_array($array[$key]) ? $array[$key] : [];
    }

    private static function textAt(array $array, string $key): string
    {
        return isset($array[$key]) && is_string($array[$key]) ? $array[$key] : '';
    }
}

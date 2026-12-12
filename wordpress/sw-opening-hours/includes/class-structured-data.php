<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * The business's hours for search engines, as schema.org JSON-LD: the week as openingHoursSpecification and the
 * special days in the next 60 days as specialOpeningHoursSpecification (a closed day opens and closes at 00:00).
 * No WordPress calls; the plugin encodes the array into the page.
 */
final class StructuredData
{
    /** How far ahead special days are given. */
    const SPECIAL_DAYS_AHEAD = 60;

    public static function build(array $settings, \DateTimeImmutable $now, string $name, string $url): array
    {
        $data = [
            '@context' => 'https://schema.org',
            '@type' => $settings['business_type'],
            'name' => $name,
            'url' => $url,
        ];

        $week = [];
        foreach (Settings::DAYS as $key => $day) {
            foreach ($settings['week'][$key] ?? [] as [$opens, $closes]) {
                $week[] = [
                    '@type' => 'OpeningHoursSpecification',
                    'dayOfWeek' => 'https://schema.org/' . $day,
                    'opens' => $opens,
                    'closes' => $closes,
                ];
            }
        }
        if ($week !== []) {
            $data['openingHoursSpecification'] = $week;
        }

        $special = [];
        $schedule = new Schedule($settings, $now->getTimezone());
        foreach ($schedule->upcoming($now, self::SPECIAL_DAYS_AHEAD) as $day) {
            foreach ($day['ranges'] === [] ? [['00:00', '00:00']] : $day['ranges'] as [$opens, $closes]) {
                $special[] = [
                    '@type' => 'OpeningHoursSpecification',
                    'validFrom' => $day['date'],
                    'validThrough' => $day['date'],
                    'opens' => $opens,
                    'closes' => $closes,
                ];
            }
        }
        if ($special !== []) {
            $data['specialOpeningHoursSpecification'] = $special;
        }
        return $data;
    }
}

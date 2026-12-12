<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * The business's hours for search engines, as schema.org JSON-LD: its address, the week as
 * openingHoursSpecification and the special days in the next 60 days as specialOpeningHoursSpecification (a closed
 * day opens and closes at 00:00). Google uses a LocalBusiness's hours only with its address, so without a street
 * address and town there is nothing to give. No WordPress calls; the plugin encodes the array into the page.
 */
final class StructuredData
{
    /** How far ahead special days are given. */
    const SPECIAL_DAYS_AHEAD = 60;

    /** The address's parts as schema.org names them, in the order they are given. */
    const ADDRESS = [
        'street' => 'streetAddress',
        'locality' => 'addressLocality',
        'region' => 'addressRegion',
        'postcode' => 'postalCode',
        'country' => 'addressCountry',
    ];

    /** The JSON-LD as an array, or null when the address has no street address or town. */
    public static function build(array $settings, \DateTimeImmutable $now, string $name, string $url): ?array
    {
        $address = isset($settings['address']) && is_array($settings['address']) ? $settings['address'] : [];
        if (($address['street'] ?? '') === '' || ($address['locality'] ?? '') === '') {
            return null;
        }
        $postal = ['@type' => 'PostalAddress'];
        foreach (self::ADDRESS as $part => $property) {
            if (($address[$part] ?? '') !== '') {
                $postal[$property] = $address[$part];
            }
        }
        $data = [
            '@context' => 'https://schema.org',
            '@type' => $settings['business_type'],
            'name' => $name,
            'url' => $url,
            'address' => $postal,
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

<?php
/**
 * Small helpers the plugin's tests share.
 */

/** A moment in Europe/London, from "Y-m-d H:i". */
function london(string $at): \DateTimeImmutable
{
    return new \DateTimeImmutable($at, new \DateTimeZone('Europe/London'));
}

/**
 * Settings in their stored shape: open 09:00–17:00 Monday to Friday and closed at the weekend, except for the days
 * $week names, with the given special days.
 */
function hours(array $week = [], array $special = []): array
{
    $weekday = [['09:00', '17:00']];
    return [
        'week' => array_merge(
            ['mon' => $weekday, 'tue' => $weekday, 'wed' => $weekday, 'thu' => $weekday, 'fri' => $weekday, 'sat' => [], 'sun' => []],
            $week
        ),
        'special' => $special,
        'business_name' => '',
        'business_type' => 'LocalBusiness',
        'address' => blank_address(),
        'structured_data' => true,
    ];
}

/** The address as the settings store it before the owner fills it in. */
function blank_address(): array
{
    return ['street' => '', 'locality' => '', 'region' => '', 'postcode' => '', 'country' => ''];
}

/** A week with every day closed. */
function closed_week(): array
{
    return ['mon' => [], 'tue' => [], 'wed' => [], 'thu' => [], 'fri' => [], 'sat' => [], 'sun' => []];
}

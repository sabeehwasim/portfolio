<?php
// "Today" below is Saturday 12 December 2026, unless a test says otherwise.

use SW\OpeningHours\StructuredData;

function weekly(string $day, string $opens, string $closes): array
{
    return ['@type' => 'OpeningHoursSpecification', 'dayOfWeek' => 'https://schema.org/' . $day, 'opens' => $opens, 'closes' => $closes];
}

function special_hours(string $date, string $opens, string $closes): array
{
    return ['@type' => 'OpeningHoursSpecification', 'validFrom' => $date, 'validThrough' => $date, 'opens' => $opens, 'closes' => $closes];
}

function closed_on(string $date): array
{
    return ['date' => $date, 'label' => 'Closed', 'ranges' => []];
}

function json_ld(array $settings, string $now = '2026-12-12 10:00'): array
{
    return StructuredData::build($settings, london($now), 'Larder Lane Bakery', 'https://example.com/');
}

function test_week_ranges_become_opening_hours_specifications()
{
    $settings = hours(['tue' => [['09:00', '12:30'], ['13:30', '17:00']], 'wed' => [], 'thu' => [], 'fri' => []]);
    $settings['business_type'] = 'Bakery';
    assert_same([
        '@context' => 'https://schema.org',
        '@type' => 'Bakery',
        'name' => 'Larder Lane Bakery',
        'url' => 'https://example.com/',
        'openingHoursSpecification' => [
            weekly('Monday', '09:00', '17:00'),
            weekly('Tuesday', '09:00', '12:30'),
            weekly('Tuesday', '13:30', '17:00'),
        ],
    ], json_ld($settings));
    // Closed every day: no hours to give, rather than an empty list.
    assert_same(false, array_key_exists('openingHoursSpecification', json_ld(hours(closed_week()))));
}

function test_an_overnight_range_closes_after_midnight()
{
    assert_same(
        [weekly('Friday', '18:00', '02:00')],
        json_ld(hours(array_merge(closed_week(), ['fri' => [['18:00', '02:00']]])))['openingHoursSpecification']
    );
}

function test_closed_special_days_in_the_next_60_days_open_and_close_at_midnight()
{
    $data = json_ld(hours([], [
        ['date' => '2027-01-02', 'label' => 'Stocktake', 'ranges' => [['10:00', '14:00']]],
        ['date' => '2026-12-25', 'label' => 'Christmas Day', 'ranges' => []],
    ]));
    assert_same([
        special_hours('2026-12-25', '00:00', '00:00'),
        special_hours('2027-01-02', '10:00', '14:00'),
    ], $data['specialOpeningHoursSpecification']);
}

function test_special_days_after_60_days_are_left_out()
{
    // 10 February 2027 is 60 days after 12 December 2026; yesterday has gone.
    $data = json_ld(hours([], [closed_on('2026-12-11'), closed_on('2027-02-09'), closed_on('2027-02-10')]));
    assert_same([special_hours('2027-02-09', '00:00', '00:00')], $data['specialOpeningHoursSpecification']);
    assert_same(false, array_key_exists('specialOpeningHoursSpecification', json_ld(hours([], [closed_on('2027-02-10')]))));
}

<?php
// The days below: Monday 11 to Saturday 16 January 2027, in London.

use SW\OpeningHours\Messages;

function message(array $status, string $now, string $timeFormat = 'H:i', array $strings = Messages::ENGLISH, ?callable $format = null): string
{
    $format = $format ?? function (string $pattern, \DateTimeImmutable $at): string {
        return $at->format($pattern);
    };
    return Messages::status($status, london($now), $format, $timeFormat, $strings);
}

function open_status(string $until): array
{
    return ['open' => true, 'until' => london($until), 'next' => null, 'special' => null];
}

function closed_status(?string $next, ?string $special = null): array
{
    return ['open' => false, 'until' => null, 'next' => $next === null ? null : london($next), 'special' => $special];
}

function test_open_closes_today()
{
    assert_same('Open now · closes at 17:30', message(open_status('2027-01-12 17:30'), '2027-01-12 10:00'));
}

function test_open_past_midnight_says_the_time_only()
{
    assert_same('Open now · closes at 02:00', message(open_status('2027-01-16 02:00'), '2027-01-15 23:00'));
}

function test_open_for_more_than_a_day_names_the_day()
{
    assert_same('Open now · closes at 17:30 on Tuesday', message(open_status('2027-01-12 17:30'), '2027-01-11 10:00'));
    // Tomorrow afternoon, seen this evening: "closes at 17:30" alone would read as today.
    assert_same('Open now · closes at 17:30 on Saturday', message(open_status('2027-01-16 17:30'), '2027-01-15 20:00'));
}

function test_closed_opens_later_today()
{
    assert_same('Closed · opens at 13:30', message(closed_status('2027-01-12 13:30'), '2027-01-12 12:45'));
}

function test_closed_opens_tomorrow()
{
    assert_same('Closed · opens at 08:00 tomorrow', message(closed_status('2027-01-13 08:00'), '2027-01-12 18:00'));
}

function test_closed_opens_on_a_named_day()
{
    assert_same('Closed · opens at 09:00 on Thursday', message(closed_status('2027-01-14 09:00'), '2027-01-12 18:00'));
}

function test_closed_today_for_a_special_day()
{
    assert_same(
        'Closed today: Stocktake · opens at 09:00 on Thursday',
        message(closed_status('2027-01-14 09:00', 'Stocktake'), '2027-01-12 10:00')
    );
    assert_same(
        'Closed today: Stocktake · opens at 09:00 tomorrow',
        message(closed_status('2027-01-13 09:00', 'Stocktake'), '2027-01-12 10:00')
    );
    // A special day without a label says what a closed day says.
    assert_same('Closed · opens at 09:00 tomorrow', message(closed_status('2027-01-13 09:00', ''), '2027-01-12 10:00'));
}

function test_closed_with_nothing_ahead()
{
    assert_same('Closed', message(closed_status(null), '2027-01-12 10:00'));
    assert_same('Closed today: Christmas Day', message(closed_status(null, 'Christmas Day'), '2027-01-12 10:00'));
}

function test_the_time_format_and_strings_are_used()
{
    assert_same('Open now · closes at 5:30 pm', message(open_status('2027-01-12 17:30'), '2027-01-12 10:00', 'g:i a'));
    $french = array_merge(Messages::ENGLISH, ['opens_day' => 'Fermé · ouvre à %1$s le %2$s']);
    $format = function (string $pattern, \DateTimeImmutable $at): string {
        return $pattern === 'l' ? strtolower(strtr($at->format('l'), ['Thursday' => 'Jeudi'])) : $at->format($pattern);
    };
    assert_same('Fermé · ouvre à 09:00 le jeudi', message(closed_status('2027-01-14 09:00'), '2027-01-12 18:00', 'H:i', $french, $format));
}

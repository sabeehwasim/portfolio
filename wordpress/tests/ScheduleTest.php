<?php
// The week used below: Monday 11 to Sunday 17 January 2027, when London is on GMT.

use SW\OpeningHours\Schedule;

function schedule_for(array $hours, string $timezone = 'Europe/London'): Schedule
{
    return new Schedule($hours, new \DateTimeZone($timezone));
}

/** The status at $now with its times written out ("Tue 2027-01-12 17:00 +00:00"), so a failure shows them. */
function status_at(Schedule $schedule, \DateTimeImmutable $now): array
{
    $status = $schedule->status($now);
    $time = function (?\DateTimeImmutable $at): ?string {
        return $at === null ? null : $at->format('D Y-m-d H:i P');
    };
    return ['open' => $status['open'], 'until' => $time($status['until']), 'next' => $time($status['next']), 'special' => $status['special']];
}

function open_until(string $until): array
{
    return ['open' => true, 'until' => $until, 'next' => null, 'special' => null];
}

function closed_until(?string $next, ?string $special = null): array
{
    return ['open' => false, 'until' => null, 'next' => $next, 'special' => $special];
}

function test_open_inside_a_range_and_closed_outside()
{
    $schedule = schedule_for(hours());
    assert_same(false, $schedule->status(london('2027-01-12 08:59'))['open'], '08:59');
    assert_same(true, $schedule->status(london('2027-01-12 09:00'))['open'], '09:00');
    assert_same(true, $schedule->status(london('2027-01-12 16:59'))['open'], '16:59');
    assert_same(false, $schedule->status(london('2027-01-12 17:00'))['open'], '17:00');
}

function test_closes_at_the_end_of_the_current_range()
{
    assert_same(open_until('Tue 2027-01-12 17:00 +00:00'), status_at(schedule_for(hours()), london('2027-01-12 10:00')));
}

function test_a_lunch_break_reopens_the_same_day()
{
    $schedule = schedule_for(hours(['tue' => [['09:00', '12:30'], ['13:30', '17:00']]]));
    assert_same(open_until('Tue 2027-01-12 12:30 +00:00'), status_at($schedule, london('2027-01-12 12:00')));
    assert_same(closed_until('Tue 2027-01-12 13:30 +00:00'), status_at($schedule, london('2027-01-12 12:45')));
    assert_same(open_until('Tue 2027-01-12 17:00 +00:00'), status_at($schedule, london('2027-01-12 13:30')));
}

function test_a_range_past_midnight_is_open_in_the_early_hours_of_the_next_day()
{
    $schedule = schedule_for(hours(['fri' => [['18:00', '02:00']]]));
    assert_same(open_until('Sat 2027-01-16 02:00 +00:00'), status_at($schedule, london('2027-01-15 20:00')));
    assert_same(open_until('Sat 2027-01-16 02:00 +00:00'), status_at($schedule, london('2027-01-16 01:30')));
    assert_same(closed_until('Mon 2027-01-18 09:00 +00:00'), status_at($schedule, london('2027-01-16 02:00')));
}

function test_back_to_back_ranges_across_midnight_close_at_the_later_end()
{
    $schedule = schedule_for(hours(['fri' => [['18:00', '00:00']], 'sat' => [['00:00', '02:00']]]));
    assert_same(open_until('Sat 2027-01-16 02:00 +00:00'), status_at($schedule, london('2027-01-15 23:00')));
}

function test_a_closed_special_day_overrides_the_week()
{
    $schedule = schedule_for(hours([], [['date' => '2027-01-12', 'label' => 'Stocktake', 'ranges' => []]]));
    assert_same(closed_until('Wed 2027-01-13 09:00 +00:00', 'Stocktake'), status_at($schedule, london('2027-01-12 10:00')));
    // The evening before, the next opening skips the special day, which isn't today yet.
    assert_same(closed_until('Wed 2027-01-13 09:00 +00:00'), status_at($schedule, london('2027-01-11 18:00')));
}

function test_a_special_day_with_its_own_hours()
{
    $schedule = schedule_for(hours([], [['date' => '2027-01-12', 'label' => 'Short day', 'ranges' => [['10:00', '14:00']]]]));
    assert_same(closed_until('Tue 2027-01-12 10:00 +00:00'), status_at($schedule, london('2027-01-12 09:30')));
    assert_same(open_until('Tue 2027-01-12 14:00 +00:00'), status_at($schedule, london('2027-01-12 13:00')));
    // Closed after its own hours: the special day isn't why it's closed, so it isn't named.
    assert_same(closed_until('Wed 2027-01-13 09:00 +00:00'), status_at($schedule, london('2027-01-12 15:00')));
}

function test_the_night_before_a_closed_special_day_still_runs_past_midnight()
{
    $schedule = schedule_for(hours(
        ['fri' => [['18:00', '02:00']], 'sat' => [['10:00', '16:00']]],
        [['date' => '2027-01-16', 'label' => 'Stocktake', 'ranges' => []]]
    ));
    assert_same(open_until('Sat 2027-01-16 02:00 +00:00'), status_at($schedule, london('2027-01-16 01:00')));
    assert_same(closed_until('Mon 2027-01-18 09:00 +00:00', 'Stocktake'), status_at($schedule, london('2027-01-16 11:00')));
}

function test_next_opening_skips_closed_days()
{
    assert_same(closed_until('Mon 2027-01-18 09:00 +00:00'), status_at(schedule_for(hours()), london('2027-01-16 12:00')));
}

function test_nothing_open_in_the_next_week_has_no_next_opening()
{
    assert_same(closed_until(null), status_at(schedule_for(hours(closed_week())), london('2027-01-12 10:00')));
}

function test_todays_row_in_the_week_is_todays_special_day()
{
    $special = [
        ['date' => '2027-01-14', 'label' => 'Stocktake', 'ranges' => []],
        ['date' => '2027-01-15', 'label' => 'Short day', 'ranges' => [['10:00', '14:00']]],
    ];
    $schedule = schedule_for(hours([], $special));
    // Thursday 14 January is closed for the stocktake: today's row says so, with the label.
    $week = $schedule->week(london('2027-01-14 10:00'));
    assert_same([], $week[3]['ranges']);
    assert_same('Stocktake', $week[3]['label']);
    // Friday keeps its usual hours that day: only today's row follows a special day.
    assert_same([['09:00', '17:00']], $week[4]['ranges']);
    assert_same('', $week[4]['label']);
    // On Friday, today's row has the short day's own hours.
    $friday = $schedule->week(london('2027-01-15 10:00'));
    assert_same([['10:00', '14:00']], $friday[4]['ranges']);
    assert_same('Short day', $friday[4]['label']);
    assert_same([['09:00', '17:00']], $friday[3]['ranges']);
}

function test_spring_forward_keeps_wall_clock_times()
{
    // Sunday 28 March 2027: London's clocks go from 01:00 GMT to 02:00 BST.
    $schedule = schedule_for(hours(['sun' => [['09:00', '17:00']]]));
    assert_same(closed_until('Sun 2027-03-28 09:00 +01:00'), status_at($schedule, london('2027-03-28 08:30')));
    assert_same(open_until('Sun 2027-03-28 17:00 +01:00'), status_at($schedule, london('2027-03-28 09:00')));
}

function test_fall_back_keeps_wall_clock_times()
{
    // Sunday 25 October 2026: London's clocks go from 02:00 BST back to 01:00 GMT.
    $schedule = schedule_for(hours(['sun' => [['09:00', '17:00']]]));
    assert_same(closed_until('Sun 2026-10-25 09:00 +00:00'), status_at($schedule, london('2026-10-25 08:30')));
    assert_same(open_until('Sun 2026-10-25 17:00 +00:00'), status_at($schedule, london('2026-10-25 09:00')));
}

function test_a_utc_offset_timezone_works()
{
    // A site set to "UTC+5:30" in Settings → General has a timezone that is only an offset.
    $schedule = schedule_for(hours(), '+05:30');
    $at = function (string $time, string $timezone = '+05:30'): \DateTimeImmutable {
        return new \DateTimeImmutable($time, new \DateTimeZone($timezone));
    };
    assert_same(closed_until('Tue 2027-01-12 09:00 +05:30'), status_at($schedule, $at('2027-01-12 08:59')));
    assert_same(open_until('Tue 2027-01-12 17:00 +05:30'), status_at($schedule, $at('2027-01-12 09:00')));
    // A moment given in another timezone is read in the site's.
    assert_same(open_until('Tue 2027-01-12 17:00 +05:30'), status_at($schedule, $at('2027-01-12 03:30', 'UTC')));
}

function test_week_starts_on_monday_and_marks_today()
{
    $schedule = schedule_for(hours(['tue' => [['09:00', '12:30'], ['13:30', '17:00']]]));
    $week = $schedule->week(london('2027-01-14 10:00'));
    assert_same(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], array_column($week, 'key'));
    assert_same([false, false, false, true, false, false, false], array_column($week, 'today'));
    assert_same([['09:00', '12:30'], ['13:30', '17:00']], $week[1]['ranges']);
    assert_same([], $week[5]['ranges']);
    // An ordinary day has no label.
    assert_same('', $week[3]['label']);
    // 23:30 on Thursday in New York is already Friday in London.
    $late = $schedule->week(new \DateTimeImmutable('2027-01-14 23:30', new \DateTimeZone('America/New_York')));
    assert_same('fri', array_column(array_filter($late, function (array $day): bool {
        return $day['today'];
    }), 'key')[0]);
}

function test_upcoming_lists_special_days_in_the_next_30_days_in_date_order()
{
    $day = function (string $date, string $label): array {
        return ['date' => $date, 'label' => $label, 'ranges' => []];
    };
    $schedule = schedule_for(hours([], [
        $day('2027-02-10', 'Day 29'),
        $day('2027-01-20', 'Day 8'),
        $day('2027-01-11', 'Yesterday'),
        $day('2027-02-11', 'Day 30'),
        $day('2027-01-12', 'Today'),
    ]));
    $upcoming = $schedule->upcoming(london('2027-01-12 18:00'));
    assert_same(['Today', 'Day 8', 'Day 29'], array_column($upcoming, 'label'));
    assert_same(['date' => '2027-01-12', 'label' => 'Today', 'ranges' => []], $upcoming[0]);
    assert_same(['Today', 'Day 8'], array_column($schedule->upcoming(london('2027-01-12 18:00'), 10), 'label'));
}

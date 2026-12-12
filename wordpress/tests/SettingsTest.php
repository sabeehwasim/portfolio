<?php
// "Today" below is Saturday 12 December 2026.

use SW\OpeningHours\Settings;

/** A day as the settings page posts it when "Open" is ticked: two from/to pairs, the second often blank. */
function open_day(string $from, string $to, string $from2 = '', string $to2 = ''): array
{
    return ['open' => '1', 'ranges' => [['from' => $from, 'to' => $to], ['from' => $from2, 'to' => $to2]]];
}

function closed_day(): array
{
    return ['ranges' => [['from' => '', 'to' => ''], ['from' => '', 'to' => '']]];
}

/** What the settings page posts for the default week, with the given days and fields changed. */
function posted(array $days = [], array $fields = []): array
{
    $week = array_merge([
        'mon' => open_day('09:00', '17:00'),
        'tue' => open_day('09:00', '17:00'),
        'wed' => open_day('09:00', '17:00'),
        'thu' => open_day('09:00', '17:00'),
        'fri' => open_day('09:00', '17:00'),
        'sat' => closed_day(),
        'sun' => closed_day(),
    ], $days);
    return array_merge(
        ['week' => $week, 'special' => [], 'business_name' => '', 'business_type' => 'LocalBusiness', 'structured_data' => '1'],
        $fields
    );
}

/** A special day's row on the settings page; a blank row is what the page adds for new ones. */
function special_row(string $date = '', string $label = '', string $from = '', string $to = '', bool $open = false): array
{
    $row = ['date' => $date, 'label' => $label, 'from' => $from, 'to' => $to];
    if ($open) {
        $row['open'] = '1';
    }
    return $row;
}

function sanitized($input, ?array $current = null): array
{
    return Settings::sanitize($input, $current ?? Settings::defaults(), london('2026-12-12 10:00'));
}

function test_defaults()
{
    $weekday = [['09:00', '17:00']];
    assert_same([
        'week' => ['mon' => $weekday, 'tue' => $weekday, 'wed' => $weekday, 'thu' => $weekday, 'fri' => $weekday, 'sat' => [], 'sun' => []],
        'special' => [],
        'business_name' => '',
        'business_type' => 'LocalBusiness',
        'address' => ['street' => '', 'locality' => '', 'region' => '', 'postcode' => '', 'country' => ''],
        'structured_data' => true,
    ], Settings::defaults());
    assert_same(hours(), Settings::defaults(), 'the tests\' hours() helper');
    assert_same('sw_opening_hours', Settings::OPTION);
    assert_same(
        ['mon' => 'Monday', 'tue' => 'Tuesday', 'wed' => 'Wednesday', 'thu' => 'Thursday', 'fri' => 'Friday', 'sat' => 'Saturday', 'sun' => 'Sunday'],
        Settings::DAYS
    );
    assert_same(40, Settings::MAX_SPECIAL);
    assert_same(60, Settings::MAX_LABEL);
}

function test_valid_input_is_kept_and_normalised()
{
    $result = sanitized(posted(
        [
            'mon' => open_day('9:00', '12:30', '13:30', '17:00'),
            'tue' => ['ranges' => [['from' => '09:00', 'to' => '17:00']]],
            'sat' => open_day('18:00', '02:00'),
        ],
        [
            'business_name' => "  Larder \t Lane  ",
            'business_type' => 'Bakery',
            'address' => [
                'street' => " 1 Larder\nLane <b>",
                'locality' => 'Exampleton',
                'region' => '',
                'postcode' => '  EX1   1AA ',
                'country' => 'GB',
            ],
            'structured_data' => '',
        ]
    ));
    assert_same([], $result['errors']);
    assert_same([
        'week' => [
            'mon' => [['09:00', '12:30'], ['13:30', '17:00']],
            'tue' => [],
            'wed' => [['09:00', '17:00']],
            'thu' => [['09:00', '17:00']],
            'fri' => [['09:00', '17:00']],
            'sat' => [['18:00', '02:00']],
            'sun' => [],
        ],
        'special' => [],
        'business_name' => 'Larder Lane',
        'business_type' => 'Bakery',
        'address' => ['street' => '1 Larder Lane', 'locality' => 'Exampleton', 'region' => '', 'postcode' => 'EX1 1AA', 'country' => 'GB'],
        'structured_data' => false,
    ], $result['value']);
}

function test_a_bad_time_is_named_and_nothing_is_saved()
{
    $current = hours(['sat' => [['10:00', '16:00']]]);
    $result = Settings::sanitize(
        posted(
            ['mon' => open_day('24:00', '17:00'), 'thu' => open_day('09:00', '9:60'), 'sun' => open_day('noon', '')],
            ['special' => [special_row('2026-12-24', 'Christmas Eve', 'x', '13:00', true)]]
        ),
        $current,
        london('2026-12-12 10:00')
    );
    assert_same([
        "Monday: the opening time isn't a time.",
        "Thursday: the closing time isn't a time.",
        "Sunday: the opening time isn't a time.",
        "Sunday: the closing time isn't a time.",
        "Special day 1: the opening time isn't a time.",
    ], $result['errors']);
    assert_same($current, $result['value']);
}

function test_the_same_opening_and_closing_time_is_refused()
{
    $result = sanitized(posted(['tue' => open_day('09:00', '9:00')], ['special' => [
        special_row('2026-12-24', 'Christmas Eve'),
        special_row(),
        special_row('2026-12-31', 'New Year\'s Eve'),
        special_row('2027-01-02', 'Stocktake', '10:00', '10:00', true),
    ]]));
    assert_same([
        'Tuesday: the closing time is the same as the opening time.',
        'Special day 4: the closing time is the same as the opening time.',
    ], $result['errors']);
}

function test_a_second_range_must_start_after_the_first_ends()
{
    $result = sanitized(posted([
        'wed' => open_day('09:00', '12:30', '12:00', '17:00'),
        'thu' => open_day('09:00', '12:30', '12:30', '17:00'),
        'fri' => open_day('13:30', '17:00', '09:00', '12:30'),
    ]));
    assert_same([
        'Wednesday: the second opening time must come after the first closing time.',
        'Thursday: the second opening time must come after the first closing time.',
        'Friday: the second opening time must come after the first closing time.',
    ], $result['errors']);
}

function test_only_the_last_range_may_run_past_midnight()
{
    $result = sanitized(posted([
        'thu' => open_day('18:00', '00:00', '01:00', '03:00'),
        'fri' => open_day('18:00', '02:00', '03:00', '05:00'),
    ]));
    assert_same([
        'Thursday: only the second opening time can run past midnight.',
        'Friday: only the second opening time can run past midnight.',
    ], $result['errors']);
    $result = sanitized(posted(['fri' => open_day('12:00', '15:00', '18:00', '02:00')]));
    assert_same([], $result['errors']);
    assert_same([['12:00', '15:00'], ['18:00', '02:00']], $result['value']['week']['fri']);
}

function test_special_days_need_a_real_date()
{
    $result = sanitized(posted([], ['special' => [
        special_row('2026-12-25', 'Christmas Day'),
        special_row('', 'Stocktake'),
        special_row('2027-02-30', 'Not a day'),
        special_row('tomorrow'),
        special_row('', '', '10:00', '14:00', true),
    ]]));
    assert_same([
        'Special day 2: choose a date.',
        "Special day 3: 2027-02-30 isn't a date.",
        "Special day 4: tomorrow isn't a date.",
        'Special day 5: choose a date.',
    ], $result['errors']);
}

function test_a_special_day_listed_twice_is_refused()
{
    $result = sanitized(posted([], ['special' => [
        special_row('2026-12-25', 'Christmas Day'),
        special_row('2026-12-31', 'New Year\'s Eve'),
        special_row('2026-12-25', 'Closed'),
    ]]));
    assert_same(['Special day 3: 25 December 2026 is already listed.'], $result['errors']);
}

function test_labels_are_plain_text_up_to_60_characters()
{
    $sixty = str_repeat('é', 60);
    $result = sanitized(posted([], ['special' => [
        special_row('2026-12-25', "  <b>Christmas</b>\n\t Day "),
        special_row('2026-12-26', $sixty),
        special_row('2026-12-27'),
    ]]));
    assert_same([], $result['errors']);
    assert_same(['Christmas Day', $sixty, ''], array_column($result['value']['special'], 'label'));
    $result = sanitized(posted([], ['special' => [special_row('2026-12-25', $sixty . 'x')]]));
    assert_same(['Special day 1: keep the label to 60 characters.'], $result['errors']);
}

function test_past_special_days_are_dropped_and_the_rest_sorted()
{
    $result = sanitized(posted([], ['special' => [
        special_row('2027-01-01', 'New Year\'s Day'),
        special_row('2026-12-11', 'Yesterday'),
        special_row('2026-12-12', 'Today', '10:00', '14:00', true),
        special_row('2026-12-25', 'Christmas Day', '10:00', '14:00'),
        special_row(),
        special_row(),
    ]]));
    assert_same([], $result['errors']);
    assert_same([
        ['date' => '2026-12-12', 'label' => 'Today', 'ranges' => [['10:00', '14:00']]],
        ['date' => '2026-12-25', 'label' => 'Christmas Day', 'ranges' => []],
        ['date' => '2027-01-01', 'label' => 'New Year\'s Day', 'ranges' => []],
    ], $result['value']['special']);
}

function test_more_than_40_special_days_are_refused()
{
    $rows = [];
    for ($i = 0; $i < 41; $i++) {
        $rows[] = special_row(london('2027-01-01 12:00')->modify("+$i days")->format('Y-m-d'), "Day $i");
    }
    assert_same(['Keep special days to 40.'], sanitized(posted([], ['special' => $rows]))['errors']);
    // Past days don't count.
    $result = sanitized(posted([], ['special' => array_merge([special_row('2026-12-01', 'Past')], array_slice($rows, 0, 40))]));
    assert_same([], $result['errors']);
    assert_same(40, count($result['value']['special']));
}

function test_business_type_must_be_one_of_the_list()
{
    assert_same(
        ['LocalBusiness', 'Bakery', 'CafeOrCoffeeShop', 'Restaurant', 'Store', 'BookStore', 'ClothingStore', 'HairSalon'],
        Settings::TYPES
    );
    foreach (Settings::TYPES as $type) {
        assert_same([], sanitized(posted([], ['business_type' => $type]))['errors'], $type);
    }
    assert_same(['Choose a business type from the list.'], sanitized(posted([], ['business_type' => 'Casino']))['errors']);
    assert_same(['Choose a business type from the list.'], sanitized(posted([], ['business_type' => ['Bakery']]))['errors']);
}

function test_input_that_isnt_an_array_keeps_the_current_settings()
{
    $current = hours(['sat' => [['10:00', '16:00']]]);
    foreach ([null, '', 'week', 42] as $input) {
        $result = sanitized($input, $current);
        assert_same(["The settings didn't arrive. Try again."], $result['errors'], var_export($input, true));
        assert_same($current, $result['value']);
    }
}

function test_fields_of_the_wrong_shape_count_as_blank()
{
    $result = sanitized([
        'week' => ['mon' => 'x', 'tue' => ['open' => '1', 'ranges' => 'x'], 'wed' => ['open' => '1', 'ranges' => [['from' => ['9'], 'to' => '17:00']]]],
        'special' => [['date' => ['2026-12-25'], 'label' => ['Christmas']], 'x'],
        'business_name' => ['Larder Lane'],
        'business_type' => 'Bakery',
        'address' => ['street' => ['1 Larder Lane'], 'locality' => 7],
    ]);
    assert_same([
        "Tuesday: the opening time isn't a time.",
        "Tuesday: the closing time isn't a time.",
        "Wednesday: the opening time isn't a time.",
    ], $result['errors']);
    assert_same(blank_address(), $result['value']['address'], 'an address with fields of the wrong shape');
    $result = sanitized(['week' => 'x', 'special' => 'x', 'business_type' => 'Bakery', 'address' => 'x']);
    assert_same([], $result['errors']);
    assert_same(
        ['week' => closed_week(), 'special' => [], 'business_name' => '', 'business_type' => 'Bakery', 'address' => blank_address(), 'structured_data' => false],
        $result['value']
    );
}

function test_the_messages_can_be_translated()
{
    $strings = array_merge(Settings::ENGLISH, [
        'days' => array_merge(Settings::DAYS, ['tue' => 'Dienstag']),
        'same' => '%s: Öffnungs- und Schließzeit sind gleich.',
        'special_day' => 'Sondertag %d',
        'repeated' => '%1$s: %2$s ist schon eingetragen.',
        'date_format' => 'd.m.Y',
    ]);
    $format = function (string $pattern, \DateTimeImmutable $at): string {
        return '[' . $at->format($pattern) . ']';
    };
    $result = Settings::sanitize(
        posted(['tue' => open_day('09:00', '09:00')], ['special' => [special_row('2026-12-25'), special_row('2026-12-25')]]),
        Settings::defaults(),
        london('2026-12-12 10:00'),
        $format,
        $strings
    );
    assert_same(['Dienstag: Öffnungs- und Schließzeit sind gleich.', 'Sondertag 2: [25.12.2026] ist schon eingetragen.'], $result['errors']);
}

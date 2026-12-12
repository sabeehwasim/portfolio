<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * Settings → Opening hours: the week, the special days and the business, saved through the Settings API.
 *
 * A save with a mistake names it, saves nothing, and shows the form again with what was typed (kept for a minute),
 * so the owner fixes one field instead of typing everything again.
 */
final class Admin
{
    const PAGE = 'sw-opening-hours';
    const BLANK_SPECIAL_DAYS = 3;

    /** @var string the plugin's main file */
    private static $file = '';

    /** @var array|null what this request saved, so add_option's second pass over it is let through unchanged */
    private static $saved = null;

    public static function boot(string $file): void
    {
        self::$file = $file;
        add_action('admin_menu', [self::class, 'menu']);
        add_action('admin_init', [self::class, 'register']);
        add_action('admin_enqueue_scripts', [self::class, 'assets']);
        add_filter('plugin_action_links_' . plugin_basename($file), [self::class, 'actionLinks']);
    }

    public static function menu(): void
    {
        add_options_page(
            __('Opening hours', 'sw-opening-hours'),
            __('Opening hours', 'sw-opening-hours'),
            'manage_options',
            self::PAGE,
            [self::class, 'page']
        );
    }

    public static function register(): void
    {
        register_setting(Settings::OPTION, Settings::OPTION, [
            'type' => 'array',
            'sanitize_callback' => [self::class, 'sanitize'],
            'default' => Settings::defaults(),
        ]);
    }

    public static function assets(string $hook): void
    {
        if ($hook !== 'settings_page_' . self::PAGE) {
            return;
        }
        wp_enqueue_style('sw-opening-hours-admin', plugins_url('assets/admin.css', self::$file), [], Plugin::VERSION);
        wp_enqueue_script(
            'sw-opening-hours-admin',
            plugins_url('assets/admin.js', self::$file),
            [],
            Plugin::VERSION,
            ['in_footer' => true, 'strategy' => 'defer']
        );
    }

    public static function actionLinks(array $links): array
    {
        $url = admin_url('options-general.php?page=' . self::PAGE);
        array_unshift($links, sprintf('<a href="%s">%s</a>', esc_url($url), esc_html__('Settings', 'sw-opening-hours')));
        return $links;
    }

    /**
     * The Settings API's sanitize callback: the stored settings, or with any mistake the current ones, each
     * mistake shown above the form and what was typed kept for the form to show again.
     *
     * @param mixed $input
     */
    public static function sanitize($input): array
    {
        // When the option didn't exist yet, update_option() hands the saved value to add_option(), which sanitizes again.
        if (self::$saved !== null && $input === self::$saved) {
            return self::$saved;
        }
        $result = Settings::sanitize($input, Plugin::settings(), Plugin::now(), [Render::class, 'format'], self::strings());
        if ($result['errors'] !== []) {
            foreach ($result['errors'] as $i => $message) {
                add_settings_error(Settings::OPTION, 'sw-opening-hours-' . $i, esc_html($message), 'error');
            }
            set_transient(self::rejectedKey(), $input, MINUTE_IN_SECONDS);
            return $result['value'];
        }
        self::$saved = $result['value'];
        return $result['value'];
    }

    public static function page(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }
        $key = self::rejectedKey();
        $rejected = get_transient($key);
        if ($rejected !== false) {
            delete_transient($key);
        }
        $form = is_array($rejected) ? self::formFromInput($rejected) : self::formFromSettings(Plugin::settings());
        $site = wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES);
        ?>
        <div class="wrap sw-opening-hours-admin">
            <h1><?php echo esc_html__('Opening hours', 'sw-opening-hours'); ?></h1>
            <form method="post" action="options.php" novalidate>
                <?php settings_fields(Settings::OPTION); ?>

                <h2><?php echo esc_html__('Your week', 'sw-opening-hours'); ?></h2>
                <p class="description"><?php echo esc_html__('Tick the days you open. Add a second time for a lunch break. A closing time earlier than the opening time runs past midnight.', 'sw-opening-hours'); ?></p>
                <table class="widefat striped sw-week">
                    <thead>
                        <tr>
                            <th scope="col"><?php echo esc_html__('Day', 'sw-opening-hours'); ?></th>
                            <td></td>
                            <?php foreach (self::hoursHeadings() as $heading) : ?>
                                <th scope="col"><?php echo esc_html($heading); ?></th>
                            <?php endforeach; ?>
                        </tr>
                    </thead>
                    <tbody>
                    <?php foreach (array_keys(Settings::DAYS) as $i => $key) : ?>
                        <?php self::dayRow($key, self::weekday($i), $form['week'][$key]); ?>
                    <?php endforeach; ?>
                    </tbody>
                </table>

                <h2><?php echo esc_html__('Special days', 'sw-opening-hours'); ?></h2>
                <p class="description"><?php echo esc_html__('Days that differ from your week, such as bank holidays: closed, or open with their own hours. Days that have passed are removed when you save.', 'sw-opening-hours'); ?></p>
                <div class="sw-special-days">
                    <?php foreach ($form['special'] as $index => $row) : ?>
                        <?php self::specialRow((string) $index, (string) ($index + 1), $row); ?>
                    <?php endforeach; ?>
                </div>
                <template id="sw-special-day-template">
                    <?php self::specialRow('__INDEX__', '__NUMBER__', self::blankSpecialDay()); ?>
                </template>
                <p><button type="button" class="button sw-add-special-day" hidden><?php echo esc_html__('Add another special day', 'sw-opening-hours'); ?></button></p>

                <h2><?php echo esc_html__('Your business', 'sw-opening-hours'); ?></h2>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="sw-business-name"><?php echo esc_html__('Business name', 'sw-opening-hours'); ?></label></th>
                        <td>
                            <input type="text" class="regular-text" id="sw-business-name" name="<?php echo esc_attr(self::name('business_name')); ?>" value="<?php echo esc_attr($form['business_name']); ?>" placeholder="<?php echo esc_attr($site); ?>" aria-describedby="sw-business-name-help">
                            <p class="description" id="sw-business-name-help"><?php echo esc_html(sprintf(
                                /* translators: %s: the site's title */
                                __('For search engines. Leave it empty to use the site title, %s.', 'sw-opening-hours'),
                                $site
                            )); ?></p>
                        </td>
                    </tr>
                    <tr>
                        <th scope="row"><label for="sw-business-type"><?php echo esc_html__('Type of business', 'sw-opening-hours'); ?></label></th>
                        <td>
                            <select id="sw-business-type" name="<?php echo esc_attr(self::name('business_type')); ?>">
                                <?php foreach (self::types() as $type => $label) : ?>
                                    <option value="<?php echo esc_attr($type); ?>" <?php selected($form['business_type'], $type); ?>><?php echo esc_html($label); ?></option>
                                <?php endforeach; ?>
                            </select>
                        </td>
                    </tr>
                    <?php foreach (self::addressFields() as $part => [$label, $help]) : ?>
                        <tr>
                            <th scope="row"><label for="sw-address-<?php echo esc_attr($part); ?>"><?php echo esc_html($label); ?></label></th>
                            <td>
                                <input type="text" class="regular-text" id="sw-address-<?php echo esc_attr($part); ?>" name="<?php echo esc_attr(self::name('address', $part)); ?>" value="<?php echo esc_attr($form['address'][$part]); ?>"<?php echo $help === '' ? '' : ' aria-describedby="sw-address-' . esc_attr($part) . '-help"'; ?>>
                                <?php if ($help !== '') : ?>
                                    <p class="description" id="sw-address-<?php echo esc_attr($part); ?>-help"><?php echo esc_html($help); ?></p>
                                <?php endif; ?>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                    <tr>
                        <th scope="row"><?php echo esc_html__('Search engines', 'sw-opening-hours'); ?></th>
                        <td>
                            <label>
                                <input type="checkbox" name="<?php echo esc_attr(self::name('structured_data')); ?>" value="1" <?php checked($form['structured_data']); ?> aria-describedby="sw-structured-data-help">
                                <?php echo esc_html__('Tell search engines your hours on the pages that show them (structured data)', 'sw-opening-hours'); ?>
                            </label>
                            <p class="description" id="sw-structured-data-help"><?php echo esc_html__('Search engines use the hours once the street address and the town or city are filled in.', 'sw-opening-hours'); ?></p>
                        </td>
                    </tr>
                </table>

                <?php submit_button(); ?>
            </form>
        </div>
        <?php
    }

    /** A day of the week: "Open", then two from–to pairs, the second for after a lunch break. */
    private static function dayRow(string $key, string $day, array $values): void
    {
        $id = 'sw-week-' . $key;
        $labels = [
            /* translators: %s: a day of the week */
            [__('%s: opens at', 'sw-opening-hours'), __('%s: closes at', 'sw-opening-hours')],
            /* translators: %s: a day of the week */
            [__('%s: opens again at', 'sw-opening-hours'), __('%s: closes again at', 'sw-opening-hours')],
        ];
        ?>
        <tr>
            <th scope="row"><?php echo esc_html($day); ?></th>
            <td class="sw-open">
                <label>
                    <input type="checkbox" id="<?php echo esc_attr($id . '-open'); ?>" name="<?php echo esc_attr(self::name('week', $key, 'open')); ?>" value="1" aria-controls="<?php echo esc_attr($id . '-times-0 ' . $id . '-times-1'); ?>" <?php checked($values['open']); ?>>
                    <?php echo esc_html__('Open', 'sw-opening-hours'); ?>
                </label>
            </td>
            <?php foreach (self::hoursHeadings() as $range => $heading) : ?>
                <td class="sw-hours">
                    <div class="sw-range" id="<?php echo esc_attr($id . '-times-' . $range); ?>" data-label="<?php echo esc_attr($heading); ?>">
                        <?php
                        foreach (['from', 'to'] as $j => $end) {
                            if ($j === 1) {
                                echo '<span aria-hidden="true">–</span>';
                            }
                            self::timeInput(
                                $id . '-' . $range . '-' . $end,
                                self::name('week', $key, 'ranges', (string) $range, $end),
                                $values['ranges'][$range][$j],
                                sprintf($labels[$range][$j], $day),
                                true
                            );
                        }
                        ?>
                    </div>
                </td>
            <?php endforeach; ?>
        </tr>
        <?php
    }

    /** A special day: its date, label, and closed or open with its own hours. */
    private static function specialRow(string $index, string $number, array $values): void
    {
        $id = 'sw-special-' . $index;
        ?>
        <fieldset class="sw-special-day">
            <legend><?php echo esc_html(str_replace(['%1$d', '%d'], $number, self::strings()['special_day'])); ?></legend>
            <span class="sw-field">
                <label for="<?php echo esc_attr($id . '-date'); ?>"><?php echo esc_html__('Date', 'sw-opening-hours'); ?></label>
                <input type="date" id="<?php echo esc_attr($id . '-date'); ?>" name="<?php echo esc_attr(self::name('special', $index, 'date')); ?>" value="<?php echo esc_attr($values['date']); ?>">
            </span>
            <span class="sw-field sw-field--label">
                <label for="<?php echo esc_attr($id . '-label'); ?>"><?php echo esc_html__('Label', 'sw-opening-hours'); ?></label>
                <input type="text" id="<?php echo esc_attr($id . '-label'); ?>" name="<?php echo esc_attr(self::name('special', $index, 'label')); ?>" value="<?php echo esc_attr($values['label']); ?>" maxlength="<?php echo esc_attr((string) Settings::MAX_LABEL); ?>" placeholder="<?php echo esc_attr__('Christmas Day', 'sw-opening-hours'); ?>">
            </span>
            <span class="sw-field sw-field--open">
                <label>
                    <input type="checkbox" name="<?php echo esc_attr(self::name('special', $index, 'open')); ?>" value="1" aria-controls="<?php echo esc_attr($id . '-times'); ?>" <?php checked($values['open']); ?>>
                    <?php echo esc_html__('Open with its own hours', 'sw-opening-hours'); ?>
                </label>
            </span>
            <span class="sw-range sw-times" id="<?php echo esc_attr($id . '-times'); ?>">
                <span class="sw-field">
                    <label for="<?php echo esc_attr($id . '-from'); ?>"><?php echo esc_html__('Opens at', 'sw-opening-hours'); ?></label>
                    <?php self::timeInput($id . '-from', self::name('special', $index, 'from'), $values['from'], '', false); ?>
                </span>
                <span class="sw-field">
                    <label for="<?php echo esc_attr($id . '-to'); ?>"><?php echo esc_html__('Closes at', 'sw-opening-hours'); ?></label>
                    <?php self::timeInput($id . '-to', self::name('special', $index, 'to'), $values['to'], '', false); ?>
                </span>
            </span>
        </fieldset>
        <?php
    }

    /** A 24-hour time field; $label is printed for screen readers only, when the field has no visible label. */
    private static function timeInput(string $id, string $name, string $value, string $label, bool $hiddenLabel): void
    {
        if ($hiddenLabel) {
            printf('<label class="screen-reader-text" for="%s">%s</label>', esc_attr($id), esc_html($label));
        }
        printf('<input type="time" id="%s" name="%s" value="%s">', esc_attr($id), esc_attr($name), esc_attr($value));
    }

    /** The option's field name for a path: name('week', 'mon', 'open') is sw_opening_hours[week][mon][open]. */
    private static function name(string ...$path): string
    {
        return Settings::OPTION . '[' . implode('][', $path) . ']';
    }

    /** The form's values from the stored settings, with blank special days to fill in. */
    private static function formFromSettings(array $settings): array
    {
        $week = [];
        foreach (array_keys(Settings::DAYS) as $key) {
            $ranges = $settings['week'][$key] ?? [];
            $week[$key] = [
                'open' => $ranges !== [],
                'ranges' => [$ranges[0] ?? ['', ''], $ranges[1] ?? ['', '']],
            ];
        }
        $special = [];
        foreach ($settings['special'] as $day) {
            $special[] = [
                'date' => $day['date'],
                'label' => $day['label'],
                'open' => $day['ranges'] !== [],
                'from' => $day['ranges'][0][0] ?? '',
                'to' => $day['ranges'][0][1] ?? '',
            ];
        }
        for ($i = 0; $i < self::BLANK_SPECIAL_DAYS; $i++) {
            $special[] = self::blankSpecialDay();
        }
        return [
            'week' => $week,
            'special' => $special,
            'business_name' => $settings['business_name'],
            'business_type' => $settings['business_type'],
            'address' => $settings['address'],
            'structured_data' => (bool) $settings['structured_data'],
        ];
    }

    /** The form's values from what was posted and refused, so the owner sees what they typed. */
    private static function formFromInput(array $input): array
    {
        $text = function ($array, string $key): string {
            return is_array($array) && isset($array[$key]) && is_string($array[$key]) ? $array[$key] : '';
        };
        $week = [];
        foreach (array_keys(Settings::DAYS) as $key) {
            $day = $input['week'][$key] ?? [];
            $ranges = is_array($day) && isset($day['ranges']) && is_array($day['ranges']) ? $day['ranges'] : [];
            $week[$key] = [
                'open' => is_array($day) && !empty($day['open']),
                'ranges' => [
                    [$text($ranges[0] ?? [], 'from'), $text($ranges[0] ?? [], 'to')],
                    [$text($ranges[1] ?? [], 'from'), $text($ranges[1] ?? [], 'to')],
                ],
            ];
        }
        $special = [];
        foreach (is_array($input['special'] ?? null) ? $input['special'] : [] as $row) {
            $special[] = [
                'date' => $text($row, 'date'),
                'label' => $text($row, 'label'),
                'open' => is_array($row) && !empty($row['open']),
                'from' => $text($row, 'from'),
                'to' => $text($row, 'to'),
            ];
        }
        return [
            'week' => $week,
            'special' => $special,
            'business_name' => $text($input, 'business_name'),
            'business_type' => $text($input, 'business_type'),
            'address' => array_combine(Settings::ADDRESS, array_map(function (string $part) use ($text, $input): string {
                return $text($input['address'] ?? null, $part);
            }, Settings::ADDRESS)),
            'structured_data' => !empty($input['structured_data']),
        ];
    }

    /** The week's two time columns: the day's hours, then the hours after a break. On a phone they stack. */
    private static function hoursHeadings(): array
    {
        return [__('Hours', 'sw-opening-hours'), __('After a break (optional)', 'sw-opening-hours')];
    }

    private static function blankSpecialDay(): array
    {
        return ['date' => '', 'label' => '', 'open' => false, 'from' => '', 'to' => ''];
    }

    private static function rejectedKey(): string
    {
        return 'sw_opening_hours_rejected_' . get_current_user_id();
    }

    /** The day's name in the site's language, for its place in Settings::DAYS (0 is Monday). */
    private static function weekday(int $index): string
    {
        global $wp_locale;
        return $wp_locale->get_weekday(($index + 1) % 7);
    }

    /** The business types, as schema.org names them, with the names shown in the list. */
    /** The address's parts in the order the form shows them: each one's label and help text. */
    private static function addressFields(): array
    {
        return [
            'street' => [__('Street address', 'sw-opening-hours'), ''],
            'locality' => [__('Town or city', 'sw-opening-hours'), ''],
            'region' => [__('County, state or region', 'sw-opening-hours'), __('If your country uses one in addresses.', 'sw-opening-hours')],
            'postcode' => [__('Postcode', 'sw-opening-hours'), ''],
            'country' => [__('Country', 'sw-opening-hours'), __('The two-letter code is best, such as GB or US.', 'sw-opening-hours')],
        ];
    }

    private static function types(): array
    {
        $labels = [
            'LocalBusiness' => __('Local business (any other kind)', 'sw-opening-hours'),
            'Bakery' => __('Bakery', 'sw-opening-hours'),
            'CafeOrCoffeeShop' => __('Café or coffee shop', 'sw-opening-hours'),
            'Restaurant' => __('Restaurant', 'sw-opening-hours'),
            'Store' => __('Shop', 'sw-opening-hours'),
            'BookStore' => __('Bookshop', 'sw-opening-hours'),
            'ClothingStore' => __('Clothes shop', 'sw-opening-hours'),
            'HairSalon' => __('Hair salon', 'sw-opening-hours'),
        ];
        $types = [];
        foreach (Settings::TYPES as $type) {
            $types[$type] = $labels[$type] ?? $type;
        }
        return $types;
    }

    /** Settings' messages in the site's language, with its date format. */
    private static function strings(): array
    {
        $days = [];
        foreach (array_keys(Settings::DAYS) as $i => $key) {
            $days[$key] = self::weekday($i);
        }
        $format = get_option('date_format');
        return [
            'days' => $days,
            /* translators: %d: the special day's place on the settings page */
            'special_day' => __('Special day %d', 'sw-opening-hours'),
            /* translators: %s: a day of the week, or a special day such as "Special day 2" */
            'bad_from' => __('%s: the opening time isn\'t a time.', 'sw-opening-hours'),
            /* translators: %s: a day of the week, or a special day such as "Special day 2" */
            'bad_to' => __('%s: the closing time isn\'t a time.', 'sw-opening-hours'),
            /* translators: %s: a day of the week, or a special day such as "Special day 2" */
            'same' => __('%s: the closing time is the same as the opening time.', 'sw-opening-hours'),
            /* translators: %s: a day of the week */
            'order' => __('%s: the second opening time must come after the first closing time.', 'sw-opening-hours'),
            /* translators: %s: a day of the week */
            'overnight' => __('%s: only the second opening time can run past midnight.', 'sw-opening-hours'),
            /* translators: %s: a special day such as "Special day 2" */
            'no_date' => __('%s: choose a date.', 'sw-opening-hours'),
            /* translators: 1: a special day such as "Special day 2", 2: what was typed as its date */
            'bad_date' => __('%1$s: %2$s isn\'t a date.', 'sw-opening-hours'),
            /* translators: 1: a special day such as "Special day 2", 2: its date */
            'repeated' => __('%1$s: %2$s is already listed.', 'sw-opening-hours'),
            'date_format' => is_string($format) && $format !== '' ? $format : 'j F Y',
            /* translators: 1: a special day such as "Special day 2", 2: the most characters a label can have */
            'long_label' => __('%1$s: keep the label to %2$d characters.', 'sw-opening-hours'),
            /* translators: %d: the most special days there can be */
            'too_many' => __('Keep special days to %d.', 'sw-opening-hours'),
            'bad_type' => __('Choose a business type from the list.', 'sw-opening-hours'),
            'missing' => __('The settings didn\'t arrive. Try again.', 'sw-opening-hours'),
        ];
    }
}

<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * Wires the plugin into WordPress: the two blocks and their shortcodes, the status endpoint, the structured data
 * and the settings page. Everything reads the one option through settings().
 */
final class Plugin
{
    const VERSION = '1.0.0';
    const STYLE = 'sw-opening-hours';
    const VIEW_SCRIPT = 'sw-opening-hours-view';

    /** @var string the plugin's main file */
    private static $file = '';

    public static function boot(string $file): void
    {
        self::$file = $file;
        register_activation_hook($file, [self::class, 'activate']);
        add_action('init', [self::class, 'init']);
        add_action('rest_api_init', [Rest::class, 'register']);
        add_action('wp_footer', [self::class, 'printStructuredData']);
        if (is_admin()) {
            Admin::boot($file);
        }
    }

    /** Stores the defaults, so the option exists before the settings page first saves it. */
    public static function activate(): void
    {
        add_option(Settings::OPTION, Settings::defaults());
    }

    public static function init(): void
    {
        wp_register_style(self::STYLE, plugins_url('assets/style.css', self::$file), [], self::VERSION);
        wp_register_script(
            self::VIEW_SCRIPT,
            plugins_url('assets/view.js', self::$file),
            [],
            self::VERSION,
            ['in_footer' => true, 'strategy' => 'defer']
        );
        // The endpoints come from here, never from the page: a post can't point the script somewhere else.
        $endpoints = ['status' => rest_url('opening-hours/v1/status'), 'hours' => rest_url('opening-hours/v1/hours')];
        wp_add_inline_script(self::VIEW_SCRIPT, 'window.swOpeningHours = ' . wp_json_encode($endpoints) . ';', 'before');
        register_block_type(dirname(self::$file) . '/blocks/hours');
        register_block_type(dirname(self::$file) . '/blocks/status');
        add_shortcode('opening_hours', [Render::class, 'hoursShortcode']);
        add_shortcode('open_now', [Render::class, 'statusShortcode']);
    }

    /** The stored settings, with anything missing taken from the defaults. */
    public static function settings(): array
    {
        $defaults = Settings::defaults();
        $stored = get_option(Settings::OPTION);
        if (!is_array($stored)) {
            return $defaults;
        }
        $settings = array_merge($defaults, $stored);
        $settings['week'] = array_merge($defaults['week'], is_array($settings['week']) ? $settings['week'] : []);
        $settings['special'] = is_array($settings['special']) ? $settings['special'] : [];
        $settings['address'] = array_merge($defaults['address'], is_array($settings['address']) ? $settings['address'] : []);
        return $settings;
    }

    public static function schedule(): Schedule
    {
        return new Schedule(self::settings(), wp_timezone());
    }

    /** Now, in the site's timezone (Settings → General). */
    public static function now(): \DateTimeImmutable
    {
        return current_datetime();
    }

    /** The business's hours for search engines, on pages that show them, when the setting is on. */
    public static function printStructuredData(): void
    {
        if (!Render::$used) {
            return;
        }
        $settings = self::settings();
        if (empty($settings['structured_data'])) {
            return;
        }
        $name = $settings['business_name'] !== '' ? $settings['business_name'] : wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES);
        $data = StructuredData::build($settings, self::now(), $name, home_url('/'));
        if ($data === null) {
            return;
        }
        echo '<script type="application/ld+json">' . wp_json_encode($data, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) . "</script>\n";
    }
}

<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * Never cached, so a cached page can ask what's true now. Both take the page's language, ?locale=fr_FR, and answer in
 * it when the site has it installed.
 * GET /wp-json/opening-hours/v1/status → { "open": bool, "message": string }, for a page with only the badge.
 * GET /wp-json/opening-hours/v1/hours?variants=11,10 → { "open", "message", "hours": { "11": { "version": string,
 * "html": string }, ... } }: the badge's answer and each kind of hours block's tables as they are today, so a page asks
 * once. A kind is two digits: special days shown, then today marked, each 1 or 0.
 */
final class Rest
{
    public static function register(): void
    {
        $locale = ['type' => 'string', 'default' => '', 'sanitize_callback' => [self::class, 'locale']];
        register_rest_route('opening-hours/v1', '/status', [
            'methods' => 'GET',
            'callback' => [self::class, 'status'],
            'permission_callback' => '__return_true',
            'args' => ['locale' => $locale],
        ]);
        register_rest_route('opening-hours/v1', '/hours', [
            'methods' => 'GET',
            'callback' => [self::class, 'hours'],
            'permission_callback' => '__return_true',
            'args' => [
                'locale' => $locale,
                'variants' => ['type' => 'string', 'default' => '11', 'sanitize_callback' => [self::class, 'variants']],
            ],
        ]);
    }

    public static function status(\WP_REST_Request $request): \WP_REST_Response
    {
        return self::answer(self::inLocale(self::locale($request['locale']), function (): array {
            return self::statusOf(Plugin::schedule(), Plugin::now());
        }));
    }

    public static function hours(\WP_REST_Request $request): \WP_REST_Response
    {
        $variants = is_array($request['variants']) ? $request['variants'] : self::variants($request['variants']);
        return self::answer(self::inLocale(self::locale($request['locale']), function () use ($variants): array {
            $schedule = Plugin::schedule();
            $now = Plugin::now();
            $hours = [];
            foreach ($variants as $variant) {
                $tables = Render::hoursTables($schedule, $now, $variant[0] === '1', $variant[1] === '1');
                $hours[$variant] = ['version' => Render::version($tables), 'html' => $tables];
            }
            return self::statusOf($schedule, $now) + ['hours' => (object) $hours];
        }));
    }

    /** A locale's shape, such as fr_FR or de_DE_formal, or '' for the site's own language. */
    public static function locale($value): string
    {
        return is_string($value) && preg_match('/^[A-Za-z]{2,3}(_[A-Za-z0-9]+){0,2}$/', $value) ? $value : '';
    }

    /**
     * The kinds of hours block asked for, each two digits of 1 or 0, at most four; the usual block when none is.
     *
     * @return string[]
     */
    public static function variants($value): array
    {
        $variants = is_string($value) ? preg_grep('/^[01]{2}$/', explode(',', $value)) : [];
        $variants = array_slice(array_values(array_unique($variants)), 0, 4);
        return $variants === [] ? ['11'] : $variants;
    }

    private static function statusOf(Schedule $schedule, \DateTimeImmutable $now): array
    {
        $status = $schedule->status($now);
        return ['open' => $status['open'], 'message' => Render::message($status, $now)];
    }

    /**
     * What $render gives, made in $locale when the site has it installed (switch_to_locale checks), else in the
     * site's language: a page in another language gets its hours back in that language.
     */
    private static function inLocale(string $locale, callable $render): array
    {
        $switched = $locale !== '' && $locale !== determine_locale() && switch_to_locale($locale);
        try {
            return $render();
        } finally {
            if ($switched) {
                restore_previous_locale();
            }
        }
    }

    private static function answer(array $body): \WP_REST_Response
    {
        $response = new \WP_REST_Response($body);
        $response->header('Cache-Control', 'no-store');
        return $response;
    }
}

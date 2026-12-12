<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * Never cached, so a cached page can ask what's true now:
 * GET /wp-json/opening-hours/v1/status → { "open": bool, "message": string } for the badge, and
 * GET /wp-json/opening-hours/v1/hours?special_days=1&highlight_today=1 → { "version": string, "html": string } for
 * the hours block, its tables as they are today.
 */
final class Rest
{
    public static function register(): void
    {
        register_rest_route('opening-hours/v1', '/status', [
            'methods' => 'GET',
            'callback' => [self::class, 'status'],
            'permission_callback' => '__return_true',
        ]);
        $flag = ['type' => 'boolean', 'default' => true, 'sanitize_callback' => 'rest_sanitize_boolean'];
        register_rest_route('opening-hours/v1', '/hours', [
            'methods' => 'GET',
            'callback' => [self::class, 'hours'],
            'permission_callback' => '__return_true',
            'args' => ['special_days' => $flag, 'highlight_today' => $flag],
        ]);
    }

    public static function status(): \WP_REST_Response
    {
        $now = Plugin::now();
        $status = Plugin::schedule()->status($now);
        $response = new \WP_REST_Response(['open' => $status['open'], 'message' => Render::message($status, $now)]);
        $response->header('Cache-Control', 'no-store');
        return $response;
    }

    public static function hours(\WP_REST_Request $request): \WP_REST_Response
    {
        $tables = Render::hoursTables(
            Plugin::schedule(),
            Plugin::now(),
            (bool) $request['special_days'],
            (bool) $request['highlight_today']
        );
        $response = new \WP_REST_Response(['version' => Render::version($tables), 'html' => $tables]);
        $response->header('Cache-Control', 'no-store');
        return $response;
    }
}

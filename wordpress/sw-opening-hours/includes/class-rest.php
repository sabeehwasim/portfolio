<?php
namespace SW\OpeningHours;

defined('ABSPATH') || exit;

/**
 * GET /wp-json/opening-hours/v1/status → { "open": bool, "message": string }, never cached, so the badge on a
 * cached page can ask what's true now.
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
    }

    public static function status(): \WP_REST_Response
    {
        $now = Plugin::now();
        $status = Plugin::schedule()->status($now);
        $response = new \WP_REST_Response(['open' => $status['open'], 'message' => Render::message($status, $now)]);
        $response->header('Cache-Control', 'no-store');
        return $response;
    }
}

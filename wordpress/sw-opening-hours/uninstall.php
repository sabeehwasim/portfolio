<?php
/**
 * Deleting the plugin from wp-admin removes its settings: the one option.
 */

defined('ABSPATH') || exit;
defined('WP_UNINSTALL_PLUGIN') || exit;

require_once __DIR__ . '/includes/class-settings.php';

delete_option(SW\OpeningHours\Settings::OPTION);

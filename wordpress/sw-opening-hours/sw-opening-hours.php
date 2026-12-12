<?php
/**
 * Plugin Name:       Opening Hours
 * Description:       Set your weekly hours and special days, show them with a block or shortcode, and tell visitors whether you're open right now.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            Sabeeh Wasim
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       sw-opening-hours
 */

defined('ABSPATH') || exit;

require_once __DIR__ . '/includes/class-settings.php';
require_once __DIR__ . '/includes/class-schedule.php';
require_once __DIR__ . '/includes/class-messages.php';
require_once __DIR__ . '/includes/class-structured-data.php';
require_once __DIR__ . '/includes/class-render.php';
require_once __DIR__ . '/includes/class-rest.php';
require_once __DIR__ . '/includes/class-admin.php';
require_once __DIR__ . '/includes/class-plugin.php';

SW\OpeningHours\Plugin::boot(__FILE__);

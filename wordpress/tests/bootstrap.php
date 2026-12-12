<?php
/**
 * Loads the plugin's classes that don't call WordPress, the assertion and the helpers the tests share.
 * The plugin's files stop unless ABSPATH is defined, as they would outside WordPress.
 */

define('ABSPATH', __DIR__ . '/');

require_once __DIR__ . '/../sw-opening-hours/includes/class-schedule.php';
require_once __DIR__ . '/../sw-opening-hours/includes/class-settings.php';
require_once __DIR__ . '/../sw-opening-hours/includes/class-messages.php';
require_once __DIR__ . '/../sw-opening-hours/includes/class-structured-data.php';
require_once __DIR__ . '/assert.php';
require_once __DIR__ . '/helpers.php';

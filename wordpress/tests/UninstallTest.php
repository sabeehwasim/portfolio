<?php
// Deleting the plugin in wp-admin would delete the browser tests' mounted copy, so uninstalling is tested here.

$GLOBALS['deleted_options'] = [];

if (!function_exists('delete_option')) {
    /** WordPress's delete_option(), recording what it was asked to delete. */
    function delete_option(string $option): bool
    {
        $GLOBALS['deleted_options'][] = $option;
        return true;
    }
}

function test_uninstall_deletes_the_option()
{
    define('WP_UNINSTALL_PLUGIN', 'sw-opening-hours/sw-opening-hours.php');
    $GLOBALS['deleted_options'] = [];
    require __DIR__ . '/../sw-opening-hours/uninstall.php';
    assert_same(['sw_opening_hours'], $GLOBALS['deleted_options']);
}

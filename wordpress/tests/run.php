<?php
/**
 * Runs the plugin's tests without WordPress: every test_ function in the *Test.php files beside this one.
 * Prints JSON: { "php": version, "passed": [names], "failed": [{ "name", "message" }] }.
 * Any notice, warning or deprecation inside a test fails that test.
 */

error_reporting(E_ALL);
ini_set('display_errors', '1');
set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
    throw new \ErrorException($message, 0, $severity, $file, $line);
});

require __DIR__ . '/bootstrap.php';

$before = get_defined_functions()['user'];
foreach (glob(__DIR__ . '/*Test.php') as $file) {
    require $file;
}
$tests = array_values(array_filter(array_diff(get_defined_functions()['user'], $before), function (string $name): bool {
    return strpos($name, 'test_') === 0;
}));

/** Where a failure happened: the line in the test file when there is one, not the line in assert.php. */
function failure_location(\Throwable $e): string
{
    foreach (array_merge([['file' => $e->getFile(), 'line' => $e->getLine()]], $e->getTrace()) as $frame) {
        if (isset($frame['file'], $frame['line']) && substr($frame['file'], -8) === 'Test.php') {
            return basename($frame['file']) . ':' . $frame['line'];
        }
    }
    return basename($e->getFile()) . ':' . $e->getLine();
}

$passed = [];
$failed = [];
foreach ($tests as $test) {
    try {
        $test();
        $passed[] = $test;
    } catch (\Throwable $e) {
        $failed[] = ['name' => $test, 'message' => get_class($e) . ': ' . $e->getMessage() . ' (' . failure_location($e) . ')'];
    }
}

echo json_encode(
    ['php' => PHP_VERSION, 'passed' => $passed, 'failed' => $failed],
    JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR
);

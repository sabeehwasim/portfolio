<?php
/**
 * The one assertion the plugin's tests use: strict equality, with both values in the failure.
 */

function assert_same($expected, $actual, string $message = ''): void
{
    if ($expected !== $actual) {
        throw new \RuntimeException(
            ($message === '' ? '' : $message . ': ')
            . 'expected ' . var_export($expected, true) . ', got ' . var_export($actual, true)
        );
    }
}

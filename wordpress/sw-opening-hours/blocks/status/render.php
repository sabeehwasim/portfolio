<?php
/**
 * The Open now block. WordPress passes $attributes, $content and $block.
 */

defined('ABSPATH') || exit;

printf(
    '<div %s>%s</div>',
    get_block_wrapper_attributes(), // phpcs:ignore WordPress.Security.EscapeOutput -- escaped by WordPress
    SW\OpeningHours\Render::status(SW\OpeningHours\Plugin::schedule(), SW\OpeningHours\Plugin::now()) // phpcs:ignore WordPress.Security.EscapeOutput -- escaped by Render
);

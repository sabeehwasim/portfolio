// The Opening hours block in the editor: the server's rendering, with its two options in the sidebar.
// Plain JavaScript on WordPress's globals, so the plugin needs no build step.
(function (blocks, element, blockEditor, components, ServerSideRender, i18n) {
  "use strict";
  const el = element.createElement;
  const __ = i18n.__;

  blocks.registerBlockType("sw-opening-hours/hours", {
    edit: function (props) {
      const attributes = props.attributes;
      return el(
        "div",
        blockEditor.useBlockProps(),
        el(
          blockEditor.InspectorControls,
          null,
          el(
            components.PanelBody,
            { title: __("Show", "sw-opening-hours") },
            el(components.ToggleControl, {
              label: __("Show special days", "sw-opening-hours"),
              help: __("The days in the next 30 that differ from your week.", "sw-opening-hours"),
              checked: attributes.showSpecialDays,
              onChange: function (value) {
                props.setAttributes({ showSpecialDays: value });
              },
              __nextHasNoMarginBottom: true,
            }),
            el(components.ToggleControl, {
              label: __("Highlight today", "sw-opening-hours"),
              checked: attributes.highlightToday,
              onChange: function (value) {
                props.setAttributes({ highlightToday: value });
              },
              __nextHasNoMarginBottom: true,
            }),
          ),
        ),
        el(ServerSideRender, { block: "sw-opening-hours/hours", attributes: attributes }),
      );
    },
  });
})(window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.components, window.wp.serverSideRender, window.wp.i18n);

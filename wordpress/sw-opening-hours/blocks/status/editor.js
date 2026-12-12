// The Open now block in the editor: the server's rendering of the badge as it is right now.
// Plain JavaScript on WordPress's globals, so the plugin needs no build step.
(function (blocks, element, blockEditor, ServerSideRender) {
  "use strict";
  blocks.registerBlockType("sw-opening-hours/status", {
    edit: function () {
      return element.createElement(
        "div",
        blockEditor.useBlockProps(),
        element.createElement(ServerSideRender, { block: "sw-opening-hours/status" }),
      );
    },
  });
})(window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.serverSideRender);

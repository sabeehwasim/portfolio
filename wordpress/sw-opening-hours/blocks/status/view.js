// Keeps the open-now badge true on a cached page: asks the status endpoint on load, every five minutes while the
// page is visible, and when it's shown again. If the endpoint can't be reached, the text the page came with stays.
(function () {
  "use strict";
  const FIVE_MINUTES = 5 * 60 * 1000;
  const badges = Array.prototype.slice.call(document.querySelectorAll(".sw-open-now[data-endpoint]"));
  if (badges.length === 0) {
    return;
  }
  const endpoint = badges[0].getAttribute("data-endpoint");
  let timer = 0;

  async function refresh() {
    try {
      const response = await fetch(endpoint, { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) {
        return;
      }
      const status = await response.json();
      if (typeof status.open !== "boolean" || typeof status.message !== "string") {
        return;
      }
      badges.forEach(function (badge) {
        badge.classList.toggle("is-open", status.open);
        badge.classList.toggle("is-closed", !status.open);
        const text = badge.querySelector(".sw-open-now__text");
        if (text) {
          text.textContent = status.message;
        }
      });
    } catch {
      // Offline, or the endpoint is blocked: the printed text stays.
    }
  }

  function watch() {
    window.clearInterval(timer);
    if (document.visibilityState === "visible") {
      timer = window.setInterval(refresh, FIVE_MINUTES);
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      refresh();
    }
    watch();
  });
  refresh();
  watch();
})();

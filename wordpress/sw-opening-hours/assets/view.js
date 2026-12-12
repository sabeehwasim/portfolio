// Keeps a cached page true. The open-now badge asks the status endpoint for what's true now, and the hours block asks
// the hours endpoint for its tables, so today's row and the special days move on at midnight and follow changed
// settings. Both ask on load, every five minutes while the page is visible, and when it's shown again. If an
// endpoint can't be reached, what the page came with stays.
(function () {
  "use strict";
  const FIVE_MINUTES = 5 * 60 * 1000;
  // Printed by the plugin before this script. The page only says which hours a block shows, never where to ask. Both
  // must be strings: if the printed line were blocked, elements named after them could stand in for them.
  const endpoints = window.swOpeningHours;
  const badges = Array.prototype.slice.call(document.querySelectorAll(".sw-open-now"));
  const hours = Array.prototype.slice.call(document.querySelectorAll(".sw-opening-hours[data-version]"));
  if (!endpoints || typeof endpoints.status !== "string" || typeof endpoints.hours !== "string"
    || (badges.length === 0 && hours.length === 0)) {
    return;
  }
  let timer = 0;

  async function ask(url) {
    try {
      const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } });
      return response.ok ? await response.json() : null;
    } catch {
      // Offline, or the endpoint is blocked.
      return null;
    }
  }

  async function refreshBadges() {
    if (badges.length === 0) {
      return;
    }
    const status = await ask(endpoints.status);
    if (!status || typeof status.open !== "boolean" || typeof status.message !== "string") {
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
  }

  /** The hours endpoint for a block's options; blocks with the same options share one request. */
  function hoursUrl(block) {
    const url = new URL(endpoints.hours, window.location.href);
    url.searchParams.set("special_days", block.getAttribute("data-special-days") === "0" ? "0" : "1");
    url.searchParams.set("highlight_today", block.getAttribute("data-highlight-today") === "0" ? "0" : "1");
    return url.toString();
  }

  async function refreshHours() {
    const urls = Array.from(new Set(hours.map(hoursUrl)));
    await Promise.all(urls.map(async function (url) {
      const fresh = await ask(url);
      if (!fresh || typeof fresh.version !== "string" || typeof fresh.html !== "string") {
        return;
      }
      hours.forEach(function (block) {
        if (hoursUrl(block) !== url || block.getAttribute("data-version") === fresh.version) {
          return;
        }
        // The plugin's own HTML, escaped when it was rendered, from the endpoint the plugin named.
        block.innerHTML = fresh.html;
        block.setAttribute("data-version", fresh.version);
      });
    }));
  }

  function refresh() {
    refreshBadges();
    refreshHours();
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

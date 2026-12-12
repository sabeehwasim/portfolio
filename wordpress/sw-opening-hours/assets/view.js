// Keeps a cached page true. The open-now badge gets what's true now, and the hours blocks get their tables as they
// are today, so today's row and the special days move on at midnight and follow changed settings. A page asks once:
// the hours endpoint when it has hours blocks (it answers for the badge too), else the status endpoint. It asks on
// load, every five minutes while the page is visible, and when it's shown again, in the page's language. If the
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
  const first = hours[0] || badges[0];
  const locale = first.getAttribute("data-locale") || "";
  let timer = 0;

  /** A block's kind: special days shown, then today marked, each "1" or "0". */
  function kind(block) {
    return (block.getAttribute("data-special-days") === "0" ? "0" : "1")
      + (block.getAttribute("data-highlight-today") === "0" ? "0" : "1");
  }

  function url(endpoint, params) {
    const address = new URL(endpoint, window.location.href);
    Object.keys(params).forEach(function (name) {
      if (params[name]) {
        address.searchParams.set(name, params[name]);
      }
    });
    return address.toString();
  }

  async function ask(address) {
    try {
      const response = await fetch(address, { cache: "no-store", headers: { Accept: "application/json" } });
      return response.ok ? await response.json() : null;
    } catch {
      // Offline, or the endpoint is blocked.
      return null;
    }
  }

  function showStatus(status) {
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
  }

  function showHours(fresh) {
    hours.forEach(function (block) {
      const tables = fresh && fresh[kind(block)];
      if (!tables || typeof tables.version !== "string" || typeof tables.html !== "string"
        || block.getAttribute("data-version") === tables.version) {
        return;
      }
      // The plugin's own HTML, escaped when it was rendered, from the endpoint the plugin named.
      block.innerHTML = tables.html;
      block.setAttribute("data-version", tables.version);
    });
  }

  async function refresh() {
    if (hours.length === 0) {
      const status = await ask(url(endpoints.status, { locale: locale }));
      if (status) {
        showStatus(status);
      }
      return;
    }
    const kinds = Array.from(new Set(hours.map(kind)));
    const answer = await ask(url(endpoints.hours, { variants: kinds.join(","), locale: locale }));
    if (answer) {
      showStatus(answer);
      showHours(answer.hours);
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

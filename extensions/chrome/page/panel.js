// @ts-check
// The panel: lists the page's tables, previews the one chosen, and copies or downloads it. It lives in a shadow root
// with a constructed stylesheet, so the page's CSS can't reach it and a strict page can't block its styles.
"use strict";

(() => {
  const HOST_ATTRIBUTE = "data-table-export";
  const PREVIEW_ROWS = 8;
  const SVG = "http://www.w3.org/2000/svg";
  const PICK_EVENTS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];
  const CLIPBOARD_REFUSED = "Chrome didn't let the page use the clipboard. Download a file instead.";

  // The host's own rules are all !important: for those, a shadow root's rules beat the page's, even `* { ... }`.
  // `all` leaves direction alone, so it's set too: on a right-to-left page the panel would otherwise be mirrored.
  const CSS = `
    :host {
      all: initial !important;
      direction: ltr !important;
      unicode-bidi: isolate !important;
      display: block !important;
      position: fixed !important;
      top: 12px !important;
      right: 12px !important;
      width: 360px !important;
      max-width: calc(100vw - 24px) !important;
      z-index: 2147483647 !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .panel {
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - 24px);
      overflow: hidden;
      border: 1px solid #c4ccd6;
      border-radius: 12px;
      background: #ffffff;
      box-shadow: 0 16px 40px rgba(24, 33, 43, 0.22);
      color: #18212b;
      font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      text-align: left;
    }
    header { display: flex; align-items: center; gap: 10px; padding: 10px 10px 10px 16px; border-bottom: 1px solid #dce3ea; }
    .mark { flex: none; width: 22px; height: 22px; }
    h1 { flex: 1; margin: 0; font-size: 15px; font-weight: 700; }
    h2 { margin: 0; font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
    p { margin: 0; }
    button { margin: 0; color: inherit; font: inherit; cursor: pointer; }
    button:focus-visible, .preview:focus-visible { outline: 2px solid #2346d6; outline-offset: 2px; }
    .close {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #4e5a68;
    }
    .close:hover { background: #eef2f6; color: #18212b; }
    .close svg { width: 16px; height: 16px; }
    .body { display: flex; flex: 1; flex-direction: column; gap: 12px; min-height: 0; overflow: auto; padding: 12px 16px; }
    .count, .size, .note { color: #4e5a68; }
    .size, .note { font-size: 13px; }
    .tools { display: flex; flex-wrap: wrap; gap: 8px; }
    .secondary { padding: 6px 12px; border: 1px solid #c4ccd6; border-radius: 8px; background: #ffffff; }
    .secondary:hover { background: #eef2f6; }
    .list { margin: 0 -8px; padding: 0; list-style: none; }
    .entry { display: block; width: 100%; padding: 8px; border: 0; border-radius: 8px; background: transparent; text-align: left; }
    .entry:hover, .entry:focus-visible { background: #eef2f6; }
    .name { display: block; font-weight: 600; overflow-wrap: anywhere; }
    .name, h2, .preview th, .preview td { unicode-bidi: plaintext; }
    .entry .size { display: block; }
    .preview { max-height: 240px; overflow: auto; border: 1px solid #dce3ea; border-radius: 8px; }
    .preview table { border-collapse: collapse; font-size: 12px; line-height: 1.4; }
    .preview th, .preview td {
      max-width: 160px;
      overflow: hidden;
      padding: 5px 8px;
      border-bottom: 1px solid #eef2f6;
      text-align: left;
      text-overflow: ellipsis;
      white-space: nowrap;
      vertical-align: top;
    }
    .preview th { background: #eef2f6; font-weight: 600; }
    .preview .number { text-align: right; font-variant-numeric: tabular-nums; }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .primary { grid-column: 1 / -1; padding: 9px 12px; border: 0; border-radius: 8px; background: #2346d6; color: #ffffff; font-weight: 600; }
    .primary:hover { background: #1b37aa; }
    .status { padding: 0 16px 12px; color: #4e5a68; }
    .status:empty { padding: 0; }
    .status.error { color: #b42318; }
    .outline {
      position: fixed;
      border: 3px solid #2346d6;
      border-radius: 6px;
      background: rgba(35, 70, 214, 0.08);
      pointer-events: none;
    }
    .offscreen { position: fixed; top: 0; left: -10000px; width: 1px; height: 1px; opacity: 0; }
  `;

  /**
   * @typedef {object} PanelState
   * @property {HTMLElement} host
   * @property {ShadowRoot} shadow
   * @property {HTMLElement} body the current view: the list of tables, or one table
   * @property {HTMLElement} status
   * @property {HTMLElement} outline the box drawn around a table on the page
   * @property {Element | null} previous what had focus before the panel opened
   * @property {HTMLTableElement[]} tables
   * @property {TableNaming[]} names the tables' names, numbered where two would be the same
   * @property {number} chosen the chosen table's index, or -1 on the list
   * @property {HTMLTableElement | null} outlined
   * @property {boolean} picking
   * @property {number} frame a pending animation frame for moving the outline, or 0
   */
  /** @type {PanelState | null} */
  let state = null;

  /**
   * An element with attributes and children. Text goes in as text nodes, never as HTML.
   * @template {keyof HTMLElementTagNameMap} K
   * @param {K} tag
   * @param {Record<string, string>} [attributes]
   * @param {(Node | string)[]} children
   * @returns {HTMLElementTagNameMap[K]}
   */
  function h(tag, attributes = {}, ...children) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    el.append(...children);
    return el;
  }

  /**
   * @param {string} viewBox
   * @param {[string, Record<string, string>][]} shapes
   * @param {string} [className]
   */
  function icon(viewBox, shapes, className = "") {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("aria-hidden", "true");
    if (className) svg.setAttribute("class", className);
    for (const [tag, attributes] of shapes) {
      const shape = document.createElementNS(SVG, tag);
      for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
      svg.append(shape);
    }
    return svg;
  }

  /** The toolbar icon's grid, small. */
  function mark() {
    /** @type {[string, Record<string, string>][]} */
    const cells = [];
    for (const y of [20, 52, 84]) {
      for (const x of [20, 52, 84]) {
        cells.push(["rect", { x: String(x), y: String(y), width: "24", height: "24", rx: "4", fill: "#ffffff" }]);
      }
    }
    return icon("0 0 128 128", [["rect", { x: "4", y: "4", width: "120", height: "120", rx: "26", fill: "#2346d6" }], ...cells], "mark");
  }

  const count = (/** @type {number} */ n) => n.toLocaleString("en-GB");
  const size = (/** @type {TableData} */ data) => `${count(data.rows.length)} rows × ${count(data.columns)} columns`;

  /**
   * @param {string} text
   * @param {boolean} [error]
   */
  function setStatus(text, error = false) {
    if (!state) return;
    state.status.textContent = text;
    state.status.classList.toggle("error", error);
  }

  /** @param {HTMLTableElement | null} table */
  function showOutline(table) {
    if (!state) return;
    state.outlined = table;
    state.outline.hidden = !table;
    placeOutline();
  }

  function placeOutline() {
    if (!state?.outlined) return;
    const rect = state.outlined.getBoundingClientRect();
    // Set through the style object, which a page's Content Security Policy allows, not a style attribute.
    const style = state.outline.style;
    style.top = `${rect.top - 4}px`;
    style.left = `${rect.left - 4}px`;
    style.width = `${rect.width + 8}px`;
    style.height = `${rect.height + 8}px`;
  }

  function onViewportChange() {
    if (!state?.outlined || state.frame) return;
    state.frame = requestAnimationFrame(() => {
      if (!state) return;
      state.frame = 0;
      placeOutline();
    });
  }

  /**
   * The table the event happened in, if it's one of the listed ones; the innermost when tables are nested.
   * @param {Event} event
   */
  function pickedTable(event) {
    if (!state) return null;
    for (let el = event.target instanceof Element ? event.target : null; el; el = el.parentElement) {
      if (el instanceof HTMLTableElement && state.tables.includes(el)) return el;
    }
    return null;
  }

  /**
   * While picking, a press on the page is the pick: the page never sees it. Presses on the panel work as usual.
   * @param {Event} event
   */
  function onPick(event) {
    if (!state || event.composedPath().includes(state.host)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== "click") return;
    const table = pickedTable(event);
    if (table) choose(state.tables.indexOf(table));
  }

  /** @param {Event} event */
  function onPickHover(event) {
    if (!state || event.composedPath().includes(state.host)) return;
    showOutline(pickedTable(event));
  }

  /** @param {KeyboardEvent} event */
  function onPickKey(event) {
    if (event.key !== "Escape") return;
    // Esc stops picking; it doesn't also close the panel.
    event.preventDefault();
    event.stopImmediatePropagation();
    stopPicking();
    setStatus("");
  }

  function startPicking() {
    if (!state || state.picking) return;
    state.picking = true;
    setStatus("Click a table on the page. Esc cancels.");
    for (const type of PICK_EVENTS) document.addEventListener(type, onPick, true);
    document.addEventListener("mouseover", onPickHover, true);
    document.addEventListener("keydown", onPickKey, true);
  }

  function stopPicking() {
    if (!state?.picking) return;
    state.picking = false;
    for (const type of PICK_EVENTS) document.removeEventListener(type, onPick, true);
    document.removeEventListener("mouseover", onPickHover, true);
    document.removeEventListener("keydown", onPickKey, true);
    showOutline(null);
  }

  /**
   * The list of the page's tables.
   * @param {{ focus?: "first" | "look-again" | number }} [options] what gets focus: the view's first control, the
   *   Look again button, or a table's entry
   */
  function showList({ focus = "first" } = {}) {
    if (!state) return;
    stopPicking();
    showOutline(null);
    state.chosen = -1;
    state.tables = TableExport.read.findTables(document);
    const names = TableExport.read.nameTables(state.tables);
    state.names = names;

    const lookAgain = h("button", { class: "secondary", type: "button" }, "Look again");
    lookAgain.addEventListener("click", () => {
      setStatus("");
      showList({ focus: "look-again" });
    });
    const entries = state.tables.map((table, i) => {
      const data = TableExport.read.readTable(table, i + 1, names[i]);
      const entry = h("button", { class: "entry", type: "button" },
        h("span", { class: "name" }, data.name), h("span", { class: "size" }, size(data)));
      const point = () => {
        table.scrollIntoView({ block: "center" });
        showOutline(table);
      };
      entry.addEventListener("mouseenter", point);
      entry.addEventListener("focus", point);
      entry.addEventListener("mouseleave", () => showOutline(null));
      entry.addEventListener("blur", () => showOutline(null));
      entry.addEventListener("click", () => choose(i));
      return entry;
    });

    const n = state.tables.length;
    if (n === 0) {
      state.body.replaceChildren(
        h("p", { class: "count" }, "No tables on this page. Grids drawn without table elements can't be read."),
        h("div", { class: "tools" }, lookAgain),
      );
    } else {
      const pick = h("button", { class: "secondary", type: "button" }, "Pick on the page");
      pick.addEventListener("click", startPicking);
      state.body.replaceChildren(
        h("p", { class: "count" }, `${count(n)} ${n === 1 ? "table" : "tables"} on this page`),
        h("div", { class: "tools" }, pick, lookAgain),
        h("ul", { class: "list", "aria-label": "Tables on this page" }, ...entries.map((entry) => h("li", {}, entry))),
      );
    }
    const target = focus === "look-again" ? lookAgain
      : typeof focus === "number" ? entries[focus]
      : state.body.querySelector("button");
    target?.focus();
  }

  /**
   * The first rows as they'll be exported: merged cells filled in, numbers right-aligned.
   * @param {TableData} data
   */
  function preview(data) {
    const shown = data.rows.slice(0, PREVIEW_ROWS);
    const cell = (/** @type {"th" | "td"} */ tag, /** @type {string} */ text) => {
      const el = h(tag, { title: text }, text.replace(/\n/g, " "));
      if (tag === "td" && TableExport.values.parseNumber(text)) el.className = "number";
      return el;
    };
    const row = (/** @type {string[]} */ cells, /** @type {"th" | "td"} */ tag) => h("tr", {}, ...cells.map((text) => cell(tag, text)));
    const head = shown.slice(0, data.headerRows);
    const table = h("table", { "aria-label": `First rows of ${data.name}` },
      ...(head.length ? [h("thead", {}, ...head.map((cells) => row(cells, "th")))] : []),
      h("tbody", {}, ...shown.slice(data.headerRows).map((cells) => row(cells, "td"))));
    // Focusable, so the preview can be scrolled from the keyboard.
    return h("div", { class: "preview", role: "region", "aria-label": "Preview", tabindex: "0" }, table);
  }

  /**
   * Notes for a table bigger than the limits.
   * @param {TableData} data
   */
  function limitNotes(data) {
    const { LIMITS } = TableExport.read;
    const notes = [];
    if (data.truncated && data.rows.length >= LIMITS.rows) notes.push(`Only the first ${count(LIMITS.rows)} rows are exported.`);
    if (data.truncated && data.columns >= LIMITS.columns) {
      notes.push(`Only the first ${count(LIMITS.columns)} columns are exported.`);
    }
    return notes.map((text) => h("p", { class: "note" }, text));
  }

  /**
   * One table: its preview and what can be done with it.
   * @param {number} index
   */
  function choose(index) {
    if (!state) return;
    stopPicking();
    showOutline(null);
    setStatus("");
    state.chosen = index;
    const data = TableExport.read.readTable(state.tables[index], index + 1, state.names[index]);

    const back = h("button", { class: "secondary", type: "button" }, "Back to all tables");
    back.addEventListener("click", () => {
      setStatus("");
      showList({ focus: index });
    });
    const copy = h("button", { class: "primary", type: "button" }, "Copy for Excel or Sheets");
    copy.addEventListener("click", copyTable);
    const excel = h("button", { class: "secondary", type: "button" }, "Download Excel");
    excel.addEventListener("click", () => download("xlsx"));
    const csv = h("button", { class: "secondary", type: "button" }, "Download CSV");
    csv.addEventListener("click", () => download("csv"));

    state.body.replaceChildren(
      h("div", { class: "tools" }, back),
      h("h2", {}, data.name),
      h("p", { class: "size" }, size(data)),
      ...limitNotes(data),
      preview(data),
      h("div", { class: "actions" }, copy, excel, csv),
    );
    copy.focus();
  }

  /** The chosen table read again, so changes made on the page since it was chosen are included. */
  function readChosen() {
    if (!state || state.chosen < 0) return null;
    const table = state.tables[state.chosen];
    if (!table.isConnected) {
      setStatus("This table is no longer on the page.", true);
      return null;
    }
    return TableExport.read.readTable(table, state.chosen + 1, state.names[state.chosen]);
  }

  /**
   * The older way to copy, for pages that don't allow the clipboard API: select the text in a hidden box.
   * @param {string} text
   */
  function copyBySelecting(text) {
    if (!state) return false;
    const box = h("textarea", { class: "offscreen", "aria-hidden": "true", tabindex: "-1" });
    box.value = text;
    state.shadow.append(box);
    const focused = state.shadow.activeElement;
    box.select();
    let copied = false;
    try {
      copied = typeof document.execCommand === "function" && document.execCommand("copy");
    } catch {
      copied = false;
    }
    box.remove();
    if (focused instanceof HTMLElement) focused.focus();
    return copied;
  }

  async function copyTable() {
    const data = readChosen();
    if (!data) return;
    const text = TableExport.text.toTsv(data.rows);
    const copied = `Copied ${count(data.rows.length)} rows`;
    try {
      await navigator.clipboard.writeText(text);
      setStatus(copied);
    } catch {
      if (copyBySelecting(text)) setStatus(copied);
      else setStatus(CLIPBOARD_REFUSED, true);
    }
  }

  /** @param {"xlsx" | "csv"} kind */
  function download(kind) {
    const data = readChosen();
    if (!data || !state) return;
    const name = `${data.fileName}.${kind}`;
    const blob = kind === "xlsx"
      ? new Blob([TableExport.xlsx.buildXlsx(data)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
      : new Blob([TableExport.text.toCsv(data.rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = h("a", { class: "offscreen", href: url, download: name, tabindex: "-1" });
    state.shadow.append(link);
    link.click();
    link.remove();
    // Long enough for Chrome to start the download.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setStatus(`Saved ${name}`);
  }

  function open() {
    const host = h("div", { [HOST_ATTRIBUTE]: "" });
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    const close = h("button", { class: "close", type: "button", "aria-label": "Close Table Export" },
      icon("0 0 16 16", [["path", { d: "M3 3l10 10M13 3L3 13", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round" }]]));
    close.addEventListener("click", closePanel);
    const body = h("div", { class: "body" });
    const status = h("p", { class: "status", role: "status" });
    const dialog = h("div", { class: "panel", role: "dialog", "aria-label": "Table Export" },
      h("header", {}, mark(), h("h1", {}, "Table Export"), close), body, status);
    const outline = h("div", { class: "outline", hidden: "" });
    shadow.append(dialog, outline);
    shadow.addEventListener("keydown", (event) => {
      if (/** @type {KeyboardEvent} */ (event).key === "Escape") closePanel();
    });
    // Keys pressed in the panel are the panel's: the page's own shortcuts, its Esc among them, don't see them. A page
    // listening in the capture phase on window or document still does, before this; nothing added later can stop it.
    for (const type of ["keydown", "keypress", "keyup"]) shadow.addEventListener(type, (event) => event.stopPropagation());

    state = {
      host, shadow, body, status, outline, previous: document.activeElement, tables: [], names: [], chosen: -1,
      outlined: null, picking: false, frame: 0,
    };
    document.documentElement.append(host);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    showList();
  }

  function closePanel() {
    const closing = state;
    if (!closing) return;
    stopPicking();
    if (closing.frame) cancelAnimationFrame(closing.frame);
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
    closing.host.remove();
    state = null;
    if (closing.previous instanceof HTMLElement && closing.previous.isConnected) closing.previous.focus({ preventScroll: true });
  }

  /** Opens the panel, or closes it if it's open. A panel the page removed counts as closed. */
  function toggle() {
    if (state?.host.isConnected) {
      closePanel();
      return;
    }
    if (state) closePanel();
    open();
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  TableExport.panel ??= { HOST_ATTRIBUTE, toggle };
})();

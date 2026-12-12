// @ts-check
// The service worker. Pressing the toolbar button puts the page scripts into that tab, and they open the panel. Chrome
// lets an extension into a tab only when its button is pressed there (activeTab), and never into its own pages.
"use strict";

const PAGE_SCRIPTS = [
  "page/read.js", "page/values.js", "page/text.js", "page/zip.js", "page/xlsx.js", "page/panel.js", "page/main.js",
];
const TITLE = "Table Export";
const BLOCKED = "Chrome doesn't let extensions read this page.";

/**
 * Opens the panel in the tab, or marks the button with "!" when Chrome won't let the extension in (chrome:// pages,
 * the Chrome Web Store, the PDF viewer, files without file access).
 * @param {chrome.tabs.Tab} tab
 */
async function openPanel(tab) {
  const tabId = tab.id;
  if (tabId === undefined) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPTS });
    await chrome.action.setBadgeText({ tabId, text: "" });
    await chrome.action.setTitle({ tabId, title: TITLE });
  } catch {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#b42318" });
    await chrome.action.setBadgeText({ tabId, text: "!" });
    await chrome.action.setTitle({ tabId, title: BLOCKED });
  }
}

chrome.action.onClicked.addListener(openPanel);

# Table Export

A Chrome extension that copies any table on a web page into Excel, Google Sheets or a CSV file.

## What it does

Press the Table Export button in Chrome's toolbar on any page. A panel lists the page's tables by their caption or
nearest heading, with their size; two tables under one heading are "Prices" and "Prices (2)". Hover one in the list to find it on the page, or pick it on the page itself. Then:

- **Copy for Excel or Sheets** puts the table on the clipboard as tab-separated text: paste it into a cell and it fills
  the grid.
- **Download Excel** saves an .xlsx file with a bold, frozen header row and a filter. Prices and percentages arrive as
  numbers in the right format, while codes like 007 stay as text.
- **Download CSV** saves a UTF-8 file with a byte-order mark, which opens cleanly in Excel.

Merged cells are filled in, so every row stands on its own in a spreadsheet. A cell a spreadsheet would run as a
formula, such as `=SUM(A1:A3)`, gets a leading apostrophe in the CSV and the copied text, so it stays text.

## Install

1. Unzip the file.
2. In Chrome, open `chrome://extensions`.
3. Turn on Developer mode, at the top right.
4. Choose Load unpacked and pick the `table-export` folder.
5. Pin Table Export from the puzzle-piece menu, so its button stays in the toolbar.

Keep Developer mode on: Chrome turns unpacked extensions off without it.

## Permissions

- `activeTab` lets the extension into the tab you're on, and only when you press its button there.
- `scripting` lets it put its page scripts into that tab.

It asks for nothing else. It can't read a page until you press its button there, it makes no network requests, and it
sends nothing anywhere.

## Limits

- It reads the page's top frame only, so tables inside frames aren't listed.
- It reads table elements only. Grids drawn with other elements can't be read.
- It lists up to 100 tables on a page and exports up to 10,000 rows and 200 columns of a table.
- Chrome doesn't let extensions into its own pages, the Chrome Web Store or the PDF viewer. There the button shows "!".

## The code

There's no build step: these files are the extension. `background.js` is the service worker that answers the toolbar
button. `page/` holds the scripts it puts into the page, in this order: reading tables (`read.js`), spotting numbers
(`values.js`), CSV and copied text (`text.js`), a small zip writer (`zip.js`), the Excel writer (`xlsx.js`), the panel
(`panel.js`) and the line that opens it (`main.js`). They're plain JavaScript checked by TypeScript through JSDoc
comments; `tsconfig.json` and `globals.d.ts` are for that check and aren't in the download. The tests are in the
portfolio's frontend: `frontend/tests/unit/extension` and `frontend/e2e/extension.spec.ts`.

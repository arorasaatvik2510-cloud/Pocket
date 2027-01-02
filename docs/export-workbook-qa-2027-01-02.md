# Pocketwise workbook acceptance — 2 January 2027

Tested source: feature/private-ledger commit 35f03007c67a2815dfe39d5d8908032bbbe3dcf3;
index.html blob 1ee2634805658b72fa20fab38bf102469c334b81.
Built with Vite 6.4.6 and the exact pinned SheetJS 0.20.3 npm tarball from package.json.
No package-lock.json was available on the tested branch. Build succeeded with a
large-chunk warning (500.82 kB bundled JS). No dependency change was made.
 
Run from repository root after installing the existing dependencies and Playwright
locally, and installing its Chromium browser:
 
    npm run build
    node --test tests/export-functional.test.mjs tests/export-workbook.test.mjs
 
The new test can use PLAYWRIGHT_PATH, CHROMIUM_PATH, POCKETWISE_DIST and QA_OUTPUT_DIR
to use a locally installed browser/toolchain and optionally retain synthetic downloads.
The fixture uses isolated browser contexts, loopback HTTP, and no external requests.

Actual Chromium binary download results: 4/4 passed on a 390x844 viewport.
- INR and USD workbooks: two sheets, real date and numeric cells, currency format,
  current-month cached totals, summary formula strings, literal formula-like text,
  autofilter, and local ledger preserved.
- Empty workbook: headers, zero values and both sheets.
- CSV: UTF-8 BOM and neutralized formula-like text.
Independent openpyxl 3.1.5 parsing of both populated workbooks passed, including
cell types, cached expense totals and currency number formats.
 
This verifies workbook structure and cached values, not actual Excel/LibreOffice
formula recalculation, native mobile operation or production deployment.
No real financial data, transaction services, external upload or paid use.

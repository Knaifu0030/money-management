# Penny — simple money

A visual, friendly money tracker that works like an app on iOS, Android and desktop.
No account, no server: everything stays on the device.

## What it does

- **One big +** — type an amount, tap a picture, done.
- **Home** — what you have, what came in and went out this month, where it went, a monthly limit.
- **Activity** — every entry, searchable, tap to edit or delete (with undo).
- **Insights** — six-month trend, category breakdown, savings rate, and Penny's observations.
- **Export** — a proper PDF report or a formatted Excel workbook (month, year, or everything).
- **Backup export / import** — one JSON file. Importing can add only what is missing or replace everything.
- **Restore points** — automatic safety copies (one per day of use, plus one before any import or
  rollback), kept on the device in IndexedDB, separate from the live data.
- **Repeating entries** — tap 🔁 when adding rent, salary or a subscription and it adds itself
  weekly, monthly or yearly (including any it missed while the app was closed).
- **Your own categories** — add, rename, recolour; set a monthly limit on any spending category.
- **Savings jars** — set money aside for a goal and watch the jar fill.
- **Year in review** — the year's highlights, with a shareable picture that never shows amounts.
- **Extras you switch on in More:** a quick-add bar ("250 coffee"), accounts with transfers
  between them, and an app lock (PIN, plus fingerprint or face where the device supports it).
- **Split with friends (optional)** — start an outing, add who came and each bill, tap who got
  what (or type "pizza 450 ravi me"). Tax, service and tip are spread in proportion. Penny shows
  the fewest payments that settle everyone, and adds only your own share to your spending.
  With an AI key, 📷 reads a receipt into line items.
- **Receipt photos (optional)** — with an AI key set, 📷 in the add screen reads a receipt.
- **Smart import (optional)** — an AI reads a bank statement (PDF, CSV, Excel or photo) and proposes
  entries to review. Off until you add your own API key.
- Works offline, light and dark mode, 30 currencies.

## Run it

It is plain HTML, CSS and JavaScript with no build step. Serve the folder with any static server:

```
python3 -m http.server 8000
```

To use it on a phone it needs to be hosted over HTTPS — GitHub Pages, Netlify, Vercel or
Cloudflare Pages all work by pointing them at the repository root. Then open the link and
choose **Add to Home Screen** (iOS Safari: Share → Add to Home Screen).

## Layout

| Path | What |
| --- | --- |
| `index.html`, `css/styles.css` | Shell and styles |
| `js/app.js` | State, views, add/edit sheet, settings |
| `js/export.js` | PDF and Excel reports (libraries load only when exporting) |
| `js/ai.js` | Optional AI statement import: file reading, masking, provider calls |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA: offline cache, install metadata, icons |
| `vendor/` | jsPDF, jsPDF-AutoTable, ExcelJS, PDF.js and the Outfit font (bundled so everything but the AI call works offline) |

## About the app lock

The lock is a privacy screen: it stops someone who picks up the unlocked phone from opening Penny.
It does not encrypt the stored data. The PIN is kept only as a salted PBKDF2 hash on the device and
is not part of backups. A forgotten PIN cannot be recovered; the only way back in is to erase the
app's data and import a backup file.

## Smart import and your API key

Penny has no server. With Smart import the browser talks directly to the provider you choose:
Anthropic (`/v1/messages`), OpenAI, or any OpenAI-compatible `/chat/completions` endpoint that
allows browser (CORS) requests.

- The key is kept in this browser's storage under its own entry, sent only to that provider, and
  never written into backups or exports. Anyone with access to the unlocked device and browser
  could read it, so use a key with a spending limit.
- Statements are opened on the device. For text-based files, runs of nine or more digits, card
  numbers and email addresses are masked before sending; names, merchants and amounts are sent.
  Photos and scanned PDFs are sent as images, unmasked.
- Nothing is sent before the confirmation screen, and nothing is added before the review screen.
  Entries that match one already in Penny (same amount and direction, within two days) are
  unticked by default.

## Updating safely

App updates replace code only; data lives in the browser's storage and is not touched by a deploy.
Three things keep it that way:

- Stored data carries a format version (`DATA_V` in `js/app.js`). If the data shape ever changes,
  bump it and add a step to `migrate()` so older data is upgraded on load. Keep the storage key
  (`penny.v1`) and the hosting address the same — a new address is a new, empty storage area.
- Data the app cannot fully read is never overwritten silently: the original is saved as a
  restore point that can be downloaded.
- Installed copies (including on iPhone and iPad) look for a new version every time the app is
  opened or brought back to the front. It downloads in the background, then the app reloads itself
  once; if you are in the middle of typing something it shows an **Update** button instead.
  More → "Check for updates" does the same on demand and shows the version you are on.
  Nobody has to delete and re-add the app.

When you change any file, bump `VERSION` in `sw.js` and `APP_V` in `js/app.js` to the same number.
That number changing is what tells installed copies there is something new.

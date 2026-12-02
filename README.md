# Penny — simple money

A visual, friendly money tracker that works like an app on iOS, Android and desktop.
No account, no server: everything stays on the device.

## What it does

- **One big +** — type an amount, tap a picture, done.
- **Home** — what you have, what came in and went out this month, where it went, a monthly limit.
- **Activity** — every entry, searchable, tap to edit or delete (with undo).
- **Insights** — six-month trend, category breakdown, savings rate, and Penny's observations.
- **Export** — a proper PDF report or a formatted Excel workbook (month, year, or everything).
- **Backup / restore** — one JSON file, for moving to a new phone.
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
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA: offline cache, install metadata, icons |
| `vendor/` | jsPDF, jsPDF-AutoTable, ExcelJS (bundled so exports work offline) |

When you change any file, bump `VERSION` in `sw.js` so installed copies pick up the update.

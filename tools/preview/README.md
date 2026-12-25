# Dashboard preview and checks

Runs the dashboard (`..\..\work\index.html`) in headless Chrome against a
pretend database, so a change can be looked at and checked before it is
published. Nothing here reaches Firebase or SafeBoda, except the two
scenarios marked "real" below, which only read.

This folder is outside `work`, so it is never published.

## Once

```
cd C:\Users\jonathan basaki\sayfa_fixed\sayfa\tools\preview
npm install puppeteer-core
```

Chrome is expected at `C:\Program Files\Google\Chrome\Application\chrome.exe`.

## Running

```
node preview.js ..\..\work out <scenario> [width] [height]
node check_scripts.js ..\..\work\index.html
```

Screenshots land in `out\`. `check_scripts.js` syntax-checks every inline
script of the page.

| Scenario | What it does |
|---|---|
| `journey` | When each step happened and who did it: the date column of each table, package details, both statements, the Excel sheets, SafeBoda packages on the road (33 checks) |
| `tables` | Long tables: first screenful, more on scroll, row buttons, the store's tick boxes, live updates, SafeBoda rider names, search (27 checks) |
| `slowyear` | No week, month or year list is downloaded when the page opens; year figures counted from names; a year table says "Loading" until its list arrives (4 checks) |
| `perf` | Times opening each year table with a made-up year of 47,000 records |
| `columns` | Cells under their headings after opening, searching and a live update |
| `open`, `kenya`, `golive`, `shop`, `readonly`, `offline` | Settings → SafeBoda delivery, with a pretend server |
| `real` | The SafeBoda section against the real server (status only, nothing saved) |
| `realmonth` | This month's real records through the tables; prints counts only |
| `recon` | Statements and reports → SafeBoda reconciliation on a made-up day of trips: the overview with a column for each branch, the list behind every figure (all trips, completed, not completed, still out, to check; marked delivered by staff on the other branch), turning the lists to the other branch, the search, the totals by day, the Excel file (the overview, a sheet for each list, the days), the page to print with every list (kept as `out\recon-print.pdf`), other dates, trips from SafeBoda's test server left out, nothing written (42 checks). `reconkenya` is the other branch on show, with the three kinds of trip to look at again, and dates in which it booked nothing (10 checks); `reconone` is a person with one branch, who gets that branch only (2 checks); `reconsub` checks that a sub-admin has no Statements page |
| `reconreal` | The real SafeBoda trips through the reconciliation window; prints the overview and counts only. `RECON_BRANCH=2` to put Kenya on show, `RECON_FROM` / `RECON_TO` for the dates, `RECON_TRIPS=<file>` to use a saved copy of the trips instead of reading the database |
| `stickers` | Sticker designs: the four choices in Settings, saving one, and what the dashboard then prints (kept, not sent to a printer, and drawn into `out\`); the standard sticker byte for byte as before; a seasonal sticker made for the 4 x 6 inch label (border even all round, the standard inside untouched in the middle) and the position setting that moves it across (47 checks). `stickerslabel` lays a full package out for each design, saves the PDFs a printer would get and counts their pages (`STICKER_SHIFT_MM=-3` to see it moved). `stickersold` on a folder holding an older `index.html` keeps that page's standard sticker for `cmp out\stickers-standard.html out\stickers-standard-old.html` |

## SafeBoda reconciliation on the real trips

```
node real_recon.js [url] [branch] [from] [to]
node recon_pdf.js <out.pdf> [saved trips.json] ["YYYY-MM-DD HH:MM"] [from YYYY-MM-DD]
```

`real_recon.js` opens a dashboard page (the live one by default) against the
real database with every write switched off, generates the reconciliation
with a branch on show and two dates, and prints the overview, the lists it
offers and what the reading downloaded. `recon_pdf.js` makes one PDF for
every branch from the day the first went live to now: the overview, then for
each branch all trips and their cost, the list behind every figure and the
totals by day. It is the page the window's Print gives (the same code), with
page numbers. Both only read. The PDF holds customers' names: save it outside
this folder.

## Old page against new page (download)

```
git show <commit>:work/index.html > <some folder>\\index.html
node compare_light.js <that folder> ..\\..\\work [number of packages]
```

Runs the two pages through the same day's work on the same made-up database
(`stub_metered.js`: listeners stay live, `off()` works, name filters filter,
names requests to the database's web address are answered, and every byte the
real server would send is counted). It compares the figures, every table, the
answers of Complete / Return / Complete from store / Delete, the database
afterwards and the writes made, and prints the download of each step for both
pages. `OLD_CACHE=<file>` keeps the old page's run for the day.

## How it works

- `stub_firebase.js` replaces the Firebase SDK with an in-memory database
  seeded in `preview.js` (`SEED`, plus a made-up year when a scenario asks
  for `big`).
- The sign-in is skipped by setting `sessionStorage` before the page loads.
- The service worker is switched off: on a first visit it reloads the page
  once, which cuts a scenario in half.
- The `safeboda` function is replaced by a small pretend one in
  `installMocks`; its password is `preview-pass`.

## Publishing the dashboard

```
cd C:\Users\jonathan basaki\sayfa_fixed\sayfa
firebase deploy --only hosting --project yopersh
```

Bump `CACHE_VERSION` in `work\sw.js` first, and keep a copy of the page in
`..\..\backups\`.

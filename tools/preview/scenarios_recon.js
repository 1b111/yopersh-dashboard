// Statements and reports → SafeBoda reconciliation: the overview (a column
// for each branch), the list behind every figure, the search, the totals by
// day, the Excel file and the page to print, on a made-up day of trips.
// Made-up details only. `reconreal` runs the real trip records through the
// window (read once, kept in memory only) and prints figures, never the
// records. Loaded by scenarios.js.
const fs = require('fs');
const path = require('path');
const check = (name, ok, detail) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + JSON.stringify(detail).slice(0, 900)}`);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

// The trips: branch 1 has seven today (four completed, one of them with no
// handling fee on record, two of them carrying the same package, a cancelled
// one, one taken back, one still out), one last month and one from the days
// of SafeBoda's test server. Branch 2 has the three kinds worth a second look.
function trips(now) {
  const D = ymd(now);
  const L = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 15));
  const utc = (day, hm) => new Date(day + 'T' + hm + ':00+03:00').toISOString();
  const ev = (day, list) => Object.fromEntries(list.map(([status, hm], i) => ['e' + i, { status, timestamp: utc(day, hm), source: 'webhook' }]));
  const rider = { name: 'Peter Okello', phoneNumber: '+256700900000', vehicle: { type: 'bike', sbNumber: 'UFB 204K' } };
  const whole = (day, hm) => ev(day, [['TRIP_REQUESTED', hm], ['DRIVER_ACCEPTED', hm], ['DRIVER_ARRIVED_AT_PICKUP', hm], ['TRIP_STARTED', hm], ['TRIP_ENDED', hm]]);
  const t = (id, o) => Object.assign({
    trackingId: id, branchId: 1, bookedAt: o.day + 'T' + o.hm + ':11.250', createdAt: o.day + 'T' + o.hm + ':11.250', customerName: o.name, staff_id: o.by || 'monica',
    packageIds: o.pk, packages: Object.fromEntries(o.pk.map((p) => [p, { packageId: p, customerName: o.name }])), sofdasOrderIds: o.orders,
    send: { orderId: o.orders.join(','), deliveryStatus: 'undelivered' },
    estimate: { amount: o.amount, currency: o.cur || 'UGX', distanceInMeters: o.m, durationInSeconds: 900, trackingId: id },
    status: o.status, outcome: o.outcome === undefined ? '' : o.outcome, endedAt: o.end ? utc(o.day, o.end) : '', events: o.events || {},
  }, o.more || {});
  const price = (transport, fee, cur) => ({ transport, handlingFee: fee, total: transport + fee, currency: cur || 'UGX', source: 'safeboda_price', at: 'x' });
  const list = [
    t('11111111-aaaa-4000-8000-000000000001', { day: D, hm: '09:10', name: 'Grace Kato', pk: ['AAA11111'], orders: ['50001'], amount: 5000, m: 5230, status: 'TRIP_ENDED', outcome: 'delivered', end: '09:55', events: whole(D, '09:20'), more: { driver: rider, pricing: price(5000, 760) } }),
    t('22222222-aaaa-4000-8000-000000000002', { day: D, hm: '10:00', name: 'Brian Mugisha', pk: ['BBB22222'], orders: ['50002'], amount: 9500, m: 10116, status: 'TRIP_ENDED', outcome: 'delivered', end: '10:50', events: whole(D, '10:05'), more: { driver: rider } }),
    t('33333333-aaaa-4000-8000-000000000003', { day: D, hm: '10:30', name: 'Irene Achieng', pk: ['CCC33333'], orders: ['50003'], amount: 4000, m: 3900, status: 'TRIP_CANCELLED', outcome: 'returned_to_dispatch', end: '10:41', events: ev(D, [['TRIP_REQUESTED', '10:30'], ['DRIVER_ACCEPTED', '10:31'], ['TRIP_CANCELLED', '10:41']]), more: { driver: rider } }),
    t('44444444-aaaa-4000-8000-000000000004', { day: D, hm: '11:00', name: 'Hassan Ssemanda', pk: ['DDD44444'], orders: ['50004'], amount: 3000, m: 1500, status: 'TRIP_REQUESTED', outcome: 'returned_to_dispatch', end: '11:20', events: ev(D, [['TRIP_REQUESTED', '11:00']]), more: { takenBack: { at: 'x', by: 'monica', reason: 'cancel refused' } } }),
    t('55555555-aaaa-4000-8000-000000000005', { day: D, hm: '11:30', name: 'Brian Mugisha', pk: ['BBB22222'], orders: ['50002'], amount: 9500, m: 10116, status: 'TRIP_ENDED', outcome: 'delivered', end: '12:20', events: whole(D, '11:35'), more: { driver: rider, pricing: price(9500, 800) }, by: 'esther' }),
    t('66666666-aaaa-4000-8000-000000000006', { day: D, hm: '12:00', name: 'Lydia Nabirye', pk: ['EEE55555'], orders: ['50005'], amount: 7000, m: 7400, status: 'DRIVER_ACCEPTED', events: ev(D, [['TRIP_REQUESTED', '12:00'], ['DRIVER_ACCEPTED', '12:02']]), more: { driver: rider } }),
    t('77777777-aaaa-4000-8000-000000000007', { day: D, hm: '13:00', name: 'Moses Byaruhanga', pk: ['FFF66666', 'GGG77777'], orders: ['50006', '50007'], amount: 12000, m: 12940, status: 'TRIP_ENDED', outcome: 'delivered', end: '13:58', events: whole(D, '13:05'), more: { driver: rider, pricing: price(12000, 970) } }),
    t('88888888-aaaa-4000-8000-000000000008', { day: L, hm: '14:00', name: 'Patience Auma', pk: ['HHH88888'], orders: ['50008'], amount: 6000, m: 6100, status: 'TRIP_ENDED', outcome: 'delivered', end: '14:40', events: whole(L, '14:05'), more: { driver: rider, pricing: price(6000, 760) } }),
    t('99999999-aaaa-4000-8000-000000000009', { day: '2026-11-05', hm: '15:00', name: 'Test Customer', pk: ['TEST0001'], orders: ['1'], amount: 3000, m: 600, status: 'TRIP_ENDED', outcome: 'delivered', end: '15:10', events: whole('2026-11-05', '15:02') }),
    // branch 2
    t('aaaaaaaa-bbbb-4000-8000-00000000000a', { day: D, hm: '08:00', name: 'Kevin Okello', pk: ['KKK00001'], orders: ['60001'], amount: 230, cur: 'KES', m: 7200, status: 'TRIP_REQUESTED', outcome: 'delivered', end: '17:00', events: ev(D, [['TRIP_REQUESTED', '08:00']]), more: { branchId: 2, closedFromDashboard: { at: 'x', by: 'peter' }, pricing: price(230, 0, 'KES') } }),
    t('bbbbbbbb-bbbb-4000-8000-00000000000b', { day: D, hm: '08:30', name: 'Catherine Namukasa', pk: ['KKK00002'], orders: ['60002'], amount: 830, cur: 'KES', m: 21000, status: 'TRIP_REQUESTED', outcome: 'returned_to_dispatch', end: '08:50', events: ev(D, [['TRIP_REQUESTED', '08:30'], ['DRIVER_ACCEPTED', '08:53'], ['TRIP_STARTED', '09:10'], ['TRIP_ENDED', '09:50']]), more: { branchId: 2, driver: rider, closedFromDashboard: { at: 'x', by: 'peter' } } }),
    t('cccccccc-bbbb-4000-8000-00000000000c', { day: D, hm: '09:00', name: 'David Kato', pk: ['KKK00003'], orders: ['60003'], amount: 440, cur: 'KES', m: 14000, status: 'TRIP_ABORTED', outcome: 'returned_to_dispatch', end: '09:40', events: ev(D, [['TRIP_REQUESTED', '09:00'], ['DRIVER_ACCEPTED', '09:02'], ['TRIP_STARTED', '09:20'], ['TRIP_ABORTED', '09:40']]), more: { branchId: 2, driver: rider } }),
  ];
  return Object.fromEntries(list.map((x) => [x.trackingId, x]));
}

const TRIPS = 'Shoppers/safeboda/trips';
const reads = (page) => page.evaluate((p) => (window.__STUB_READS || []).filter((r) => r === p).length, TRIPS);
const writes = (page) => page.evaluate(() => (window.__STUB_WRITES || []).filter((w) => w.path.includes('safeboda')).length);
const seed = (page, data) => page.evaluate((p, t) => firebase.database().ref(p).set(t), TRIPS, data);
const openIt = async (page, sleep) => {
  await page.evaluate(() => { const t = document.querySelector('.nav-tab[data-tab="statements"]'); if (t) t.click(); });
  await sleep(500);
  await page.evaluate(() => { const c = document.getElementById('sfrCard'); if (c) c.click(); });
  await sleep(400);
};
const press = async (page, sleep, sel, wait = 500) => { await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.click(); }, sel); await sleep(wait); };
const setDates = (page, from, to) => page.evaluate((f, t) => {
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  set('sfrFrom', f); set('sfrTo', t);
}, from, to);
// The overview: its column headings and, for each line, the cells under them.
const over = (page) => page.evaluate(() => {
  const t = document.getElementById('sfrOver');
  if (!t) return null;
  return {
    head: [...t.querySelectorAll('thead th')].slice(1).map((x) => x.textContent),
    lines: Object.fromEntries([...t.querySelectorAll('tbody tr')].map((r) => [r.cells[0].textContent, [...r.cells].slice(1).map((c) => c.textContent)])),
    main: [...t.querySelectorAll('tbody tr.main')].map((r) => r.cells[0].textContent),
  };
});
const segs = (page, attr) => page.evaluate((a) => [...document.querySelectorAll('#sfrOut [' + a + ']')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')), attr);
const rows = (page) => page.evaluate(() => {
  const t = document.getElementById('sfrTable');
  if (!t) return null;
  const head = [...t.querySelectorAll('thead th')].map((x) => x.textContent);
  const body = [...t.querySelectorAll('tbody tr')];
  const total = body.find((r) => r.classList.contains('sfr-total'));
  return {
    head,
    rows: body.filter((r) => r !== total).map((r) => [...r.cells].map((c) => c.innerText.replace(/\s+/g, ' ').trim())),
    cells: [...new Set(body.filter((r) => r !== total).map((r) => r.cells.length))],
    total: total ? [...total.cells].map((c) => c.innerText.replace(/\s+/g, ' ').trim()) : null,
    count: (document.getElementById('sfrCount') || {}).textContent || '',
    bad: (t.innerText.match(/\b(undefined|null|NaN|\[object Object\])\b/g) || []).length,
  };
});
const notes = (page) => page.evaluate(() => [...document.querySelectorAll('#sfrOut .sfr-checks li')].map((l) => l.textContent));
const hint = (page) => page.evaluate(() => [...document.querySelectorAll('#sfrOut .sfr-hint')].map((l) => l.textContent).join(' | '));
const chip = (page) => page.evaluate(() => document.getElementById('sfrBranch').textContent);
const capture = (page) => page.evaluate(() => {
  window.__SFR_XLSX = null; window.__SFR_PRINT = null;
  XLSX.writeFile = (wb, name) => { window.__SFR_XLSX = { name, sheets: wb.SheetNames, data: Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 })])) }; };
  window.open = () => ({ document: { write: (h) => { window.__SFR_PRINT = h; }, close: () => {} } });
});
// The page a browser would print, kept as a PDF and counted.
const printed = async (page, out, name) => {
  const html = await page.evaluate(() => window.__SFR_PRINT);
  if (!html) return { html: '', pages: 0, heads: [] };
  const p = await page.browser().newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.setContent(html, { waitUntil: 'load' });
  await p.setViewport({ width: 1240, height: 900 });
  await p.screenshot({ path: path.join(out, name + '.png') });
  const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(out, name + '.pdf'), pdf);
  const bar = await p.evaluate(() => !!document.querySelector('.sfr-bar button'));
  // the sections, in order, and the overview as the paper shows it
  const heads = await p.evaluate(() => [...document.querySelectorAll('h2')].map((h) => h.childNodes[0].textContent));
  const paper = await p.evaluate(() => { const t = document.querySelector('table.over'); return t ? [...t.rows].map((r) => [...r.cells].map((c) => c.textContent)) : []; });
  await p.close();
  return { html, pages: (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, bar, errors, heads, paper };
};
// a sheet of the Excel file: its heading line, and a column added up for one branch
const sheetOf = (x, name) => {
  const data = (x && x.data[name]) || [];
  const head = data[0] || [];
  const col = (n) => head.indexOf(n);
  const lines = data.slice(1);
  return {
    n: lines.length, head, lines, col,
    sum: (n, branch) => lines.filter((l) => !branch || l[col('Branch')] === branch).reduce((a, l) => a + (Number(l[col(n)]) || 0), 0),
    count: (branch) => lines.filter((l) => l[col('Branch')] === branch).length,
  };
};

module.exports = {
  recon: {
    variant: {},
    steps: async ({ page, shot, sleep }) => {
      const outDir = path.resolve(process.argv[3]);
      const now = new Date();
      const D = ymd(now);
      await sleep(1500);
      await seed(page, trips(now));
      const w0 = await writes(page);
      check('the page reads no SafeBoda trips list on its own', (await reads(page)) === 0, await reads(page));

      await page.evaluate(() => { const t = document.querySelector('.nav-tab[data-tab="statements"]'); if (t) t.click(); });
      await sleep(600);
      const cards = await page.evaluate(() => [...document.querySelectorAll('#statements .statement-card h4')].map((h) => h.textContent));
      check('Statements and reports has a SafeBoda reconciliation card after the two statements', cards.length === 3 && cards[2] === 'SafeBoda reconciliation', cards);
      await shot('card');

      await openIt(page, sleep);
      const first = await page.evaluate(() => ({
        open: getComputedStyle(document.getElementById('sfrModal')).display, branch: document.getElementById('sfrBranch').textContent,
        from: document.getElementById('sfrFrom').value, to: document.getElementById('sfrTo').value,
        buttons: ['sfrExcel', 'sfrPrint'].map((i) => getComputedStyle(document.getElementById(i)).display), on: (document.querySelector('#sfrQuick button.on') || {}).textContent,
      }));
      check('the window opens on this month for the branch on show, nothing read yet, no Excel or Print yet',
        first.open === 'block' && first.branch === 'Uganda' && first.from === D.slice(0, 8) + '01' && first.to === D && first.buttons.every((b) => b === 'none') && first.on === 'This month' && (await reads(page)) === 0, first);

      await press(page, sleep, '#sfrGo', 700);
      check('Generate reads the trips once', (await reads(page)) === 1, await reads(page));

      // the overview
      const o = await over(page);
      const L = o ? o.lines : {};
      check('the overview has a column for each branch with trips, the one on show first', o && o.head.join('|') === 'Uganda (UGX)|Kenya (KES)' && (await chip(page)) === 'Uganda and Kenya', o && o.head);
      check('Trips booked and Completed by SafeBoda', String(L['Trips booked']) === '7,3' && String(L['Completed by SafeBoda']) === '4,1', [L['Trips booked'], L['Completed by SafeBoda']]);
      check('SafeBoda cost adds the completed trips and stands out', String(L['SafeBoda cost']) === '36,000,830' && o.main.join() === 'SafeBoda cost', [L['SafeBoda cost'], o.main]);
      check('Handling fees on record, and Clients pay (price plus fee, the price alone where no fee is on record)', String(L['Handling fees on record']) === '2,530,0' && String(L['Clients pay']) === '38,530,230', [L['Handling fees on record'], L['Clients pay']]);
      check('Not completed, Marked delivered by staff, Still out and Trips to check each have a line', String(L['Not completed (not in the cost)']) === '2,1' && String(L['Marked delivered by staff (not in the cost)']) === '0,1' && String(L['Still out (not in the cost yet)']) === '1,0' && String(L['Trips to check']) === '2,3', L);
      const n = await notes(page);
      check('what to look at again is said for each branch by name', n.length === 4 && /^Uganda: 1 package was carried on more than one completed trip \(2 trips, UGX 19,000 together\)/.test(n[0]) && /^Kenya: 1 trip was marked delivered by staff/.test(n[1]), n);

      // the lists of the branch on show
      const sg = await segs(page, 'data-sfr-show');
      check('there is a list for every figure of this branch', sg.join('|') === 'All 7*|Completed 4|Not completed 2|Still out 1|To check 2', sg);
      check('with two branches the lists can be turned to the other one', (await segs(page, 'data-sfr-branch')).join('|') === 'Uganda*|Kenya', await segs(page, 'data-sfr-branch'));
      let r = await rows(page);
      check('All: every trip, oldest first, cells under their headings', r.rows.length === 7 && r.cells.length === 1 && r.cells[0] === r.head.length && r.bad === 0 && /09:10$/.test(r.rows[0][0]) && /13:00$/.test(r.rows[6][0]), { n: r.rows.length, cells: r.cells, head: r.head.length, bad: r.bad });
      check('a completed trip shows its price, fee, client total and who booked it', r.rows[0][1] === '11111111' && r.rows[0][2] === 'Grace Kato' && r.rows[0][3] === 'AAA11111' && r.rows[0][4] === '50001' && r.rows[0][5] === '5.2' && r.rows[0][6] === '5,000' && r.rows[0][7] === '760' && r.rows[0][8] === '5,760' && r.rows[0][9] === 'Completed' && r.rows[0][10] === 'monica', r.rows[0]);
      check('no fee on record says so and the client total is the price', r.rows[1][7] === 'not recorded' && r.rows[1][8] === '9,500' && /^Completed Package BBB22222 was also carried on completed trip 55555555/.test(r.rows[1][9]), r.rows[1]);
      check('a cancelled trip has its quote in brackets and no client total', r.rows[2][6] === '(4,000)' && r.rows[2][7] === '' && r.rows[2][8] === '' && r.rows[2][9] === 'Cancelled, rider on the way', r.rows[2]);
      check('a trip taken back and one still out say so', r.rows[3][9] === 'Taken back by staff, no rider' && r.rows[5][9] === 'Rider coming to the shop' && r.rows[5][6] === '(7,000)', [r.rows[3], r.rows[5]]);
      check('two packages and two orders on one trip are both shown', r.rows[6][3] === 'FFF66666, GGG77777' && r.rows[6][4] === '50006, 50007', r.rows[6]);
      check('the last line of All is the cost, the fees and what the clients pay', r.total && r.total[0] === '7 trips, 4 completed, UGX' && r.total[1] === '36,000' && r.total[2] === '2,530' && r.total[3] === '38,530' && r.count === '7 trips', r.total);
      await shot('window');
      await shot('window-box', '#sfrModal .modal-content');
      // the lists, further down the window
      await page.evaluate(() => { const b = document.querySelector('#sfrOut [data-sfr-show]'); if (b) b.scrollIntoView({ block: 'start' }); });
      await sleep(200);
      await shot('lists');
      await page.evaluate(() => { const o = document.getElementById('sfrOver'); if (o) o.scrollIntoView({ block: 'center' }); });

      await press(page, sleep, '[data-sfr-show="completed"]');
      r = await rows(page);
      check('Completed: the four, adding up to the SafeBoda cost', r.rows.length === 4 && r.rows.every((x) => /^Completed/.test(x[9])) && r.total[0] === '4 trips, UGX' && r.total[1] === '36,000' && r.count === '4 of 7 trips', { n: r.rows.length, total: r.total, count: r.count });
      await press(page, sleep, '[data-sfr-show="notdone"]');
      r = await rows(page);
      check('Not completed: the cancelled and the taken back, their quotes added in brackets, nothing for the client', r.rows.length === 2 && r.total[0] === '2 trips, UGX' && r.total[1] === '(7,000)' && r.total[2] === '' && r.total[3] === '', { n: r.rows.length, total: r.total });
      await press(page, sleep, '[data-sfr-show="open"]');
      r = await rows(page);
      check('Still out: the one trip not finished yet', r.rows.length === 1 && r.rows[0][9] === 'Rider coming to the shop' && r.total[1] === '(7,000)', { n: r.rows.length, total: r.total });
      await press(page, sleep, '[data-sfr-show="check"]');
      r = await rows(page);
      check('To check: the two trips that carried the same package', r.rows.length === 2 && r.rows.every((x) => x[3] === 'BBB22222') && r.total[1] === '19,000', { n: r.rows.length, total: r.total });
      await press(page, sleep, '[data-sfr-show="all"]');
      await page.type('#sfrSearch', 'grace');
      await sleep(300);
      r = await rows(page);
      const focus = await page.evaluate(() => document.activeElement && document.activeElement.id);
      check('search finds a customer and keeps the typing place', r.rows.length === 1 && r.rows[0][2] === 'Grace Kato' && r.total[0] === '1 trip, UGX' && r.total[1] === '5,000' && focus === 'sfrSearch', { n: r.rows.length, focus, total: r.total });
      await page.evaluate(() => { const s = document.getElementById('sfrSearch'); s.value = 'zzzz'; s.dispatchEvent(new Event('input', { bubbles: true })); });
      await sleep(200);
      r = await rows(page);
      check('a search with no match says so', r.rows.length === 1 && r.rows[0][0] === 'No trip matches.' && !r.total, r);
      await page.evaluate(() => { const s = document.getElementById('sfrSearch'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); });

      await press(page, sleep, '[data-sfr-view="days"]');
      r = await rows(page);
      check('By day gives one line for the day and the same totals', r.rows.length === 1 && r.rows[0][1] === '7' && r.rows[0][2] === '4' && r.rows[0][3] === '36,000' && r.rows[0][4] === '2,530' && r.rows[0][5] === '38,530' && r.rows[0][6] === '2' && r.rows[0][8] === '2' && r.total && r.total[3] === '36,000' && r.count === '1 day with trips', r);
      await shot('days-box', '#sfrModal .modal-content');
      await press(page, sleep, '[data-sfr-view="trips"]');

      // the other branch's lists, without leaving the window
      await press(page, sleep, '[data-sfr-branch="2"]');
      r = await rows(page);
      const sk = await segs(page, 'data-sfr-show');
      check('turned to the other branch: its lists and its trips, the overview unchanged', sk.join('|') === 'All 3*|Completed 1|Not completed 1|Marked by staff 1|To check 3' && r.rows.length === 3 && r.total[0] === '3 trips, 1 completed, KES' && r.total[1] === '830' && r.total[2] === '0' && r.total[3] === '230' && String((await over(page)).lines['SafeBoda cost']) === '36,000,830' && (await reads(page)) === 1, { sk, total: r.total });
      await press(page, sleep, '[data-sfr-show="byhand"]');
      r = await rows(page);
      check('Marked by staff: the trip staff completed by hand, its quote in brackets, the client still pays', r.rows.length === 1 && r.rows[0][6] === '(230)' && r.rows[0][8] === '230' && r.total[1] === '(230)' && r.total[3] === '230', { rows: r.rows, total: r.total });
      await shot('kenya-lists-box', '#sfrModal .modal-content');
      await press(page, sleep, '[data-sfr-branch="1"]');

      // Excel and the page to print: the overview and every list, for both branches
      await capture(page);
      await press(page, sleep, '#sfrExcel');
      const x = await page.evaluate(() => window.__SFR_XLSX);
      const sv = (label) => { const row = x && x.data.Summary.find((a) => a[0] === label); return row ? row.slice(1) : undefined; };
      check('Excel: the overview, a sheet for each list and the days; named for the branches and the dates', x && x.sheets.join() === 'Summary,All trips,Completed,Not completed,Marked by staff,Still out,To check,By day' && x.name === `safeboda_reconciliation_Uganda_Kenya_${D.slice(0, 8)}01_to_${D}.xlsx`, x && { name: x.name, sheets: x.sheets });
      check('Excel summary is the overview, a column for each branch, as numbers', x && String(x.data.Summary.find((a) => a[1] === 'Uganda (UGX)')) === ',Uganda (UGX),Kenya (KES)' && String(sv('Trips booked')) === '7,3' && String(sv('Completed by SafeBoda')) === '4,1' && sv('SafeBoda cost')[0] === 36000 && sv('SafeBoda cost')[1] === 830 && String(sv('Handling fees on record')) === '2530,0' && String(sv('Clients pay')) === '38530,230' && String(sv('Not completed (not in the cost)')) === '2,1' && String(sv('Branches')) === 'Uganda and Kenya' && String(sv('Made by')) === 'Amina Nakato', x && x.data.Summary.slice(0, 20));
      const A = sheetOf(x, 'All trips'), C = sheetOf(x, 'Completed'), N = sheetOf(x, 'Not completed'), H = sheetOf(x, 'Marked by staff'), O = sheetOf(x, 'Still out'), K = sheetOf(x, 'To check'), Dy = sheetOf(x, 'By day');
      check('Excel All trips: a line per trip of both branches, the whole trip number, amounts as numbers that add up for each branch', A.n === 10 && A.count('Uganda') === 7 && A.count('Kenya') === 3 && A.lines[0][A.col('Trip ID')] === '11111111-aaaa-4000-8000-000000000001' && A.lines[0][A.col('Currency')] === 'UGX' && A.sum('SafeBoda cost (completed trips)', 'Uganda') === 36000 && A.sum('SafeBoda cost (completed trips)', 'Kenya') === 830 && A.sum('SafeBoda price (quoted)', 'Uganda') === 50000 && A.sum('Client pays', 'Uganda') === 38530 && A.sum('Handling fee', 'Uganda') === 2530 && A.lines[0][A.col('Rider')] === 'Peter Okello' && A.lines[0][A.col('Ended')] === D + ' 09:55', A.lines.slice(0, 2));
      check('Excel: each list sheet holds its trips and adds up to its figure', C.n === 5 && C.sum('SafeBoda cost (completed trips)', 'Uganda') === 36000 && N.n === 3 && N.sum('SafeBoda price (quoted)', 'Uganda') === 7000 && N.sum('SafeBoda cost (completed trips)') === 0 && H.n === 1 && H.lines[0][H.col('Branch')] === 'Kenya' && O.n === 1 && K.n === 5, { C: C.n, N: N.n, H: H.n, O: O.n, K: K.n });
      check('Excel by day: a line for each branch\'s day with its totals', Dy.n === 2 && Dy.lines[0][Dy.col('Branch')] === 'Uganda' && Dy.lines[0][Dy.col('Date')] === D && Dy.lines[0][Dy.col('SafeBoda cost')] === 36000 && Dy.lines[1][Dy.col('SafeBoda cost')] === 830, Dy.lines);
      await press(page, sleep, '#sfrPrint');
      const pr = await printed(page, outDir, 'recon-print');
      check('Print: the overview first, as on the screen', pr.paper.length === 10 && String(pr.paper[0]) === ',Uganda (UGX),Kenya (KES)' && String(pr.paper[3]) === 'SafeBoda cost,36,000,830' && pr.heads[0] === 'Overview', pr.paper);
      check('Print: then every list of each branch and its days, in order', pr.heads.join('|') === 'Overview|All trips and their cost, Uganda|Completed trips, Uganda|Trips not completed, Uganda|Trips still out, Uganda|Trips to check, Uganda|Totals by day, Uganda|All trips and their cost, Kenya|Completed trips, Kenya|Trips not completed, Kenya|Trips marked delivered by staff, Kenya|Trips to check, Kenya|Totals by day, Kenya', pr.heads);
      check('Print: lays out on paper with a Print button, who made it, and no stray words', pr.pages >= 1 && pr.bar && !pr.errors.length && /Amina Nakato/.test(pr.html) && (pr.html.match(/class="mono">11111111</g) || []).length === 2 && !/undefined|NaN|\[object/.test(pr.html), { pages: pr.pages, bar: pr.bar, errors: pr.errors });

      // other dates
      await press(page, sleep, '[data-range="today"]', 700);
      const ot = await over(page);
      check('Today reads again and gives the same day', String(ot.lines['SafeBoda cost']) === '36,000,830' && (await reads(page)) === 2 && (await page.evaluate(() => document.querySelector('#sfrQuick button.on').textContent)) === 'Today', ot.lines['SafeBoda cost']);
      await press(page, sleep, '[data-range="lastmonth"]', 700);
      const ol = await over(page);
      r = await rows(page);
      check('Last month: only the branch that had a trip is in the overview, with that trip', ol.head.join() === 'Uganda (UGX)' && String(ol.lines['SafeBoda cost']) === '6,000' && String(ol.lines['Handling fees on record']) === '760' && String(ol.lines['Clients pay']) === '6,760' && String(ol.lines['Not completed (not in the cost)']) === '0' && !('Trips to check' in ol.lines) && r.rows.length === 1 && r.rows[0][3] === 'HHH88888' && (await segs(page, 'data-sfr-branch')).length === 0 && (await notes(page)).length === 0, { ol, n: r.rows.length });
      await setDates(page, '2026-11-09', '2026-11-01');
      const quick = await page.evaluate(() => !!document.querySelector('#sfrQuick button.on'));
      await press(page, sleep, '#sfrGo', 700);
      const h = await hint(page);
      const d2 = await page.evaluate(() => [document.getElementById('sfrFrom').value, document.getElementById('sfrTo').value, ['sfrExcel', 'sfrPrint'].map((i) => getComputedStyle(document.getElementById(i)).display).join()]);
      check('dates the wrong way round are turned; trips from the test server are left out and said so; nothing to export', !quick && d2[0] === '2026-11-01' && d2[1] === '2026-11-09' && d2[2] === 'none,none' && /No SafeBoda trips were booked for Uganda from 1 Nov 2026 to 9 Nov 2026\. 1 trip on SafeBoda's test server is left out\./.test(h), { h, d2, quick });
      await setDates(page, '', D);
      await press(page, sleep, '#sfrGo', 400);
      check('a missing date is asked for, nothing read', (await reads(page)) === 4, await reads(page));
      check('the reconciliation writes nothing', (await writes(page)) === w0, { before: w0, after: await writes(page) });
      await press(page, sleep, '#sfrClose', 200);
      check('Close closes', (await page.evaluate(() => getComputedStyle(document.getElementById('sfrModal')).display)) === 'none');
    },
  },

  // The other branch on show: it comes first, with the three kinds to look at again.
  reconkenya: {
    variant: { branch: 2 },
    steps: async ({ page, shot, sleep }) => {
      const outDir = path.resolve(process.argv[3]);
      await sleep(1500);
      await seed(page, trips(new Date()));
      await openIt(page, sleep);
      check('the window names the branch on show', (await chip(page)) === 'Kenya');
      await press(page, sleep, '#sfrGo', 700);
      const o = await over(page);
      check('the branch on show is the first column and its lists are the ones shown', o.head.join('|') === 'Kenya (KES)|Uganda (UGX)' && (await chip(page)) === 'Kenya and Uganda' && (await segs(page, 'data-sfr-branch')).join('|') === 'Kenya*|Uganda', o.head);
      check('its own trips, in its currency', String(o.lines['Trips booked']) === '3,7' && String(o.lines['Completed by SafeBoda']) === '1,4' && String(o.lines['SafeBoda cost']) === '830,36,000', o.lines);
      check('a trip marked delivered by staff counts for the client, not for SafeBoda', String(o.lines['Clients pay']) === '230,38,530' && String(o.lines['Handling fees on record']) === '0,2,530' && String(o.lines['Marked delivered by staff (not in the cost)']) === '1,0' && String(o.lines['Not completed (not in the cost)']) === '1,2', o.lines);
      const n = (await notes(page)).filter((x) => /^Kenya: /.test(x));
      check('the three kinds to look at again are each explained', n.length === 3 && /^Kenya: 1 trip was marked delivered by staff .*\(quoted KES 230\)\. Not in the SafeBoda cost/.test(n[0]) && /^Kenya: 1 trip was completed by a SafeBoda rider after staff had taken the packages back to dispatch \(KES 830\)\. In the SafeBoda cost\./.test(n[1]) && /^Kenya: 1 trip stopped after the rider had picked the packages up \(quoted KES 440\)/.test(n[2]), n);
      const r = await rows(page);
      check('each of them says what happened on its line', r.rows.length === 3 && /^Marked delivered by staff, no SafeBoda rider SafeBoda never reported/.test(r.rows[0][9]) && r.rows[0][6] === '(230)' && r.rows[0][8] === '230'
        && /^Completed after staff took it back/.test(r.rows[1][9]) && r.rows[1][6] === '830' && r.rows[1][8] === ''
        && /^Stopped by SafeBoda The rider had picked/.test(r.rows[2][9]) && r.rows[2][6] === '(440)', r.rows);
      check('there is a list for each', (await segs(page, 'data-sfr-show')).join('|') === 'All 3*|Completed 1|Not completed 1|Marked by staff 1|To check 3', await segs(page, 'data-sfr-show'));
      await shot('kenya-box', '#sfrModal .modal-content');
      await capture(page);
      await press(page, sleep, '#sfrPrint');
      const pr = await printed(page, outDir, 'recon-print-kenya');
      check('the printed page starts with this branch and carries the same notes', pr.pages >= 1 && String(pr.paper[0]) === ',Kenya (KES),Uganda (UGX)' && pr.heads[1] === 'All trips and their cost, Kenya' && /To check against SafeBoda's statement/.test(pr.html) && /marked delivered by staff/.test(pr.html), { pages: pr.pages, heads: pr.heads.slice(0, 3) });
      // dates in which the branch on show booked nothing while another branch did
      await press(page, sleep, '[data-range="lastmonth"]', 700);
      const ol = await over(page);
      const empty = await page.evaluate(() => document.getElementById('sfrTable').innerText.trim());
      check('the branch on show with no trips in the dates keeps its column and says so; the other branch can be turned to', ol.head.join('|') === 'Kenya (KES)|Uganda (UGX)' && String(ol.lines['Trips booked']) === '0,1' && String(ol.lines['SafeBoda cost']) === '0,6,000' && empty === 'No SafeBoda trips were booked for Kenya in these dates.' && (await segs(page, 'data-sfr-branch')).join('|') === 'Kenya*|Uganda', { ol, empty });
      await press(page, sleep, '[data-sfr-branch="1"]');
      const ru = await rows(page);
      check('turned to the other branch: its trip', ru.rows.length === 1 && ru.rows[0][3] === 'HHH88888' && ru.total[1] === '6,000', ru);
    },
  },

  // A person with one branch only sees that branch, whatever the others booked.
  reconone: {
    variant: {},
    steps: async ({ page, sleep }) => {
      const outDir = path.resolve(process.argv[3]);
      await sleep(1500);
      await seed(page, trips(new Date()));
      await page.evaluate(() => { currentUserBranches = [1]; });
      await openIt(page, sleep);
      await press(page, sleep, '#sfrGo', 700);
      const o = await over(page);
      check('one branch: one column, no turning to another branch', o.head.join() === 'Uganda (UGX)' && String(o.lines['SafeBoda cost']) === '36,000' && (await chip(page)) === 'Uganda' && (await segs(page, 'data-sfr-branch')).length === 0 && (await notes(page)).every((x) => !/^(Uganda|Kenya): /.test(x)), { head: o.head, notes: await notes(page) });
      await capture(page);
      await press(page, sleep, '#sfrExcel');
      await press(page, sleep, '#sfrPrint');
      const x = await page.evaluate(() => window.__SFR_XLSX);
      const pr = await printed(page, outDir, 'recon-print-one');
      const A = sheetOf(x, 'All trips');
      check('its Excel file and printed page hold that branch only', A.n === 7 && A.count('Kenya') === 0 && /_Uganda_\d{4}/.test(x.name) && !x.sheets.includes('Marked by staff') && !/Kenya/.test(pr.html) && pr.heads.join('|') === 'Overview|All trips and their cost, Uganda|Completed trips, Uganda|Trips not completed, Uganda|Trips still out, Uganda|Trips to check, Uganda|Totals by day, Uganda', { n: A.n, name: x.name, sheets: x.sheets, heads: pr.heads });
    },
  },

  // Who can reach it: the Statements page is not shown to a sub-admin (unchanged rule).
  reconsub: {
    variant: { role: 'sub_admin' },
    steps: async ({ page, sleep }) => {
      await sleep(1500);
      const tab = await page.evaluate(() => getComputedStyle(document.querySelector('.nav-tab[data-tab="statements"]')).display);
      check('a sub-admin has no Statements page, so no reconciliation', tab === 'none', tab);
    },
  },

  // The real trips through the window. Figures only.
  //   RECON_TRIPS=<saved trips.json> to use a copy instead of reading the database.
  reconreal: {
    variant: { branch: Number(process.env.RECON_BRANCH || 1) },
    steps: async ({ page, shot, sleep }) => {
      const outDir = path.resolve(process.argv[3]);
      const data = process.env.RECON_TRIPS
        ? JSON.parse(fs.readFileSync(process.env.RECON_TRIPS, 'utf8'))
        : await (await fetch('https://kias-4c883-default-rtdb.firebaseio.com/Shoppers/safeboda/trips.json')).json();
      console.log('real trips:', Object.keys(data).length);
      await sleep(1500);
      await seed(page, data);
      await openIt(page, sleep);
      await setDates(page, process.env.RECON_FROM || '2026-11-01', process.env.RECON_TO || ymd(new Date()));
      const t0 = Date.now();
      await press(page, sleep, '#sfrGo', 1500);
      const o = await over(page);
      console.log(['', ...o.head].join(' | '));
      Object.entries(o.lines).forEach(([k, v]) => console.log([k, ...v].join(' | ')));
      const r = await rows(page);
      console.log('lists', (await segs(page, 'data-sfr-show')).join(', '), '| rows', r.rows.length, 'cells', JSON.stringify(r.cells), 'head', r.head.length, 'bad words', r.bad, 'total', JSON.stringify(r.total), 'ms', Date.now() - t0);
      console.log('notes', (await notes(page)).length);
      if (process.env.RECON_SHOTS) { await shot('real-top'); }
      await capture(page);
      await press(page, sleep, '#sfrExcel', 1200);
      const x = await page.evaluate(() => window.__SFR_XLSX && { name: window.__SFR_XLSX.name, sheets: window.__SFR_XLSX.sheets.map((n) => n + ' ' + (window.__SFR_XLSX.data[n].length - (n === 'Summary' ? 0 : 1))) });
      console.log('excel', JSON.stringify(x));
      await press(page, sleep, '#sfrPrint', 1200);
      const pr = await printed(page, outDir, 'recon-real-print-' + (process.env.RECON_BRANCH || 1));
      console.log('print pages', pr.pages, 'errors', pr.errors.length, 'bad words', (pr.html.match(/undefined|NaN|\[object/g) || []).length, '| sections', pr.heads.length);
    },
  },
};

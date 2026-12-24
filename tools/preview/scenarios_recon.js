// Statements and reports → SafeBoda reconciliation: the figures for a made-up
// day of trips, the filters, the search, the list by day, the Excel file and
// the page to print, for both branches. Made-up details only. `reconreal`
// runs the real trip records through the window (read once, kept in memory
// only) and prints figures, never the records. Loaded by scenarios.js.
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
const tiles = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#sfrOut .sfr-tile')].map((t) => [t.querySelector('span').textContent, { value: t.querySelector('b').textContent, sub: t.querySelector('em').textContent }])));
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
const capture = (page) => page.evaluate(() => {
  window.__SFR_XLSX = null; window.__SFR_PRINT = null;
  XLSX.writeFile = (wb, name) => { window.__SFR_XLSX = { name, sheets: wb.SheetNames, data: Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 })])) }; };
  window.open = () => ({ document: { write: (h) => { window.__SFR_PRINT = h; }, close: () => {} } });
});
// The page a browser would print, kept as a PDF and counted.
const printed = async (page, out, name) => {
  const html = await page.evaluate(() => window.__SFR_PRINT);
  if (!html) return { html: '', pages: 0 };
  const p = await page.browser().newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.setContent(html, { waitUntil: 'load' });
  await p.setViewport({ width: 1240, height: 900 });
  await p.screenshot({ path: path.join(out, name + '.png') });
  const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(out, name + '.pdf'), pdf);
  const bar = await p.evaluate(() => !!document.querySelector('.sfr-bar button'));
  await p.close();
  return { html, pages: (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, bar, errors };
};

module.exports = {
  recon: {
    variant: {},
    steps: async ({ page, shot, sleep }) => {
      const outDir = path.resolve(process.argv[3]);
      const now = new Date();
      const D = ymd(now), L = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 15));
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
      const t = await tiles(page);
      // 1st of the month: last month's trip is not in "this month"; any other day it is not either (it is on the 15th of last month)
      check('SafeBoda cost adds the four completed trips', t['SafeBoda cost'] && t['SafeBoda cost'].value === 'UGX36,000' && /^4 completed trips/.test(t['SafeBoda cost'].sub), t['SafeBoda cost']);
      check('Handling fees add what is on record and say one delivery has none', t['Handling fees'].value === 'UGX2,530' && t['Handling fees'].sub === 'Recorded on 3 of 4 deliveries', t['Handling fees']);
      check('Clients pay is price plus fee, the price alone where no fee is on record', t['Clients pay'].value === 'UGX38,530' && /4 deliveries/.test(t['Clients pay'].sub), t['Clients pay']);
      check('Trips booked counts all seven and says how they went', t['Trips booked'].value === '7' && t['Trips booked'].sub === '4 completed, 2 not completed, 1 still out', t['Trips booked']);
      check('Not completed gives the quotes that are left out of the cost', t['Not completed'].value === '2' && t['Not completed'].sub === 'Quoted UGX 7,000, not in the cost', t['Not completed']);
      const n = await notes(page);
      check('a package carried on two completed trips is pointed out', n.length === 1 && /^1 package was carried on more than one completed trip \(2 trips, UGX 19,000 together\)/.test(n[0]), n);
      let r = await rows(page);
      check('every trip is listed, oldest first, cells under their headings', r.rows.length === 7 && r.cells.length === 1 && r.cells[0] === r.head.length && r.bad === 0 && /09:10$/.test(r.rows[0][0]) && /13:00$/.test(r.rows[6][0]), { n: r.rows.length, cells: r.cells, head: r.head.length, bad: r.bad });
      check('a completed trip shows its price, fee, client total and who booked it', r.rows[0][1] === '11111111' && r.rows[0][2] === 'Grace Kato' && r.rows[0][3] === 'AAA11111' && r.rows[0][4] === '50001' && r.rows[0][5] === '5.2' && r.rows[0][6] === '5,000' && r.rows[0][7] === '760' && r.rows[0][8] === '5,760' && r.rows[0][9] === 'Completed' && r.rows[0][10] === 'monica', r.rows[0]);
      check('no fee on record says so and the client total is the price', r.rows[1][7] === 'not recorded' && r.rows[1][8] === '9,500' && /^Completed Package BBB22222 was also carried on completed trip 55555555/.test(r.rows[1][9]), r.rows[1]);
      check('a cancelled trip has its quote in brackets and no client total', r.rows[2][6] === '(4,000)' && r.rows[2][7] === '' && r.rows[2][8] === '' && r.rows[2][9] === 'Cancelled, rider on the way', r.rows[2]);
      check('a trip taken back and one still out say so', r.rows[3][9] === 'Taken back by staff, no rider' && r.rows[5][9] === 'Rider coming to the shop' && r.rows[5][6] === '(7,000)', [r.rows[3], r.rows[5]]);
      check('two packages and two orders on one trip are both shown', r.rows[6][3] === 'FFF66666, GGG77777' && r.rows[6][4] === '50006, 50007', r.rows[6]);
      check('the last line adds what is shown', r.total && /^7 trips shown, 4 completed, UGX$/.test(r.total[0]) && r.total[1] === '36,000' && r.total[2] === '2,530' && r.total[3] === '38,530' && r.count === '7 trips', r.total);
      await shot('window');
      await shot('window-box', '#sfrModal .modal-content');

      await press(page, sleep, '[data-sfr-show="completed"]');
      r = await rows(page);
      check('Completed shows the four', r.rows.length === 4 && r.rows.every((x) => /^Completed/.test(x[9])) && r.total[1] === '36,000' && r.count === '4 of 7 trips', { n: r.rows.length, count: r.count });
      await press(page, sleep, '[data-sfr-show="notdone"]');
      r = await rows(page);
      check('Not completed shows the cancelled, the taken back and the one still out, cost nil', r.rows.length === 3 && r.total[1] === '0' && r.total[3] === '0', { n: r.rows.length, total: r.total });
      await press(page, sleep, '[data-sfr-show="check"]');
      r = await rows(page);
      check('To check shows the two trips that carried the same package', r.rows.length === 2 && r.rows.every((x) => x[3] === 'BBB22222') && r.total[1] === '19,000', { n: r.rows.length, total: r.total });
      await press(page, sleep, '[data-sfr-show="all"]');
      await page.type('#sfrSearch', 'grace');
      await sleep(300);
      r = await rows(page);
      const focus = await page.evaluate(() => document.activeElement && document.activeElement.id);
      check('search finds a customer and keeps the typing place', r.rows.length === 1 && r.rows[0][2] === 'Grace Kato' && r.total[1] === '5,000' && focus === 'sfrSearch', { n: r.rows.length, focus });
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

      // Excel and the page to print
      await capture(page);
      await press(page, sleep, '#sfrExcel');
      const x = await page.evaluate(() => window.__SFR_XLSX);
      const sv = (label) => { const row = x && x.data.Summary.find((a) => a[0] === label); return row ? row[1] : undefined; };
      check('Excel: three sheets, named for the branch and the dates', x && x.sheets.join() === 'Summary,By day,Trips' && x.name === `safeboda_reconciliation_Uganda_${D.slice(0, 8)}01_to_${D}.xlsx`, x && { name: x.name, sheets: x.sheets });
      check('Excel summary holds the same figures', x && sv('Trips booked') === 7 && sv('Completed by SafeBoda') === 4 && sv('SafeBoda cost (completed trips)') === 36000 && sv('Handling fees recorded') === 2530 && sv('Clients pay') === 38530 && sv('Not completed') === 2 && sv('Still out') === 1 && sv('Branch') === 'Uganda' && sv('Made by') === 'Amina Nakato', x && x.data.Summary.slice(0, 22));
      const th = x ? x.data.Trips[0] : [];
      const col = (name) => th.indexOf(name);
      const tsum = (name) => x.data.Trips.slice(1).reduce((a, row) => a + (Number(row[col(name)]) || 0), 0);
      check('Excel trips: a line per trip with the whole trip number, amounts as numbers that add up', x && x.data.Trips.length === 8 && x.data.Trips[1][col('Trip ID')] === '11111111-aaaa-4000-8000-000000000001' && tsum('SafeBoda cost (completed trips)') === 36000 && tsum('SafeBoda price (quoted)') === 50000 && tsum('Client pays') === 38530 && tsum('Handling fee') === 2530 && x.data.Trips[1][col('Rider')] === 'Peter Okello' && x.data.Trips[1][col('Ended')] === D + ' 09:55', x && x.data.Trips.slice(0, 3));
      check('Excel by day: the day and its totals', x && x.data['By day'].length === 2 && x.data['By day'][1][0] === D && x.data['By day'][1][3] === 36000, x && x.data['By day']);
      await press(page, sleep, '#sfrPrint');
      const pr = await printed(page, outDir, 'recon-print');
      check('Print opens a page with the figures, every trip, a Print button, and it lays out on paper', pr.pages >= 1 && pr.bar && !pr.errors.length && /SafeBoda reconciliation/.test(pr.html) && />36,000</.test(pr.html) && (pr.html.match(/class="mono">[0-9a-f]{8}</g) || []).length >= 7 && /Trips to check/.test(pr.html) && /Amina Nakato/.test(pr.html) && !/undefined|NaN|\[object/.test(pr.html), { pages: pr.pages, bar: pr.bar, errors: pr.errors });

      // other dates
      await press(page, sleep, '[data-range="today"]', 700);
      const tt = await tiles(page);
      check('Today reads again and gives the same day', tt['SafeBoda cost'].value === 'UGX36,000' && (await reads(page)) === 2 && (await page.evaluate(() => document.querySelector('#sfrQuick button.on').textContent)) === 'Today', tt['SafeBoda cost']);
      await press(page, sleep, '[data-range="lastmonth"]', 700);
      const tl = await tiles(page);
      r = await rows(page);
      check('Last month gives last month\'s trip only', tl['SafeBoda cost'].value === 'UGX6,000' && tl['Handling fees'].value === 'UGX760' && tl['Handling fees'].sub === 'On 1 delivery' && tl['Clients pay'].value === 'UGX6,760' && r.rows.length === 1 && r.rows[0][3] === 'HHH88888' && tl['Not completed'].sub === 'Every trip went through', { tl, n: r.rows.length });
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

  // The other branch: its own trips, its own currency, the three kinds to look at again.
  reconkenya: {
    variant: { branch: 2 },
    steps: async ({ page, shot, sleep }) => {
      const outDir = path.resolve(process.argv[3]);
      await sleep(1500);
      await seed(page, trips(new Date()));
      await openIt(page, sleep);
      check('the window names the other branch', (await page.evaluate(() => document.getElementById('sfrBranch').textContent)) === 'Kenya');
      await press(page, sleep, '#sfrGo', 700);
      const t = await tiles(page);
      check('only that branch\'s trips, in its currency', t['Trips booked'].value === '3' && t['Trips booked'].sub === '1 completed, 1 not completed, 1 marked delivered by staff' && t['SafeBoda cost'].value === 'KES830', t);
      check('a trip marked delivered by staff counts for the client, not for SafeBoda', t['Clients pay'].value === 'KES230' && t['Handling fees'].value === 'KES0' && t['Handling fees'].sub === 'On 1 delivery' && t['Not completed'].sub === 'Quoted KES 440, not in the cost', t);
      const n = await notes(page);
      check('the three kinds to look at again are each explained', n.length === 3 && /^1 trip was marked delivered by staff .*\(quoted KES 230\)\. Not in the SafeBoda cost/.test(n[0]) && /^1 trip was completed by a SafeBoda rider after staff had taken the packages back to dispatch \(KES 830\)\. In the SafeBoda cost\./.test(n[1]) && /^1 trip stopped after the rider had picked the packages up \(quoted KES 440\)/.test(n[2]), n);
      const r = await rows(page);
      check('each of them says what happened on its line', r.rows.length === 3 && /^Marked delivered by staff, no SafeBoda rider SafeBoda never reported/.test(r.rows[0][9]) && r.rows[0][6] === '(230)' && r.rows[0][8] === '230'
        && /^Completed after staff took it back/.test(r.rows[1][9]) && r.rows[1][6] === '830' && r.rows[1][8] === ''
        && /^Stopped by SafeBoda The rider had picked/.test(r.rows[2][9]) && r.rows[2][6] === '(440)', r.rows);
      check('To check lists all three', (await page.evaluate(() => (document.querySelector('[data-sfr-show="check"]') || {}).textContent)) === 'To check 3');
      await shot('kenya-box', '#sfrModal .modal-content');
      await capture(page);
      await press(page, sleep, '#sfrPrint');
      const pr = await printed(page, outDir, 'recon-print-kenya');
      check('the printed page carries the same notes', pr.pages >= 1 && /To check against SafeBoda's statement/.test(pr.html) && /marked delivered by staff/.test(pr.html) && />830</.test(pr.html), { pages: pr.pages });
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
      const t = await tiles(page);
      console.log('tiles:', JSON.stringify(t));
      const r = await rows(page);
      console.log('rows', r.rows.length, 'cells', JSON.stringify(r.cells), 'head', r.head.length, 'bad words', r.bad, 'total', JSON.stringify(r.total), 'count', r.count, 'ms', Date.now() - t0);
      console.log('notes', (await notes(page)).length);
      if (process.env.RECON_SHOTS) { await shot('real-top'); }
      await capture(page);
      await press(page, sleep, '#sfrExcel', 800);
      const x = await page.evaluate(() => window.__SFR_XLSX && { name: window.__SFR_XLSX.name, trips: window.__SFR_XLSX.data.Trips.length - 1, days: window.__SFR_XLSX.data['By day'].length - 1 });
      console.log('excel', JSON.stringify(x));
      await press(page, sleep, '#sfrPrint', 800);
      const pr = await printed(page, outDir, 'recon-real-print-' + (process.env.RECON_BRANCH || 1));
      console.log('print pages', pr.pages, 'errors', pr.errors.length, 'bad words', (pr.html.match(/undefined|NaN|\[object/g) || []).length);
    },
  },
};

// Runs two copies of the dashboard (the published one and the changed one) through the same
// day's work on the same made-up database, and compares what they show, what they leave in
// the database, and how much each downloaded.
//   node compare_light.js <folder of the old page> <folder of the new page> [packages]
// Nothing reaches the real database: stub_metered.js stands in for it.
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const OLD = path.resolve(process.argv[2]), NEW = path.resolve(process.argv[3]), N = +(process.argv[4] || 1500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const serve = (root) => new Promise((res) => {
  const s = http.createServer((req, rs) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    fs.readFile(path.join(root, p), (e, d) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream', 'Cache-Control': 'no-store' }); rs.end(d); });
  }); s.listen(0, '127.0.0.1', () => res(s));
});

// Built inside the page, before its scripts run. The same for both pages (same clock value).
function installSeed(opts) {
  const now = new Date(opts.now), pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const isoWeek = (date) => { const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const ys = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil((((d - ys) / 86400000) + 1) / 7); };
  const weekYear = (date, wn) => { if (date.getMonth() === 11 && wn === 1) return date.getFullYear() + 1; if (date.getMonth() === 0 && wn >= 52) return date.getFullYear() - 1; return date.getFullYear(); };
  const keys = (d) => { const wn = isoWeek(d); return { day: dayKey(d), week: weekYear(d, wn) + '-W' + pad(wn), month: dayKey(d).slice(0, 7), year: String(d.getFullYear()) }; };
  const ago = (days, h) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, h || 10, 15, 0);
  const S = { branches: { 1: { name: 'Uganda', active: true }, 2: { name: 'Kenya', active: true } },
    Users: { preview: { fullName: 'Amina Nakato', password: 'preview-pass', role: 'principal' } },
    settings: { company: { name: 'Your Personal Shopper' }, messaging: { smsEnabled: true }, sms: {} }, Riders: {},
    packages: {}, dispatch: { codes: {}, codeIndex: {}, groups: {} }, dispatch_events: {}, pickups: {}, deliveries: {}, transit: { groups: {} }, Shipments: { Open: {}, AllShipments: {} } };
  const file = (base, d, id, rec) => {
    const k = keys(d), yearName = base === 'packages' ? 'yearly' : 'annual', B = (S[base] = S[base] || {});
    [['daily', k.day], ['weekly', k.week], ['monthly', k.month], [yearName, k.year]].forEach(([list, key]) => { const a = (B[list] = B[list] || {}); (a[key] = a[key] || {})[id] = rec; });
  };
  const first = ['Amina', 'Brian', 'Catherine', 'David', 'Esther', 'Fahad', 'Grace', 'Hassan', 'Irene', 'Joseph', 'Kevin', 'Lydia', 'Moses', 'Nakato', 'Okello', 'Patience'];
  const last = ['Namukasa', 'Okello', 'Ssemanda', 'Nabirye', 'Mugisha', 'Achieng', 'Kato', 'Nansubuga', 'Byaruhanga', 'Auma'];
  const riders = []; for (let i = 0; i < 6; i++) { const c = '2567' + String(81000000 + i * 7919); riders.push(c); S.Riders[c] = { fullName: first[i] + ' ' + last[i], contact: '+' + c }; }
  const rec = (id, d, i, extra) => Object.assign({ packageId: id, customerName: first[i % 16] + ' ' + last[(i * 7) % 10], customerPhone: '07' + String(10000000 + (i % 300) * 7919),
    company: ['SHEIN', 'Temu', 'Amazon', 'AliExpress'][i % 4], date: dayKey(d), timestamp: d.toISOString(), numberOfItems: 1 + (i % 6), missingItemsCount: i % 9 === 0 ? 1 : 0,
    staff_id: ['ggubya', 'monica', 'esther', 'baker'][i % 4], sofdasOrderId: 14000 + i, amountPaid: 20000 + (i % 30) * 1000, balance: i % 5 === 0 ? 5000 : 0, status: 'in_store',
    orderDate: dayKey(new Date(d.getTime() - 6 * 86400000)), trackingNumber: 'TRK' + (900000 + i), notes: 'Handle with care, call before delivery', description: 'Clothes and shoes, mixed order', shipmentNumber: 'SHPDEC0' + (1 + i % 5), branchId: 1 }, extra || {});
  const startOfYear = new Date(now.getFullYear(), 0, 2), span = Math.max(1, Math.floor((now - startOfYear) / 86400000));
  let codeN = 100000;
  for (let i = 0; i < opts.n; i++) {
    const id = i % 97 === 5 ? String(10000000 + i) : 'PK' + String(i + 1).padStart(6, '0');
    const back = i % 5 < 2 ? (i * 13) % 11 : (i * 37) % span;             // two in five came in during the last eleven days
    const inStore = ago(back, 8 + (i % 9)), r = rec(id, inStore, i), stage = i % 20;
    file('packages', inStore, id, r);
    const out = new Date(inStore.getTime() + (1 + (i % 3)) * 86400000);
    if (stage < 4 || out > now) { S.packages[id] = r; continue; }
    const disp = Object.assign({}, r, { status: 'out_for_delivery', releasedBy: 'monica', timestamp: out.getTime() });
    const code = String(++codeN); S.dispatch.codeIndex[id] = code;
    S.dispatch.codes[code] = { code, customerName: r.customerName, customerPhone: r.customerPhone, packageIds: [id], packages: { [id]: disp }, createdAt: out.toISOString(), createdBy: 'monica', status: 'used' };
    S.dispatch.groups['GRP' + code] = { id: 'GRP' + code, packageIds: [id], createdAt: out.toISOString() };
    const done = new Date(out.getTime() + (i % 5) * 86400000 + 3 * 3600000);
    const byDashboard = stage >= 13 && i % 4 === 0;
    if (!byDashboard) file('dispatch_events', out, id, disp);
    if (stage < 6 || done > now) { S.dispatch[id] = disp; S.dispatch.codes[code].status = 'pending'; continue; }
    if (stage === 6) { const c = riders[i % 6]; (S.transit[c] = S.transit[c] || {})[id] = Object.assign({}, disp, { riderContact: '+' + c, assignedAt: done.toISOString() }); S.transit.groups['TG' + i] = { packageIds: [id], status: 'in_transit', assignedAt: done.toISOString() }; continue; }
    if (stage < 13) file('pickups', done, id, Object.assign({}, disp, { pickedUpBy: 'esther', pickedUpAt: done.toISOString() }));
    else file('deliveries', done, id, Object.assign({}, disp, { status: 'delivered', deliveredAt: done.toISOString(), riderContact: '+' + riders[i % 6], deliveryBoyName: first[i % 6] + ' ' + last[i % 6] }, byDashboard ? { completedBy: 'Amina Nakato', completedAt: done.toISOString(), handlerName: 'Amina Nakato' } : {}));
  }
  // Special cases, each with a name the scenario uses.
  const Y = String(now.getFullYear());
  (S.dispatch_events.annual[Y] = S.dispatch_events.annual[Y] || {}).BROKEN01 = { category: 'x', packageId: 'BROKEN01' };
  ((S.deliveries.annual = S.deliveries.annual || {})[Y] = S.deliveries.annual[Y] || {}).BROKEN01 = { category: 'x', packageId: 'BROKEN01' };
  const sp = (id, i) => rec(id, ago(9), 900 + i);
  { const r = Object.assign(sp('TWICE001', 1), { status: 'out_for_delivery' }); S.dispatch.TWICE001 = r; file('dispatch_events', ago(3), 'TWICE001', r); file('dispatch_events', ago(1), 'TWICE001', Object.assign({}, r, { releasedBy: 'second' })); file('packages', ago(9), 'TWICE001', sp('TWICE001', 1)); }
  { const r = Object.assign(sp('OLDONLY1', 2), { status: 'out_for_delivery' }); file('dispatch_events', ago(40), 'OLDONLY1', r); }
  { const r = Object.assign(sp('OLDONLY2', 3), { status: 'out_for_delivery' }); file('dispatch_events', ago(33), 'OLDONLY2', r); }
  { const r = Object.assign(sp('RET_EV01', 4), { status: 'out_for_delivery' }); file('dispatch_events', ago(5), 'RET_EV01', r); file('dispatch_events', ago(2), 'RET_EV01', Object.assign({}, r, { releasedBy: 'again' })); }
  { const r = Object.assign(sp('RET_PK01', 5), { status: 'out_for_delivery' }); file('pickups', ago(20), 'RET_PK01', r); }
  { const r = Object.assign(sp('RET_DL01', 6), { status: 'delivered' }); file('deliveries', ago(2), 'RET_DL01', r); }
  { const r = sp('STORE001', 7); S.packages.STORE001 = r; file('packages', ago(3), 'STORE001', r); }
  { const r = sp('STORE002', 8); S.packages.STORE002 = r; file('packages', ago(2), 'STORE002', r); }
  { const r = sp('STOREH01', 9); file('packages', ago(6), 'STOREH01', r); }
  { const r = Object.assign(sp('ELSEWH01', 10), { status: 'out_for_delivery' }); file('dispatch_events', ago(4), 'ELSEWH01', r); }   // "another dashboard" completes this one
  { const r = Object.assign(sp('APPPICK1', 11), { status: 'out_for_delivery' }); S.dispatch.APPPICK1 = r; file('dispatch_events', ago(1), 'APPPICK1', r); }
  { const r = sp('4000000000', 12); S.packages['4000000000'] = r; file('packages', ago(0, 7), '4000000000', r); }
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][now.getMonth()];
  S.Shipments.Open['SHP' + mon + '07'] = { id: 'SHP' + mon + '07', createdAt: now.toISOString(), packages: { STORE001: true } };
  ['03', '11', '05'].forEach((n) => { S.Shipments.AllShipments['SHP' + mon + n] = { id: 'SHP' + mon + n, closedAt: now.toISOString(), packages: { PK000001: { customerName: 'x', customerPhone: '0700000000' } } }; });
  S.Shipments.AllShipments.SHPXXX99 = { id: 'SHPXXX99' };
  S.Shipments.Open.SHPDEC02 = { id: 'SHPDEC02', createdAt: now.toISOString() };   // no package list of its own: the page looks in the store
  window.__STUB_DATA = { Shoppers: S };
  window.__SEED_KEYS = { today: keys(now), d3: keys(ago(3)), d4: keys(ago(4)) };
  try { ServiceWorkerContainer.prototype.register = function () { return Promise.reject(new Error('no service worker here')); }; } catch (e) {}
  if (opts.signedOut) { try { localStorage.setItem('yps_stats_cache', JSON.stringify({ 'in-store-year': 4321 })); } catch (e) {} window.confirm = () => true; return; }
  try { sessionStorage.setItem('currentUser', 'preview'); sessionStorage.setItem('currentUserRole', 'principal'); sessionStorage.setItem('currentUserName', 'Amina Nakato'); sessionStorage.setItem('currentBranchId', '1'); } catch (e) {}
  window.confirm = () => true; window.alert = () => {};
}

const FIG = []; ['in-store', 'dispatched', 'picked-up', 'delivered', 'all-dispatched'].forEach((c) => ['today', 'week', 'month', 'year', 'available'].forEach((p) => { if (p === 'available' && !['in-store', 'dispatched'].includes(c)) return; FIG.push(c + '-' + p); }));
const figures = (page) => page.evaluate((ids) => { const o = {}; ids.forEach((id) => { const e = document.getElementById(id); o[id] = e ? e.textContent.trim() : '(absent)'; }); return o; }, FIG);
async function settle(page, quiet = 1200, max = 25000) { let last = '', since = Date.now(); const t0 = Date.now(); for (;;) { const f = JSON.stringify(await figures(page)); if (f !== last) { last = f; since = Date.now(); } if (Date.now() - since > quiet || Date.now() - t0 > max) return JSON.parse(last); await sleep(200); } }
const bytes = (page) => page.evaluate(() => window.__METER.bytes);

async function run(dir, label, now, browser, signedOut) {
  const server = await serve(dir), port = server.address().port;
  const stub = fs.readFileSync(path.join(__dirname, 'stub_metered.js'), 'utf8');
  const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.setRequestInterception(true);
  page.on('request', (req) => { const u = req.url();
    if (u.includes('gstatic.com/firebasejs') && u.endsWith('firebase-app.js')) return req.respond({ status: 200, contentType: 'application/javascript', body: stub });
    if (u.includes('gstatic.com/firebasejs')) return req.respond({ status: 200, contentType: 'application/javascript', body: '' });
    if (u.endsWith('/sw.js') || u.includes('firebaseio.com') || u.includes('cloudfunctions.net') || u.includes('yopersh-api.icep.ug')) return req.abort();
    return req.continue(); });
  await page.evaluateOnNewDocument(installSeed, { now, n: N, signedOut: !!signedOut });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle2', timeout: 120000 });
  if (signedOut) {
    // nobody signed in: the minute's tick and a tab coming back must leave the figures and their memory alone
    const out = await page.evaluate(async () => { const before = localStorage.getItem('yps_stats_cache'); document.dispatchEvent(new Event('visibilitychange')); await _pkgCount(false); await _pkgCount(true); _pkgLetGo(); await new Promise((r) => setTimeout(r, 500)); return { same: localStorage.getItem('yps_stats_cache') === before, keys: localStorage.getItem('yps_keys'), bytes: window.__METER.bytes, listeners: window.__STUB_LISTENERS.length }; });
    await page.close(); server.close(); return out;
  }
  const R = { label, phases: [], isNew: await page.evaluate(() => typeof _pkgCount === 'function') };
  let mark = 0;
  const phase = async (name, data) => { const b = await bytes(page); R.phases.push({ name, bytes: b - mark, data }); mark = b; };
  const K = await page.evaluate(() => window.__SEED_KEYS);

  // 1. the page opens
  await phase('page opens', { figures: await settle(page) });

  // 2. the apps work: a package comes in, one is released to dispatch, one is picked up
  await page.evaluate(async (K) => {
    const db = firebase.database(), t = K.today, u = {};
    const all = (base, id, rec) => { const y = base === 'packages' ? 'yearly' : 'annual'; u[`Shoppers/${base}/daily/${t.day}/${id}`] = rec; u[`Shoppers/${base}/weekly/${t.week}/${id}`] = rec; u[`Shoppers/${base}/monthly/${t.month}/${id}`] = rec; u[`Shoppers/${base}/${y}/${t.year}/${id}`] = rec; };
    const mk = (id) => ({ packageId: id, customerName: 'Live Customer', customerPhone: '0700111222', company: 'SHEIN', date: t.day, timestamp: 'T', numberOfItems: 2, status: 'in_store' });
    u['Shoppers/packages/NEWPKG01'] = mk('NEWPKG01'); all('packages', 'NEWPKG01', mk('NEWPKG01'));
    u['Shoppers/packages/NEWPKG02'] = mk('NEWPKG02'); all('packages', 'NEWPKG02', mk('NEWPKG02'));
    const s2 = (await db.ref('Shoppers/packages/STORE002').once('value')).val();
    u['Shoppers/packages/STORE002'] = null; u['Shoppers/dispatch/STORE002'] = Object.assign({}, s2, { status: 'out_for_delivery' }); all('dispatch_events', 'STORE002', Object.assign({}, s2, { status: 'out_for_delivery' }));
    const ap = (await db.ref('Shoppers/dispatch/APPPICK1').once('value')).val();
    u['Shoppers/dispatch/APPPICK1'] = null; all('pickups', 'APPPICK1', ap);
    await db.ref().update(u);
  }, K);
  await phase('the apps work (a package in, one released, one picked up)', { figures: await settle(page) });

  // 3. another dashboard completes a package that was dispatched four days ago
  await page.evaluate(async (K) => {
    const db = firebase.database(), t = K.today, d = K.d4, u = {};
    const r = (await db.ref(`Shoppers/dispatch_events/daily/${d.day}/ELSEWH01`).once('value')).val();
    u[`Shoppers/dispatch_events/daily/${d.day}/ELSEWH01`] = null; u[`Shoppers/dispatch_events/weekly/${d.week}/ELSEWH01`] = null; u[`Shoppers/dispatch_events/monthly/${d.month}/ELSEWH01`] = null; u[`Shoppers/dispatch_events/annual/${d.year}/ELSEWH01`] = null;
    const done = Object.assign({}, r, { status: 'delivery' });
    u[`Shoppers/deliveries/daily/${t.day}/ELSEWH01`] = done; u[`Shoppers/deliveries/weekly/${t.week}/ELSEWH01`] = done; u[`Shoppers/deliveries/monthly/${t.month}/ELSEWH01`] = done; u[`Shoppers/deliveries/annual/${t.year}/ELSEWH01`] = done;
    await db.ref().update(u);
  }, K);
  const atOnce = await settle(page);
  if (R.isNew) await page.evaluate(async () => { Object.keys(_pkgKeys).forEach((k) => { _pkgKeys[k].t -= k.endsWith('|year') ? 121 * 60000 : 16 * 60000; }); await _pkgCount(false); });   // a quarter of an hour (two hours for the year) passes
  await phase('another dashboard completes an older package', { atOnce, figures: await settle(page) });

  // 4. this dashboard's own buttons, before any table was opened
  const acts = await page.evaluate(async () => {
    const out = {}; window.showConfirm = async () => true;
    const tryIt = async (name, f) => { try { out[name] = await f(); } catch (e) { out[name] = 'ERROR ' + e.message; } };
    await tryIt('complete TWICE001 delivery', () => completePackageById('TWICE001', 'delivery'));
    await tryIt('complete OLDONLY1 pickup', () => completePackageById('OLDONLY1', 'pickup'));
    await tryIt('complete NOSUCH99', () => completePackageById('NOSUCH99', 'delivery'));
    await tryIt('complete bad.id', () => completePackageById('bad.id', 'delivery'));
    for (const id of ['RET_EV01', 'RET_PK01', 'RET_DL01', 'NOSUCH97']) await tryIt('return ' + id, async () => { document.getElementById('returnPackageId').value = id; await returnPackageToStore(); return document.getElementById('returnMessage').textContent; });
    await tryIt('store complete STORE001', async () => !!(await completeStorePackageById('STORE001', 'pickup')));
    await tryIt('store complete STOREH01', async () => !!(await completeStorePackageById('STOREH01', 'delivery')));
    await tryIt('store complete NOSUCH98', async () => !!(await completeStorePackageById('NOSUCH98', 'delivery')));
    await tryIt('delete NEWPKG02 from today', async () => { const t = window.__SEED_KEYS.today; await deletePackage('NEWPKG02', 'in_store', 'today', 'Shoppers/packages/daily'); return 'done'; });
    if (typeof fetchPackages === 'function') fetchPackages();
    return out;
  });
  await sleep(R.isNew ? 5500 : 500);
  const soon = await settle(page);
  if (R.isNew) R.owed = await page.evaluate(async () => { const owed = _pkgYearOwed; Object.keys(_pkgKeys).forEach((k) => { if (k.endsWith('|year')) _pkgKeys[k].t -= 4 * 60000; }); _pkgTick(); await new Promise((r) => setTimeout(r, 1200)); return { owed, after: _pkgYearOwed }; });   // the three minutes are over: the minute's tick counts the year
  await phase('own buttons: complete ×4, return ×4, complete from store ×3, delete', { acts, soon, figures: await settle(page) });

  // 5. every table
  const tables = {};
  for (const cat of ['in_store', 'dispatched', 'picked_up', 'delivered']) for (const per of ['available', 'today', 'week', 'month', 'year']) {
    if (per === 'available' && !['in_store', 'dispatched'].includes(cat)) continue;
    await page.evaluate((c, p) => showPackagesInModal(c, p), cat, per);
    await page.waitForFunction((k) => !_pkgPending.has(k), { timeout: 60000 }, cat + '|' + per);
    await sleep(250);
    tables[cat + '|' + per] = await page.evaluate(() => (window._lastDisplayedPackages || []).map((p) => p.id));
  }
  await page.evaluate(() => { document.getElementById('packageModal').style.display = 'none'; });
  await phase('every table opened once', { tables, figures: await settle(page) });

  // 6. windows that read whole lists
  const win = await page.evaluate(async () => {
    const out = {};
    await openAllDispatchedModal('week'); out.allDispatchedWeek = allDispatchedData.map((p) => p.id || p.packageId).sort();
    await openAllDispatchedModal('year'); out.allDispatchedYear = allDispatchedData.length;
    document.getElementById('allDispatchedModal').style.display = 'none';
    out.nextShipment = await generateNextShipmentId();
    try { const r = await fetchAllPackagesForPhone('0710007919'); out.phone = JSON.stringify(r).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'T').length; } catch (e) { out.phone = 'ERROR ' + e.message; }
    try { await loadAnalytics('year'); await new Promise((r) => setTimeout(r, 600)); out.analytics = document.getElementById('analytics').innerText.replace(/\s+/g, ' ').slice(0, 4000); } catch (e) { out.analytics = 'ERROR ' + e.message; }
    try { await openShipmentDetail('SHPDEC02', 'open'); out.shipment = currentShipmentPackages.map((p) => p.id).sort(); if (!out.shipment.length) out.shipment = 'EMPTY'; } catch (e) { out.shipment = 'ERROR ' + e.message; }
    try { await loadCustomers(); out.customers = allCustomers.length + ' ' + JSON.stringify(allCustomers).length; } catch (e) { out.customers = 'ERROR ' + e.message; }
    return out;
  });
  await phase('All Dispatched, next shipment number, a customer, analytics, customers', win);

  // 7. the database afterwards
  const norm = (x) => JSON.parse(JSON.stringify(x).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'T'));
  R.db = norm(await page.evaluate(() => window.__DUMP()));
  R.writes = (await page.evaluate(() => window.__STUB_WRITES.map((w) => w.op + ' ' + w.path))).sort();

  if (R.isNew) {
    // 8. new page only: lists are let go after ten minutes without use, and the figures stay
    const before = await figures(page);
    const lg = await page.evaluate(async () => { Object.values(_pkgLazy).forEach((l) => { l.wanted -= 11 * 60000; }); Object.values(_warm).forEach((w) => { w.t -= 11 * 60000; }); const on0 = Object.values(_pkgLazy).filter((l) => l.on).length, w0 = Object.keys(_warm).length; _pkgLetGo(); _warmLetGo(); await new Promise((r) => setTimeout(r, 1500)); return { on0, on1: Object.values(_pkgLazy).filter((l) => l.on).length, w0, w1: Object.keys(_warm).length, listeners: window.__STUB_LISTENERS.map((l) => l.path).filter((p) => /weekly|monthly|yearly|annual/.test(p)) }; });
    R.letGo = { before, after: await settle(page), lg };
    // 9. new page only: the names cannot be had (the web address is down): the buttons still work
    R.restDown = await page.evaluate(async () => { window.__STUB_REST_DOWN = true; const b = window.__METER.bytes; let ok; try { ok = await completePackageById('OLDONLY2', 'delivery'); } catch (e) { ok = 'ERROR ' + e.message; } const left = JSON.stringify(window.__DUMP().Shoppers.dispatch_events).includes('OLDONLY2'); window.__STUB_REST_DOWN = false; return { ok, stillInDispatchLists: left, bytes: window.__METER.bytes - b }; });
  }
  if (R.isNew) {
    // 9b. midnight: every list is asked for again once, lists kept in memory are forgotten and kept again at their next use
    await page.evaluate(async () => { Object.values(_pkgKeys).forEach((k) => { k.t = 0; }); await _pkgCount(true); });   // everything counted afresh first
    R.beforeMidnight = await settle(page);
    R.midnight = await page.evaluate(async (K) => { const p = 'Shoppers/pickups/weekly/' + K.today.week; await database.ref(p).once('value'); const warm0 = Object.keys(_warm).length; _pkgListenersToday = '1999-01-01'; fetchPackages(); const warm1 = Object.keys(_warm).length; await new Promise((r) => setTimeout(r, 1500)); await database.ref(p).once('value'); const paths = window.__STUB_LISTENERS.map((l) => l.path); const twice = paths.filter((x, i) => paths.indexOf(x) !== i); return { warm0, warm1, warm2: Object.keys(_warm).length, onPath: paths.filter((x) => x === p).length, twice }; }, K);
    R.midnightFigures = await settle(page);
  }
  if (R.isNew) {
    // 10. a second visit: the browser remembers the junk names, so the figures are exact from the start
    R.top0 = await page.evaluate(() => Object.entries(window.__METER.by).sort((a, b) => b[1] - a[1]).slice(0, 12));
    await page.evaluate(() => { localStorage.removeItem('yps_keys'); localStorage.removeItem('yps_stats_cache'); });
    await page.reload({ waitUntil: 'networkidle2', timeout: 120000 });
    R.second = { figures: await settle(page), bytes: await bytes(page), listeners: await page.evaluate(() => window.__STUB_LISTENERS.map((l) => l.path).filter((p) => /weekly|monthly|yearly|annual/.test(p))) };
    // 11. a reload within the quarter hour: the counts are remembered, nothing is counted again
    await page.reload({ waitUntil: 'networkidle2', timeout: 120000 });
    R.third = { figures: await settle(page), bytes: await bytes(page), rest: await page.evaluate(() => Object.keys(window.__METER.by).filter((k) => k.startsWith('rest ')).length) };
  }
  R.errors = errors; R.top = await page.evaluate(() => Object.entries(window.__METER.by).sort((a, b) => b[1] - a[1]).slice(0, 12));
  await page.close(); server.close();
  return R;
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 300000, args: ['--hide-scrollbars'] });
  const now = Date.now();
  // OLD_CACHE=<file>: the old page's run is kept there and used again (same day only), to try many changed pages quickly
  const cache = process.env.OLD_CACHE; let A;
  if (cache && fs.existsSync(cache)) A = JSON.parse(fs.readFileSync(cache, 'utf8')); else { A = await run(OLD, 'old', now, browser); if (cache) fs.writeFileSync(cache, JSON.stringify(A)); }
  const B = await run(NEW, 'new', now, browser);
  const C = await run(NEW, 'new, signed out', now, browser, true);
  await browser.close();
  let pass = 0, fail = 0; const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const check = (name, ok, detail) => { if (ok) pass++; else fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '\n       ' + detail)); };
  const diffFig = (x, y) => Object.keys(x).filter((k) => x[k] !== y[k]).map((k) => `${k}: old ${x[k]} new ${y[k]}`).join('; ');
  const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
  check('the old page is the old one and the new page the new one', !A.isNew && B.isNew);
  check('no script errors on either page', !A.errors.length && !B.errors.length, JSON.stringify([A.errors, B.errors]).slice(0, 400));
  A.phases.forEach((pa, i) => {
    const pb = B.phases[i];
    if (pa.data.figures) {
      // On a browser that has never had a year list open, the names that are not package records (BROKEN01 here,
      // one in the dispatched year and one in the delivered year) are still counted. Exactly that, and nothing else.
      const first = i < 4, want = Object.assign({}, pb.data.figures);
      if (first) ['dispatched-year', 'delivered-year', 'all-dispatched-year'].forEach((k) => { want[k] = String(+want[k] - 1); });
      check(`figures equal — ${pa.name}${first ? ' (first visit: +1 for the junk name in two year lists, nothing else)' : ''}`, eq(pa.data.figures, want), diffFig(pa.data.figures, want));
    }
    if (pa.data.acts) { check('the buttons gave the same answers', eq(pa.data.acts, pb.data.acts), JSON.stringify(pa.data.acts).slice(0, 300) + ' | ' + JSON.stringify(pb.data.acts).slice(0, 300)); console.log('       answers: ' + JSON.stringify(pb.data.acts)); }
    if (pa.data.soon) { const d = diffFig(pa.data.soon, pb.data.soon); console.log(`       a few seconds after the buttons, before the year is counted again: ${d || 'all figures equal'}`); check('week and month figures equal a few seconds after own buttons', !/-(today|week|month|available):/.test(d), d); }
    if (pa.data.atOnce) console.log(`       right after the other dashboard's write, before the next count: ${diffFig(pa.data.atOnce, pb.data.atOnce) || 'all figures equal'}`);
    if (pa.data.tables) Object.keys(pa.data.tables).forEach((k) => check(`table ${k}: same ${pa.data.tables[k].length} rows in the same order`, eq(pa.data.tables[k], pb.data.tables[k]), `old ${pa.data.tables[k].length} new ${pb.data.tables[k].length}`));
    if (pa.name.startsWith('All Dispatched')) Object.keys(pa.data).forEach((k) => check(`same ${k}`, eq(pa.data[k], pb.data[k]), String(JSON.stringify(pa.data[k])).slice(0, 200) + ' | ' + String(JSON.stringify(pb.data[k])).slice(0, 200)));
  });
  check('the database is left exactly the same by both pages', eq(A.db, B.db));
  check('the same writes were made', eq(A.writes, B.writes), `old ${A.writes.length} new ${B.writes.length}: ` + A.writes.filter((w) => !B.writes.includes(w)).concat(B.writes.filter((w) => !A.writes.includes(w))).slice(0, 6).join(' | '));
  check('let go: all the lists that were opened are let go', B.letGo.lg.on0 > 0 && B.letGo.lg.on1 === 0 && B.letGo.lg.w1 === 0 && B.letGo.lg.listeners.length === 0, JSON.stringify(B.letGo.lg));
  check('let go: the figures stay the same', eq(B.letGo.before, B.letGo.after), diffFig(B.letGo.before, B.letGo.after));
  check('second visit: figures equal the old page from the start', eq(A.phases[0].data.figures, B.second.figures), diffFig(A.phases[0].data.figures, B.second.figures));
  check('second visit: no week, month or year list is downloaded at page load', B.second.listeners.length === 0, B.second.listeners.join(', '));
  check('reload within the quarter hour: figures equal, nothing counted again', eq(A.phases[0].data.figures, B.third.figures) && B.third.rest === 0, diffFig(A.phases[0].data.figures, B.third.figures) + ' rest reads ' + B.third.rest);
  console.log(`       page load: old ${mb(A.phases[0].bytes)}, new ${mb(B.second.bytes)}, new reloaded soon after ${mb(B.third.bytes)}`);
  check('midnight: lists kept in memory are forgotten, kept again at the next use, nothing is listened to twice', B.midnight.warm0 === 1 && B.midnight.warm1 === 0 && B.midnight.warm2 === 1 && B.midnight.onPath === 1 && B.midnight.twice.length === 0, JSON.stringify(B.midnight));
  check('midnight: the figures are the same after every list was asked for again', eq(B.beforeMidnight, B.midnightFigures), diffFig(B.beforeMidnight, B.midnightFigures));
  check('after own buttons the year is owed, and the minute\'s tick settles it', B.owed.owed === true && B.owed.after === false, JSON.stringify(B.owed));
  check('nobody signed in: nothing is counted and the remembered figures are left alone', C.same && C.keys === null, JSON.stringify(C));
  console.log('       signed out: ' + JSON.stringify(C));
  check('names not available: the button still completes the package', B.restDown.ok === true && B.restDown.stillInDispatchLists === false, JSON.stringify(B.restDown));
  console.log('\ndownload by step (old → new):');
  A.phases.forEach((pa, i) => console.log(`  ${pa.name}: ${mb(pa.bytes)} → ${mb(B.phases[i].bytes)}`));
  const ta = A.phases.reduce((s, p) => s + p.bytes, 0), tb = B.phases.reduce((s, p) => s + p.bytes, 0);
  console.log(`  total: ${mb(ta)} → ${mb(tb)}`);
  console.log('\nbiggest downloads of the new page:'); B.top.slice(0, 8).forEach(([k, v]) => console.log('  ' + mb(v) + '  ' + k.slice(0, 110)));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASHED', e); process.exit(2); });

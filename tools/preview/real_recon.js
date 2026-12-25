// Opens a dashboard page against the REAL database, generates the SafeBoda
// reconciliation with a branch on show and two dates, and prints its overview
// (a column for each branch), the lists it offers and what
// the reading downloaded. READ-ONLY: every write method of the Firebase
// library is replaced by a no-op before the page's own scripts run. Prints
// figures and sizes only, never a customer's details.
//   node real_recon.js [url] [branch] [from] [to]
//   (default: https://yopersh.web.app/ , branch 1, 2026-11-01, today)
const puppeteer = require('puppeteer-core');
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const URL_ = process.argv[2] || 'https://yopersh.web.app/', BRANCH = process.argv[3] || '1';
const FROM = process.argv[4] || '2026-11-01', TO = process.argv[5] || `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NO_WRITES = `;(function(){try{var R=firebase.database.Reference.prototype;window.__BLOCKED=[];
['set','update','remove','setWithPriority','setPriority','transaction'].forEach(function(m){R[m]=function(){window.__BLOCKED.push(m+' '+String(this.toString()).replace(/^https:\\/\\/[^/]+/,''));return Promise.resolve({committed:false});};});
var p=R.push;R.push=function(v){if(v!==undefined)window.__BLOCKED.push('push '+String(this.toString()).replace(/^https:\\/\\/[^/]+/,''));return p.call(this);};
R.onDisconnect=function(){var f=function(){return Promise.resolve();};return{set:f,remove:f,update:f,cancel:f,setWithPriority:f};};
window.__NO_WRITES=true;}catch(e){window.__NO_WRITES_ERROR=String(e);}})();`;
(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--hide-scrollbars'] });
  const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const u = req.url();
    if (u.includes('gstatic.com/firebasejs') && u.endsWith('firebase-database.js')) {
      try { const r = await fetch(u); return req.respond({ status: 200, contentType: 'application/javascript', body: (await r.text()) + NO_WRITES }); } catch (e) { return req.abort(); }
    }
    if (u.endsWith('/sw.js') || u.includes('cloudfunctions.net') || u.includes('yopersh-api.icep.ug')) return req.abort();
    if (req.method() !== 'GET' && !u.startsWith(URL_)) return req.abort();   // no POST/PUT to anywhere outside
    return req.continue();
  });
  let ws = 0;
  const cdp = await page.target().createCDPSession(); await cdp.send('Network.enable');
  cdp.on('Network.webSocketFrameReceived', (e) => { ws += (e.response.payloadData || '').length; });
  await page.evaluateOnNewDocument((branch) => {
    try { ServiceWorkerContainer.prototype.register = function () { return Promise.reject(new Error('no service worker in this check')); }; } catch (e) {}
    try { sessionStorage.setItem('currentUser', 'measure'); sessionStorage.setItem('currentUserRole', 'super_admin'); sessionStorage.setItem('currentUserName', 'Measure'); sessionStorage.setItem('currentBranchId', branch); } catch (e) {}
    window.confirm = () => false; window.alert = () => {};
  }, BRANCH);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await sleep(12000);
  const ready = await page.evaluate(() => ({ noWrites: window.__NO_WRITES === true, card: !!document.getElementById('sfrCard'), core: typeof window.SFR === 'object' }));
  if (!ready.noWrites) throw new Error('writes could not be switched off, stopping');
  // The made-up account has no branches of its own, so the page falls back to the
  // first branch: put the wanted one on show for this check.
  await page.evaluate((b) => { try { if (String(currentBranchId) !== b) currentBranchId = b; } catch (e) {} }, BRANCH);
  await page.evaluate(() => { const t = document.querySelector('.nav-tab[data-tab="statements"]'); if (t) t.click(); });
  await sleep(600);
  await page.evaluate(() => { const c = document.getElementById('sfrCard'); if (c) c.click(); });
  await sleep(500);
  await page.evaluate((f, t) => { document.getElementById('sfrFrom').value = f; document.getElementById('sfrTo').value = t; }, FROM, TO);
  const before = ws, t0 = Date.now();
  await page.evaluate(() => document.getElementById('sfrGo').click());
  let took = 0;
  for (let i = 0; i < 120; i++) { await sleep(500); if (await page.evaluate(() => !!document.querySelector('#sfrOver, #sfrOut .sfr-hint:only-child'))) { took = Date.now() - t0; break; } }
  const out = await page.evaluate(() => ({
    branch: (document.getElementById('sfrBranch') || {}).textContent,
    over: [...document.querySelectorAll('#sfrOver tr')].map((r) => [...r.cells].map((c) => c.textContent).join(' | ')),
    lists: [...document.querySelectorAll('#sfrOut [data-sfr-show]')].map((b) => b.textContent).join(', '),
    notes: document.querySelectorAll('#sfrOut .sfr-checks li').length,
    rows: document.querySelectorAll('#sfrTable tbody tr').length,
    count: (document.getElementById('sfrCount') || {}).textContent,
    hint: document.getElementById('sfrOver') ? '' : (document.getElementById('sfrOut') || {}).textContent,
    blocked: (window.__BLOCKED || []).length,
  }));
  await browser.close();
  console.log(`${URL_} branch ${BRANCH} (${out.branch}), trips booked ${FROM} to ${TO}`);
  console.log(`writes switched off: ${ready.noWrites}; card on Statements: ${ready.card}; script errors: ${errors.length}${errors.length ? ' ' + errors.slice(0, 3).join(' | ') : ''}`);
  out.over.forEach((t) => console.log('  ' + t));
  if (out.lists) console.log('  lists of the branch on show: ' + out.lists);
  if (out.hint) console.log('  ' + out.hint);
  console.log(`notes to check: ${out.notes}; table: ${out.count} (${out.rows} lines with the total)`);
  console.log(`Generate took ${(took / 1000).toFixed(1)} s and downloaded ${((ws - before) / 1048576).toFixed(2)} MB`);
})().catch((e) => { console.error('STOPPED', e.message); process.exit(2); });

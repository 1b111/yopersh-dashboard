// Opens a dashboard page against the REAL database and measures what one page load downloads.
// READ-ONLY: every write method of the Firebase library is replaced by a no-op before the
// page's own scripts run, so nothing can be saved even by mistake. Prints figures and sizes
// only, never a customer's details.
//   node real_load.js [url] [branch] [seconds]
//   (default: https://yopersh.web.app/ , branch 1, 25 seconds)
const puppeteer = require('puppeteer-core');
const URL_ = process.argv[2] || 'https://yopersh.web.app/', BRANCH = process.argv[3] || '1', SECS = +(process.argv[4] || 25);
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
  let ws = 0, rest = 0; const restPaths = [];
  const cdp = await page.target().createCDPSession(); await cdp.send('Network.enable');
  cdp.on('Network.webSocketFrameReceived', (e) => { ws += (e.response.payloadData || '').length; });
  page.on('response', async (res) => { const u = res.url(); if (u.includes('firebaseio.com') && u.includes('.json')) { try { const n = (await res.buffer()).length; rest += n; restPaths.push(decodeURIComponent(u.split('firebaseio.com/')[1].split('.json')[0]) + ' ' + (n / 1024).toFixed(1) + ' KB'); } catch (e) {} } });
  await page.evaluateOnNewDocument((branch) => {
    try { ServiceWorkerContainer.prototype.register = function () { return Promise.reject(new Error('no service worker in this check')); }; } catch (e) {}
    try { sessionStorage.setItem('currentUser', 'measure'); sessionStorage.setItem('currentUserRole', 'sorters'); sessionStorage.setItem('currentUserName', 'Measure'); sessionStorage.setItem('currentBranchId', branch); } catch (e) {}
    window.confirm = () => false; window.alert = () => {};
  }, BRANCH);
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await sleep(SECS * 1000);
  const out = await page.evaluate(() => {
    const ids = []; ['in-store', 'dispatched', 'picked-up', 'delivered', 'all-dispatched'].forEach((c) => ['today', 'week', 'month', 'year', 'available'].forEach((p) => { if (p === 'available' && !['in-store', 'dispatched'].includes(c)) return; ids.push(c + '-' + p); }));
    const fig = {}; ids.forEach((i) => { const e = document.getElementById(i); fig[i] = e ? e.textContent.trim() : '(absent)'; });
    return { fig, noWrites: window.__NO_WRITES === true, blocked: window.__BLOCKED || [], isNew: typeof _pkgCount === 'function',
      lazyOn: typeof _pkgLazy === 'object' ? Object.values(_pkgLazy).filter((l) => l.on).length : null,
      counted: typeof _pkgKeys === 'object' ? Object.keys(_pkgKeys).length : null,
      loaded: typeof allPackages !== 'undefined' ? allPackages.reduce((m, p) => { const k = p.category + '|' + p.period; m[k] = (m[k] || 0) + 1; return m; }, {}) : null };
  });
  await browser.close();
  const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
  console.log(`${URL_} branch ${BRANCH}, ${SECS} s — ${out.isNew ? 'the new page' : 'the old page'}`);
  console.log(`writes switched off: ${out.noWrites}; writes the page tried: ${out.blocked.length}${out.blocked.length ? ' (' + [...new Set(out.blocked.map((b) => b.split('/').slice(0, 4).join('/')))].slice(0, 5).join(', ') + ')' : ''}`);
  console.log(`script errors: ${errors.length}${errors.length ? ' ' + errors.slice(0, 3).join(' | ') : ''}`);
  console.log('figures: ' + Object.entries(out.fig).map(([k, v]) => k + '=' + v).join('  '));
  console.log('lists held in memory: ' + JSON.stringify(out.loaded) + (out.isNew ? `; week/month/year lists downloaded: ${out.lazyOn}; lists counted from names: ${out.counted}` : ''));
  console.log(`downloaded: live connection ${mb(ws)} + names requests ${mb(rest)} = ${mb(ws + rest)}`);
  if (restPaths.length) console.log('names requests: ' + restPaths.join('; '));
})().catch((e) => { console.error('STOPPED', e.message); process.exit(2); });

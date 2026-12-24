// The SafeBoda reconciliation as one PDF for both branches, from the day each
// went live to now: a summary page, how the trips went, then each branch's
// days, trips to check and every trip. Made with the dashboard's own figures
// code (the SAFEBODA RECONCILIATION block of ..\..\work\index.html), so it
// says what Statements and reports → SafeBoda reconciliation says.
// READ-ONLY: one read of the trips, nothing written to the database. The PDF
// holds customers' names: keep it out of this folder's git.
//   node recon_pdf.js <out.pdf> [saved trips.json] ["YYYY-MM-DD HH:MM" the copy was taken]
const fs = require('fs');
const os = require('os');
const path = require('path');
const puppeteer = require('puppeteer-core');
const outPdf = path.resolve(process.argv[2] || 'safeboda-reconciliation.pdf');
const pad2 = (n) => String(n).padStart(2, '0');
const nowText = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const asAt = process.argv[4] || nowText();
// the figures code, straight out of the dashboard page
const SFR = (() => {
  const page = fs.readFileSync(path.join(__dirname, '..', '..', 'work', 'index.html'), 'utf8');
  const at = page.indexOf('<!-- \u2500\u2500 SAFEBODA RECONCILIATION (added) \u2500\u2500');
  if (at < 0) throw new Error('the reconciliation block is not in work/index.html');
  const win = {};
  new Function('window', /<script>([\s\S]*?)<\/script>/.exec(page.slice(at))[1])(win);
  return win.SFR;
})();
let trips;
const esc = SFR.esc, money = SFR.money;
const main = async () => {
trips = process.argv[3]
  ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
  : await (await fetch('https://kias-4c883-default-rtdb.firebaseio.com/Shoppers/safeboda/trips.json')).json();
const to = asAt.slice(0, 10);
const madeAt = SFR.dayText(to) + ', ' + asAt.slice(11, 16);
const BR = [{ id: '1', name: 'Uganda' }, { id: '2', name: 'Kenya' }];
const M = BR.map((b) => SFR.model(trips, { branchId: b.id, branchName: b.name, from: SFR.LIVE_FROM[b.id], to, madeAt, madeBy: '' }));

// months, per branch
const months = (b) => {
  const out = [];
  let [y, m] = SFR.LIVE_FROM[b.id].split('-').map(Number);
  for (;;) {
    const first = `${y}-${String(m).padStart(2, '0')}-01`;
    if (first > to) break;
    const last = `${y}-${String(m).padStart(2, '0')}-31`;
    const x = SFR.model(trips, { branchId: b.id, branchName: b.name, from: first < SFR.LIVE_FROM[b.id] ? SFR.LIVE_FROM[b.id] : first, to: last > to ? to : last });
    out.push({ label: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + y, from: x.from, to: x.to, sum: x.sum });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
};
const monthTable = (m, b) => {
  const rows = months(b);
  const line = (label, s, cls) => `<tr${cls ? ' class="' + cls + '"' : ''}><td class="t">${esc(label)}</td><td class="n">${money(s.booked)}</td><td class="n">${money(s.completed)}</td><td class="n">${money(s.cost)}</td><td class="n">${SFR.feeSum(s)}</td><td class="n">${money(s.client)}</td><td class="n">${s.notdone || ''}</td><td class="n">${s.byhand || ''}</td></tr>`;
  return `<table><thead><tr><th>${esc(m.branchName)}, ${esc(m.currency)}</th><th class="n">Booked</th><th class="n">Completed</th><th class="n">SafeBoda cost</th><th class="n">Handling fees</th><th class="n">Clients pay</th><th class="n">Not completed</th><th class="n">Marked by staff</th></tr></thead><tbody>` +
    rows.map((r) => line(`${r.label} (${SFR.dayBrief(r.from)} to ${SFR.dayBrief(r.to)})`, r.sum)).join('') + line('All', m.sum, 'total') + '</tbody></table>';
};
// how the trips went, per branch
const ORDER = { completed: 0, byhand: 1, notdone: 2, open: 3 };
const wentTable = (m) => {
  const by = {};
  m.rows.forEach((r) => { const k = r.result; (by[k] = by[k] || { result: k, kind: r.kind, n: 0, value: 0 }); by[k].n++; by[k].value += r.price; });
  const list = Object.values(by).sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.n - a.n);
  return `<table><thead><tr><th>${esc(m.branchName)}: how the trips went</th><th class="n">Trips</th><th class="n">SafeBoda price, ${esc(m.currency)}</th><th>In the cost</th></tr></thead><tbody>` +
    list.map((x) => `<tr><td><span class="res-${x.kind}">${esc(x.result)}</span></td><td class="n">${money(x.n)}</td><td class="n">${x.kind === 'completed' ? money(x.value) : '<span class="off">(' + money(x.value) + ')</span>'}</td><td>${x.kind === 'completed' ? 'Yes' : '<span class="off">No</span>'}</td></tr>`).join('') +
    `<tr class="total"><td>All trips booked</td><td class="n">${money(m.sum.booked)}</td><td class="n">${money(m.sum.cost)}</td><td></td></tr></tbody></table>`;
};

const fonts = 'C:/personals/personals/assets/fonts/';
const face = (family, file, weight) => `@font-face{font-family:"${family}";src:url("file:///${fonts}${file}") format("truetype");font-weight:${weight};font-style:normal;}`;
const extra =
  face('Fraunces', 'Fraunces-SemiBold.ttf', 600) +
  ':root{--sfr-title:"Fraunces",Georgia,serif;}' +
  '@page{size:A4 landscape;margin:11mm 11mm 14mm;}' +
  '.sfr-top h1{font-weight:600;font-size:25px;letter-spacing:0;}' +
  '.cover h2{font-size:13.5px;margin:14px 0 6px;}' +
  '.two{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start;}' +
  '.lead{font-size:11px;color:#334155;margin:0 0 4px;max-width:900px;}' +
  '.sfr-how{font-size:9.5px;}';

const cover =
  '<div class="sfr-doc cover">' +
  `<div class="sfr-top"><div><div class="sfr-eyebrow">Your Personal Shopper · Uganda and Kenya</div><h1>SafeBoda reconciliation</h1>` +
  `<div class="sfr-period">Every trip booked on SafeBoda's live server: Uganda from ${esc(SFR.dayText(M[0].from))}, Kenya from ${esc(SFR.dayText(M[1].from))}, up to ${esc(madeAt)}</div></div>` +
  `<div class="sfr-made">Made ${esc(madeAt)}<br>from the dispatch trip records</div></div>` +
  M.map((m) => `<h2>${esc(m.branchName)}<small>${esc(m.currency)} · ${esc(SFR.periodText(m.from, m.to))}</small></h2>` + SFR.tilesHtml(m) + SFR.notesHtml(m)).join('') +
  '<h2>By month</h2><div class="two">' + M.map((m, i) => monthTable(m, BR[i])).join('') + '</div>' +
  '<h2 style="break-before:page;margin-top:0">How the trips went</h2><div class="two">' + M.map(wentTable).join('') + '</div>' +
  SFR.howHtml({ sum: { feeMissing: M[0].sum.feeMissing + M[1].sum.feeMissing }, testLeftOut: 0 }).replace('</ul></div>',
    '<li>The amounts are SafeBoda\'s quotes as the dispatch records hold them. What SafeBoda took from each wallet is on SafeBoda\'s own statement: the two are meant to be put side by side, trip by trip, with the lists that follow.</li>' +
    '<li>Uganda is in shillings (UGX) and Kenya in Kenya shillings (KES). The two are never added together.</li></ul></div>') +
  '</div>';

const parts = M.map((m) => '<div class="sfr-doc sfr-part">' + SFR.bodyHtml(m) + '</div>').join('');
const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>SafeBoda reconciliation</title><style>' + SFR.css() + extra + '</style></head><body>' + cover + parts + '</body></html>';
const htmlFile = path.join(os.tmpdir(), 'safeboda-reconciliation-' + process.pid + '.html');
fs.writeFileSync(htmlFile, html);

{
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
  const page = await browser.newPage();
  await page.goto('file:///' + htmlFile.replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const foot = `<div style="font-family:'Segoe UI',Arial,sans-serif;font-size:7px;color:#64748b;width:100%;padding:0 11mm;display:flex;justify-content:space-between;"><span>Your Personal Shopper · SafeBoda reconciliation · made ${esc(madeAt)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
  const pdf = await page.pdf({ path: outPdf, preferCSSPageSize: true, printBackground: true, tagged: false, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: foot });
  console.log('pdf', outPdf, Math.round(pdf.length / 1024) + ' KB', 'pages', (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length);
  M.forEach((m) => console.log(m.branchName, JSON.stringify(m.sum)));
  await browser.close();
  try { fs.unlinkSync(htmlFile); } catch (e) {}
}
};
main().catch((e) => { console.error('STOPPED', e.message); process.exit(2); });

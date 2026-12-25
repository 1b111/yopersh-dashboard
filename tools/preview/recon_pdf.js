// The SafeBoda reconciliation as one PDF for every branch, from the day the
// first went live to now: the overview (a column for each branch), then for
// each branch all trips and their cost, the list behind every figure
// (completed, not completed, marked delivered by staff, still out, to check)
// and the totals by day. It is the page that Statements and reports →
// SafeBoda reconciliation → Print gives, made with the same code (the
// SAFEBODA RECONCILIATION block of ..\..\work\index.html), with page numbers.
// READ-ONLY: one read of the trips and of the branch names, nothing written.
// The PDF holds customers' names: save it outside this folder.
//   node recon_pdf.js <out.pdf> [saved trips.json] ["YYYY-MM-DD HH:MM" the copy was taken] [from YYYY-MM-DD]
const fs = require('fs');
const os = require('os');
const path = require('path');
const puppeteer = require('puppeteer-core');
const DB = 'https://kias-4c883-default-rtdb.firebaseio.com/Shoppers';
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
const esc = SFR.esc;

const main = async () => {
  const trips = process.argv[3]
    ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
    : await (await fetch(DB + '/safeboda/trips.json')).json();
  // branch names as the dashboard shows them
  let registry = {};
  try { registry = (await (await fetch(DB + '/branches.json')).json()) || {}; } catch (e) {}
  const ids = [...new Set(Object.values(trips).map((t) => String(t && t.branchId !== undefined ? t.branchId : 1)))].sort();
  const branches = ids.map((id) => ({ id, name: (registry[id] && registry[id].name) || (id === '1' ? 'Uganda' : id === '2' ? 'Kenya' : 'Branch ' + id) }));
  const to = asAt.slice(0, 10);
  const from = process.argv[5] || Object.values(SFR.LIVE_FROM).sort()[0];
  const madeAt = SFR.dayText(to) + ', ' + asAt.slice(11, 16);
  const ms = SFR.models(trips, { branches, from, to, madeAt, madeBy: '' });
  if (!ms.length) throw new Error('no SafeBoda trips from ' + from + ' to ' + to);

  // the title in the company's own letter (the dispatch app's font), when it is on this PC
  const fontFile = 'C:/personals/personals/assets/fonts/Fraunces-SemiBold.ttf';
  const extra = (fs.existsSync(fontFile) ? `@font-face{font-family:"Fraunces";src:url("file:///${fontFile}") format("truetype");font-weight:600;font-style:normal;}:root{--sfr-title:"Fraunces",Georgia,serif;}.sfr-top h1{font-weight:600;font-size:25px;letter-spacing:0;}` : '') +
    '@page{size:A4 landscape;margin:11mm 11mm 14mm;}';
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>SafeBoda reconciliation</title><style>' + SFR.css() + extra + '</style></head><body><div class="sfr-doc">' + SFR.docHtml(ms) + '</div></body></html>';
  const htmlFile = path.join(os.tmpdir(), 'safeboda-reconciliation-' + process.pid + '.html');
  fs.writeFileSync(htmlFile, html);

  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
  const page = await browser.newPage();
  await page.goto('file:///' + htmlFile.replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const foot = `<div style="font-family:'Segoe UI',Arial,sans-serif;font-size:7px;color:#64748b;width:100%;padding:0 11mm;display:flex;justify-content:space-between;"><span>Your Personal Shopper · SafeBoda reconciliation · made ${esc(madeAt)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
  const pdf = await page.pdf({ path: outPdf, preferCSSPageSize: true, printBackground: true, tagged: false, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: foot });
  await browser.close();
  try { fs.unlinkSync(htmlFile); } catch (e) {}

  console.log('pdf', outPdf, Math.round(pdf.length / 1024) + ' KB,', (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 'pages, trips booked', from, 'to', asAt);
  const ov = SFR.overview(ms);
  console.log(['', ...ov.head].join(' | '));
  ov.rows.forEach((r) => console.log([r.label, ...r.cells.map((c) => c.text)].join(' | ')));
  ms.forEach((m) => console.log(m.branchName + ' lists: ' + SFR.lists(m).map((l) => l.label + ' ' + l.rows.length).join(', ') + ', days ' + m.days.length));
};
main().catch((e) => { console.error('STOPPED', e.message); process.exit(2); });

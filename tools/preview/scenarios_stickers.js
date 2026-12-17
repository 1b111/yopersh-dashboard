// Sticker designs: the choice in Settings and the stickers the dashboard
// prints. Nothing is sent to a printer: `print()` of the sticker document is
// replaced, and what would have been printed is kept, checked and drawn.
//   node preview.js ..\..\work out stickers
//   node preview.js <folder with an older index.html> out stickersold
// The second writes only the standard sticker of that older page, to compare
// byte for byte with the one of the first (out\stickers-standard*.html).
const fs = require('fs');
const path = require('path');

const PKG = { packageId: 'DVS0TEST', customerName: 'Sample Customer', customerPhone: '0700 000000', description: '3 dresses, 2 pairs of shoes', numberOfItems: 5, company: 'Shein', date: '2026-12-17', balance: 15000 };
const LONG = Object.assign({}, PKG, { packageId: 'DVS0LONG', customerName: 'Sample Customer With A Long Name', description: '3 dresses, 2 pairs of shoes, a handbag, phone covers and a set of kitchen towels', numberOfItems: 12, missingItemsCount: 2, isMissing: true, sofdasTrackingNumber: 'SF-1234567' });

let passed = 0;
let failed = 0;
const check = (name, ok, detail) => {
  if (ok) passed++; else failed++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (detail && !ok ? '  → ' + detail : ''));
};

// Keeps what the page would print instead of printing it.
const catchPrints = (page) => page.evaluate(() => {
  window.__PRINTS = [];
  new MutationObserver((list) => {
    list.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.id !== 'stickerPrintFrame') return;
      n.contentWindow.print = function () {
        const d = n.contentDocument;
        const first = d.querySelector('.sticker');
        window.__PRINTS.push({
          html: '<!DOCTYPE html>' + d.documentElement.outerHTML,
          stickers: d.querySelectorAll('.sticker').length,
          seasonal: d.querySelectorAll('.sticker.season').length,
          frames: d.querySelectorAll('.sticker.season > .frameart > svg').length,
          text: d.body.innerText,
          greetFace: d.fonts ? [...d.fonts].filter((f) => /Fraunces/.test(f.family)).map((f) => f.status).join(',') : '',
          page: (d.head.lastElementChild || {}).textContent || '',
          box: first ? [first.offsetWidth, first.offsetHeight] : null,
        });
      };
    }));
  }).observe(document.body, { childList: true });
});

const printNow = async (page, sleep, pkgs) => {
  const before = await page.evaluate(() => window.__PRINTS.length);
  await page.evaluate((list) => printPackageStickers(list), pkgs);
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    const got = await page.evaluate(() => window.__PRINTS.length);
    if (got > before) return page.evaluate(() => window.__PRINTS[window.__PRINTS.length - 1]);
  }
  return null;
};

// Draws a kept sticker document as a printer of 203 dots an inch would get it.
const draw = async (page, doc, file) => {
  const mm = /@page\{size:([\d.]+)mm ([\d.]+)mm/.exec(doc.page) || [0, 103, 150];
  const view = await page.browser().newPage();
  const px = (v) => Math.round((Number(v) - 3) * 96 / 25.4);
  await view.setViewport({ width: px(mm[1]), height: px(mm[2]) * doc.stickers, deviceScaleFactor: 203 / 96 });
  await view.emulateMediaType('print');
  await view.setContent(doc.html, { waitUntil: 'networkidle0' });
  // Paper is white, whatever colours this computer's screen is set to.
  await view.evaluate(() => { document.documentElement.style.background = '#fff'; return document.fonts.ready; });
  await view.screenshot({ path: file });
  await view.close();
  console.log('saved', file);
};

const openSettings = async (page, sleep) => {
  await page.evaluate(() => { const t = document.querySelector('.nav-tab[data-tab="settings"]'); if (t) t.click(); });
  await sleep(1800);
};
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('#stickerDesignOptions .sticker-design-card')].map((c) => ({
  id: c.dataset.design, picked: c.classList.contains('picked'), inUse: !!c.querySelector('.sdc-inuse'),
  name: c.querySelector('.sdc-name').firstChild.textContent, drawn: !!(c.querySelector('iframe') && c.querySelector('iframe').contentDocument.querySelector('.sticker')),
  framed: !!(c.querySelector('iframe') && c.querySelector('iframe').contentDocument.querySelector('.frameart svg')),
})));
const choose = async (page, sleep, id) => {
  await page.evaluate((d) => document.querySelector('.sticker-design-card[data-design="' + d + '"]').click(), id);
  await sleep(200);
  await page.evaluate(() => document.getElementById('stickerDesignSaveBtn').click());
  await sleep(900);
};
const lastWrite = (page) => page.evaluate(() => (window.__STUB_WRITES || []).filter((w) => /stickerDesign/.test(w.path)).pop() || null);

module.exports = {
  stickers: {
    steps: async ({ page, shot, sleep }) => {
      const out = path.resolve(process.argv[3]);
      await catchPrints(page);

      // 1. Nothing chosen yet: the standard sticker, exactly as before.
      const std = await printNow(page, sleep, [PKG]);
      check('with nothing chosen a sticker prints', !!std);
      check('it is the standard one: no border drawing, Rate Us', std && std.seasonal === 0 && std.frames === 0 && /Rate Us/.test(std.text) && /Scan to rate\s*$/.test(std.text.trim()), std && std.text);
      fs.writeFileSync(path.join(out, 'stickers-standard.html'), std ? std.html : '');
      if (std) await draw(page, std, path.join(out, 'stickers-print-standard.png'));

      // 2. Settings shows the four, Standard in use.
      await openSettings(page, sleep);
      let list = await cards(page);
      check('Settings shows four designs', list.length === 4 && list.map((c) => c.id).join() === 'standard,christmas,new_year,ramadan', JSON.stringify(list));
      check('each has its picture', list.every((c) => c.drawn), JSON.stringify(list));
      check('the seasonal pictures carry their border, the standard does not', list.every((c) => c.framed === (c.id !== 'standard')), JSON.stringify(list));
      check('Standard is in use and outlined', list.filter((c) => c.inUse).map((c) => c.id).join() === 'standard' && list.filter((c) => c.picked).map((c) => c.id).join() === 'standard', JSON.stringify(list));
      check('nothing was written by looking', (await lastWrite(page)) === null);
      await page.evaluate(() => { document.getElementById('stickerDesignOptions').closest('.section').scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
      await sleep(600);
      await shot('settings-standard');

      // 3. Clicking a card only outlines it; the button saves.
      await page.evaluate(() => document.querySelector('.sticker-design-card[data-design="christmas"]').click());
      await sleep(200);
      list = await cards(page);
      check('a click outlines the card and saves nothing', list.filter((c) => c.picked).map((c) => c.id).join() === 'christmas' && list.filter((c) => c.inUse).map((c) => c.id).join() === 'standard' && (await lastWrite(page)) === null, JSON.stringify(list));
      await page.evaluate(() => document.getElementById('stickerDesignSaveBtn').click());
      await sleep(900);
      let w = await lastWrite(page);
      check('"Use this design" saves it for the branch, with who and when', !!w && w.path === 'Shoppers/settings/stickerDesign' && w.value && w.value.design === 'christmas' && w.value.updatedBy === 'Amina Nakato' && /^\d{4}-\d\d-\d\dT/.test(w.value.updatedAt || ''), JSON.stringify(w));
      list = await cards(page);
      check('Merry Christmas is now in use', list.filter((c) => c.inUse).map((c) => c.id).join() === 'christmas', JSON.stringify(list));
      await sleep(700);
      await shot('settings-christmas');
      await shot('settings-section', '#stickerDesignOptions');

      // 4. Each seasonal design, printed.
      const wishes = { christmas: ['Merry Christmas', 'Wishing you joy this festive season'], new_year: ['Happy New Year 20', 'Wishing you a wonderful year ahead'], ramadan: ['Ramadhan Kareem', 'Wishing you a blessed month'] };
      for (const id of ['christmas', 'new_year', 'ramadan']) {
        if (id !== 'christmas') await choose(page, sleep, id);
        const doc = await printNow(page, sleep, [PKG]);
        const t = doc ? doc.text : '';
        check(id + ': prints with its border and greeting', !!doc && doc.seasonal === 1 && doc.frames === 1 && t.includes(wishes[id][0]) && t.includes(wishes[id][1]) && /Scan to rate us/.test(t), t);
        check(id + ': no "Rate Us" words, every package detail still there', !!doc && !/Rate Us/.test(t) && ['YOUR PERSONAL SHOPPER', 'SHEIN', '2026-12-17', 'ID: DVS0TEST', 'Customer: Sample Customer', 'Phone: 0700 000000', 'Desc: 3 dresses, 2 pairs of shoes', 'Items: 5', 'Balance: UGX 15,000', 'COMPLETE'].every((x) => t.includes(x)), t);
        check(id + ': both codes are on it', !!doc && (doc.html.match(/<img class="(mainqr|footqr)" src="data:image\/png/g) || []).length === 2);
        check(id + ': the greeting is in the display face', !!doc && /loaded/.test(doc.greetFace), doc && doc.greetFace);
        if (doc) await draw(page, doc, path.join(out, 'stickers-print-' + id + '.png'));
      }

      // 5. Two packages at once, one with much more on it: one border each, both whole.
      await choose(page, sleep, 'christmas');
      const two = await printNow(page, sleep, [PKG, LONG]);
      check('two stickers at once: a border on each', !!two && two.stickers === 2 && two.seasonal === 2 && two.frames === 2, two && JSON.stringify([two.stickers, two.seasonal, two.frames]));
      check('the long one keeps its greeting and its details', !!two && two.text.includes('kitchen towels') && two.text.includes('Ref: SF-1234567') && two.text.includes('MISSING ITEMS') && (two.text.match(/Merry Christmas/g) || []).length === 2, two && two.text);
      if (two) await draw(page, two, path.join(out, 'stickers-print-two.png'));

      // 6. Changed on another computer: the next sticker follows within a minute.
      await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').set({ design: 'ramadan', updatedBy: 'someone else', updatedAt: new Date().toISOString() }));
      let doc = await printNow(page, sleep, [PKG]);
      check('a change made elsewhere is not asked for at every sticker', !!doc && doc.text.includes('Merry Christmas'), doc && doc.text);
      await page.evaluate(() => { _stickerDesignReadAt = Date.now() - 61000; });
      doc = await printNow(page, sleep, [PKG]);
      check('after a minute the next sticker follows it', !!doc && doc.text.includes('Ramadhan Kareem'), doc && doc.text);

      // 7. Something unknown saved: the standard sticker.
      await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').set({ design: 'easter' }));
      await page.evaluate(() => { _stickerDesignReadAt = 0; });
      doc = await printNow(page, sleep, [PKG]);
      check('an unknown design prints the standard sticker', !!doc && doc.seasonal === 0 && /Rate Us/.test(doc.text), doc && doc.text);

      // 8. Back to Standard: byte for byte the sticker of step 1.
      await openSettings(page, sleep);
      await choose(page, sleep, 'standard');
      w = await lastWrite(page);
      check('Standard can be chosen again', !!w && w.value && w.value.design === 'standard', JSON.stringify(w));
      doc = await printNow(page, sleep, [PKG]);
      check('and prints exactly what it printed before any choice', !!doc && !!std && doc.html === std.html);

      // 9. Another branch: follows the main choice until it makes its own.
      await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').set({ design: 'new_year' }));
      await page.evaluate(() => { currentBranchId = 2; });
      doc = await printNow(page, sleep, [PKG]);
      check('a branch with no choice of its own follows the main one', !!doc && doc.text.includes('Happy New Year'), doc && doc.text);
      await openSettings(page, sleep);
      await choose(page, sleep, 'ramadan');
      w = await lastWrite(page);
      check('its own choice is saved under the branch', !!w && w.path === 'Shoppers/2/settings/stickerDesign' && w.value.design === 'ramadan', JSON.stringify(w));
      await page.evaluate(() => { currentBranchId = 1; });
      doc = await printNow(page, sleep, [PKG]);
      check('and leaves the main branch as it was', !!doc && doc.text.includes('Happy New Year'), doc && doc.text);

      console.log(passed + ' of ' + (passed + failed) + ' checks passed');
    },
  },

  // An older page: only its standard sticker, for the byte-for-byte comparison.
  stickersold: {
    steps: async ({ page, sleep }) => {
      const out = path.resolve(process.argv[3]);
      await catchPrints(page);
      const std = await printNow(page, sleep, [PKG]);
      fs.writeFileSync(path.join(out, 'stickers-standard-old.html'), std ? std.html : '');
      console.log(std ? 'kept the older page\'s standard sticker' : 'FAIL  the older page printed nothing');
    },
  },
};

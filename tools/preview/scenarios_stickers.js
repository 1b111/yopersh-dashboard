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
          // Where everything inside the first sticker sits, in the sticker's own
          // units, measured from the corner of its inside (within the border and
          // the room it keeps): [what, left, top, width, height].
          inside: (function () {
            if (!first) return [];
            // Every design is measured the same way, so that a line which only
            // just fits does not break in one and not in the other: at its own
            // natural size (the rule that stretches it over its page switched
            // off), 4 screen dots to the unit. This runs last, after the
            // document was kept, and the frame is thrown away afterwards.
            if (d.head.lastElementChild && /@page/.test(d.head.lastElementChild.textContent)) d.head.lastElementChild.disabled = true;
            d.documentElement.style.fontSize = '4px';
            n.style.width = '480px';
            const unit = 4;
            const cs = getComputedStyle(first);
            const box = first.getBoundingClientRect();
            const x0 = box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
            const y0 = box.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop);
            const r2 = (v) => Math.round(v / unit * 100) / 100;
            const list = [['inside', 0, 0, r2(first.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), r2(first.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom))]];
            first.querySelectorAll('.hdr, .hdr > div, .rule, .corow, .co, .dt, .ref, .bodyrow, .mainqr, .det, .det > div, .balbox, .badge, .foot, .footqr, .scan').forEach((el) => {
              const r = el.getBoundingClientRect();
              list.push([el.className || 'div', r2(r.left - x0), r2(r.top - y0), r2(r.width), r2(r.height), getComputedStyle(el).fontSize && r2(parseFloat(getComputedStyle(el).fontSize)), getComputedStyle(el).fontFamily.split(',')[0]]);
            });
            return list;
          })(),
        });
      };
    }));
  }).observe(document.body, { childList: true });
});

// The first place where the inside of sticker b is not the inside of sticker
// a: same pieces, same place, same size, same letter size and face. Two
// things are allowed at the foot, where the words are the new ones. The code
// and the words stand centred as a pair, so beside a longer line of words the
// rating code sits further left: its left edge is not held. And the greeting,
// the wish and "Scan to rate" are together half a unit (half a millimetre)
// less tall than "Rate Us", the stars and "Scan to rate": the foot, and so
// the whole inside, may be that much shorter.
const insideDiffers = (a, b) => {
  if (!a || !b || a.length !== b.length) return 'not the same pieces (' + (a || []).length + ' against ' + (b || []).length + ')';
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] !== b[i][0]) return 'piece ' + i + ' is ' + b[i][0] + ', was ' + a[i][0];
    for (let k = 1; k < a[i].length; k++) {
      if ((a[i][0] === 'footqr' || a[i][0] === 'scan') && (k === 1 || k === 3)) continue;
      if (a[i][0] === 'scan' && k === 2) continue;
      const atFoot = (a[i][0] === 'inside' || a[i][0] === 'foot') && k === 4 || a[i][0] === 'footqr' && k === 2;
      const same = typeof a[i][k] === 'number' ? Math.abs(a[i][k] - b[i][k]) <= (atFoot ? 0.6 : 0.2) : a[i][k] === b[i][k];
      if (!same) return a[i][0] + ' #' + i + ' ' + ['', 'left', 'top', 'width', 'height', 'letter size', 'face'][k] + ' ' + b[i][k] + ', was ' + a[i][k];
    }
  }
  return '';
};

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
        check(id + ': prints with its border and greeting', !!doc && doc.seasonal === 1 && doc.frames === 1 && t.includes(wishes[id][0]) && t.includes(wishes[id][1]) && /Scan to rate\s*$/.test(t.trim()), t);
        const diff = doc && std ? insideDiffers(std.inside, doc.inside) : 'nothing to compare';
        check(id + ': inside the border everything is where and as it is on the standard sticker', diff === '', diff);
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

  // A package with as much on it as a real busy one (made-up details of the
  // same lengths): how it sits on the 100 x 150 mm label. Saves each design
  // as the PDF the printer would be sent, and says its page size and pages.
  stickerslabel: {
    steps: async ({ page, sleep }) => {
      const out = path.resolve(process.argv[3]);
      await catchPrints(page);
      await page.evaluate(async () => {
        await database.ref('Shoppers/settings/company').set({ name: 'Your Personal Shopper', address: 'CORNER HOUSE OPP THE BUSINESS CENTRE KAMWOKYA.', phone: '+256700000000', email: 'info@yourcompanyname.com', logo: 'icon.jpeg' });
        await loadCompanySettings();
      });
      const busy = { packageId: '5ABC69QM', sofdasTrackingNumber: '#YPSABCDEFGHI', customerName: 'Sample Customer4905', customerPhone: '256700000000', description: 'Kaveera', numberOfItems: 16, isMissing: true, missingItemsCount: 0, staff_id: 'sample', sofdasOrderId: '15557', balance: 287120, company: 'Shein', date: '2026-12-17' };
      let standard = null;
      for (const id of (process.env.STICKER_DESIGNS || 'standard,christmas,new_year,ramadan').split(',')) {
        await page.evaluate((d) => database.ref('Shoppers/settings/stickerDesign').set({ design: d }), id);
        await page.evaluate(() => { if (typeof _stickerDesignReadAt !== 'undefined') _stickerDesignReadAt = 0; });
        const doc = await printNow(page, sleep, [busy]);
        if (!doc) { console.log('FAIL  ' + id + ': nothing printed'); continue; }
        const mm = /@page\{size:([\d.]+)mm ([\d.]+)mm/.exec(doc.page) || [0, 0, 0];
        const view = await page.browser().newPage();
        await view.setContent(doc.html, { waitUntil: 'networkidle0' });
        await view.evaluate(() => document.fonts.ready);
        const file = path.join(out, 'stickers-label-' + id + '.pdf');
        const pdf = await view.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
        await view.close();
        const pages = (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
        const ratio = Number(mm[2]) / Number(mm[1]);
        console.log(id + ': page ' + mm[1] + ' x ' + mm[2] + ' mm (height ' + ratio.toFixed(3) + ' x width; the label is 1.500), ' + pages + ' page(s) -> ' + file);
        if (id === 'standard') standard = doc;
        else if (standard) { const diff = insideDiffers(standard.inside, doc.inside); check(id + ': a full sticker has the same inside as the standard one', diff === '', diff); }
        await draw(page, doc, path.join(out, 'stickers-label-' + id + '.png'));
      }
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

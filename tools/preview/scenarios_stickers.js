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
          frames: d.querySelectorAll('.frameart > svg').length,
          sheets: d.querySelectorAll('.sheet').length,
          // A seasonal sticker stands on its label: where the label, its border,
          // the room inside the border and the inside itself are, in millimetres.
          label: (function () {
            const sheet = d.querySelector('.sheet');
            if (!sheet) return null;
            const mm = (el) => { const r = el.getBoundingClientRect(); const f = 25.4 / 96; return { x: r.left * f, y: r.top * f, w: r.width * f, h: r.height * f }; };
            const inner = sheet.querySelector('.sticker.season');
            return {
              // seen: the inside without the air above its first letters; that is what stands in the middle.
              sheet: mm(sheet), frame: mm(sheet.querySelector('.frameart')), room: mm(sheet.querySelector('.inbox')), seen: mm(sheet.querySelector('.fit')), inside: mm(inner),
              scale: inner.style.transform, unit: parseFloat(getComputedStyle(d.documentElement).fontSize) * 25.4 / 96,
            };
          })(),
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
            // (a seasonal inside is measured at its own size, not as set on the label)
            if (first.classList.contains('season')) first.style.transform = 'none';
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

// What is wrong with how a seasonal sticker stands on its label; '' when
// nothing is. shift: how far Settings moved it across (mm, minus is left).
const offTheLabel = (doc, shift) => {
  const L = doc && doc.label;
  if (!L) return 'it is not laid out on a label';
  const near = (a, b, t) => Math.abs(a - b) <= (t || 0.15);
  if (!/^@page\{size:101\.6mm 152\.4mm;margin:0;\}$/.test(doc.page)) return 'the page is not the label: ' + doc.page;
  if (!near(L.sheet.w, 101.6) || !(L.sheet.h > 151.9 && L.sheet.h <= 152.4)) return 'the label is ' + L.sheet.w.toFixed(1) + ' x ' + L.sheet.h.toFixed(1);
  if (!near(L.unit, 100 / 92, 0.002)) return 'the inside is not laid out at the standard sticker\'s size: unit ' + L.unit.toFixed(4) + ' mm';
  const left = L.frame.x - L.sheet.x, right = L.sheet.x + 101.6 - (L.frame.x + L.frame.w);
  const top = L.frame.y - L.sheet.y, bottom = L.sheet.y + 152.4 - (L.frame.y + L.frame.h);
  if (!near(left - right, 2 * (shift || 0))) return 'border ' + left.toFixed(2) + ' mm from the left edge, ' + right.toFixed(2) + ' from the right (moved ' + (shift || 0) + ')';
  if (!near(top, bottom)) return 'border ' + top.toFixed(2) + ' mm from the top, ' + bottom.toFixed(2) + ' from the bottom';
  if (left < 1 || right < 1 || top < 1) return 'the border is too near an edge: ' + [left, right, top].map((v) => v.toFixed(2)).join(' ');
  // The ornaments reach 7.5 mm in from the border's edge; the room starts at 8.8.
  if (!near(L.room.x - L.frame.x, 8.8) || !near(L.room.y - L.frame.y, 8.8) || !near(L.frame.w - L.room.w, 17.6) || !near(L.frame.h - L.room.h, 17.6)) return 'the room inside the border is not 8.8 mm in';
  const k = /^scale\(([\d.]+)\)$/.exec(L.scale || '');
  if (!k || !(Number(k[1]) > 0.5 && Number(k[1]) <= 1)) return 'the inside is not set smaller as a whole: ' + L.scale;
  // The inside is what is seen of it plus the air above its first letters (2.5 mm at most).
  const air = L.seen.y - L.inside.y;
  if (!near(L.inside.x, L.seen.x) || !near(L.inside.w, L.seen.w) || !near(L.inside.y + L.inside.h, L.seen.y + L.seen.h) || air < 0.3 || air > 2.5) return 'the inside and what is seen of it do not agree: air ' + air.toFixed(2);
  const gapL = L.seen.x - L.room.x, gapR = L.room.x + L.room.w - (L.seen.x + L.seen.w);
  const gapT = L.seen.y - L.room.y, gapB = L.room.y + L.room.h - (L.seen.y + L.seen.h);
  if (gapL < 0 || gapR < 0 || gapT < 0 || gapB < 0) return 'the inside reaches out of its room: ' + [gapL, gapR, gapT, gapB].map((v) => v.toFixed(2)).join(' ');
  if (!near(gapL, gapR, 0.25) || !near(gapT, gapB, 0.25)) return 'the inside is not in the middle: ' + [gapL, gapR, gapT, gapB].map((v) => v.toFixed(2)).join(' ');
  if (Math.min(gapL, gapT) > 1) return 'the inside could be larger: ' + [gapL, gapT].map((v) => v.toFixed(2)).join(' ');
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
  const mm = /@page\{size:([\d.]+)mm ([\d.]+)mm;margin:([\d.]+)/.exec(doc.page) || [0, 103, 150, 1.5];
  const view = await page.browser().newPage();
  const px = (v) => Math.round((Number(v) - 2 * Number(mm[3])) * 96 / 25.4);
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
        const off = offTheLabel(doc, 0);
        check(id + ': made for the label, border the same distance from both sides and both ends, inside in the middle', off === '', off);
        check(id + ': no "Rate Us" words, every package detail still there', !!doc && !/Rate Us/.test(t) && ['YOUR PERSONAL SHOPPER', 'SHEIN', '2026-12-17', 'ID: DVS0TEST', 'Customer: Sample Customer', 'Phone: 0700 000000', 'Desc: 3 dresses, 2 pairs of shoes', 'Items: 5', 'Balance: UGX 15,000', 'COMPLETE'].every((x) => t.includes(x)), t);
        check(id + ': both codes are on it', !!doc && (doc.html.match(/<img class="(mainqr|footqr)" src="data:image\/png/g) || []).length === 2);
        check(id + ': the greeting is in the display face', !!doc && /loaded/.test(doc.greetFace), doc && doc.greetFace);
        if (doc) await draw(page, doc, path.join(out, 'stickers-print-' + id + '.png'));
      }

      // 5. Two packages at once, one with much more on it: one border each, both whole.
      await choose(page, sleep, 'christmas');
      const two = await printNow(page, sleep, [PKG, LONG]);
      check('two stickers at once: a label and a border for each', !!two && two.stickers === 2 && two.seasonal === 2 && two.frames === 2 && two.sheets === 2, two && JSON.stringify([two.stickers, two.seasonal, two.frames, two.sheets]));
      check('the long one keeps its greeting and its details', !!two && two.text.includes('kitchen towels') && two.text.includes('Ref: SF-1234567') && two.text.includes('MISSING ITEMS') && (two.text.match(/Merry Christmas/g) || []).length === 2, two && two.text);
      if (two) await draw(page, two, path.join(out, 'stickers-print-two.png'));

      // 5b. Position on the label: one millimetre at a time, saved at once,
      // and the choice of design keeps it.
      const shiftRow = () => page.evaluate(() => ({ words: document.getElementById('stickerShiftValue').textContent, left: document.getElementById('stickerShiftLeftBtn').disabled, right: document.getElementById('stickerShiftRightBtn').disabled }));
      const moveBy = async (n) => { for (let i = 0; i < Math.abs(n); i++) { await page.evaluate((b) => document.getElementById(b).click(), n < 0 ? 'stickerShiftLeftBtn' : 'stickerShiftRightBtn'); await sleep(250); } };
      await openSettings(page, sleep);
      let row = await shiftRow();
      check('Settings shows the position: in the middle to begin with', row.words === 'In the middle' && !row.left && !row.right, JSON.stringify(row));
      await moveBy(-3);
      row = await shiftRow();
      w = await lastWrite(page);
      check('"Move left" three times: 3 mm to the left, saved for the branch without touching the design', row.words === '3 mm to the left' && !!w && w.op === 'update' && w.path === 'Shoppers/settings/stickerDesign' && w.value.labelShift === -3 && !('design' in w.value) && w.value.shiftBy === 'Amina Nakato', JSON.stringify([row, w]));
      await page.evaluate(() => { document.querySelector('.sticker-shift').scrollIntoView({ block: 'center' }); });
      await sleep(400);
      await shot('settings-position');
      let moved = await printNow(page, sleep, [PKG]);
      let off = offTheLabel(moved, -3);
      check('the next sticker stands 3 mm to the left, border and inside together', off === '' && !!moved && moved.text.includes('Merry Christmas'), off);
      if (moved) await draw(page, moved, path.join(out, 'stickers-print-moved-left.png'));
      await choose(page, sleep, 'new_year');
      await choose(page, sleep, 'christmas');
      moved = await printNow(page, sleep, [PKG]);
      off = offTheLabel(moved, -3);
      check('choosing another design and back keeps the position', off === '' && (await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').once('value').then((s) => s.val().labelShift))) === -3, off);
      await moveBy(-3);
      row = await shiftRow();
      check('it cannot be moved off the label: 4 mm is the most', row.words === '4 mm to the left' && row.left && !row.right, JSON.stringify(row));
      await moveBy(4);
      row = await shiftRow();
      moved = await printNow(page, sleep, [PKG]);
      off = offTheLabel(moved, 0);
      check('and back to the middle', row.words === 'In the middle' && off === '', JSON.stringify(row) + ' ' + off);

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

      // 8. Back to Standard: byte for byte the sticker of step 1, also when
      // the seasonal ones are moved across the label.
      await openSettings(page, sleep);
      await moveBy(-3);
      await choose(page, sleep, 'standard');
      w = await lastWrite(page);
      check('Standard can be chosen again', !!w && w.value && w.value.design === 'standard', JSON.stringify(w));
      doc = await printNow(page, sleep, [PKG]);
      check('and prints exactly what it printed before any choice, though the seasonal ones are moved 3 mm', !!doc && !!std && doc.html === std.html && (await page.evaluate(() => STICKER_SHIFT)) === -3);

      // 9. Another branch: follows the main choice until it makes its own.
      await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').set({ design: 'new_year' }));
      await page.evaluate(() => { currentBranchId = 2; });
      doc = await printNow(page, sleep, [PKG]);
      check('a branch with no choice of its own follows the main one', !!doc && doc.text.includes('Happy New Year'), doc && doc.text);
      // The main branch is moved 2 mm: that is its printer's, not this branch's.
      await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').update({ labelShift: 2 }));
      await page.evaluate(() => { _stickerDesignReadAt = 0; });
      doc = await printNow(page, sleep, [PKG]);
      off = offTheLabel(doc, 0);
      check('but not the main branch\'s position: its own printer starts in the middle', off === '', off);
      await openSettings(page, sleep);
      await moveBy(1);
      w = await lastWrite(page);
      check('moving it there makes the branch its own entry, with the design it was following', !!w && w.path === 'Shoppers/2/settings/stickerDesign' && w.value.labelShift === 1 && w.value.design === 'new_year', JSON.stringify(w));
      doc = await printNow(page, sleep, [PKG]);
      off = offTheLabel(doc, 1);
      check('and its stickers stand 1 mm to the right, still Happy New Year', off === '' && !!doc && doc.text.includes('Happy New Year'), off);
      await openSettings(page, sleep);
      await choose(page, sleep, 'ramadan');
      w = await lastWrite(page);
      check('its own choice is saved under the branch', !!w && w.path === 'Shoppers/2/settings/stickerDesign' && w.value.design === 'ramadan', JSON.stringify(w));
      await page.evaluate(() => { currentBranchId = 1; });
      doc = await printNow(page, sleep, [PKG]);
      off = offTheLabel(doc, 2);
      check('and leaves the main branch as it was', !!doc && doc.text.includes('Happy New Year') && off === '', (doc && doc.text) + ' ' + off);

      console.log(passed + ' of ' + (passed + failed) + ' checks passed');
    },
  },

  // A package with as much on it as a real busy one (made-up details of the
  // same lengths): how it sits on the 4 x 6 inch label. Saves each design
  // as the PDF the printer would be sent, and says its page size and pages.
  // STICKER_SHIFT_MM=-3 lays the seasonal ones out as moved by Settings.
  stickerslabel: {
    steps: async ({ page, sleep }) => {
      const out = path.resolve(process.argv[3]);
      await catchPrints(page);
      await page.evaluate(async () => {
        await database.ref('Shoppers/settings/company').set({ name: 'Your Personal Shopper', address: 'CORNER HOUSE OPP THE BUSINESS CENTRE KAMWOKYA.', phone: '+256700000000', email: 'info@yourcompanyname.com', logo: 'icon.jpeg' });
        await loadCompanySettings();
      });
      const busy = { packageId: 'DVS0BUSY', sofdasTrackingNumber: '#ABCDEFGHIJKL', customerName: 'Sample Customer1234', customerPhone: '256700000000', description: 'Clothes', numberOfItems: 14, isMissing: true, missingItemsCount: 0, staff_id: 'sample', sofdasOrderId: '12345', balance: 123450, company: 'Shein', date: '2026-12-17' };
      let standard = null;
      for (const id of (process.env.STICKER_DESIGNS || 'standard,christmas,new_year,ramadan').split(',')) {
        await page.evaluate((d, shift) => database.ref('Shoppers/settings/stickerDesign').set(shift ? { design: d, labelShift: shift } : { design: d }), id, Number(process.env.STICKER_SHIFT_MM || 0));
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
        else {
          if (standard) { const diff = insideDiffers(standard.inside, doc.inside); check(id + ': a full sticker has the same inside as the standard one', diff === '', diff); }
          const off = offTheLabel(doc, Number(process.env.STICKER_SHIFT_MM || 0));
          check(id + ': a full sticker is one label, border even, inside in the middle', off === '' && pages === 1, off + ' pages ' + pages);
          if (doc.label) console.log('      inside set to ' + doc.label.scale + ': ' + doc.label.seen.w.toFixed(1) + ' x ' + doc.label.seen.h.toFixed(1) + ' mm seen (air above the first letters ' + (doc.label.seen.y - doc.label.inside.y).toFixed(2) + ' mm) in a room of ' + doc.label.room.w.toFixed(1) + ' x ' + doc.label.room.h.toFixed(1) + ' mm');
        }
        await draw(page, doc, path.join(out, 'stickers-label-' + id + '.png'));
      }
      // Several at once: one label each, never an empty one after them.
      await page.evaluate(() => database.ref('Shoppers/settings/stickerDesign').set({ design: 'christmas' }));
      await page.evaluate(() => { _stickerDesignReadAt = 0; });
      const three = await printNow(page, sleep, [busy, PKG, LONG]);
      if (three) {
        const view = await page.browser().newPage();
        await view.setContent(three.html, { waitUntil: 'networkidle0' });
        await view.evaluate(() => document.fonts.ready);
        const pdf = await view.pdf({ path: path.join(out, 'stickers-label-three.pdf'), preferCSSPageSize: true, printBackground: true });
        await view.close();
        const pages = (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
        check('three seasonal stickers at once are three labels, no empty one', pages === 3 && three.sheets === 3, 'pages ' + pages + ', labels ' + three.sheets);
      } else check('three seasonal stickers at once print', false);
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

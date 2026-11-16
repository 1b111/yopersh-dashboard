// SafeBoda trips on the road, finished from the dashboard: Complete as
// Delivered, Return to Dispatch, Return to Store, Complete All, the trip
// closed on our side, and SafeBoda asked to cancel. Loaded by scenarios.js.
const SMALL = { packages: 400, dispatch: 300, pickups: 100, deliveries: 100 };
const check = (name, ok, detail) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + JSON.stringify(detail).slice(0, 700)}`);

const ids = (page) => page.evaluate(() => firebase.database().ref('Shoppers/transit/safeboda').once('value').then((s) => Object.keys(s.val() || {}).sort()));
const fire = (page) => page.evaluate(() => (window.__STUB_LISTENERS || []).filter((l) => /transit\/safeboda$/.test(l.path)).forEach((l) => l.fire()));
// what the page's own (pretend) database holds now
const at = (page, p) => page.evaluate((path) => firebase.database().ref(path).once('value').then((s) => s.val()), p);
const df = (page) => page.evaluate(() => getCurrentDateFormats());
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('#toastContainer .toast')].map((t) => t.innerText.replace(/\s+/g, ' ').replace(/×$/, '').trim()));
const cancels = (page) => page.evaluate(() => (window.__SFB_CANCELS || []).map((b) => b.trackingId));

// Two trips: Peter Okello has two packages (accepted), the other is still finding a rider.
const seed = async (page) => {
  await page.evaluate(async () => {
    const db = firebase.database();
    const T = (await db.ref('Shoppers/transit/safeboda').once('value')).val();
    const k = Object.keys(T).sort();
    const before = (id) => {
      const p = Object.assign({}, T[id]);
      ['deliveryProvider', 'safebodaTrackingId', 'transitGroupId', 'deliveryBoyName', 'deliveryBoyPhone', 'assignedAt', 'riderAcceptedAt', 'safebodaDriver', 'bikePlate'].forEach((f) => delete p[f]);
      return Object.assign(p, { status: 'out_for_delivery', staff_id: 'mubiru' });
    };
    const trips = {
      'trip-live-1': { trackingId: 'trip-live-1', status: 'DRIVER_ACCEPTED', branchId: 1, groupId: 'SB1', packages: { [k[0]]: before(k[0]), [k[1]]: before(k[1]) } },
      'trip-live-2': { trackingId: 'trip-live-2', status: 'TRIP_REQUESTED', branchId: 1, groupId: 'SB2', packages: { [k[2]]: before(k[2]) } },
    };
    // a balance that changed after booking reaches the transit copy only
    await db.ref('Shoppers/transit/safeboda/' + k[1] + '/balance').set(5000);
    await db.ref('Shoppers/safeboda/trips').set(trips);
    await db.ref('Shoppers/transit/groups').set({ SB1: { status: 'in_transit' }, SB2: { status: 'in_transit' } });
  });
  await fire(page);
  await new Promise((r) => setTimeout(r, 600));
};
const openTrip = async (page, sleep, text) => {
  await page.evaluate(() => { [...document.querySelectorAll('.modal')].forEach((m) => { m.style.display = 'none'; }); });
  await page.evaluate((t) => {
    document.getElementById('sfbTransit').scrollIntoView({ block: 'center' });
    [...document.querySelectorAll('#sfbTransit .transit-rider-card')].find((c) => c.innerText.toLowerCase().includes(t.toLowerCase())).click();
  }, text);
  await sleep(500);
};
const win = (page) => page.evaluate(() => {
  const m = document.getElementById('sfbTransitModal'), all = document.getElementById('sfbTransitAll');
  return {
    open: m.style.display === 'block',
    pkgs: m.querySelectorAll('.transit-pkg-card').length,
    acts: [...m.querySelectorAll('[data-sfb-act]')].map((b) => b.getAttribute('data-sfb-act')),
    all: !!all && getComputedStyle(all).display !== 'none',
    text: document.getElementById('sfbTransitBody').innerText.replace(/\s+/g, ' '),
  };
});
// Presses a button, answers the confirm box, and lets the list update.
const press = async (page, sleep, sel) => {
  await page.evaluate((s) => document.querySelector(s).click(), sel);
  await sleep(500);
  const box = await page.evaluate(() => ({ shown: document.getElementById('confirmModal').style.display === 'flex', title: document.getElementById('confirmTitle').textContent, text: document.getElementById('confirmMessage').textContent }));
  if (box.shown) await page.evaluate(() => document.getElementById('confirmOkBtn').click());
  await sleep(1200);
  await fire(page);
  await sleep(500);
  return box;
};
const btn = (act, id) => `#sfbTransitBody [data-sfb-act="${act}"][data-pkg="${id}"]`;

module.exports = {
  road: {
    variant: { big: SMALL },
    steps: async ({ page, shot, sleep }) => {
      await sleep(5000);
      await seed(page);
      const k = await ids(page);
      const d = await df(page);

      await openTrip(page, sleep, 'Peter Okello');
      let w = await win(page);
      check('the window for a SafeBoda trip has our riders’ three buttons on each package, and Complete All', w.open && w.pkgs === 2 && w.acts.join() === 'delivered,dispatch,store,delivered,dispatch,store' && w.all, w);
      check('…and says what finishing it here does', /finish it here/.test(w.text) && /only noted/.test(w.text), w.text);
      await shot('window');

      // ── Complete as Delivered, one of two ───────────────────────────────
      let box = await press(page, sleep, btn('delivered', k[0]));
      check('Complete asks first, names the rider, and warns the other package must be finished here too', box.shown && box.title === 'Complete Delivery' && /Delivered by Peter Okello/.test(box.text) && /other 1 package/.test(box.text), box);
      const dv = await at(page, `Shoppers/deliveries/daily/${d.today}/${k[0]}`);
      check('delivered: filed under today with the SafeBoda rider as the one who delivered, and who pressed the button',
        !!dv && dv.status === 'delivered' && dv.deliveryProvider === 'safeboda' && dv.deliveryBoyName === 'Peter Okello' && dv.riderContact === '+256700900000' && dv.bikePlate === 'UFB 204K' && dv.confirmedBy === 'Amina Nakato' && dv.completedVia === 'dashboard' && dv.safebodaTrackingId === 'trip-live-1', dv);
      const lists = await Promise.all([`weekly/${d.week}`, `monthly/${d.month}`, `annual/${d.year}`].map((b) => at(page, `Shoppers/deliveries/${b}/${k[0]}`)));
      check('delivered: also in the week, month and year lists', lists.every((x) => x && x.status === 'delivered'), lists.map((x) => !!x));
      let trip = await at(page, 'Shoppers/safeboda/trips/trip-live-1');
      check('the trip is closed on our side, so SafeBoda’s later updates are only noted', trip.outcome === 'delivered' && trip.manual[k[0]].action === 'delivered' && trip.manual[k[0]].by === 'Amina Nakato' && trip.closedFromDashboard.safebodaStatus === 'DRIVER_ACCEPTED', trip);
      check('…the package left transit, the other is still there, the group is still out', !(await at(page, `Shoppers/transit/safeboda/${k[0]}`)) && !!(await at(page, `Shoppers/transit/safeboda/${k[1]}`)) && (await at(page, 'Shoppers/transit/groups/SB1/status')) === 'in_transit');
      w = await win(page);
      check('the window now lists one package and hides Complete All', w.pkgs === 1 && !w.all, w);

      // ── Return to Dispatch, the last of that trip ──────────────────────
      box = await press(page, sleep, btn('dispatch', k[1]));
      check('Return asks first; no cancel is promised, because one of the trip’s packages was delivered', box.shown && box.title === 'Return Package' && /to Dispatch\?/.test(box.text) && !/cancel/.test(box.text), box);
      const back = await at(page, `Shoppers/dispatch/${k[1]}`);
      check('returned to dispatch as it was before the booking, with the newer balance, and who returned it',
        !!back && back.status === 'out_for_delivery' && back.staff_id === 'mubiru' && back.balance === 5000 && back.returnedBy === 'Amina Nakato' && back.safebodaLastOutcome === 'RETURNED_FROM_DASHBOARD' && back.safebodaLastTrackingId === 'trip-live-1'
        && !('deliveryProvider' in back) && !('safebodaTrackingId' in back) && !('transitGroupId' in back) && !('deliveryBoyName' in back) && !('riderAcceptedAt' in back), back);
      check('no dispatch history is added (the package was dispatched once)', !(await at(page, `Shoppers/dispatch_events/daily/${d.today}/${k[1]}`)));
      check('the trip’s group is marked delivered and SafeBoda is not asked to cancel', (await at(page, 'Shoppers/transit/groups/SB1/status')) === 'delivered' && (await cancels(page)).length === 0, await cancels(page));
      w = await win(page);
      check('the window says the trip is no longer in transit', /no longer in transit/.test(w.text), w.text);

      // ── Someone else finished it a moment earlier ──────────────────────
      await openTrip(page, sleep, 'No rider yet');
      w = await win(page);
      check('a one-package trip shows no Complete All', w.pkgs === 1 && !w.all, w);
      const saved = await at(page, `Shoppers/transit/safeboda/${k[2]}`);
      await page.evaluate((id) => firebase.database().ref('Shoppers/transit/safeboda/' + id).remove(), k[2]);
      await page.evaluate((s) => document.querySelector(s).click(), btn('dispatch', k[2]));
      await sleep(400);
      await page.evaluate(() => document.getElementById('confirmOkBtn').click());
      await sleep(900);
      check('a package already gone from transit is left alone, with a message', !(await at(page, `Shoppers/dispatch/${k[2]}`)) && !(await at(page, 'Shoppers/safeboda/trips/trip-live-2/outcome')) && (await toasts(page)).some((t) => /no longer in transit/.test(t)), await toasts(page));
      await page.evaluate((a) => firebase.database().ref('Shoppers/transit/safeboda/' + a.id).set(a.p), { id: k[2], p: saved });
      await fire(page);
      await sleep(500);

      // ── Return to Dispatch while SafeBoda still has the trip open ──────
      box = await press(page, sleep, btn('dispatch', k[2]));
      check('the question says SafeBoda will be asked to cancel', /SafeBoda will be asked to cancel/.test(box.text), box);
      check('returned to dispatch, trip closed as returned, group cancelled', !!(await at(page, `Shoppers/dispatch/${k[2]}`)) && (await at(page, 'Shoppers/safeboda/trips/trip-live-2/outcome')) === 'returned_to_dispatch' && (await at(page, 'Shoppers/transit/groups/SB2/status')) === 'cancelled');
      await sleep(800);
      const c = await at(page, 'Shoppers/safeboda/trips/trip-live-2/cancelFromDashboard');
      check('SafeBoda was asked to cancel that trip once, and its answer is kept on the trip', (await cancels(page)).join() === 'trip-live-2' && c && c.ok === true && c.by === 'Amina Nakato', { calls: await cancels(page), c });
      check('…and the person is told', (await toasts(page)).some((t) => /SafeBoda cancelled trip trip-liv/.test(t)), await toasts(page));
      const cards = await page.evaluate(() => document.querySelectorAll('#sfbTransit .transit-rider-card').length);
      check('no SafeBoda cards are left under in transit', cards === 0, cards);
      await shot('after');
    },
  },

  roadfail: {
    variant: { big: SMALL, cancelFails: true },
    steps: async ({ page, shot, sleep }) => {
      await sleep(5000);
      await seed(page);
      const k = await ids(page);
      const d = await df(page);

      await openTrip(page, sleep, 'Peter Okello');
      const box = await press(page, sleep, '#sfbTransitAll');
      check('Complete All asks once for both packages', box.shown && box.title === 'Complete All Deliveries' && /ALL 2 package/.test(box.text), box);
      const both = await Promise.all([k[0], k[1]].map((id) => at(page, `Shoppers/deliveries/daily/${d.today}/${id}`)));
      check('both are delivered, the trip and its group are closed, no cancel', both.every((x) => x && x.status === 'delivered' && x.deliveryBoyName === 'Peter Okello')
        && (await at(page, 'Shoppers/safeboda/trips/trip-live-1/outcome')) === 'delivered' && (await at(page, 'Shoppers/transit/groups/SB1/status')) === 'delivered' && (await cancels(page)).length === 0);

      await openTrip(page, sleep, 'No rider yet');
      const box2 = await press(page, sleep, btn('store', k[2]));
      check('Return to Store asks first and says SafeBoda will be asked to cancel', /to Store\?/.test(box2.text) && /asked to cancel/.test(box2.text), box2);
      const st = await at(page, `Shoppers/packages/${k[2]}`);
      const stl = await Promise.all([`daily/${d.today}`, `weekly/${d.week}`, `monthly/${d.month}`, `yearly/${d.year}`].map((b) => at(page, `Shoppers/packages/${b}/${k[2]}`)));
      check('returned to the store with the records our riders’ Return to Store writes', !!st && st.status === 'in_store' && st.date === d.today && st.returnedBy === 'Amina Nakato' && !('deliveryProvider' in st) && stl.every((x) => x && x.status === 'in_store'), { st, lists: stl.map((x) => !!x) });
      await sleep(800);
      const c = await at(page, 'Shoppers/safeboda/trips/trip-live-2/cancelFromDashboard');
      check('SafeBoda refuses the cancel: the return still stands and the refusal is kept', (await at(page, 'Shoppers/safeboda/trips/trip-live-2/outcome')) === 'returned_to_dispatch' && c && c.ok === false && c.answer === 'failed to cancel trip', c);
      check('…and the person is told to ask SafeBoda', (await toasts(page)).some((t) => /did not cancel trip/.test(t) && /failed to cancel trip/.test(t) && /Ask SafeBoda/.test(t)), await toasts(page));
      await shot('refused');
    },
  },

  roadsorter: {
    variant: { big: SMALL, role: 'sorters' },
    steps: async ({ page, shot, sleep }) => {
      await sleep(5000);
      await seed(page);
      const k = await ids(page);
      await page.evaluate((id) => firebase.database().ref('Shoppers/transit/safeboda/' + id + '/status').set('aborted'), k[2]);
      await fire(page);
      await sleep(500);
      const card = await page.evaluate(() => [...document.querySelectorAll('#sfbTransit .transit-rider-card')].map((c) => c.innerText.replace(/\s+/g, ' ')));
      check('a trip SafeBoda stopped after pickup says so on its card', card.some((c) => /SafeBoda stopped the trip after pickup/i.test(c)), card);
      await openTrip(page, sleep, 'Peter Okello');
      const w = await win(page);
      check('a sorter sees the trip but no buttons', w.open && w.pkgs === 2 && w.acts.length === 0 && !w.all, w);
    },
  },
};

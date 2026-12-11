// A stand-in for the Firebase SDK that behaves like the live database where it matters for
// download: listeners stay live and fire again on writes, off() works, key and child queries
// filter, a read under a live whole-list listener comes from memory, and every byte that the
// real server would send is counted in window.__METER. The database's web address
// (…firebaseio.com/<path>.json[?shallow=true]) is answered from the same data.
// Seeded from window.__STUB_DATA. Nothing reaches the real database.
(function () {
  var clone = function (v) { return v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)); };
  var root = clone(window.__STUB_DATA || {}) || {};
  var M = (window.__METER = { bytes: 0, by: {}, mark: function () { var b = M.bytes; return function () { return M.bytes - b; }; } });
  var writes = (window.__STUB_WRITES = []);
  window.__DUMP = function () { return clone(root); };
  function size(v) { return v === null || v === undefined ? 4 : JSON.stringify(v).length; }
  function meter(kind, path, v) { var n = typeof v === 'number' ? v : size(v); M.bytes += n; var k = kind + ' ' + path; M.by[k] = (M.by[k] || 0) + n; }
  function split(p) { return String(p || '').split('/').filter(Boolean); }
  var isInt = function (k) { return /^(0|-?[1-9]\d*)$/.test(k) && +k >= -2147483648 && +k <= 2147483647; };
  function keyOrder(a, b) { var ai = isInt(a), bi = isInt(b); if (ai && bi) return a - b; if (ai !== bi) return ai ? -1 : 1; return a < b ? -1 : a > b ? 1 : 0; }
  function get(parts) {
    var n = root;
    for (var i = 0; i < parts.length; i++) { if (n === null || typeof n !== 'object') return null; n = n[parts[i]]; if (n === undefined) return null; }
    return n;
  }
  function prune(v) {
    if (v && typeof v === 'object') { Object.keys(v).forEach(function (k) { v[k] = prune(v[k]); if (v[k] === null || v[k] === undefined) delete v[k]; }); return Object.keys(v).length ? v : null; }
    return v === undefined ? null : v;
  }
  function put(parts, value) {
    value = prune(clone(value));
    if (!parts.length) { root = value || {}; return; }
    var n = root, trail = [];
    for (var i = 0; i < parts.length - 1; i++) {
      if (n[parts[i]] === null || typeof n[parts[i]] !== 'object') { if (value === null) return; n[parts[i]] = {}; }
      trail.push([n, parts[i]]); n = n[parts[i]];
    }
    if (value === null) delete n[parts[parts.length - 1]]; else n[parts[parts.length - 1]] = value;
    for (var j = trail.length - 1; j >= 0; j--) { var o = trail[j][0][trail[j][1]]; if (o && typeof o === 'object' && !Object.keys(o).length) delete trail[j][0][trail[j][1]]; else break; }
  }
  function deepGet(o, p) { return split(p).reduce(function (x, k) { return x && typeof x === 'object' ? x[k] : undefined; }, o); }
  function orderedKeys(v, q) {
    if (v === null || typeof v !== 'object') return [];
    var keys = Object.keys(v);
    if (!q) return keys.sort(keyOrder);
    var val = function (k) { return q.order === 'key' ? k : q.order === 'value' ? v[k] : (v[k] && typeof v[k] === 'object' ? deepGet(v[k], q.child) : undefined); };
    var cmp = function (a, b) {
      if (q.order === 'key') return keyOrder(String(a), String(b));
      var an = a === undefined || a === null, bn = b === undefined || b === null;
      if (an || bn) return an && bn ? 0 : an ? -1 : 1;
      return a < b ? -1 : a > b ? 1 : 0;
    };
    keys = keys.filter(function (k) {
      var x = val(k);
      if ('equalTo' in q) return cmp(x, q.equalTo) === 0;
      if ('startAt' in q && cmp(x, q.startAt) < 0) return false;
      if ('endAt' in q && cmp(x, q.endAt) > 0) return false;
      return true;
    });
    keys.sort(function (a, b) { return cmp(val(a), val(b)) || keyOrder(a, b); });
    if (q.limitFirst) keys = keys.slice(0, q.limitFirst);
    if (q.limitLast) keys = keys.slice(-q.limitLast);
    return keys;
  }
  function view(parts, q) {
    var v = get(parts);
    if (!q || v === null || typeof v !== 'object') return clone(v);
    var out = {}; orderedKeys(v, q).forEach(function (k) { out[k] = v[k]; });
    return Object.keys(out).length ? clone(out) : null;
  }
  function snap(parts, q, given) {
    var v = given !== undefined ? given : view(parts, q);
    if (parts.join('/') === '.info/connected') v = true;
    var keys = orderedKeys(v, q && { order: q.order, child: q.child });
    return {
      key: parts.length ? parts[parts.length - 1] : null,
      val: function () { return clone(v); },
      exists: function () { return v !== null; },
      numChildren: function () { return keys.length; },
      hasChild: function (c) { return deepGet(v, c) !== undefined && deepGet(v, c) !== null; },
      hasChildren: function () { return keys.length > 0; },
      child: function (c) { var x = v && typeof v === 'object' ? deepGet(v, c) : undefined; return snap(parts.concat(split(c)), null, x === undefined ? null : x); },
      forEach: function (cb) { for (var i = 0; i < keys.length; i++) { if (cb(snap(parts.concat([keys[i]]), null, v[keys[i]])) === true) return true; } return false; },
      get ref() { return ref(parts.join('/')); },
    };
  }
  var listeners = (window.__STUB_LISTENERS = []);
  var qsig = function (q) { return q ? JSON.stringify(q) : ''; };
  var isPrefix = function (a, b) { if (a.length > b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  function covered(parts, except) { return listeners.some(function (l) { return l !== except && l.ev === 'value' && !l.q && isPrefix(l.parts, parts); }); }
  function notify(parts, value) {
    listeners.slice().forEach(function (l) {
      var below = isPrefix(l.parts, parts), above = !below && isPrefix(parts, l.parts);
      if (!below && !above) return;
      if (l.ev !== 'value') return;
      if (below && l.q && parts.length > l.parts.length) {
        // a change to one child of a filtered list reaches the listener only if that child is in the filter
        var k = parts[l.parts.length], probe = {}; probe[k] = (get(l.parts) || {})[k] || {};
        if (l.q.order === 'key' && !orderedKeys(probe, l.q).length) return;
      }
      if (l.delivered) meter('update', l.path, below ? value : view(l.parts, l.q));
      if (l.pending) return;
      l.pending = true;
      setTimeout(function () { l.pending = false; if (listeners.indexOf(l) < 0) return; l.delivered = true; l.cb(snap(l.parts, l.q)); }, 0);
    });
  }
  var pushN = 0;
  function ref(path, q) {
    var parts = split(path);
    var p = parts.join('/');
    var r = {
      key: parts.length ? parts[parts.length - 1] : null,
      toString: function () { return p; },
      child: function (c) { return ref(parts.concat(split(c)).join('/')); },
      once: function (ev, cb) {
        var s = snap(parts, q);
        if (q || !covered(parts)) meter('once', p, s.val());
        if (typeof cb === 'function') setTimeout(function () { cb(s); }, 0);
        return Promise.resolve(s);
      },
      on: function (ev, cb) {
        var l = { parts: parts, path: p, q: q || null, ev: ev, cb: cb, delivered: false, pending: true };
        listeners.push(l);
        setTimeout(function () {
          l.pending = false;
          if (listeners.indexOf(l) < 0) return;
          var s = snap(parts, q);
          var shared = listeners.some(function (o) { return o !== l && o.delivered && o.ev === ev && o.path === p && qsig(o.q) === qsig(l.q); });
          if (!shared && (q || !covered(parts, l))) meter('listen', p, s.val());
          l.delivered = true;
          if (ev === 'value') cb(s);
          else if (ev === 'child_added') s.forEach(function (c) { cb(c); });
        }, (window.__STUB_DELAY && window.__STUB_DELAY(p)) || 0);
        return cb;
      },
      off: function (ev, cb) {
        for (var i = listeners.length - 1; i >= 0; i--) {
          var l = listeners[i];
          if (l.path === p && qsig(l.q) === qsig(q) && (!ev || l.ev === ev) && (!cb || l.cb === cb)) listeners.splice(i, 1);
        }
      },
      get: function () { return r.once('value'); },
      set: function (v) { writes.push({ op: 'set', path: p, value: clone(v) }); put(parts, v); notify(parts, clone(v)); return Promise.resolve(); },
      update: function (o) {
        writes.push({ op: 'update', path: p, value: clone(o) });
        Object.keys(o || {}).forEach(function (k) { var at = parts.concat(split(k)); put(at, o[k]); notify(at, clone(o[k])); });
        return Promise.resolve();
      },
      remove: function () { writes.push({ op: 'remove', path: p }); put(parts, null); notify(parts, null); return Promise.resolve(); },
      push: function (v) { var c = ref(parts.concat(['-stub' + String(++pushN).padStart(6, '0')]).join('/')); if (v !== undefined) c.set(v); return c; },
      transaction: function (fn) { var next = fn(clone(get(parts))); if (next !== undefined) { put(parts, next); notify(parts, clone(next)); } return Promise.resolve({ committed: next !== undefined, snapshot: snap(parts) }); },
      onDisconnect: function () { var f = function () { return Promise.resolve(); }; return { set: f, remove: f, update: f, cancel: f }; },
    };
    var withQ = function (add) { var n = Object.assign({}, q || {}); Object.keys(add).forEach(function (k) { n[k] = add[k]; }); return ref(p, n); };
    r.orderByKey = function () { return withQ({ order: 'key' }); };
    r.orderByValue = function () { return withQ({ order: 'value' }); };
    r.orderByChild = function (c) { return withQ({ order: 'child', child: c }); };
    r.equalTo = function (v) { return withQ(Object.assign({ equalTo: v }, q && q.order ? {} : { order: 'key' })); };
    r.startAt = function (v) { return withQ(Object.assign({ startAt: v }, q && q.order ? {} : { order: 'key' })); };
    r.endAt = function (v) { return withQ(Object.assign({ endAt: v }, q && q.order ? {} : { order: 'key' })); };
    r.startAfter = r.startAt; r.endBefore = r.endAt;
    r.limitToFirst = function (n) { return withQ({ limitFirst: n }); };
    r.limitToLast = function (n) { return withQ({ limitLast: n }); };
    Object.defineProperty(r, 'parent', { get: function () { return parts.length ? ref(parts.slice(0, -1).join('/')) : null; } });
    Object.defineProperty(r, 'ref', { get: function () { return ref(p); } });
    return r;
  }
  var db = { ref: function (p) { return ref(p || ''); }, goOnline: function () {}, goOffline: function () {} };
  var database = function () { return db; };
  database.ServerValue = { TIMESTAMP: Date.now(), increment: function (n) { return n; } };
  window.firebase = { apps: [], initializeApp: function () { return {}; }, database: database };

  // The database's web address, and a quiet answer for every other outside address.
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.__FETCHES = [];
  window.fetch = function (input, init) {
    var url = String(input && input.url ? input.url : input);
    var m = /^https:\/\/[a-z0-9-]+\.firebaseio\.com\/(.*?)\.json(\?.*)?$/.exec(url);
    var answer = function (body) { var text = JSON.stringify(body); return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(JSON.parse(text)); }, text: function () { return Promise.resolve(text); } }); };
    if (m) {
      if (window.__STUB_REST_DOWN) return Promise.reject(new TypeError('Failed to fetch'));
      var parts = split(decodeURIComponent(m[1])), v = clone(get(parts));
      if (/[?&]shallow=true/.test(m[2] || '') && v && typeof v === 'object') Object.keys(v).forEach(function (k) { if (v[k] && typeof v[k] === 'object') v[k] = true; });
      meter('rest', parts.join('/') + (m[2] || ''), v);
      return answer(v);
    }
    if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(url) && realFetch) return realFetch(input, init);
    window.__FETCHES.push(url);
    return answer({});
  };
})();

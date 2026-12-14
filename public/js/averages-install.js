// Installing Averages as an app on a computer: Settings > About > App.
//
// Computers only. Phones and tablets get no manifest, so their browsers don't offer to install
// (their own "Add to Home Screen" still works, and opens in the browser like a bookmark).
// On a computer this page links the manifest and registers /sw.js, which also shows the offline page.
//
// window.AVI:
//   kind()      'prompt'  Chrome or Edge can show its install popup now
//               'safari'  Safari on a Mac: File > Add to Dock
//               'none'    anything else (Firefox, phones, tablets, already installed)
//   prompt()    shows the install popup; resolves 'accepted', 'dismissed' or 'unavailable'
//   installed() running as the installed app
//   desktop()   on a computer
// 'avi:change' fires on window when kind() may have changed.
(function () {
  'use strict';
  if (window.AVI) return;
  var UA = navigator.userAgent || '';

  function isDesktop() {
    try { if (navigator.userAgentData && navigator.userAgentData.mobile) return false; } catch (e) {}
    if (/iPhone|iPad|iPod|Android|Mobile/i.test(UA)) return false;
    // iPads ask for desktop sites by default and say they're a Mac; a Mac has no touch screen
    if (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1) return false;
    return true;
  }
  var DESKTOP = isDesktop();

  function mq(q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } }
  function installed() {
    return mq('(display-mode: standalone)') || mq('(display-mode: window-controls-overlay)') || navigator.standalone === true;
  }
  // Safari 17 and later on macOS Sonoma has File > Add to Dock
  function safariDock() {
    if (!/Macintosh/.test(UA) || !/Safari\//.test(UA) || /Chrome\/|Chromium\/|Edg\/|OPR\/|Firefox\/|FxiOS|CriOS/.test(UA)) return false;
    var m = /Version\/(\d+)/.exec(UA);
    return !!m && Number(m[1]) >= 17;
  }

  var saved = null, justInstalled = false;
  function fire() { try { window.dispatchEvent(new Event('avi:change')); } catch (e) {} }
  function kind() {
    if (!DESKTOP || justInstalled || installed()) return 'none';
    if (saved) return 'prompt';
    return safariDock() ? 'safari' : 'none';
  }
  function prompt() {
    var e = saved;
    if (!e) return Promise.resolve('unavailable');
    saved = null; // the browser's popup can only be shown once per event
    try { e.prompt(); } catch (err) { fire(); return Promise.resolve('unavailable'); }
    return Promise.resolve(e.userChoice).then(function (c) {
      if (c && c.outcome === 'accepted') justInstalled = true;
      fire();
      return c && c.outcome === 'accepted' ? 'accepted' : 'dismissed';
    }, function () { fire(); return 'dismissed'; });
  }
  var offline = { on: false, at: 0, used: false };
  window.AVI = { kind: kind, prompt: prompt, installed: installed, desktop: function () { return DESKTOP; }, offline: function () { return offline.on ? { at: offline.at } : null; } };
  if (!DESKTOP) return;

  // A saved copy of this page (the app's offline mode, sw.js) opened in a browser tab instead of the app window:
  // offline mode is the app's only, so the tab gets the offline page, which comes back here once it's online.
  var savedMeta = document.querySelector('meta[name="averages-saved"]');
  if (savedMeta && !installed()) {
    try { window.stop(); } catch (e) {}
    location.replace('/offline?back=' + encodeURIComponent(location.pathname + location.search));
    return;
  }

  var head = document.head || document.documentElement;
  if (!document.querySelector('link[rel="manifest"]')) {
    var link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    head.appendChild(link);
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); // no mini-infobar: Settings offers it instead (the address bar's install icon stays)
    saved = e;
    fire();
  });
  window.addEventListener('appinstalled', function () { saved = null; justInstalled = true; fire(); });

  // ---------- Finish updating: a newer version of Averages is out than this page has ----------
  // Every build has an id (scripts/port-pages.mjs): pages carry theirs (window.AVG_BUILD) and /version.json says
  // which one is live. When they differ, the Notifications button becomes "Finish updating" with the update arrow
  // (Windowed: the bell becomes the arrow), and it loads the page again, on the new version. Looked for a few
  // seconds after a page opens, every 30 minutes while it's showing, and when it comes back (5 minutes apart at most).
  var UPD = { on: false, at: 0 };
  var UPD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="9"/><path d="M12 16.5v-9"/><path d="M8.2 11.2 12 7.4l3.8 3.8"/></svg>';
  var UPD_CSS = 'html.avi-upd:not(.avi-off) #ntBtn{display:none!important}'
    + 'html.avi-upd .avb-wrap:not(.avi-upd-w){display:none!important}'
    + '.avi-upd-pill{cursor:pointer}.avi-upd-pill svg{width:20px;height:20px;flex:none}'
    + 'html.avi-off .avi-upd-pill,html.avi-off .avi-upd-w{display:none!important}';
  function updMine() { var b = window.AVG_BUILD; return typeof b === 'string' && b && b !== 'local' ? b : ''; }
  function updCheck(force) {
    if (!updMine() || UPD.on || offline.on || (!force && Date.now() - UPD.at < 5 * 60000)) return;
    UPD.at = Date.now();
    var f = typeof netFetch === 'function' ? netFetch : window.fetch;
    f.call(window, '/version.json?t=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var live = j && typeof j.build === 'string' ? j.build : '';
      if (!live || live === 'local' || live === updMine()) return;
      UPD.on = true;
      document.documentElement.classList.add('avi-upd');
      updPlace();
      try { window.dispatchEvent(new Event('avi:update')); } catch (e) { /* fine */ }
    }).catch(function () { /* offline: next time */ });
  }
  function updGo() { location.reload(); }
  var updEl = null;
  function updPlace() {
    if (!UPD.on || !document.body) return;
    if (!document.getElementById('aviUpdCss')) { var st = document.createElement('style'); st.id = 'aviUpdCss'; st.textContent = UPD_CSS; head.appendChild(st); }
    var bell = document.getElementById('ntBtn'), win = !bell && document.querySelector('.avb-wrap:not(.avi-upd-w)');
    var spot = bell || win; if (!spot || !spot.parentNode) return;
    if (!updEl) {
      var label = tr('Finish updating');
      if (bell) {
        updEl = document.createElement('button'); updEl.type = 'button'; updEl.className = 'nt-btn avi-upd-pill'; updEl.id = 'aviUpd';
        updEl.innerHTML = UPD_ICON + '<span></span>'; updEl.lastChild.textContent = label;
        updEl.title = tr('A new version of Averages is ready. This loads it.');
        updEl.addEventListener('click', updGo);
      } else {
        updEl = document.createElement('div'); updEl.className = 'avb-wrap avi-upd-w';
        updEl.innerHTML = '<button type="button" class="avb-btn" id="aviUpd">' + UPD_ICON + '</button>';
        var b = updEl.firstChild; b.setAttribute('aria-label', label); b.title = label;
        b.addEventListener('click', updGo);
      }
    }
    if (updEl.parentNode !== spot.parentNode || updEl.nextSibling !== spot) spot.parentNode.insertBefore(updEl, spot);
  }
  // pages draw (and redraw) their top bar after this script: it follows the bell
  if (window.MutationObserver) new MutationObserver(function () { if (UPD.on && (!updEl || !updEl.isConnected)) updPlace(); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('load', function () { setTimeout(function () { updCheck(true); }, 4000); });
  setInterval(function () { if (document.visibilityState === 'visible') updCheck(true); }, 30 * 60000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') updCheck(false); });
  window.AVI.update = function () { return UPD.on; };

  // The same worker push notifications use (averages-push.js registers it too); registering again is a no-op.
  function register() {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
  }
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);

  // In the app's own window the title bar takes the page's frame color, light or dark, instead of the manifest's.
  if (!installed()) return;
  var meta = document.createElement('meta');
  meta.name = 'theme-color';
  head.appendChild(meta);
  function frameColor() {
    var root = document.documentElement, cs = getComputedStyle(root);
    var c = (cs.getPropertyValue('--frame') || '').trim();
    if (c) return c;
    var b = document.body ? getComputedStyle(document.body).backgroundColor : '';
    if (b && b !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(b)) return b;
    return cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : '';
  }
  var last = '';
  function paint() {
    var c = frameColor();
    if (c && c !== last) { last = c; meta.content = c; }
  }
  paint();
  var watch = { attributes: true, attributeFilter: ['data-theme', 'class', 'style', 'data-wtheme'] }, mo = null;
  try { mo = new MutationObserver(paint); mo.observe(document.documentElement, watch); } catch (e) {}
  document.addEventListener('DOMContentLoaded', function () { paint(); if (mo && document.body) mo.observe(document.body, watch); });
  window.addEventListener('load', paint);
  try {
    var dark = window.matchMedia('(prefers-color-scheme: dark)');
    if (dark.addEventListener) dark.addEventListener('change', paint);
  } catch (e) {}

  // ---------- Offline mode (the installed app only) ----------
  // With no internet, the app shows what it last saved: each page opened while online (sw.js keeps the page and
  // its files) and the class data that page asked for (kept here, from the API's answers). Read-only: turning in,
  // sending and other changes still need the internet, and say so as they do now. The bell at the top reads
  // "Offline Mode" meanwhile. Back online, the page loads again with fresh data.
  // Signing out deletes all of it (the sign-in page clears every cache).
  var DATA_CACHE = 'averages-app-data-v1';
  var API = location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  var MAX_BYTES = 4e6;
  // dates and fingerprints change from one ask to the next: the saved answer is for the same thing without them
  var LOOSE = { since: 1, start: 1, end: 1, tz: 1 };
  function dataKey(u) {
    var url = new URL(u), q = [];
    url.searchParams.forEach(function (v, k) { if (!LOOSE[k]) q.push([k, v]); });
    q.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    return url.origin + url.pathname + (q.length ? '?' + q.map(function (p) { return encodeURIComponent(p[0]) + '=' + encodeURIComponent(p[1]); }).join('&') : '');
  }
  // class data only: sign-in and account changes always go to the network
  function keepsData(u) {
    if (typeof u !== 'string' || u.indexOf(API + '/') !== 0) return false;
    var path = u.slice(API.length).split('?')[0];
    return path === '/auth/me' || !/^\/(auth|billing|canva|google|ms|onedrive|media)(\/|$)/.test(path);
  }
  function save(u, res) {
    var type = res.headers.get('Content-Type') || '';
    if (type.indexOf('json') < 0 || Number(res.headers.get('Content-Length')) > MAX_BYTES || !window.caches) return;
    var fp = res.headers.get('X-Averages-Fp');
    res.text().then(function (body) {
      // "nothing changed since" answers mean the saved one is still right
      if (body.length > MAX_BYTES || /^\s*\{\s*"unchanged"\s*:\s*true/.test(body)) return;
      var h = { 'Content-Type': type, 'X-Averages-Saved': String(Date.now()) };
      if (fp) h['X-Averages-Fp'] = fp;
      return caches.open(DATA_CACHE).then(function (c) { return c.put(dataKey(u), new Response(body, { status: 200, headers: h })); });
    }).catch(function () { /* storage full or off: not saved this time */ });
  }
  function fromSaved(u) {
    if (!window.caches) return Promise.resolve(null);
    return caches.open(DATA_CACHE).then(function (c) { return c.match(dataKey(u)); }).then(function (hit) {
      if (!hit) return null;
      var at = Number(hit.headers.get('X-Averages-Saved')) || 0, fp = hit.headers.get('X-Averages-Fp');
      offline.used = true;
      goOffline(u.indexOf(API + '/data/bundle') === 0 ? at : 0, at);
      var since = null; try { since = new URL(u).searchParams.get('since'); } catch (e) {}
      if (since && fp && since === fp) return new Response('{"unchanged":true}', { status: 200, headers: { 'Content-Type': 'application/json', 'X-Averages-Fp': fp } });
      return hit;
    }).catch(function () { return null; });
  }
  var netFetch = window.fetch;
  if (typeof netFetch === 'function') {
    window.fetch = function (input, init) {
      var u = typeof input === 'string' ? input : input && typeof input.href === 'string' ? input.href : input && input.url;
      var method = String((init && init.method) || (input && typeof input === 'object' && input.method) || 'GET').toUpperCase();
      if (method !== 'GET' || !keepsData(u)) return netFetch.apply(this, arguments);
      return netFetch.apply(this, arguments).then(function (res) {
        if (offline.on) backOnline();
        if (res.ok) save(u, res.clone());
        return res;
      }, function (err) {
        // stopped on purpose (a page left, a timeout): not about being offline
        if (err && err.name === 'AbortError') throw err;
        return fromSaved(u).then(function (hit) { if (hit) return hit; throw err; });
      });
    };
  }

  // The bell at the top becomes "Offline Mode" (Fullscreen: #ntBtn's spot and look; Windowed: beside the profile).
  var OFF_CSS = 'html.avi-off #ntBtn,html.avi-off .avb-wrap{display:none!important}'
    + '.avi-off-pill{cursor:default;user-select:none}'
    + '.avi-off-pill svg{width:20px;height:20px;flex:none}'
    + '.nt-btn.avi-off-pill:hover{background:var(--inner);color:var(--ink-2)}'
    + '.avi-off-pill.avi-win{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 12px;margin-left:auto;margin-right:8px;border-radius:18px;'
    + 'background:rgba(20,21,31,.78);color:#fff;font-weight:700;font-size:14px;line-height:1;white-space:nowrap;flex-shrink:0}';
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 5.2-2.8"/><path d="M19 12.9a10 10 0 0 0-2.3-1.6"/>'
    + '<path d="M2 8.8a15 15 0 0 1 4.2-2.6"/><path d="M22 8.8a15 15 0 0 0-11.7-3.7"/><path d="M12 20h.01"/></svg>';
  function tr(s) { try { return window.AvI18n ? window.AvI18n.t(s) : s; } catch (e) { return s; } }
  function when(ms) {
    if (!ms) return '';
    var lang = (window.AvI18n && window.AvI18n.locale) || undefined, o = { hour: 'numeric', minute: '2-digit' }, z = '';
    try { z = window.averagesTimeZone ? window.averagesTimeZone() : ''; if (z) o.timeZone = z; } catch (e) {}
    var d = new Date(ms), day = function (x) { try { return x.toLocaleDateString('en-CA', z ? { timeZone: z } : {}); } catch (e) { return x.toDateString(); } };
    if (day(d) !== day(new Date())) { o.month = 'short'; o.day = 'numeric'; }
    try { return d.toLocaleString(lang, o); } catch (e) { return d.toLocaleString(); }
  }
  var pill = null, pillMo = null;
  function placePill() {
    if (!offline.on || !document.body) return;
    if (!document.getElementById('aviOffCss')) {
      var st = document.createElement('style'); st.id = 'aviOffCss'; st.textContent = OFF_CSS; (document.head || document.documentElement).appendChild(st);
    }
    var bell = document.getElementById('ntBtn'), win = !bell && (document.querySelector('.avb-wrap') || (function () { var p = document.getElementById('profileBtn'); return p && (p.closest('.profile-menu-wrap') || p); })());
    var spot = bell || win;
    if (!spot || !spot.parentNode) return;
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'aviOff'; pill.setAttribute('role', 'status'); pill.setAttribute('data-no-t', '');
    }
    pill.className = bell ? 'nt-btn avi-off-pill' : 'avi-off-pill avi-win';
    var label = tr('Offline Mode'), tip = offline.at ? tr('Showing what was saved at') + ' ' + when(offline.at) : tr('No internet connection');
    pill.innerHTML = ICON + '<span></span>';
    pill.lastChild.textContent = label;
    pill.title = tip; pill.setAttribute('aria-label', label + '. ' + tip);
    if (pill.parentNode !== spot.parentNode || pill.nextSibling !== spot) spot.parentNode.insertBefore(pill, spot);
  }
  // still right before the bell (or the Windowed bell, once it's drawn)
  function pillOk() {
    if (!pill || !pill.isConnected) return false;
    var spot = document.getElementById('ntBtn') || document.querySelector('.avb-wrap');
    return !spot || pill.nextSibling === spot;
  }
  function goOffline(bundleAt, anyAt) {
    var at = bundleAt || (offline.at ? 0 : anyAt);
    if (at) offline.at = at;
    var was = offline.on;
    offline.on = true;
    document.documentElement.classList.add('avi-off');
    placePill();
    // pages draw (and redraw) their top bar after this script: the pill follows the bell wherever it goes
    if (!pillMo && window.MutationObserver) {
      pillMo = new MutationObserver(function () { if (offline.on && !pillOk()) placePill(); });
      pillMo.observe(document.documentElement, { childList: true, subtree: true });
    }
    if (!was) { try { window.dispatchEvent(new Event('avi:offline')); } catch (e) {} }
  }
  function reloadWhenFree() {
    var a = document.activeElement;
    // never in the middle of typing: once the field is left
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { a.addEventListener('blur', function () { setTimeout(reloadWhenFree, 300); }, { once: true }); return; }
    location.reload();
  }
  function backOnline() {
    if (!offline.on) return;
    offline.on = false;
    document.documentElement.classList.remove('avi-off');
    if (pillMo) { pillMo.disconnect(); pillMo = null; }
    if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
    try { window.dispatchEvent(new Event('avi:offline')); } catch (e) {}
    // what's on screen came from the saved copy: load it again for real
    if (offline.used || savedMeta) reloadWhenFree();
  }
  if (savedMeta) { offline.used = true; goOffline(0, Number(savedMeta.content) || 0); }
  window.addEventListener('offline', function () { goOffline(0, 0); });
  window.addEventListener('online', backOnline);
  document.addEventListener('DOMContentLoaded', function () { if (offline.on) placePill(); });

  // The app window tells sw.js what this page used, so it can open with no internet next time.
  // Not when it was opened from the saved copy (there's nothing new to save).
  // The other main pages of the look in use, so they open offline too, not only the ones visited. Their files come
  // from this site (sw.js keeps them, one at a time, and only fetches what changed); nothing here asks Schoology.
  var FS_PAGES = ['home', 'assignments', 'grades', 'calendar', 'courses', 'course-hub', 'messages', 'files', 'contacts', 'settings'].map(function (x) { return '/IS/' + x; });
  var WIN_PAGES = ['/home', '/assignments', '/assignment', '/grades', '/gradebook', '/calendar', '/courses', '/course-home', '/course-materials', '/messages', '/files', '/contacts', '/settings'];
  function otherPages() {
    var here = location.pathname.replace(/\/$/, '');
    return FS_PAGES.indexOf(here) >= 0 ? FS_PAGES : WIN_PAGES.indexOf(here) >= 0 ? WIN_PAGES : [];
  }
  // The class data those pages need that Home doesn't load (the calendar's events, classmates). These go through
  // Schoology, so they're asked for one at a time, 5 seconds apart, at most every 30 minutes, and only when the saved
  // copy is older than that (opening the page itself keeps it fresh).
  var EXTRA_EVERY = 30 * 60000;
  function keepExtraData() {
    if (offline.on || !window.caches || !otherPages().length) return;
    var last = 0; try { last = Number(localStorage.getItem('averages_offline_extra_at')) || 0; } catch (e) {}
    if (Date.now() - last < EXTRA_EVERY) return;
    var d = new Date(), day = function (n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    var tz = ''; try { tz = window.averagesTimeZone ? window.averagesTimeZone() : ''; } catch (e) {}
    var list = [API + '/data/events?start=' + day(-120) + '&end=' + day(240) + (tz ? '&tz=' + encodeURIComponent(tz) : ''), API + '/data/classmates'];
    caches.open(DATA_CACHE).then(function (c) {
      // signed in (the app has saved who's signed in), or nothing to ask for
      return c.match(dataKey(API + '/auth/me')).then(function (me) {
        if (!me) return;
        try { localStorage.setItem('averages_offline_extra_at', String(Date.now())); } catch (e) {}
        var i = 0;
        (function next() {
          if (i >= list.length || offline.on) return;
          var u = list[i++];
          c.match(dataKey(u)).then(function (hit) {
            if (hit && Date.now() - (Number(hit.headers.get('X-Averages-Saved')) || 0) < EXTRA_EVERY) return next();
            // window.fetch saves the answer (above)
            return window.fetch(u, { credentials: 'include', cache: 'no-store' }).then(function () { setTimeout(next, 5000); }, function () {});
          }).catch(function () {});
        })();
      });
    }).catch(function () {});
  }
  // Offline, a link to another page loads it whole, from its saved copy (sw.js). Windowed pages otherwise fetch the
  // next page's data in the background, which fails quietly with no internet and leaves the click doing nothing.
  window.addEventListener('click', function (e) {
    if (!offline.on || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    e.preventDefault(); e.stopPropagation();
    location.assign(u.href);
  }, true);
  function keepPage(all) {
    if (savedMeta || offline.on || !navigator.serviceWorker) return;
    var items = [{ url: location.href, page: true }], seen = {};
    try {
      performance.getEntriesByType('resource').forEach(function (e) {
        var u = e.name;
        if (seen[u] || u.indexOf(location.origin + '/') !== 0 || /[?&]_rsc=/.test(u) || items.length >= 200) return;
        seen[u] = true; items.push({ url: u });
      });
    } catch (e) {}
    // the first page after the worker is set up isn't under its control yet, so it's sent to the worker itself
    var msg = { type: 'avi-keep', items: items };
    if (all) msg.others = otherPages().filter(function (x) { return x !== location.pathname.replace(/\/$/, ''); });
    navigator.serviceWorker.ready.then(function (reg) { if (reg.active) reg.active.postMessage(msg); }).catch(function () {});
    if (all) keepExtraData();
  }
  window.addEventListener('load', function () { setTimeout(function () { keepPage(false); }, 3000); setTimeout(function () { keepPage(true); }, 20000); });
})();

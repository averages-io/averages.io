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

  // ---------- Sync Across Devices: merging a device's changes (averages-fs-data.js, Windowed Settings) ----------
  // A device saves with the copy it last had (PUT /sync/settings base). If another device saved since, the API
  // answers 409 with the account's newer copy, and merge() puts this device's own changes on top of it: each setting
  // that differs from the copy this device last agreed with ("base", kept here) is this device's, every other one is
  // the account's. An old copy on one device can't write over settings changed on another.
  var SYNC_BASE = 'averages_sync_base', SYNC_DIRTY = 'averages_sync_dirty';
  var BY_SETTING = { settingsOptions: 1, appearance: 1, profile: 1, prefs: 1 };   // merged one setting at a time; the rest whole
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function stable(v) {
    if (v === undefined) return '~';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function same(a, b) { return stable(a) === stable(b); }
  function keysOf() { var out = []; [].forEach.call(arguments, function (o) { Object.keys(o || {}).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); }); }); return out; }
  function merge(base, mine, theirs) {
    mine = isObj(mine) ? mine : {}; theirs = isObj(theirs) ? theirs : {};
    if (!isObj(base)) return theirs;   // nothing to tell this device's changes by: the account's copy
    var out = {};
    keysOf(theirs, mine).forEach(function (k) {
      var b = base[k], m = mine[k], t = theirs[k], v;
      if (BY_SETTING[k] && isObj(m) && isObj(t)) {
        var bo = isObj(b) ? b : {}, o = {};
        keysOf(t, m).forEach(function (f) { var x = same(m[f], bo[f]) ? t[f] : m[f]; if (x !== undefined) o[f] = x; });
        out[k] = o; return;
      }
      v = same(m, b) ? t : m;
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage off */ } }
  window.AvSync = {
    merge: merge,
    same: same,
    /** The account's copy as this device last agreed with it. */
    base: function () { try { var v = JSON.parse(lsGet(SYNC_BASE) || 'null'); return isObj(v) ? v : null; } catch (e) { return null; } },
    setBase: function (settings) { if (isObj(settings)) lsSet(SYNC_BASE, JSON.stringify(settings)); },
    /** A change on this device not saved to the account yet (when it was made, or ''). */
    dirty: function () { return lsGet(SYNC_DIRTY) || ''; },
    setDirty: function (on) { lsSet(SYNC_DIRTY, on ? String(Date.now()) : null); },
    clean: function (mark) { if (!mark || lsGet(SYNC_DIRTY) === mark) lsSet(SYNC_DIRTY, null); },
  };

  // Windowed's old uploaded backgrounds were removed (its themes replaced them): what a device still keeps of one
  // (the picture itself, often a big data: address, and its sync version) goes, once, on any page of either look.
  (function dropOldBackground() {
    try {
      var ap = JSON.parse(lsGet('averages_appearance') || 'null');
      if (isObj(ap) && 'background' in ap) { delete ap.background; lsSet('averages_appearance', JSON.stringify(ap)); }
      var md = JSON.parse(lsGet('averages_sync_media') || 'null');
      if (isObj(md) && 'background' in md) { delete md.background; lsSet('averages_sync_media', JSON.stringify(md)); }
      var b = JSON.parse(lsGet(SYNC_BASE) || 'null');
      if (isObj(b) && isObj(b.appearance) && 'background' in b.appearance) { delete b.appearance.background; lsSet(SYNC_BASE, JSON.stringify(b)); }
    } catch (e) { /* storage off */ }
  })();

  // ---------- Sync Across Devices: choices the pages keep on the device (settings.prefs) ----------
  // Home's layout and shortcut tiles, the top bar's shortcuts, keyboard shortcuts, "Open in", the course page's cards, the grading term picked,
  // Files' own folders (and which files are in them), stars and folder colors, and pinned and muted conversations.
  // Each is one entry in the synced record, named by its key here, and merged on its own (BY_SETTING). The API keeps
  // the account's entries when a save leaves some out (a page that doesn't know them, a device that never set them).
  var PREFS = ['fsmock_order', 'fsmock_hidden2', 'fsmock_charts', 'fsmock_sumfirst', 'fsmock_shortcuts2', 'fsmock_sc_edit', 'fsmock_sc_ask', 'averages_topbar',
    'averages_shortcuts', 'averages_default_editor', 'fshub_cards', 'averages_term',
    'fsfiles_myfolders', 'fsfiles_infolder', 'fsfiles_stars', 'fshub_foldercolors', 'fsmsg_pins', 'fsmsg_muted'];
  var PREF_RAW = { averages_default_editor: 1 };   // a plain word, not JSON
  var PREF_MAX = 100000;
  // Lists a student builds up (stars, pins, their own folders): the first time a device syncs them, its own join the
  // account's instead of being replaced (two computers that each had starred folders keep both). After that, a change
  // is the whole new list, so taking a star off works.
  var PREF_JOIN = { fsfiles_stars: 'list', fsmsg_pins: 'list', fsmsg_muted: 'list', fsfiles_myfolders: 'byId', fsfiles_infolder: 'map', fshub_foldercolors: 'map' };
  function joinPref(kind, mine, theirs) {
    if (kind === 'map') return isObj(mine) && isObj(theirs) ? Object.assign({}, mine, theirs) : theirs;
    if (!Array.isArray(mine) || !Array.isArray(theirs)) return theirs;
    var out = theirs.slice(), seen = {};
    var id = function (x) { return kind === 'byId' ? (Array.isArray(x) ? String(x[0]) : stable(x)) : stable(x); };
    out.forEach(function (x) { seen[id(x)] = 1; });
    mine.forEach(function (x) { if (!seen[id(x)]) { seen[id(x)] = 1; out.push(x); } });
    return out;
  }   // one entry's most (a Files folder list with thousands of files is still well under)
  window.AvPrefs = {
    keys: PREFS.slice(),
    /** This device's entries, for the synced record; undefined when it has none (the account's are kept). */
    collect: function () {
      var out = {}, any = false;
      PREFS.forEach(function (k) {
        var s = lsGet(k), v; if (s == null || s.length > PREF_MAX) return;
        if (PREF_RAW[k]) v = s; else { try { v = JSON.parse(s); } catch (e) { return; } }
        if (v === null || v === undefined) return;
        out[k] = v; any = true;
      });
      return any ? out : undefined;
    },
    /**
     * The account's entries, put on this device. Returns the keys that changed here. join: this device's first sync of
     * them (no agreed copy yet): its own lists join the account's, and those keys are in .joined (to send back up).
     */
    apply: function (p, join) {
      var changed = []; changed.joined = []; if (!isObj(p)) return changed;
      var mine = join ? (window.AvPrefs.collect() || {}) : {};
      PREFS.forEach(function (k) {
        if (!(k in p) || p[k] === null || p[k] === undefined) return;
        var val = p[k];
        if (join && PREF_JOIN[k] && k in mine) { val = joinPref(PREF_JOIN[k], mine[k], p[k]); if (!same(val, p[k])) changed.joined.push(k); }
        var v = PREF_RAW[k] ? (typeof val === 'string' ? val : null) : JSON.stringify(val);
        if (v == null || v.length > PREF_MAX || lsGet(k) === v) return;
        lsSet(k, v); changed.push(k);
      });
      return changed;
    },
    /** Whether this device has never agreed on these with the account (its first sync of them: lists join, apply). */
    firstTime: function () { var b = window.AvSync.base(); return !(b && isObj(b.prefs)); },
    /** Entries this device has that the account's copy doesn't: sent up once, so choices made before syncing aren't lost. */
    missing: function (theirs) {
      var mine = window.AvPrefs.collect() || {}, t = isObj(theirs) ? theirs : {};
      return Object.keys(mine).filter(function (k) { return !(k in t); });
    },
    /** A page saved one of its own choices: it goes to the account's copy shortly (Fullscreen), or with the next save. */
    changed: function (k) {
      if (PREFS.indexOf(k) < 0) return;
      // pages save some of these as they draw (Home its layout, every time): the same as the account's copy is no change
      var base = window.AvSync.base(), bp = base && isObj(base.prefs) ? base.prefs : null, now = (window.AvPrefs.collect() || {})[k];
      if (bp && (k in bp) && same(bp[k], now)) return;
      if (window.FSX && typeof window.FSX.syncPush === 'function') { window.FSX.syncPush(); return; }
      window.AvSync.setDirty(true);
      try { window.dispatchEvent(new CustomEvent('averages:prefs-changed', { detail: { key: k } })); } catch (e) { /* fine */ }
    },
  };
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

  // ---------- The app's icon: the number of new notifications (the installed app only) ----------
  // The same number as the bell: Fullscreen's #ntCt, Windowed's bell (averages-bell.js calls AVI.badge). sw.js puts
  // a dot on it when a notification comes in with no window showing; the next page puts the number back. Signing out
  // clears it (fs-src/signin.html).
  var badgeLast = -1;
  window.AVI.badge = function (n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    if (!installed() || !navigator.setAppBadge || n === badgeLast) return;
    badgeLast = n;
    try { (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () {}); } catch (e) { /* not here */ }
  };
  document.addEventListener('DOMContentLoaded', function () {
    var ct = document.getElementById('ntCt');
    if (!ct || !installed() || !window.MutationObserver) return;
    var read = function () { window.AVI.badge(parseInt(ct.textContent, 10) || 0); };
    new MutationObserver(read).observe(ct, { childList: true, characterData: true, subtree: true });
    read();
  });

  // ---------- Files from outside the app: "Open with Averages" and Share (the installed app only) ----------
  // Kept for a few minutes in this browser (Cache Storage "averages-inbox", sw.js keeps shared ones the same way) and
  // taken by Turn in on the Fullscreen Assignments page (AVI.inbox.take). Signing out deletes them with every cache.
  var INBOX = 'averages-inbox', INBOX_MS = 10 * 60000, INBOX_MAX = 10, INBOX_BYTES = 95 * 1024 * 1024;
  window.AVI.inbox = {
    put: function (files) {
      if (!window.caches) return Promise.resolve(0);
      var list = [].slice.call(files || []).filter(function (f) { return f && f.size > 0 && f.size <= INBOX_BYTES; }).slice(0, INBOX_MAX), at = Date.now();
      return caches.open(INBOX).then(function (c) {
        return Promise.all(list.map(function (f, i) {
          return c.put(new Request(location.origin + '/__inbox/' + at + '-' + i), new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(String(f.name || 'file').slice(0, 200)), 'X-At': String(at) } }));
        }));
      }).then(function () { return list.length; }, function () { return 0; });
    },
    /** The files waiting (oldest first), now out of the inbox. */
    take: function () {
      if (!window.caches) return Promise.resolve([]);
      return caches.open(INBOX).then(function (c) {
        return c.keys().then(function (ks) {
          ks.sort(function (a, b) { return a.url < b.url ? -1 : 1; });
          return Promise.all(ks.map(function (k) {
            return c.match(k).then(function (r) {
              c.delete(k);
              if (!r || Date.now() - (Number(r.headers.get('X-At')) || 0) > INBOX_MS) return null;
              var name = 'file'; try { name = decodeURIComponent(r.headers.get('X-Name') || 'file'); } catch (e) { /* keep "file" */ }
              return r.blob().then(function (b) { return new File([b], name, { type: r.headers.get('Content-Type') || b.type || '' }); });
            });
          }));
        });
      }).then(function (l) { return l.filter(Boolean).slice(0, INBOX_MAX); }, function () { return []; });
    },
    clear: function () { return window.caches ? caches.delete(INBOX).catch(function () {}) : Promise.resolve(); },
  };
  // The Fullscreen page this is ('home', 'grades' ...; scripts/build-fs.mjs puts it in the <head>), or '' on any other page
  function fsPage() {
    var m = document.querySelector('meta[name="av-page"]');
    return (m && m.getAttribute('content')) || '';
  }
  function fullscreenLook() {
    try { var o = JSON.parse(localStorage.getItem('averages_settings_options') || '{}') || {}; return o.windowType === 'fullscreen'; } catch (e) { return false; }
  }
  // The Windowed look has no Turn in for these: what to do instead, and the files go
  function inboxNotWindowed() {
    window.AVI.inbox.clear();
    var show = function () {
      if (document.getElementById('aviNote') || !document.body) return;
      var d = document.createElement('div'); d.id = 'aviNote'; d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;z-index:2147483001;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(520px,calc(100vw - 32px));padding:12px 16px;border-radius:14px;background:rgba(20,21,31,.92);color:#fff;font:600 14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.3)';
      d.textContent = tr('Turning in a file from outside the app works in the Fullscreen look. You can switch in Settings > General > Window Type.');
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 9000);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }
  if (/[?&](inbox|open)=1\b/.test(location.search) && !fsPage()) inboxNotWindowed();

  // ---------- Opening the app: a file, a shortcut on its icon, or the icon itself ----------
  // The manifest's launch_handler keeps one window (focus-existing): a launch comes to the window that's open.
  //   - files (file_handlers, "Open with Averages"): to Turn in, where the student picks the assignment
  //   - a shortcut on the icon (Grades, Turn in...): that page, in this window
  //   - the icon itself (start_url "/"): just this window, as it is
  if ('launchQueue' in window && installed()) {
    window.launchQueue.setConsumer(function (p) {
      if (p && p.files && p.files.length) {
        Promise.all([].map.call(p.files, function (h) { return h && h.getFile ? h.getFile().catch(function () { return null; }) : null; })).then(function (files) {
          files = files.filter(Boolean); if (!files.length) return;
          if (!fullscreenLook()) { inboxNotWindowed(); return; }
          return window.AVI.inbox.put(files).then(function (n) {
            if (!n) return;
            if (fsPage() === 'assignments') window.dispatchEvent(new Event('avi:inbox'));
            else location.assign('/assignments?turnin=1&inbox=1');
          });
        });
        return;
      }
      var t; try { t = new URL(p && p.targetURL); } catch (e) { return; }
      if (t.origin !== location.origin || t.pathname === '/') return;
      // the shortcuts name Fullscreen's pages: in Windowed, its own page straight away (no second redirect)
      if (!fullscreenLook() && /^\/(home|grades|assignments|courses|calendar|messages|files|contacts|settings)$/.test(t.pathname)) t.pathname = '/wn' + t.pathname;
      if (t.pathname + t.search === location.pathname + location.search) return;
      location.assign(t.href);
    });
  }

  // ---------- The top bar in the title bar (the installed app's window-controls-overlay) ----------
  // Fullscreen: the top bar is the title bar. It's where the window is dragged from; its buttons stay buttons, and the
  // ones at the end make room for the window's own (right on Windows and Chromebooks, left on a Mac).
  // Windowed (and sign-in, onboarding): a plain strip like the usual title bar, with the page under it.
  var WCO_CSS = ''
    + 'html.avi-wco header.top{padding-left:var(--wco-l,0px)!important;padding-right:calc(var(--wco-r,0px) + 16px)!important;-webkit-app-region:drag;app-region:drag}'
    + 'html.avi-wco header.top :is(a,button,input,label,select,textarea,[role=button],[tabindex],.qbox){-webkit-app-region:no-drag;app-region:no-drag}'
    + 'html.avi-wco body>:not(#app):not(#aviBar){-webkit-app-region:no-drag;app-region:no-drag}'
    + '#aviBar{display:none}'
    + 'html.avi-wco.avi-wco-plain #aviBar{display:flex;position:fixed;z-index:2147483000;top:0;left:0;right:0;height:var(--wco-h,33px);align-items:center;gap:8px;'
    + 'padding-left:calc(var(--wco-l,0px) + 12px);box-sizing:border-box;font:400 12px/1 "Segoe UI",system-ui,-apple-system,sans-serif;background:var(--avi-bar,#e4e4e9);color:var(--avi-bar-ink,#1b1c22);'
    + '-webkit-app-region:drag;app-region:drag;user-select:none;pointer-events:none}'
    + 'html.avi-wco.avi-wco-plain #aviBar img{width:16px;height:16px;border-radius:4px}'
    + 'html.avi-wco.avi-wco-plain body{padding-top:var(--wco-h,33px)!important;box-sizing:border-box}';
  var wco = navigator.windowControlsOverlay, wcoT = 0;
  function barInk(c) {
    var m = /^#([0-9a-f]{6})$/i.exec(String(c || '').trim()) || null, r, g, b;
    if (m) { r = parseInt(m[1].slice(0, 2), 16); g = parseInt(m[1].slice(2, 4), 16); b = parseInt(m[1].slice(4), 16); }
    else { var q = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(c || '')); if (!q) return '#1b1c22'; r = +q[1]; g = +q[2]; b = +q[3]; }
    return (0.299 * r + 0.587 * g + 0.114 * b) > 140 ? '#1b1c22' : '#e8e9f0';
  }
  function wcoPaint() {
    var root = document.documentElement, on = !!(wco && wco.visible);
    root.classList.toggle('avi-wco', on);
    if (!on) return;
    if (!document.getElementById('aviWcoCss')) { var st = document.createElement('style'); st.id = 'aviWcoCss'; st.textContent = WCO_CSS; head.appendChild(st); }
    var r = wco.getTitlebarAreaRect ? wco.getTitlebarAreaRect() : null;
    if (r && r.width) {
      root.style.setProperty('--wco-l', Math.max(0, r.x) + 'px');
      root.style.setProperty('--wco-r', Math.max(0, window.innerWidth - r.x - r.width) + 'px');
      root.style.setProperty('--wco-h', Math.max(24, r.height) + 'px');
    }
    // the Fullscreen pages (their top bar) or a plain strip
    var top = document.querySelector('header.top'), plain = document.readyState === 'loading' ? !fsPage() : !top;
    root.classList.toggle('avi-wco-plain', plain);
    if (plain && document.body && !document.getElementById('aviBar')) {
      var bar = document.createElement('div'); bar.id = 'aviBar'; bar.setAttribute('aria-hidden', 'true');
      bar.innerHTML = '<img src="/app-icon-192.png" alt=""><span>Averages</span>';
      document.body.appendChild(bar);
    }
    var c = (document.querySelector('meta[name="theme-color"]') || {}).content || '';
    if (c) { root.style.setProperty('--avi-bar', c); root.style.setProperty('--avi-bar-ink', barInk(c)); }
  }
  if (wco && installed()) {
    // it moves a lot while the window is resized: once a frame is plenty
    wco.addEventListener('geometrychange', function () { if (!wcoT) wcoT = requestAnimationFrame(function () { wcoT = 0; wcoPaint(); }); });
    wcoPaint();
    document.addEventListener('DOMContentLoaded', wcoPaint);
    window.addEventListener('load', wcoPaint);
  }
  // ---------- Finish updating: a newer version of Averages is out than this page has ----------
  // Every build has an id (scripts/port-pages.mjs): pages carry theirs (window.AVG_BUILD) and /version.json says
  // which one is live. When they differ, the Notifications button becomes "Finish updating" with the update arrow
  // (Windowed: the bell becomes the arrow), and it loads the page again, on the new version. Looked for a few
  // seconds after a page opens, every 2 minutes while it's showing, and when the window comes back or is clicked back
  // into (a minute apart at most). /version.json is a tiny static file, so this costs nothing.
  // The installed app's own details (its manifest: the shortcuts, Open with, the title bar, its name) only change once
  // every window of the app is closed (Chrome's rule), so when those changed (version.json "app"), Finish updating
  // closes the window instead. A page can only close its own window when it hasn't gone to other pages (Chrome's rule
  // for window.close), so if it's still open a moment later, it says to close Averages and open it again.
  var UPD = { on: false, at: 0, restart: false };
  var UPD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="9"/><path d="M12 16.5v-9"/><path d="M8.2 11.2 12 7.4l3.8 3.8"/></svg>';
  var UPD_CSS = 'html.avi-upd:not(.avi-off) #ntBtn{display:none!important}'
    + 'html.avi-upd .avb-wrap:not(.avi-upd-w){display:none!important}'
    + '.avi-upd-pill{cursor:pointer}.avi-upd-pill svg{width:20px;height:20px;flex:none}'
    + 'html.avi-off .avi-upd-pill,html.avi-off .avi-upd-w{display:none!important}';
  function updMine() { var b = window.AVG_BUILD; return typeof b === 'string' && b && b !== 'local' ? b : ''; }
  function updCheck(force) {
    if (!updMine() || UPD.on || offline.on || (!force && Date.now() - UPD.at < 60000)) return;
    UPD.at = Date.now();
    var f = typeof netFetch === 'function' ? netFetch : window.fetch;
    f.call(window, '/version.json?t=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var live = j && typeof j.build === 'string' ? j.build : '';
      if (!live || live === 'local' || live === updMine()) return;
      var app = j && typeof j.app === 'string' ? j.app : '', mineApp = typeof window.AVG_APP === 'string' ? window.AVG_APP : '';
      UPD.restart = installed() && !!app && app !== 'local' && !!mineApp && mineApp !== 'local' && app !== mineApp;
      UPD.on = true;
      document.documentElement.classList.add('avi-upd');
      updPlace();
      try { window.dispatchEvent(new Event('avi:update')); } catch (e) { /* fine */ }
    }).catch(function () { /* offline: next time */ });
  }
  function updGo() {
    if (!UPD.restart) { location.reload(); return; }
    try { window.close(); } catch (e) { /* not this window's to close */ }
    // still here: the student closes it
    setTimeout(function () {
      if (document.getElementById('aviNote') || !document.body) return;
      var d = document.createElement('div'); d.id = 'aviNote'; d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;z-index:2147483001;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(520px,calc(100vw - 32px));padding:12px 16px;border-radius:14px;background:rgba(20,21,31,.92);color:#fff;font:600 14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.3)';
      d.textContent = tr('To finish updating, close Averages and open it again.');
      document.body.appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 9000);
    }, 400);
  }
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
        updEl.title = tr(UPD.restart ? 'A new version of Averages is ready. Close it and open it again to finish.' : 'A new version of Averages is ready. This loads it.');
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
  setInterval(function () { if (document.visibilityState === 'visible') updCheck(true); }, 2 * 60000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') updCheck(false); });
  // the app's window brought back from behind another one (it was never hidden, so no visibilitychange)
  window.addEventListener('focus', function () { updCheck(false); });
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
    if (c && c !== last) { last = c; meta.content = c; if (typeof wcoPaint === 'function' && wco && wco.visible) wcoPaint(); }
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
  var FS_PAGES = ['home', 'assignments', 'grades', 'calendar', 'courses', 'course-hub', 'messages', 'files', 'contacts', 'settings'].map(function (x) { return '/' + x; });
  var WIN_PAGES = ['home', 'assignments', 'assignment', 'grades', 'gradebook', 'calendar', 'courses', 'course-home', 'course-materials', 'messages', 'files', 'contacts', 'settings'].map(function (x) { return '/wn/' + x; });
  function otherPages() {
    var here = location.pathname.replace(/\/$/, '');
    // Fullscreen's Home is also at "/"
    return FS_PAGES.indexOf('/' + fsPage()) >= 0 ? FS_PAGES : WIN_PAGES.indexOf(here) >= 0 ? WIN_PAGES : [];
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

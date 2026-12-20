// Averages.io service worker: browser notifications, the offline page when a page can't load, and the installed
// app's offline mode. Registered by averages-install.js on computers and by averages-push.js when notifications are
// turned on. The network always answers first: saved copies are only used when there's no answer at all.
// Only the installed app's own window saves pages (averages-install.js sends the list), so a browser tab never does.
// API calls and sign-ins never pass through here; the app's saved class data is kept by averages-install.js.
'use strict';

// Cloudflare serves public/offline.html at /offline (and redirects /offline.html there).
const OFFLINE_URL = '/offline';
const OFFLINE_CACHE = 'averages-offline-v1';

/** Saves the offline page. Never fails the install: notifications must still work if this can't be fetched. */
async function saveOffline() {
  try {
    const res = await fetch(OFFLINE_URL, { cache: 'no-cache' });
    if (!res.ok) return;
    const cache = await caches.open(OFFLINE_CACHE);
    // a followed redirect can't answer a page load, so it's stored as a plain copy
    await cache.put(OFFLINE_URL, res.redirected ? new Response(await res.blob(), { status: 200, headers: res.headers }) : res);
  } catch (e) {
    // offline right now: tried again after the next page that loads (see haveOffline)
  }
}

// Checked once each time the worker starts, after a page loads from the network.
let offlineChecked = false;
async function haveOffline() {
  if (offlineChecked) return;
  offlineChecked = true;
  try {
    if (!(await (await caches.open(OFFLINE_CACHE)).match(OFFLINE_URL))) await saveOffline();
  } catch (e) {}
}

async function offlinePage() {
  try {
    const cache = await caches.open(OFFLINE_CACHE);
    const hit = await cache.match(OFFLINE_URL);
    if (hit) return hit;
  } catch (e) {}
  // never saved (sign-out clears the cache, or the first save failed): a bare page instead of the browser's error
  return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>You\'re offline</title><p style="font:16px system-ui,sans-serif;margin:48px;text-align:center">You\'re offline. Check your connection, then reload.</p><script>addEventListener("online",function(){location.reload()})</script>', {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ---------- The installed app's saved pages (offline mode) ----------
// Each page the app window opens, with the scripts, styles, fonts and pictures it used. Signing out deletes it
// (the sign-in page clears every cache).
const APP_CACHE = 'averages-app-v1';
const APP_MAX = 400;
// null until looked up after this worker starts; true once the app has saved something.
// Browser tabs on a computer where the app was never used: false, and their files are left alone.
let appSaved = null;
async function lookForAppSaves() {
  if (appSaved !== null) return appSaved;
  try { appSaved = await caches.has(APP_CACHE); } catch (e) { appSaved = false; }
  return appSaved;
}

// Our own addresses only: never the worker itself, the sign-in page, anything under /api, /auth or /ai, or the
// Ask A.I. model files (hundreds of MB, and Ask A.I. keeps its own copy).
function keepable(u) {
  let url;
  try { url = new URL(u, self.location.origin); } catch (e) { return null; }
  if (url.origin !== self.location.origin) return null;
  if (url.pathname === '/' || url.pathname === '/sw.js' || /^\/(api|auth|ai|cdn-cgi|models)(\/|$)/.test(url.pathname)) return null;
  url.hash = '';
  return url;
}

async function keepForApp(list) {
  const cache = await caches.open(APP_CACHE);
  appSaved = true;
  for (const item of list.slice(0, 200)) {
    const url = keepable(item && item.url);
    if (!url) continue;
    try {
      // the page itself is saved again every time (a new version since); the rest only once, they're versioned
      if (!item.page && (await cache.match(url.href))) continue;
      const res = await fetch(url.href, { credentials: 'same-origin' });
      if (!res.ok || res.redirected || res.type !== 'basic') continue;
      if (Number(res.headers.get('Content-Length')) > 8e6) continue;   // a big download, not part of a page
      await cache.put(url.href, res);
    } catch (e) {
      // offline or refused: kept from last time, if there was one
    }
  }
  try {
    const keys = await cache.keys();
    if (keys.length > APP_MAX) await Promise.all(keys.slice(0, keys.length - APP_MAX).map((k) => cache.delete(k)));
  } catch (e) {}
}

// The app's other main pages (averages-install.js), so they open offline without having been visited: one at a time,
// at most every 15 minutes, each only fetched again when it changed (If-None-Match), then the files it loads that
// aren't saved yet. All from this site; nothing here reaches Schoology.
let othersAt = 0;
async function keepOthers(paths) {
  if (Date.now() - othersAt < 15 * 60000) return;
  othersAt = Date.now();
  const cache = await caches.open(APP_CACHE);
  for (const p of paths.slice(0, 20)) {
    const url = keepable(p);
    if (!url) continue;
    try {
      const had = await cache.match(url.href);
      const headers = {};
      if (had && had.headers.get('ETag')) headers['If-None-Match'] = had.headers.get('ETag');
      else if (had && had.headers.get('Last-Modified')) headers['If-Modified-Since'] = had.headers.get('Last-Modified');
      const res = await fetch(url.href, { credentials: 'same-origin', cache: 'no-store', headers });
      if (res.status === 304 || !res.ok || res.redirected || res.type !== 'basic') continue;
      if (!/text\/html/.test(res.headers.get('Content-Type') || '')) continue;
      const html = await res.clone().text();
      await cache.put(url.href, res);
      const files = new Set();
      html.replace(/(?:src|href)="(\/[^"\s]+?\.(?:js|mjs|css|woff2?|png|svg|ico|jpe?g|webp)(?:\?[^"\s]*)?)"/g, (m, u) => { files.add(u.replace(/&amp;/g, '&')); return m; });
      html.replace(/\/_next\/static\/[A-Za-z0-9_\-./]+?\.(?:js|css)/g, (u) => { files.add(u); return u; });
      await keepForApp([...files].map((u) => ({ url: u })));   // skips what's already saved
    } catch (e) {
      // offline or refused: kept from last time, if there was one
    }
  }
}

// A saved page for a page load that got no answer, marked so the page knows (averages-install.js): a browser tab
// shows the offline page instead, and the app shows Offline Mode.
async function savedPage(url) {
  try {
    const cache = await caches.open(APP_CACHE);
    // "/" is Fullscreen's Home when signed in (worker/index.js): its saved copy is the one kept at /home
    const path = url.pathname === '/' ? '/home' : url.pathname;
    const hit = (await cache.match(url.origin + path + url.search)) || (await cache.match(url.origin + path, { ignoreSearch: true }));
    if (!hit) return null;
    appSaved = true;
    const at = Date.parse(hit.headers.get('Date') || '') || 0;
    const html = (await hit.text()).replace(/<head(\s[^>]*)?>/i, (m) => m + '<meta name="averages-saved" content="' + at + '">');
    const headers = new Headers(hit.headers);
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.set('Cache-Control', 'no-store');
    return new Response(html, { status: 200, headers });
  } catch (e) {
    return null;
  }
}

// The app window's list of what it used (averages-install.js). Only windows of this site can send it.
self.addEventListener('message', (event) => {
  const d = event.data;
  if (!d || d.type !== 'avi-keep' || !Array.isArray(d.items)) return;
  if (!event.source || event.source.type !== 'window') return;
  const others = Array.isArray(d.others) ? d.others.filter((x) => typeof x === 'string') : [];
  event.waitUntil(keepForApp(d.items).then(() => (others.length ? keepOthers(others) : null)));
});

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(saveOffline());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // pages start loading while this worker wakes up, so having it doesn't slow page loads down
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.enable(); } catch (e) {}
      }
      await self.clients.claim();
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => (k.startsWith('averages-offline-') && k !== OFFLINE_CACHE) || (k.startsWith('averages-app-v') && k !== APP_CACHE)).map((k) => caches.delete(k)));
      } catch (e) {}
      // not awaited before taking over: a slow connection mustn't hold up the pages waiting on this worker
      haveOffline();
    })()
  );
});

// ---------- Share to Averages (the installed app's share_target) ----------
// Files shared from another app arrive here as a form. They're kept like "Open with Averages" files
// (averages-install.js AVI.inbox: Cache Storage "averages-inbox", a few minutes at most) and Turn in opens to take them.
const INBOX = 'averages-inbox';
const INBOX_MAX = 10;
const INBOX_BYTES = 95 * 1024 * 1024;
async function takeShare(req) {
  const to = (q) => Response.redirect(new URL('/assignments?' + q, self.location.origin).href, 303);
  try {
    const form = await req.formData();
    const files = form.getAll('files').filter((f) => f && typeof f === 'object' && typeof f.name === 'string' && f.size > 0 && f.size <= INBOX_BYTES).slice(0, INBOX_MAX);
    if (!files.length) return to('turnin=1');
    const cache = await caches.open(INBOX), at = Date.now();
    await Promise.all(files.map((f, i) => cache.put(new Request(self.location.origin + '/__inbox/' + at + '-' + i), new Response(f, {
      headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(String(f.name || 'file').slice(0, 200)), 'X-At': String(at) },
    }))));
    return to('turnin=1&inbox=1');
  } catch (e) {
    return to('turnin=1');
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method === 'POST') {
    let u = null;
    try { u = new URL(req.url); } catch (e) { return; }
    if (u.origin === self.location.origin && u.pathname === '/share-target') event.respondWith(takeShare(req));
    return;
  }
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // Page loads (typing an address, links, reloads, the app window opening). The network answers as usual, error
  // pages included; only when there's no answer at all: the app's saved copy of the page, or else the offline page.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = (await event.preloadResponse) || (await fetch(req));
          event.waitUntil(haveOffline());
          return res;
        } catch (e) {
          return (await savedPage(url)) || offlinePage();
        }
      })()
    );
    return;
  }

  // The page's own files (scripts, styles, fonts, pictures): straight from the network, and from the app's saved
  // copy only when there's no answer. Left alone entirely where the app has never saved anything.
  if (appSaved === false || !keepable(url.href)) return;
  event.respondWith(
    fetch(req).catch(async (err) => {
      if (!(await lookForAppSaves())) throw err;
      const cache = await caches.open(APP_CACHE);
      // a Windowed page's background data for the next page (?_rsc=) is never a saved page's HTML
      const hit = (await cache.match(req)) || (url.searchParams.has('_rsc') ? null : await cache.match(req, { ignoreSearch: true }));
      if (hit) return hit;
      throw err;
    })
  );
});
lookForAppSaves();

/*
 * Only our own pages, as a path: "/grades", "/assignments?x=1". Anything else
 * (another site, "//host", "javascript:", a backslash trick) becomes /home,
 * so a notification can never send the student off Averages.
 */
function safePath(value) {
  if (typeof value !== 'string' || value.length > 200 || !/^\/(?![\/\\])/.test(value)) return '/home';
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin !== self.location.origin) return '/home';
    if (/^\/[\/\\]/.test(url.pathname)) return '/home';
    return url.pathname + url.search + url.hash;
  } catch (e) {
    return '/home';
  }
}

function text(value, fallback, max) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }
  if (!data || typeof data !== 'object') data = {};
  const tag = typeof data.tag === 'string' && /^[a-z0-9-]{1,40}$/.test(data.tag) ? data.tag : 'averages';
  // Every push must show a notification (userVisibleOnly), so a malformed one
  // still shows something plain rather than the browser's own generic text.
  // the installed app's icon gets a dot when no window is showing (the next page puts the bell's number on it)
  const dot = (async () => {
    try {
      if (!self.navigator || !self.navigator.setAppBadge) return;
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!wins.some((c) => c.visibilityState === 'visible')) await self.navigator.setAppBadge();
    } catch (e) {}
  })();
  event.waitUntil(dot);
  event.waitUntil(
    self.registration.showNotification(text(data.title, 'Averages', 60), {
      body: text(data.body, 'Something changed. Open Averages to see it.', 200),
      tag,
      // A newer notification of the same kind replaces the older one, and still alerts.
      renotify: true,
      icon: '/icon.png',
      data: { url: safePath(data.url) },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = safePath(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const target = new URL(path, self.location.origin).href;
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const ours = tabs.filter((c) => {
        try {
          return new URL(c.url).origin === self.location.origin;
        } catch (e) {
          return false;
        }
      });
      // The tab the student last used, if any (focused first).
      const tab = ours.find((c) => c.focused) || ours[0];
      if (tab) {
        try {
          const focused = await tab.focus();
          if (focused.url !== target && 'navigate' in focused) await focused.navigate(target);
          return;
        } catch (e) {
          // A tab this worker doesn't control can't be navigated: open a new one instead.
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })()
  );
});


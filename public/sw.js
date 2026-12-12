// Averages.io service worker: browser notifications, and the offline page when a page can't load.
// Registered by averages-install.js on computers and by averages-push.js when notifications are turned on.
// It caches nothing else: API calls, scripts, files and sign-ins always go straight to the network.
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

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(saveOffline());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('averages-offline-') && k !== OFFLINE_CACHE).map((k) => caches.delete(k)));
      } catch (e) {}
      await haveOffline();
      // pages start loading while this worker wakes up, so having it doesn't slow page loads down
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.enable(); } catch (e) {}
      }
      await self.clients.claim();
    })()
  );
});

// Page loads only (typing an address, links, reloads, the app window opening), on this site, GET.
// The network answers as usual, error pages included; only when there's no answer at all is the offline page shown.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate' || req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      try {
        const res = (await event.preloadResponse) || (await fetch(req));
        event.waitUntil(haveOffline());
        return res;
      } catch (e) {
        return offlinePage();
      }
    })()
  );
});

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


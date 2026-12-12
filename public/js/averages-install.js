// Installing Averages as an app on a computer: Settings > Appearance > App.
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
  window.AVI = { kind: kind, prompt: prompt, installed: installed, desktop: function () { return DESKTOP; } };
  if (!DESKTOP) return;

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
})();

/*
 * A district's own look on its own address (lincoln.averages.io), set by its System Admin in the Admin Panel
 * (admin.averages.io; the API's src/adminRoutes.ts). Loaded in <head> on every page (scripts/build-fs.mjs for
 * Fullscreen, app/layout.tsx for Windowed).
 *
 * On a district's address:
 *   - its logo, display name and accent color replace Averages.io's, unless the student turned
 *     "Use School Branding" off (averages_settings_options.schoolBranding, synced across devices like every option);
 *   - the look is kept on this device (averages_district_look) so the next page draws with it straight away, and
 *     asked of the API again (GET /branding/site/<name>) in case the district changed it.
 * Everywhere, once per tab: GET /branding/mine says where this student belongs. If their district has its own
 * address and this isn't it, they're sent there (the app's Worker does the same before the page even loads, from the
 * averages_home cookie the API sets; this catches students who signed in before their district made one).
 */
(function () {
  'use strict';
  var host = location.hostname;
  var API = /(^|\.)averages\.io$/.test(host) ? 'https://api.averages.io' : 'http://localhost:8787';
  var OTHER = ['app', 'www', 'api', 'admin', 'teach'];
  // lincoln.averages.io; and lincoln.localhost while developing (browsers send *.localhost to this machine)
  var m = /^([a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9]))\.(?:averages\.io|localhost)$/.exec(host);
  var sub = m && OTHER.indexOf(m[1]) === -1 ? m[1] : '';
  var LOOK_KEY = 'averages_district_look', OPTS_KEY = 'averages_settings_options', CHECKED_KEY = 'averages_district_checked';
  var root = document.documentElement;

  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ } }
  function enabled() { var o = read(OPTS_KEY); return !(o && o.schoolBranding === false); }
  function validLook(l) { return !!l && typeof l === 'object' && l.domain === sub; }
  var look = sub ? read(LOOK_KEY) : null;
  if (!validLook(look)) look = null;

  var COLOR = /^#[0-9a-f]{6}$/i, NAME = /^([A-Za-z0-9-]{1,8})(?:\.([A-Za-z0-9-]{1,4}))?$/;
  var LOGO = /^https:\/\/api\.averages\.io\/branding\/logo\/\d{1,20}\/\d{1,20}$|^http:\/\/localhost:8787\/branding\/logo\/\d{1,20}\/\d{1,20}$/;

  // ---- the accent: one !important rule, so the student's own color (set inline on <html> by the page) stays
  // underneath and comes back as soon as the look is off ----
  function paintAccent() {
    var el = document.getElementById('avBrand');
    var c = look && enabled() && COLOR.test(look.color || '') ? look.color : '';
    if (!c) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('style'); el.id = 'avBrand'; (document.head || root).appendChild(el); }
    var dark = 'color-mix(in srgb, ' + c + ' 82%, black)';
    el.textContent = 'html{--accent:' + c + '!important;--accent-hover:' + dark + '!important;--accent-dark:' + dark + '!important}';
  }

  // ---- the logo and name in Fullscreen's corner (.brand); the originals are kept to put back ----
  var orig = null;
  function paintBrand() {
    var brand = document.querySelector('.brand');
    if (!brand) return;
    var img = brand.querySelector('img'), b = brand.querySelector('b');
    if (!orig) orig = { src: img ? img.getAttribute('src') : '', html: b ? b.innerHTML : '' };
    var on = look && enabled();
    if (img) img.setAttribute('src', on && LOGO.test(look.logo || '') ? look.logo : orig.src);
    if (b) {
      var n = on && NAME.exec(String(look.name || ''));
      if (n) { b.textContent = n[1]; if (n[2]) { var sp = document.createElement('span'); sp.textContent = '.' + n[2]; b.appendChild(sp); } }
      else b.innerHTML = orig.html;
    }
    root.classList.remove('av-brand-wait');
  }

  function paint() { paintAccent(); if (document.readyState !== 'loading') paintBrand(); }

  if (sub) {
    // no flash of the Averages.io logo before the district's: the corner waits until the page is parsed
    if (look && enabled() && (look.logo || look.name)) {
      root.classList.add('av-brand-wait');
      var st = document.createElement('style');
      st.textContent = '.av-brand-wait .brand img,.av-brand-wait .brand b{visibility:hidden}';
      (document.head || root).appendChild(st);
      setTimeout(function () { root.classList.remove('av-brand-wait'); }, 3000);
    }
    paintAccent();
    document.addEventListener('DOMContentLoaded', paintBrand);
    // the district may have changed its look since this device last saw it
    fetch(API + '/branding/site/' + sub).then(function (r) { return r.ok ? r.json() : null; }).then(function (l) {
      if (!l) return;
      look = { domain: sub, name: l.name || null, color: l.color || null, logo: l.logo || null };
      write(LOOK_KEY, look); paint();
    }).catch(function () { /* keep the saved look */ });
    // "Use School Branding" changed: here, in another tab, or on another device (sync writes the same key)
    addEventListener('storage', function (e) { if (!e.key || e.key === OPTS_KEY || e.key === LOOK_KEY) paint(); });
    addEventListener('fs:synced-settings', paint);
  }

  // ---- once per tab: is this the right address for this student? ----
  var signinPage = location.pathname === '/' || /^\/(IS\/)?signin/.test(location.pathname) || /^\/auth\//.test(location.pathname);
  var checked = false;
  try { checked = sessionStorage.getItem(CHECKED_KEY) === host; } catch (e) { checked = false; }
  if (!signinPage && !checked && /(^|\.)averages\.io$/.test(host)) {
    fetch(API + '/branding/mine', { credentials: 'include' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d) return;
      try { sessionStorage.setItem(CHECKED_KEY, host); } catch (e) { /* asked again next page */ }
      var home = d.look && typeof d.look.domain === 'string' && /^[a-z0-9-]{3,30}$/.test(d.look.domain) ? d.look.domain : '';
      var rest = location.pathname + location.search + location.hash;
      if (home && home !== sub) location.replace('https://' + home + '.averages.io' + rest);
      else if (!home && sub) location.replace('https://app.averages.io' + rest);
    }).catch(function () { /* offline: stay */ });
  }

  // ---- for the Settings pages: the switch, shown only on a district's address ----
  window.AveragesBrand = {
    isDistrict: !!sub,
    enabled: enabled,
    /** Turns the look on or off here; the page's own option saver syncs it to the student's other devices. */
    set: function (on) {
      var o = read(OPTS_KEY) || {};
      o.schoolBranding = !!on;
      write(OPTS_KEY, o);
      paint();
    },
    apply: paint,
  };
})();

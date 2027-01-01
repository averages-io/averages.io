// Pages load this file as /js/<name>?v=<first 10 of its sha256> (scripts/build-fs.mjs), cached for a year:
// Cloudflare's cache key must keep the query string, or a deploy keeps serving the old copy under the new address.
// The Fullscreen pages' real data.
(function () {
  'use strict';
  var API = window.location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  var root = document.documentElement;
  var SS = window.sessionStorage, LS = window.localStorage;
  // which page this is (scripts/build-fs.mjs puts it in each page's <head>): Home is also at "/", the 404 page at any address
  var page = ((document.querySelector('meta[name="av-page"]') || {}).content) || 'home';
  var Q = new URLSearchParams(window.location.search);
  function sget(k) { try { return SS.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { SS.setItem(k, v); } catch (e) { /* storage full or off */ } }
  function sdel(k) { try { SS.removeItem(k); } catch (e) { /* off */ } }
  function lget(k) { try { return JSON.parse(LS.getItem(k) || 'null'); } catch (e) { return null; } }
  var stickCache = null;   // the New stickers' seen ids (FSX.stickers), read once per change
  function lset(k, v) { if (k === 'averages_seen') stickCache = null; try { LS.setItem(k, JSON.stringify(v)); } catch (e) { /* off */ } }
  function zone() { try { return (window.averagesTimeZone && window.averagesTimeZone()) || Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  // Opened from a browser notification (?alert=<type>, the API's src/notify.ts): this tab's copies are dropped, so the
  // page asks for everything again, and what's new opens (alertOpen). Off the address, so a reload doesn't repeat it.
  var ALERT = { grades: 'graded', assignments: 'new', messages: 'msg', announcements: 'ann', updates: 'any', due: 'due' }[Q.get('alert')] || '';
  if (ALERT) {
    dropCopies(); Q.delete('alert');
    try { history.replaceState(history.state, '', location.pathname + (String(Q) ? '?' + Q : '') + location.hash); } catch (e) { /* stays */ }
  }
  function dropCopies() {
    sdel('averages_bundle_cache');
    try { for (var i = SS.length - 1; i >= 0; i--) { var k = SS.key(i); if (k && k.indexOf('averages_extras_') === 0) SS.removeItem(k); } } catch (e) { /* off */ }
  }
  var ID = /^[A-Za-z0-9_-]{1,64}$/;
  var courseQ = ID.test(Q.get('course') || '') ? Q.get('course') : '';

  (function () {
    var E = window.Element && window.Element.prototype;
    if (!E || typeof E.animate !== 'function' || E.animate.__light) return;
    var orig = E.animate;
    var HEAVY = /^(height|width|min(Height|Width)|max(Height|Width)|padding(Top|Right|Bottom|Left)?|margin(Top|Right|Bottom|Left)?|top|right|bottom|left|filter|gridTemplate(Rows|Columns)|flexBasis|overflow)$/;
    var only = function (f, k) { var ks = Object.keys(f).filter(function (x) { return x !== 'offset' && x !== 'easing'; }); return ks.length === 1 && ks[0] === k; };
    function lighten(el, frames) {
      if (!Array.isArray(frames) || !frames.length) return frames;
      if (frames.length === 2 && only(frames[0], 'width') && only(frames[1], 'width') && /^0(%|px)?$/.test(String(frames[0].width)) && String(frames[1].width) === '100%') {
        el.style.width = '100%'; el.style.transformOrigin = 'left center';
        return [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }];
      }
      if (!frames.some(function (f) { return f && Object.keys(f).some(function (k) { return HEAVY.test(k); }); })) return frames;
      return frames.map(function (f) { var g = {}; Object.keys(f || {}).forEach(function (k) { if (!HEAVY.test(k)) g[k] = f[k]; }); return g; });
    }
    var light = function (frames, opts) { return orig.call(this, this.hasAttribute && this.hasAttribute('data-anim-size') ? frames : lighten(this, frames), opts); };
    light.__light = true;
    E.animate = light;
  })();

  // ---------- loading screen ----------
  root.classList.add('fs-wait');
  var css = document.createElement('style');
  css.textContent = (page === 'course-hub' ? 'html.fs-wait .crumb strong,html.fs-wait .hub-t h1,' : '') + 'html.fs-wait #syncLabel,html.fs-wait [data-av]:not([data-avk]){visibility:hidden}'
    + 'html.fs-wait #scroller .wrap>:not(.fs-skel):not(.hub-h){display:none!important}'
    + 'html:not(.fs-wait) .fs-skel{display:none}'
    + '.fs-skel{grid-column:1/-1;order:9;display:grid;gap:24px;align-items:start;min-width:0;pointer-events:none;user-select:none}'
    + '.fs-skel.k-split{grid-template-columns:minmax(0,1fr) clamp(360px,26vw,480px)}'
    + '.fs-skel.k-nav{grid-template-columns:var(--kw,300px) minmax(0,1fr)}'
    + '.fs-skel .k-col{display:flex;flex-direction:column;gap:24px;min-width:0}'
    + '.fs-skel .k-p{display:flex;flex-direction:column;gap:16px;padding:24px;border-radius:24px;background:var(--panel);min-width:0}'
    + '.fs-skel .k-p.k-tall{min-height:560px}'
    + '.fs-skel .k-row{display:flex;align-items:center;gap:12px;min-width:0}'
    + '.fs-skel .k-row.k-line{padding:8px 0;border-top:1px solid color-mix(in srgb,var(--inner) 60%,transparent)}'
    + '.fs-skel .k-row.k-line:first-of-type{border-top:0}'
    + '.fs-skel .k-tx{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0}'
    + '.fs-skel .k-grid{display:grid;gap:12px}'
    + '.fs-skel .skel-bar{display:block;max-width:100%}'
    + ':root:root .skel-bar,html.fs-wait .hub-meta:empty::before,html.fs-wait .hub-logo:empty{background-color:color-mix(in srgb,var(--ink) 10%,transparent)!important;background-image:none!important;animation:fsPulse 1.6s ease-in-out infinite!important}'
    + '@keyframes fsPulse{0%,100%{opacity:1}50%{opacity:.5}}'
    + '@media (prefers-reduced-motion:reduce){:root:root .skel-bar{animation:none!important}}'
    + '@media (max-width:1280px){.fs-skel.k-split{grid-template-columns:minmax(0,1fr)}}'
    + '@media (max-width:900px){.fs-skel.k-nav{grid-template-columns:minmax(0,1fr)}}'
    + 'html.fs-wait .hub-meta:empty::before{content:"";display:block}'
    + 'html.fs-wait .hub-meta:empty::before{width:min(440px,100%);height:16px;margin-top:12px;border-radius:999px}'

    + 'html.fs-boot .app,html.fs-boot .side,html.fs-boot .side *{transition:none!important}'
    + 'html{--panel-bg:var(--field);--panel-inner:var(--panel);--text-dark:var(--ink);--text-muted:var(--ink-2);--text-faint:var(--muted);--border:var(--inner);--accent-dark:var(--accent-hover);--accent-ring:color-mix(in srgb,var(--accent) 35%,transparent)}'
    + '@view-transition{navigation:auto}'
    + '::view-transition-old(fs-top),::view-transition-old(fs-side){display:none}'
    + '::view-transition-new(fs-top),::view-transition-new(fs-side){animation:none}'
    + '::view-transition-group(fs-top),::view-transition-group(fs-side){animation:none}'
    + '::view-transition-old(root),::view-transition-new(root){animation-duration:.16s}'
    + '@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}'
    + '.fs-fail{position:fixed;inset:0;z-index:101;display:grid;place-items:center;padding:24px;font:600 15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f4f4f7;color:#17181c;text-align:center}'
    + 'html[data-theme="dark"] .fs-fail{background:#16171d;color:#ecedf5}.fs-fail b{display:block;font-size:20px;margin-bottom:8px}.fs-fail button{margin-top:16px;font:inherit;padding:8px 16px;border-radius:12px;border:0;background:var(--accent,#b8352f);color:#fff;cursor:pointer}';
  (document.head || root).appendChild(css);

  // ---------- assignment status tags (FSX.st), the same everywhere ----------
  // What needs you (Missing, Late, Due today) is a sticker: solid, italic, a white edge, a soft shadow in its own color
  // and a lean of its own (no peeled corner). A grade is a big italic letter sticker with the points after it. Everything else is a calm,
  // straight tag. Each sticker's lean comes from its assignment, so it's the same
  // every visit. It only drops in the first time it's shown (averages_st_seen). With six or more Missing / Late on a page
  // they lie flat (html.fst-busy), so a hard day doesn't look like a wall of alarms.
  // display choices from Settings > Appearance (averages_settings_options), read each time they show
  var optRaw = null, optVal = {};
  function fsOpt() { var r = null; try { r = localStorage.getItem('averages_settings_options'); } catch (e) { /* storage off */ } if (r !== optRaw) { optRaw = r; try { optVal = JSON.parse(r || '{}') || {}; } catch (e) { optVal = {}; } } return optVal; }
  // "Hide grades until tapped": what's blurred (any page can add class fsx-g to something of its own)
  var HIDE_SEL = '.fst.f-gr,.fsx-g,.side-cl .g,.gt-g,.gt-p,.rg-s,.rg2 .sc,.gs-gr,.gs-tiles b,.gs-box,.mv small,.cr-g,#gNow,.wleg .v,#gdSum,.gd-gr,.gd-tiles b,.gd-chartbox,.gd-cp,.gd-total b,.gd-pc,.gd-note,.nt-end';
  var ST_CSS = ''
    + '.fst{--edge:var(--field);display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:9px;font-size:13px;font-weight:800;white-space:nowrap;line-height:1;flex:none;vertical-align:middle;'
    + 'background:color-mix(in srgb,var(--fk,var(--muted)) 15%,transparent);color:var(--fk,var(--ink-2));font-style:normal}'
    + '.fst svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}'
    + '.fst.f-q{--fk:var(--muted);color:var(--ink-2)}.fst.f-q.f-exc{font-style:italic;color:var(--muted)}'
    + '.fst.f-nod{background:none;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--muted) 35%,transparent);color:var(--muted)}'
    + '.fst.f-tom{--fk:var(--today)}.fst.f-ok{--fk:var(--good)}.fst.f-tl{--fk:#d9622b}html[data-theme="dark"] .fst.f-tl{--fk:#ff9466}'
    + '.fst.f-stk{position:relative;padding:0 12px 0 10px;font-weight:900;font-style:italic;letter-spacing:-.01em;color:var(--on,#fff);'
    + 'background:linear-gradient(180deg,color-mix(in srgb,var(--fk) 88%,#fff),var(--fk));'
    + 'box-shadow:0 0 0 2.5px var(--edge),0 6px 14px -6px color-mix(in srgb,var(--fk) 70%,#000),0 1px 2px rgba(0,0,0,.18);'
    + 'transform:rotate(var(--ft,-3deg));transition:transform .3s cubic-bezier(.34,1.56,.64,1),box-shadow .3s ease;will-change:transform;backface-visibility:hidden}'
    // will-change keeps each sticker drawn once on its own layer: without it, the browser redraws it sharp and snapped
    // to the pixel grid the moment a hover tilt ends, so it jumped and looked bolder for a frame
    + '.fst.f-stk.f-miss{--fk:#e5484d}.fst.f-stk.f-late{--fk:#f2774b}.fst.f-stk.f-tdy{--fk:#ffc53d;--on:#2b1d00}'
    + 'html[data-theme="dark"] .fst.f-stk.f-miss{--fk:#ff6b6b;--on:#2a0606}html[data-theme="dark"] .fst.f-stk.f-late{--fk:#ff9466;--on:#2a0f02}'
    + ':is(a,button,[role="row"],[role="link"],[role="button"],tr,li,.arow,.as-row,.mp-row,.ag-row,.ti-row,.up-ln,.gd-row,.gw):hover .fst.f-stk{transform:rotate(0) translateY(-1px) scale(1.05)}'
    + '.fst.f-gr{gap:8px;height:28px;padding:0 11px 0 0;margin-left:4px;background:color-mix(in srgb,var(--fk) 13%,transparent)}'
    + '.fst.f-gr .fgl{display:grid;place-items:center;min-width:40px;height:36px;margin:-4px 0 -4px -4px;padding:0 6px;border-radius:10px;font-size:26px;font-weight:900;font-style:italic;line-height:1;'
    + 'background:linear-gradient(180deg,color-mix(in srgb,var(--fk) 85%,#fff),var(--fk));color:#fff;box-shadow:0 0 0 2px var(--edge),0 4px 10px -5px color-mix(in srgb,var(--fk) 70%,#000);'
    + 'transform:rotate(var(--ft,-4deg));transition:transform .3s cubic-bezier(.34,1.56,.64,1);will-change:transform;backface-visibility:hidden}'
    + 'html[data-theme="dark"] .fst.f-gr .fgl{color:#0d1117}'
    // the letter is nudged by its own ink (stInk), so a slanted D or C sits in the middle of its tile in any font
    + '.fst.f-gr .fgl b{display:block;font:inherit;letter-spacing:-.05em;margin-right:.05em;text-box:trim-both cap alphabetic;transform:translate(var(--gx,0),var(--gy,0))}'
    + ':is(a,button,[role="row"],[role="link"],[role="button"],tr,li,.arow,.as-row,.mp-row,.ag-row,.ti-row,.up-ln,.gd-row,.gw):hover .fst.f-gr .fgl{transform:rotate(0) scale(1.06)}'
    + '.fst.f-gr .fpt{font-size:12px;font-weight:800;color:var(--ink-2);font-variant-numeric:tabular-nums}.fst.f-gr .fpt i{font-style:normal;color:var(--muted);margin:0 1px}'
    // grades: light mode keeps white letters on darker tiles (B is darkened so white reads on it)
    + '.fst.f-gr.f-ga{--fk:var(--good)}.fst.f-gr.f-gb{--fk:#1f6f8f}.fst.f-gr.f-gc{--fk:var(--warn)}.fst.f-gr.f-gd{--fk:var(--bad)}'
    + 'html[data-theme="dark"] .fst.f-gr.f-gb{--fk:#4aa3c7}html[data-theme="dark"] .fst.f-gr.f-gc{--fk:#f0c160}'
    // sizes
    + '.fst.f-sm{height:22px;font-size:11px;padding:0 8px;border-radius:7px;gap:4px}.fst.f-sm svg{width:12px;height:12px}'
    + '.fst.f-sm.f-stk{padding:0 8px 0 7px;box-shadow:0 0 0 2px var(--edge),0 3px 8px -4px color-mix(in srgb,var(--fk) 70%,#000)}'
    + '.fst.f-sm.f-gr{padding:0 8px 0 0;gap:6px;margin-left:3px}.fst.f-sm.f-gr .fgl{font-size:19px;height:28px;min-width:30px;border-radius:7px;margin:-3px 0 -3px -3px}.fst.f-sm.f-gr .fpt{font-size:11px}'
    + '.fst.f-lg{height:36px;font-size:15px;padding:0 15px;border-radius:12px}.fst.f-lg svg{width:17px;height:17px}'
    + '.fst.f-lg.f-gr{padding:0 14px 0 0;margin-left:5px}.fst.f-lg.f-gr .fgl{font-size:33px;height:46px;min-width:52px;border-radius:12px;margin:-5px 0 -5px -5px}.fst.f-lg.f-gr .fpt{font-size:14px}'
    // first time only: it drops in (stickers) or its check pops (turned in)
    + '.fst.f-new.f-stk,.fst.f-new.f-gr .fgl{animation:fstDrop .55s cubic-bezier(.34,1.56,.64,1) backwards;animation-delay:var(--fd,0s)}'
    + '.fst.f-new.f-ok svg{animation:fstPop .5s cubic-bezier(.34,1.56,.64,1) .2s backwards}'
    + '@keyframes fstDrop{0%{transform:translateY(-8px) rotate(-16deg) scale(.5);opacity:0}60%{opacity:1}}@keyframes fstPop{from{transform:scale(0) rotate(-40deg)}}'
    // a hard day: Missing / Late lie flat and lose the shadow (still solid, so they're still easy to spot)
    + 'html.fst-busy .fst.f-stk{transform:none!important;box-shadow:0 0 0 2px var(--edge)}'
    + 'body.potato-mode .fst,body.potato-mode .fst *{animation:none!important;transition:none!important}'
    + '@media (prefers-reduced-motion:reduce){.fst,.fst *{animation:none!important;transition:none!important}}'
    // "Letter grades on stickers" off: just the score, in the grade's color
    + '.fst.f-gr.f-nol{padding:0 11px;margin-left:0}.fst.f-sm.f-gr.f-nol{padding:0 8px}.fst.f-lg.f-gr.f-nol{padding:0 14px}.fst.f-gr.f-nol .fpt{color:color-mix(in srgb,var(--fk) 80%,var(--ink))}'
    + 'html.fsx-hide :is(' + HIDE_SEL + '):not(.fsx-shown){filter:blur(10px);scale:.9;opacity:.75;cursor:pointer;user-select:none}'
    // a chart doesn't shrink (#fsx-x only lifts this rule to the one above's weight) and shows no hover tips
    + 'html.fsx-hide :is(.gs-box,.gd-chartbox,#fsx-x):not(.fsx-shown){scale:none}html.fsx-hide :is(.gs-box,.gd-chartbox):not(.fsx-shown) *{pointer-events:none}'
    // a tapped grade defogs: the blur clears while it springs up to full size (shown at once with Reduce motion or Potato mode)
    + '.fsx-in{animation:fsxClear .45s ease,fsxGrow .55s cubic-bezier(.34,1.56,.64,1)}'
    + '@keyframes fsxClear{from{filter:blur(10px);opacity:.75}}@keyframes fsxGrow{from{scale:.9}}'
    + '@media (prefers-reduced-motion:reduce){.fsx-in{animation:none}}body.potato-mode .fsx-in{animation:none}';
  // blurred until tapped: the first tap shows it (and anything blurred inside it) instead of opening it
  root.classList.toggle('fsx-hide', !!fsOpt().hideGrades);
  document.addEventListener('click', function (e) {
    var el = root.classList.contains('fsx-hide') && e.target && e.target.closest && e.target.closest(HIDE_SEL);
    if (!el || el.classList.contains('fsx-shown')) return;
    for (var up = el.parentElement && el.parentElement.closest(HIDE_SEL); up && !up.classList.contains('fsx-shown'); up = up.parentElement && up.parentElement.closest(HIDE_SEL)) el = up;
    e.preventDefault(); e.stopPropagation();
    [el].concat([].slice.call(el.querySelectorAll(HIDE_SEL))).forEach(function (x) { x.classList.add('fsx-shown'); });
    el.classList.add('fsx-in'); setTimeout(function () { el.classList.remove('fsx-in'); }, 700);   // only the tapped one animates, once
  }, true);
  (function () { var st = document.createElement('style'); st.id = 'fstStyle'; st.textContent = ST_CSS; (document.head || root).appendChild(st); })();
  var ST_ICON = { alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="M5.5 12.5l4.2 4.2 8.8-9.2"/>', cal: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    msg: '<path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4 3v-3H5A1.5 1.5 0 0 1 3.5 16V8A1.5 1.5 0 0 1 5 6.5z"/>', up: '<path d="M7 17 17 7M9 7h8v8"/>' };
  var stSvg = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ST_ICON[k] + '</svg>'; };
  var stHash = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  var stSeen = null, stSeenDirty = false, stDelay = 0, stPageNew = {};
  function stIsNew(key) {
    if (!key) return false;
    if (!stSeen) { try { stSeen = JSON.parse(localStorage.getItem('averages_st_seen') || '{}') || {}; } catch (e) { stSeen = {}; } }
    // pages draw twice as they load (what's kept, then what's fresh): a tag first seen in the last 2.5 s is still new
    if (stSeen[key]) return !!stPageNew[key] && Date.now() - stPageNew[key] < 2500;
    stSeen[key] = stPageNew[key] = Date.now(); stSeenDirty = true;
    setTimeout(function () {
      if (!stSeenDirty) return; stSeenDirty = false;
      var ks = Object.keys(stSeen), old = Date.now() - 60 * 864e5;   // 60 days, at most 600
      ks.forEach(function (k) { if (stSeen[k] < old) delete stSeen[k]; });
      ks = Object.keys(stSeen); if (ks.length > 600) ks.sort(function (a, b) { return stSeen[a] - stSeen[b]; }).slice(0, ks.length - 600).forEach(function (k) { delete stSeen[k]; });
      try { localStorage.setItem('averages_st_seen', JSON.stringify(stSeen)); } catch (e) { /* full */ }
    }, 1500);
    return true;
  }
  /**
   * How far the letter's ink sits from the middle of its box, as a nudge that cancels it (em, cached per letter).
   * Bold italic capitals lean and sit low in their line, by a different amount in every system font.
   */
  var stInkCache = {}, stInkCtx = null;
  function stInk(L) {
    if (stInkCache[L]) return stInkCache[L];
    var out = '';
    try {
      if (!stInkCtx) stInkCtx = document.createElement('canvas').getContext('2d');
      var c = stInkCtx, fam = getComputedStyle(document.documentElement).getPropertyValue('--display').trim() || 'system-ui, sans-serif';
      c.font = 'italic 900 100px ' + fam;
      if ('letterSpacing' in c) c.letterSpacing = '-5px';
      var m = c.measureText(L);
      if (m.width && m.fontBoundingBoxAscent != null) {
        var box = m.width + ('letterSpacing' in c ? 5 : 0);   // the trailing -.05em is given back by the margin
        var dx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - box / 2;
        var dy = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        dx = Math.max(-12, Math.min(12, dx)); dy = Math.max(-12, Math.min(12, dy));
        // browsers that trim the line to the capitals centre them exactly; the rest get the measured nudge
        var trims = !!(window.CSS && CSS.supports && CSS.supports('text-box', 'trim-both cap alphabetic'));
        out = ';--gx:' + (-dx / 100).toFixed(3) + 'em' + (trims ? '' : ';--gy:' + (-dy / 100).toFixed(3) + 'em');
      }
    } catch (e) { out = ''; }
    return (stInkCache[L] = out);
  }
  var stEsc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  /**
   * One status tag. kind: missing | late | today | tomorrow | soon | nodate | turned | turnedlate | graded | excused | disc | note.
   * o: { id (the assignment, for its lean, its corner and "first time"), text (replaces the default words),
   *      size: 'sm' | 'lg', letter, got, pts (graded; text replaces the points), title,
   *      swap (graded: show the percent instead of the points when Settings > Appearance says so) }
   * Settings > Appearance can also leave the letter off graded stickers (stickerLetters: false).
   */
  // "Turned in earlier" (when Schoology doesn't say when) reads as plain "Turned in"
  function turnedIn(t) { t = String(t == null ? '' : t).trim(); return t && t !== 'earlier' ? 'Turned in ' + t : 'Turned in'; }
  function noEarlier(s) { return s == null ? s : String(s).replace(/^(Turned in(?: late)?) earlier$/, '$1'); }
  function fsSt(kind, o) {
    o = o || {};
    if (o.text || o.title) o = Object.assign({}, o, { text: noEarlier(o.text), title: noEarlier(o.title) });
    var sz = o.size ? ' f-' + o.size : '', id = o.id != null ? String(o.id) : '', h = stHash(id + ':' + kind);
    var lean = ((h & 1) ? 1 : -1) * (2 + (h >>> 1) % 41 / 10);   // 2 to 6 degrees, either way
    var t = o.title ? ' title="' + stEsc(o.title) + '"' : '';
    if (kind === 'graded') {
      var L = String(o.letter || ''), g = L.charAt(0).toLowerCase(), cls = g === 'a' ? 'f-ga' : g === 'b' ? 'f-gb' : g === 'c' ? 'f-gc' : 'f-gd';
      // "Scores on status stickers: Percent" (Settings > Appearance), only where the page asks (no percent beside it)
      if (o.swap && o.text == null && o.pts && fsOpt().stickerScores === 'percent') o = Object.assign({}, o, { text: Math.round(o.got / o.pts * 100) + '%' });
      var pts = o.text != null ? '<span class="fpt">' + stEsc(o.text) + '</span>' : o.pts ? '<span class="fpt">' + stEsc(o.got) + '<i>/</i>' + stEsc(o.pts) + '</span>' : '<span class="fpt">' + stEsc(o.got) + ' pts</span>';
      // "Letter grades on stickers" (Settings > Appearance) off: no letter, just the score
      var noL = fsOpt().stickerLetters === false;
      return '<span class="fst f-gr ' + cls + sz + (noL ? ' f-nol' : '') + (stIsNew(id && id + ':g') ? ' f-new' : '') + '" style="--ft:' + lean.toFixed(1) + 'deg' + (noL ? '' : stInk(L)) + '"' + t + '>' + (noL ? '' : '<span class="fgl"><b>' + stEsc(L) + '</b></span>') + pts + '</span>';
    }
    var stk = kind === 'missing' ? 'f-miss' : kind === 'late' ? 'f-late' : kind === 'today' ? 'f-tdy' : '';
    if (stk) {
      var isNew = stIsNew(id && id + ':' + kind), delay = isNew ? (stDelay++ % 10) * 0.05 : 0;
      if (isNew) setTimeout(function () { stDelay = 0; }, 600);
      return '<span class="fst f-stk ' + stk + sz + (isNew ? ' f-new' : '') + '" style="--ft:' + lean.toFixed(1) + 'deg;--fd:' + delay.toFixed(2) + 's"' + t + '>'
        + stSvg(kind === 'today' ? 'clock' : 'alert') + stEsc(o.text || (kind === 'missing' ? 'Missing' : kind === 'late' ? 'Late' : 'Due today')) + '</span>';
    }
    if (kind === 'turnedlate') return '<span class="fst f-tl' + sz + '"' + t + '>' + stSvg('clock') + stEsc(o.text || 'Turned in late') + '</span>';
    if (kind === 'turned') return '<span class="fst f-ok' + sz + (stIsNew(id && id + ':t') ? ' f-new' : '') + '"' + t + '>' + stSvg('check') + stEsc(o.text || 'Turned in') + '</span>';
    if (kind === 'tomorrow') return '<span class="fst f-tom' + sz + '"' + t + '>' + stSvg('cal') + stEsc(o.text || 'Tomorrow') + '</span>';
    if (kind === 'nodate') return '<span class="fst f-nod' + sz + '"' + t + '>' + stEsc(o.text || 'No due date') + '</span>';
    if (kind === 'excused') return '<span class="fst f-q f-exc' + sz + '"' + t + '>' + stEsc(o.text || 'Excused') + '</span>';
    if (kind === 'disc') return '<span class="fst f-q' + sz + '"' + t + '>' + stSvg('msg') + stEsc(o.text || 'Discussion') + '</span>';
    return '<span class="fst f-q' + sz + '"' + t + '>' + (o.icon && ST_ICON[o.icon] ? stSvg(o.icon) : '') + stEsc(o.text || '') + '</span>';
  }
  // six or more Missing / Late on the page: they lie flat (checked after anything redraws, at most once a frame)
  (function () {
    var queued = false;
    var check = function () { queued = false; var n = document.querySelectorAll('.fst.f-stk.f-miss,.fst.f-stk.f-late').length; root.classList.toggle('fst-busy', n >= 6); };
    var mo = new MutationObserver(function () { if (!queued) { queued = true; requestAnimationFrame(check); } });
    var start = function () { mo.observe(document.body, { childList: true, subtree: true }); check(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();

  // ---------- the page skeleton ----------
  window.__fsSkel = function () {
    var wrap = document.currentScript && document.currentScript.parentNode;
    if (!wrap || !root.classList.contains('fs-wait') || wrap.querySelector('.fs-skel')) return;
    var bar = function (w, h, r) { return '<span class="skel-bar" style="width:' + w + ';height:' + (h || 10) + 'px' + (r ? ';border-radius:' + r : '') + '"></span>'; };
    var fill = function (h, r) { return '<span class="skel-bar" style="flex:1 1 0;min-width:0;height:' + h + 'px;border-radius:' + r + '"></span>'; };
    var times = function (n, f) { var o = ''; for (var i = 0; i < n; i++) o += f(i); return o; };
    var W = ['62%', '48%', '70%', '40%', '56%', '66%', '44%', '58%'];
    var tile = function (n) { return bar(n + 'px', n, Math.round(n / 3.4) + 'px'); };
    var lines = function (i, a, b) { return '<span class="k-tx">' + bar(a || W[i % 8], 14) + bar(b || W[(i + 3) % 8].replace(/\d+/, function (x) { return Math.round(x * .7); }), 10) + '</span>'; };
    var row = function (i, right, t) { return '<div class="k-row k-line">' + tile(t || 36) + lines(i) + (right || '') + '</div>'; };
    var title = function (w) { return bar(w || '180px', 24, '8px'); };
    var panel = function (inner, cls) { return '<div class="k-p' + (cls ? ' ' + cls : '') + '">' + inner + '</div>'; };
    var search = function (h) { return bar('100%', h || 40, '14px'); };
    var col = function (inner) { return '<div class="k-col">' + inner + '</div>'; };
    var K = {
      home: ['split', col('<div class="k-tx" style="gap:12px">' + bar('min(420px,80%)', 48, '12px') + bar('160px', 16) + '</div>' + search(52)
          + '<div class="k-row" style="justify-content:center;flex-wrap:wrap;gap:8px">' + times(5, function (i) { return bar(['110px', '150px', '180px', '140px', '76px'][i], 44, '14px'); }) + '</div>'
          + panel(title('120px') + times(6, function (i) { return row(i, bar('72px', 16) + bar('76px', 28, '10px') + bar('52px', 12)); })))
        + col(panel(title('160px') + bar('100%', 88, '16px') + times(8, function (i) { return row(i, bar('48px', 22, '11px')); })))],
      grades: ['split', col(panel(title('200px') + '<div class="k-row" style="align-items:stretch;gap:24px">' + '<div class="k-tx" style="flex:0 0 240px;gap:16px">' + bar('140px', 64, '14px') + bar('120px', 22, '11px') + '<div class="k-row">' + bar('50%', 72, '16px') + bar('50%', 72, '16px') + '</div></div>' + '<div style="flex:1;min-width:0">' + bar('100%', 240, '16px') + '</div></div>')
          + panel(title('170px') + search() + times(6, function (i) { return row(i, bar('72px', 16) + bar('52px', 24, '12px') + bar('110px', 28, '8px')); })))
        + col(panel(title('190px') + times(6, function (i) { return row(i, bar('44px', 28, '8px')); })) + panel(title('190px') + times(3, function (i) { return row(i, bar('52px', 24, '12px')); })))],
      assignments: ['split', col(panel(title('200px') + '<div class="k-row">' + fill(40, '14px') + bar('120px', 40, '12px') + bar('180px', 40, '12px') + '</div>' + bar('min(480px,100%)', 40, '12px')
          + times(7, function (i) { return row(i, bar('96px', 32) + bar('84px', 28, '14px') + bar('92px', 36, '12px'), 40); })))
        + col(panel(title('150px') + '<div class="k-grid" style="grid-template-columns:repeat(5,1fr)">' + times(5, function () { return bar('100%', 104, '16px'); }) + '</div>' + bar('80%', 12))
          + panel(title('120px') + times(6, function (i) { return row(i, bar('24px', 24, '50%'), 28); })))],
      calendar: ['split', col(panel('<div class="k-row">' + bar('40px', 40, '12px') + bar('40px', 40, '12px') + bar('180px', 28, '8px') + '<span style="flex:1"></span>' + bar('200px', 40, '12px') + '</div>'
          + '<div class="k-row">' + fill(40, '14px') + bar('150px', 40, '12px') + bar('340px', 40, '12px') + '</div>'
          + '<div class="k-grid" style="grid-template-columns:repeat(7,minmax(0,1fr))">' + times(35, function () { return bar('100%', 112, '16px'); }) + '</div>'))
        + col(panel(title('150px') + times(9, function (i) { return row(i, bar('52px', 12)); })))],
      courses: ['one', col('<div class="k-row">' + fill(40, '14px') + bar('120px', 40, '12px') + bar('160px', 40, '12px') + '</div>'
          + panel(bar('100%', 12) + times(6, function (i) { return '<div class="k-row k-line">' + bar('20px', 20, '50%') + tile(28) + lines(i) + bar('72px', 16) + bar('160px', 28, '8px') + bar('120px', 22, '11px') + bar('64px', 22, '11px') + '</div>'; })))],
      files: ['nav', col(panel(times(3, function (i) { return '<div class="k-row">' + tile(26) + bar(W[i], 12) + '</div>'; }) + bar('100%', 1) + times(7, function (i) { return '<div class="k-row">' + tile(26) + bar(W[i + 2], 12) + '</div>'; })))
        + col(search(56) + title('140px') + '<div class="k-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">' + times(5, function (i) { return '<div class="k-tx">' + bar('100%', 124, '14px') + bar(W[i], 12) + bar('60%', 10) + '</div>'; }) + '</div>'
          + title('140px') + '<div class="k-grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">' + times(4, function (i) { return '<div class="k-tx">' + bar('100%', 172, '16px') + bar(W[i + 1], 12) + bar('60%', 10) + '</div>'; }) + '</div>'), '248px'],
      messages: ['nav', col(panel(search() + bar('220px', 40, '12px') + times(5, function (i) { return row(i, bar('48px', 10), 44); }), 'k-tall')) + col(panel('<div class="k-row">' + tile(44) + lines(0, '140px', '100px') + '</div>' + bar('100%', 1) + times(3, function (i) { return '<div class="k-row" style="justify-content:' + (i === 1 ? 'flex-end' : 'flex-start') + '">' + bar(['56%', '48%', '60%'][i], 56, '18px') + '</div>'; }), 'k-tall')), '380px'],
      contacts: ['nav', col(panel(search() + bar('320px', 40, '12px') + times(7, function (i) { return row(i, '', 40); }), 'k-tall')) + col(panel('<div class="k-tx" style="align-items:center;gap:12px">' + tile(96) + bar('160px', 24, '8px') + bar('200px', 12) + '<div class="k-row">' + bar('88px', 60, '12px') + bar('88px', 60, '12px') + '</div></div>' + bar('100%', 56, '12px') + bar('100%', 112, '12px'), 'k-tall')), '380px'],
      settings: ['nav', col(panel(search() + times(7, function (i) { return '<div class="k-row" style="padding:8px 4px">' + tile(24) + lines(i, '96px', '64px') + '</div>'; })))
        + col(panel(title('160px') + bar('220px', 12) + bar('100%', 104, '16px') + times(4, function (i) { return row(i, bar('120px', 12)); }), 'k-tall')), '300px'],
      'course-hub': ['split', col(bar('min(560px,100%)', 44, '12px') + panel(title('170px') + times(6, function (i) { return row(i, bar('64px', 22, '11px')); }))) + col(panel(title('150px') + times(5, function (i) { return row(i, ''); })))],
    };
    var k = K[page]; if (!k) return;
    var el = document.createElement('div');
    el.className = 'fs-skel k-' + k[0]; el.setAttribute('aria-hidden', 'true');
    if (k[2]) el.style.setProperty('--kw', k[2]);
    el.innerHTML = k[0] === 'one' ? k[1].replace(/^<div class="k-col">/, '<div class="k-col" style="grid-column:1/-1">') : k[1];
    wrap.insertBefore(el, wrap.firstChild);
  };

  var SIDE_OPEN_KEY = 'averages_fs_side_open', RECENT_KEY = 'averages_fs_recents';
  // a clock with an arrow going back, at the same weight as the other icons (svg.i's own stroke)
  var CLOCK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 8.5-8.5 9.2 9.2 0 0 0-6.36 2.59L3.5 8.5"/><path d="M3.5 3.5v5h5"/><path d="M12 7.5V12l3.5 2"/></svg>';
  var CHEV = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>';
  var PAGE_NAME = { courses: 'Courses', grades: 'Grades', assignments: 'Assignments', calendar: 'Calendar', files: 'Files', messages: 'Messages', contacts: 'Contacts', settings: 'Settings' };
  function sideOpen() { var v = lget(SIDE_OPEN_KEY); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function sideSet(k, on) { var v = sideOpen(); if (on) v[k] = true; else delete v[k]; lset(SIDE_OPEN_KEY, v); }
  function esc0(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function recentsHTML() {
    var l = lget(RECENT_KEY); l = Array.isArray(l) ? l.slice(0, 5) : [];
    if (!l.length) return '<p class="side-none">Classes and pages you open show up here.</p>';
    return l.map(function (r) { return '<a class="side-recl" href="' + esc0(r.u) + '"><b>' + esc0(r.t) + '</b><small>' + esc0(r.s) + '</small></a>'; }).join('');
  }
  function recOpen() { var w = document.getElementById('sideRecW'); return !!(w && w.classList.contains('on')); }
  function classId(a) {
    var o = a.getAttribute('data-open') || '', m = o.match(/^class:(.+)$/);
    if (m) return m[1];
    var h = a.getAttribute('data-go') || a.getAttribute('href') || '', q = h.match(/[?&]course=([^&#]+)/);
    return q ? decodeURIComponent(q[1]) : '';
  }
  function untitle(root) { [].forEach.call(root.querySelectorAll('[title]'), function (x) { x.setAttribute('data-title', x.getAttribute('title')); x.removeAttribute('title'); }); }
  function decorateClasses(box) {
    if (!box) return; untitle(box);
    [].slice.call(box.children).forEach(function (a) {
      if (a.tagName !== 'A' || !classId(a)) return;
      var w = document.createElement('div'); w.className = 'side-cl'; box.insertBefore(w, a); w.appendChild(a);
    });
  }
  window.__fsSide = function () {
    var side = document.getElementById('side'); if (!side || side.dataset.cf) return; side.dataset.cf = '1';
    var brand = document.querySelector('.top .brand, .app > .top > .brand, div.brand');
    if (brand && brand.tagName !== 'A') {
      var home = document.createElement('a'); home.className = brand.className; home.href = '/home'; home.setAttribute('aria-label', 'Averages.io, go to Home');
      while (brand.firstChild) home.appendChild(brand.firstChild);
      brand.replaceWith(home);
    }
    untitle(side);
    var nav = side.querySelector('.nav'), foot = side.querySelector('.foot');
    // everything but the footer scrolls together, so the footer never covers a row
    var sc = document.createElement('div'); sc.className = 'side-scroll'; sc.id = 'sideScroll';
    [].slice.call(side.children).forEach(function (x) { if (x !== foot) sc.appendChild(x); });
    side.insertBefore(sc, foot || null);
    var label = function (t, cls) { var h = document.createElement('div'); h.className = 'side-sec' + (cls ? ' ' + cls : ''); h.innerHTML = '<span>' + esc0(t) + '</span>'; h.setAttribute('aria-hidden', 'true'); return h; };
    if (nav) {
      var srch = document.getElementById('sideSearch'), lab = srch && srch.querySelector('.fade');
      if (lab) lab.textContent = 'Quick search…';
      var links = [].slice.call(nav.querySelectorAll('a')), by = function (t) { return links.filter(function (x) { return (x.getAttribute('data-title') || x.getAttribute('title')) === t; })[0]; };
      var home = by('Home');
      if (home) {
        var rec = document.createElement('a'); rec.href = '#'; rec.id = 'sideRec'; rec.className = 'side-rec'; rec.setAttribute('role', 'button');
        rec.innerHTML = CLOCK + '<span class="fade">Recents</span><span class="side-chev">' + CHEV + '</span>';
        // the folder's rows: a grid row that grows from 0 to their height (0fr to 1fr)
        var rw = document.createElement('div'); rw.className = 'side-subw'; rw.id = 'sideRecW';
        rw.innerHTML = '<div class="side-sub" id="sideRecList">' + recentsHTML() + '</div>';
        var on = !!sideOpen().rec; rec.setAttribute('aria-expanded', on ? 'true' : 'false'); rw.classList.toggle('on', on); if (!on) rw.inert = true;
        home.after(rec); rec.after(rw);
      }
      [['Courses', 'School'], ['Files', 'Your stuff']].forEach(function (g) { var a = by(g[0]); if (a) a.before(label(g[1])); });
    }
    var sh = side.querySelector('.side-h'), cls = document.getElementById('sideClasses');
    if (sh && cls) {
      sh.hidden = true; cls.hidden = false; cls.before(label(sh.textContent.trim() || 'Your classes', 'side-clsh'));
      decorateClasses(cls);
      new MutationObserver(function () { if ([].some.call(cls.children, function (x) { return x.tagName === 'A'; })) decorateClasses(cls); }).observe(cls, { childList: true });
    }
    // whether the pointer is over the sidebar, kept by hand: :hover can already be gone by the time the page is left
    // (a click that starts the next page), and the next page should open with the sidebar still out. A mouse that
    // leaves after the click (while the next page loads) forgets the click too, so the next page opens it closed
    // instead of out and then closing again.
    side.addEventListener('pointerenter', function () { side.dataset.in = '1'; });
    side.addEventListener('pointerleave', function (e) { delete side.dataset.in; if (e.pointerType !== 'touch') delete side.dataset.hit; });
    side.addEventListener('pointerdown', function () { side.dataset.hit = String(Date.now()); }, true);
    // the list fades out at an edge while there's more to scroll that way
    var edges = function () { sc.classList.toggle('side-up', sc.scrollTop > 1); sc.classList.toggle('side-more', sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2); };
    sc.addEventListener('scroll', edges, { passive: true });
    side.addEventListener('transitionend', edges);
    window.addEventListener('resize', edges);
    if (window.ResizeObserver) { var ro = new ResizeObserver(edges); ro.observe(sc); [].forEach.call(sc.children, function (x) { ro.observe(x); }); }
    setTimeout(edges, 0);
    side.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('#sideRec'); if (!t) return;
      e.preventDefault(); e.stopPropagation();
      var w = document.getElementById('sideRecW'), on = !w.classList.contains('on');
      sideSet('rec', on);
      if (on) document.getElementById('sideRecList').innerHTML = recentsHTML();
      t.setAttribute('aria-expanded', on ? 'true' : 'false'); w.classList.toggle('on', on); w.inert = !on;
    }, true);
  };
  // Recents: the classes, their pages and the assignments you open (newest first, 5 kept on this device)
  function noteRecent() {
    if (!window.FSD || page === 'home' || page === '404') return;
    var t, s, k, u = location.pathname + location.search + location.hash;
    if (page === 'course-hub') {
      if (!courseQ || !window.FSD.C[courseQ]) return;
      var c = window.FSD.C[courseQ], h = location.hash.replace(/^#/, ''), tab = (h.match(/^[a-z]+/) || [''])[0], item = (h.match(/^materials\/([^/?#]+)/) || [, ''])[1];
      t = c.name; s = 'Course'; k = 'course';
      if (item) {
        var a = (window.FSD.ASG || []).filter(function (x) { return String(x.id) === item; })[0];
        if (a) { t = a.n || a.t || a.title || t; s = c.name + ' · Assignment'; k = 'assignment'; }
        else { var f = ((window.FSD.raw.files && window.FSD.raw.files.files) || []).filter(function (x) { return 'x' + x.id === item || String(x.id) === item; })[0]; if (!f) return; t = f.name; s = c.name + ' · Material'; k = 'material'; }
      } else if (tab && tab !== 'overview') {
        t = { assignments: 'Assignments', grades: 'Grades', materials: 'Materials', updates: 'Updates', members: 'Members' }[tab]; if (!t) return; s = c.name; k = tab;
      }
    } else {
      if (!PAGE_NAME[page]) return; t = PAGE_NAME[page]; s = 'Page'; k = page; u = location.pathname;
    }
    var l = lget(RECENT_KEY); l = Array.isArray(l) ? l : [];
    l = [{ t: String(t).slice(0, 120), s: s, u: u, k: k }].concat(l.filter(function (r) { return r && r.u !== u; })).slice(0, 8);
    lset(RECENT_KEY, l);
    var rl = document.getElementById('sideRecList'); if (rl && recOpen()) rl.innerHTML = recentsHTML();
  }
  // background refresh: every 30 seconds while the page is showing (the API shares Schoology reads for 30 s, so no sooner)
  var NOTIS_EVERY = 30 * 1000, FILES_EVERY = 15 * 60 * 1000, notisAt = Date.now(), filesAt = 0, notisBusy = false;
  // Every minute instead of every 30 seconds when the device would rather save: Data Saver on, a slow (2G) connection,
  // or a battery under 20% that isn't charging (browsers don't say whether battery saver is on; that's the closest).
  var LOW = { battery: false };
  try { if (navigator.getBattery) navigator.getBattery().then(function (bt) {
    var set = function () { LOW.battery = !bt.charging && bt.level < 0.2; };
    set(); bt.addEventListener('levelchange', set); bt.addEventListener('chargingchange', set);
  }).catch(function () {}); } catch (e) { /* no battery info */ }
  function saving() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return !!(c && (c.saveData || /(^|-)2g$/.test(String(c.effectiveType || '')))) || LOW.battery;
  }
  function refreshEvery() { return saving() ? 2 * NOTIS_EVERY : NOTIS_EVERY; }
  function notifAllowed() { try { return 'Notification' in window && Notification.permission === 'granted'; } catch (e) { return false; } }
  // What's news in a list of notifications next to the one before: the background check's, and Sync's after its reload.
  // Only what's really new: not already in the list, and not already seen (read in Schoology, seen on this device or
  // another one, or over 15 days old: fresh.NT_SEEN_IDS), the same rule as the late lists (mergeLater). Seen ones
  // used to come in as new, so the bell said 10 until a manual sync rebuilt the list.
  // Something already in the list is new again when a grade comes back at another score (a regrade), or a
  // conversation has a new reply (newer than before, or unread again in Schoology). It replaces the old entry,
  // and its rev gives it a popup of its own (notePop's key).
  function newsIn(fresh, oldNT) {
    var have = {}; (oldNT || []).forEach(function (it, i) { have[it.id] = i + 1; });
    var seenIds = {}; (fresh.NT_SEEN_IDS || []).forEach(function (id) { seenIds[id] = true; });
    var score = function (it) { return it.got + '/' + it.of; };
    var again = function (o, it) { return it.kind === 'g' ? !seenIds[it.id] && score(o) !== score(it) : it.kind === 'm' ? it.ago + 1 < o.ago || (it.unread && !o.unread) : false; };
    var added = (fresh.NT || []).filter(function (it) { var o = have[it.id] && oldNT[have[it.id] - 1]; return o ? again(o, it) : !seenIds[it.id]; });
    return { added: added, have: have };
  }
  function notisCheck() {
    if (notisBusy || !window.FSD || !window.FSA || (document.visibilityState !== 'visible' && !notifAllowed())) return;
    var me = window.FSD.me || {}; if (!me.uid) return;
    notisBusy = true; notisAt = Date.now();
    if (window.FSX && window.FSX.prev) window.FSX.prev.hold(4000);   // a background check: the file pictures wait a moment
    seenRefresh();
    filesAt = filesAt || keptAt('averages_extras_fs_files') || Date.now();
    var tz = zone(), withFiles = Date.now() - filesAt >= (page === 'files' ? FIVE_MIN : FILES_EVERY) || !(HELD.files || (window.FSD.raw && window.FSD.raw.files));
    // Messages and Home show the conversations themselves: those pages ask for the inbox too, so new messages come in
    var withMsgs = (page === 'messages' || page === 'home') && window.FSD.raw && ('messages' in window.FSD.raw);
    Promise.all([getFresh('bundle', '/data/bundle' + (tz ? '?tz=' + encodeURIComponent(tz) : '')), getFresh('updates', '/data/updates').catch(function () {}),
      withFiles ? getJSON('/data/files').catch(function () { return null; }) : null, withMsgs ? getJSON('/messages').catch(function () { return null; }) : null]).then(function (got) {
      if (got[0] === null) stillNew('averages_bundle_cache');
      if (got[1] === null) stillNew('averages_extras_updates');
      if (got[3] && Array.isArray(got[3].CONVERSATIONS)) stillNew('averages_extras_messages');
      var b = got[0], u = got[1], fl = got[2], ms = got[3] && Array.isArray(got[3].CONVERSATIONS) && convSig(got[3]) !== convSig(window.FSD.raw.messages) ? got[3] : null;
      if (ms) sset('averages_extras_messages', JSON.stringify({ at: Date.now(), z: zone(), who: me.uid, data: ms }));
      if (!b && !u && ms && !(fl && Array.isArray(fl.files))) { window.FSD.generatedAt = new Date().toISOString(); syncShow(); freshApply(window.FSA.adapt(Object.assign({}, window.FSD.raw, { messages: ms })), Object.assign({}, window.FSD.raw, { messages: ms })); return; }
      // nothing new from Schoology (or only the files): no rebuilding, the page just says it checked
      if (!b && !u && !(fl && Array.isArray(fl.files))) { window.FSD.generatedAt = new Date().toISOString(); syncShow(); return; }
      b = b || window.FSD.raw.bundle;
      if (got[0]) sset('averages_bundle_cache', JSON.stringify({ at: Date.now(), z: zone(), bundle: b }));
      if (u) sset('averages_extras_updates', JSON.stringify({ at: Date.now(), who: me.uid, data: u }));
      if (fl && Array.isArray(fl.files)) { filesAt = Date.now(); sset('averages_extras_fs_files', JSON.stringify({ at: Date.now(), who: me.uid, data: fl })); }
      var raw = Object.assign({}, window.FSD.raw, { bundle: b }); if (u) raw.updates = u; if (fl && Array.isArray(fl.files)) raw.files = fl; if (ms) raw.messages = ms;
      // the bundle changed: what's been turned in is asked again too (statuses come from it), on pages that use it
      var sq = got[0] && ('submissions' in window.FSD.raw) && page !== 'files' ? subsQuery(b) : '';
      return (sq ? getJSON('/data/submissions?' + sq).then(function (d) { raw.submissions = d; sset('averages_extras_' + subsKey(sq), JSON.stringify({ at: Date.now(), z: zone(), who: me.uid, data: d })); }, function () {}) : Promise.resolve()).then(function () {
      var fresh = window.FSA.adapt(raw);
      // grades, work or posts changed: the page updates in place (freshApply, below) so statuses and scores aren't stale
      if (got[0] || u || sq || ms) freshApply(fresh, raw);
      try { gradesMoved(window.FSD, fresh); } catch (e) { /* the numbers stay as they were */ }
      window.FSD.generatedAt = (got[0] && got[0].generatedAt) || new Date().toISOString(); syncShow();
      window.dispatchEvent(new CustomEvent('fs:synced'));
      var news = newsIn(fresh, window.FSD.NT), added = news.added, have = news.have;
      if (!added.length) return;
      added.forEach(function (it) { if (!have[it.id]) return; it.rev = Date.now(); if (it.kind === 'm') window.FSX.seen.unmark('m', it.raw); });
      window.FSX.seen.ages(added); added.forEach(function (it) { if (have[it.id]) window.FSD.NT[have[it.id] - 1] = it; else window.FSD.NT.push(it); });
      window.dispatchEvent(new CustomEvent('fs:notis', { detail: { added: added } }));
      // What's open on screen right now (FSX.looking, set by the page: an assignment, a conversation, a class's posts):
      // its card still pops up, but it isn't left unread in the bell, since the student is looking right at it.
      var look = window.FSX.looking;
      if (look && document.visibilityState === 'visible') added.forEach(function (it) { try { if (look(it)) window.FSX.seen.mark(it.kind, it.raw); } catch (e) { /* stays unread */ } });
      });
    }).catch(function () { /* try again next time */ }).then(function () { notisBusy = false; });
  }
  // A background check that brought something new updates the page where it is, with no reload: the data the page
  // holds is refilled in place (the same arrays and objects, so the page's own lists see it), each page redraws the
  // parts that changed (its 'fs:fresh' listener), and the rows that changed light up for a moment. It waits while
  // the student is busy: typing, a popup or menu open, or text selected. Not for the new-notification card: it sits in
  // the corner, and what it's about should change on the page while it shows.
  function pageBusy() {
    var a = document.activeElement;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && (a.value || a.isContentEditable || a.tagName === 'SELECT')) return true;
    // only popups that are showing: some pages keep theirs in the page, hidden, until they open
    var open = [].some.call(document.querySelectorAll('[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]'), function (el) { return el.getClientRects().length > 0 && !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden'; });
    if (open) return true;
    var sel = window.getSelection && window.getSelection(); if (sel && String(sel).trim()) return true;
    return false;
  }
  var freshQ = null, freshT = 0;
  /** Each conversation's newest message (when, and who's unread), to tell a new message from none: { id: 'at|unread' }. */
  function convMap(m) { var o = {}; ((m && m.CONVERSATIONS) || []).forEach(function (t) { if (t && t.id) o[t.id] = (t.at || 0) + '|' + (t.unread ? 1 : 0) + '|' + (t.preview || ''); }); return o; }
  function convSig(m) { var o = convMap(m); return Object.keys(o).sort().map(function (k) { return k + ':' + o[k]; }).join(','); }
  var sigA = function (a) { return [a.st, a.got, a.turned, a.marked, a.turnedLate, a.dueAt, a.t].join('|'); }, sigW = function (w) { return [w.got, w.missing, w.of].join('|'); };
  /** What the page shows now, to tell what changed: taken when the check comes back (the bell's own update moves the class grades right after). */
  function freshSnap(D) {
    var o = { a: {}, w: {}, g: {}, c: {}, u: {}, m: convMap(D.raw && D.raw.messages) };
    (D.ASG || []).forEach(function (a) { o.a[a.c + ':' + a.id] = sigA(a); });
    (D.WORK || []).forEach(function (w) { o.w[w.c + ':' + w.id] = sigW(w); if (typeof w.got === 'number' && !w.missing) o.g[w.c + ':' + w.id] = w.got + '/' + w.of; });
    (D.CLASSES || []).forEach(function (c) { o.c[c.id] = c.pct; });
    (D.updates || []).forEach(function (u) { o.u[u.id] = 1; });
    return o;
  }
  function freshApply(fresh, raw) { freshQ = { fresh: fresh, raw: raw, snap: freshQ ? freshQ.snap : freshSnap(window.FSD) }; clearTimeout(freshT); freshT = setTimeout(freshTry, 700); }   // after a class grade's roll (560 ms) has finished
  /** The same array or object, refilled with what's new: whatever the page took from it keeps pointing at it. */
  function refill(old, now) {
    if (old === now) return old;   // the same list or object (the bundle's own): emptying it would empty both
    if (Array.isArray(old) && Array.isArray(now)) { old.length = 0; Array.prototype.push.apply(old, now); return old; }
    if (old && now && typeof old === 'object' && typeof now === 'object' && !Array.isArray(old) && !Array.isArray(now)) { Object.keys(old).forEach(function (k) { delete old[k]; }); Object.assign(old, now); return old; }
    return now;
  }
  function freshTry() {
    if (!freshQ || !window.FSD) return;
    if (document.visibilityState === 'visible' && pageBusy()) { clearTimeout(freshT); freshT = setTimeout(freshTry, 3000); return; }
    var q = freshQ, D = window.FSD, F = q.fresh; freshQ = null;
    var oldA = q.snap.a, oldW = q.snap.w, oldC = q.snap.c, oldU = q.snap.u;
    Object.keys(F).forEach(function (k) { if (k === 'me' || k === 'fmt') return; D[k] = refill(D[k], F[k]); });
    D.raw = q.raw;
    var ch = { asg: [], work: [], classes: [], updates: [], regraded: [], msgs: [] };
    // conversations that are new, or have something new in them
    var nowM = convMap(q.raw && q.raw.messages); Object.keys(nowM).forEach(function (id) { if (q.snap.m[id] !== nowM[id]) ch.msgs.push(id); });
    // a score that changed on work that was already graded: its grade sticker pops again (a first grade drops in on its own)
    (D.WORK || []).forEach(function (w) { var was = q.snap.g[w.c + ':' + w.id]; if (was && typeof w.got === 'number' && !w.missing && was !== w.got + '/' + w.of) ch.regraded.push(String(w.id)); });
    (D.ASG || []).forEach(function (a) { if (oldA[a.c + ':' + a.id] !== sigA(a)) ch.asg.push(String(a.id)); });
    (D.WORK || []).forEach(function (w) { if (oldW[w.c + ':' + w.id] !== sigW(w)) ch.work.push(String(w.id)); });
    (D.CLASSES || []).forEach(function (c) { if (oldC[c.id] !== c.pct) ch.classes.push(String(c.id)); });
    (D.updates || []).forEach(function (u) { if (!oldU[u.id]) ch.updates.push(String(u.id)); });
    if (!ch.asg.length && !ch.work.length && !ch.classes.length && !ch.updates.length && !ch.msgs.length) return;
    try { window.dispatchEvent(new CustomEvent('fs:fresh', { detail: ch })); } catch (e) { /* the page keeps what it showed */ }
    sideFresh(ch.classes, q.snap.c);
    requestAnimationFrame(function () { requestAnimationFrame(function () { freshFlash(ch); }); });
  }
  // the rows that changed glow once (each page's rows carry their assignment, class or post in a data- attribute).
  // Only whole rows and cards: never a chip, a chart segment or a fact (Home's data-c spans are those).
  var FLASH_SEL = { asg: ['data-asgo', 'data-agopen', 'data-matgo', 'data-mpopen', 'data-gw', 'data-rgw', 'data-gdopen', 'data-ti', 'data-due'], work: ['data-gw', 'data-rgw', 'data-gdopen', 'data-matgo', 'data-agopen', 'data-asgo'], classes: ['data-gc', 'data-cropen'], updates: ['data-upid', 'data-up', 'data-feed'] };
  /** The sidebar's classes (every page draws them once): a class whose grade moved shows the new letter and percent. */
  function sideFresh(ids, was) {
    (ids || []).forEach(function (id) {
      var c = window.FSD.C && window.FSD.C[id]; if (!c || c.none) return;
      [].forEach.call(document.querySelectorAll('#sideClasses a'), function (a) {
        if ((a.getAttribute('data-go') || a.getAttribute('href') || '').indexOf('course=' + encodeURIComponent(id)) < 0) return;
        var L = letterOf(c.pct), P = c.pct.toFixed(1) + '%', g = a.querySelector('.g'), sm = g && g.querySelector('small');
        a.title = a.title.replace(/ · [^·]*$/, ' · ' + L + ' ' + P);
        if (!g || !sm) return;
        if (g.firstChild && g.firstChild.nodeType === 3) g.firstChild.nodeValue = L;
        g.classList.remove('ga', 'gb', 'gc', 'gd'); g.classList.add(c.pct >= 90 ? 'ga' : c.pct >= 80 ? 'gb' : c.pct >= 70 ? 'gc' : 'gd');
        if (window.AveragesLive && window.AveragesLive.roll && was && was[id] != null) window.AveragesLive.roll(sm, sm.textContent, P, c.pct > was[id]);
        if (sm.textContent !== P && !sm.querySelector('.av-roll')) sm.textContent = P;
      });
    });
  }
  /** One soft outline that fades: something on the page just changed. */
  function glow(el) {
    if (!el || !el.animate || document.documentElement.classList.contains('fs-quiet') || document.body.classList.contains('potato-mode') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.animate([{ boxShadow: 'inset 0 0 0 2px color-mix(in srgb, var(--accent, #e5484d) 70%, transparent), 0 0 0 4px color-mix(in srgb, var(--accent, #e5484d) 14%, transparent)' }, { boxShadow: 'inset 0 0 0 2px transparent, 0 0 0 4px transparent' }], { duration: 1800, easing: 'cubic-bezier(.3, 0, .2, 1)' });
  }
  /** A grade sticker drops in again, the way a first grade does (fstDrop): its score changed. */
  function pop(st) {
    var t = st && (st.querySelector('.fgl') || st);
    if (!t || !t.animate || document.documentElement.classList.contains('fs-quiet') || document.body.classList.contains('potato-mode') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    t.animate([{ transform: 'translateY(-8px) rotate(-16deg) scale(.5)', opacity: 0 }, { opacity: 1, offset: .6 }, {}], { duration: 550, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
  }
  var FLASH_OPEN = { asg: 'due:', work: 'graded:', classes: 'class:', updates: 'update:' };   // Home's rows: data-open="<what>:<id>"
  function freshFlash(ch) {
    if (document.body.classList.contains('potato-mode') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var done = [];
    Object.keys(FLASH_SEL).forEach(function (kind) {
      (ch[kind] || []).forEach(function (id) {
        var esc = String(id).replace(/["\\]/g, '');
        FLASH_SEL[kind].forEach(function (attr) {
          [].forEach.call(document.querySelectorAll('[' + attr + '="' + esc + '"], [data-open="' + FLASH_OPEN[kind] + esc + '"]'), function (el) {
            if (done.indexOf(el) >= 0 || !el.getClientRects().length || !el.animate) return; done.push(el);
            glow(el);
            if (ch.regraded.indexOf(String(id)) >= 0) [].forEach.call(el.querySelectorAll('.fst.f-gr'), pop);
          });
        });
      });
    });
  }
  // the "Synced … ago" button on every page: after each refresh, and once a minute so its minutes count up
  function syncShow() {
    var l = document.getElementById('syncLabel'), b = document.getElementById('refresh'); if (!l || !window.FSX || !window.FSX.synced) return;
    if (l.textContent === 'Syncing…' || (b && b.getAttribute('aria-busy') === 'true')) return;
    var t = window.FSX.synced(); l.textContent = t;
    if (b) b.setAttribute('aria-label', (b.getAttribute('aria-label') || 'Refresh').replace(/\. Synced.*$|\.?$/, '') + '. ' + t + '.');
  }
  // ---------- grades that moved since the page drew, rolled to their new values ----------
  // Each class's numbers on the page sit inside something that names the class (data-go="class:<id>", data-c="<id>"
  // and so on); on the course hub, the whole page is that class. A changed percentage there rolls up or down
  // (averages-live.js), with its letter beside it, and the class keeps its new numbers.
  var CUTS = [[97, 'A+'], [93, 'A'], [90, 'A-'], [87, 'B+'], [83, 'B'], [80, 'B-'], [77, 'C+'], [73, 'C'], [70, 'C-'], [67, 'D+'], [63, 'D'], [60, 'D-'], [0, 'F']];
  function letterOf(p) { for (var i = 0; i < CUTS.length; i++) if (p >= CUTS[i][0]) return CUTS[i][1]; return 'F'; }
  function rollText(node, to, up) {
    var from = node.nodeValue, span = document.createElement('span');
    node.parentNode.replaceChild(span, node);
    if (window.AveragesLive && window.AveragesLive.roll) { span.textContent = from; window.AveragesLive.roll(span, from.trim(), to, up); if (span.textContent === from) span.textContent = to; }
    else span.textContent = to;
  }
  function scopesFor(id) {
    var root = document.getElementById('scroller') || document.body, out = [];
    var hub = /\/course-hub/.test(location.pathname) && String(new URLSearchParams(location.search).get('id') || '') === String(id);
    if (hub) out.push(root);
    root.querySelectorAll('*').forEach(function (el) {
      for (var i = 0; i < el.attributes.length; i++) {
        var a = el.attributes[i];
        if (a.name.indexOf('data-') === 0 && (a.value === String(id) || a.value === 'class:' + id)) { out.push(el); return; }
      }
    });
    return out;
  }
  function gradesMoved(D, fresh) {
    if (!D || !D.C || !fresh || !fresh.C) return;
    Object.keys(fresh.C).forEach(function (id) {
      var was = D.C[id], now = fresh.C[id];
      if (!was || !now || was.none || now.none || Math.abs((was.pct || 0) - (now.pct || 0)) < 0.05) return;
      var fromP = was.pct.toFixed(1) + '%', toP = now.pct.toFixed(1) + '%', fromL = letterOf(was.pct), toL = letterOf(now.pct), up = now.pct > was.pct;
      scopesFor(id).forEach(function (scope) {
        var walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT), hits = [];
        for (var n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue.trim() === fromP) hits.push(n);
        hits.forEach(function (n) {
          // the letter goes with it when it's right beside the percentage
          if (fromL !== toL) {
            var near = [n.previousSibling, n.parentNode && n.parentNode.previousSibling, n.parentNode && n.parentNode.parentNode && n.parentNode.parentNode.firstChild];
            for (var k = 0; k < near.length; k++) {
              var x = near[k]; if (!x) continue;
              var t = x.nodeType === 3 ? x : (x.childNodes.length === 1 && x.firstChild.nodeType === 3 ? x.firstChild : null);
              if (t && t.nodeValue.trim() === fromL) { rollText(t, toL, up); break; }
            }
          }
          rollText(n, toP, up);
        });
      });
      Object.assign(was, { pct: now.pct, grade: now.grade, predicted: now.predicted, predictedPct: now.predictedPct, dir: now.dir, updated: now.updated });
    });
  }

  function newsOpen(it) {
    FSX.seen.mark(it.kind, it.raw);
    if (it.k === 'msg') FSX.go('messages', { thread: it.thread }); else if (it.k === 'new') FSX.newGo(it); else if (it.k === 'graded') FSX.hub(it.c, 'grades', { a: it.aid }); else FSX.hub(it.c, 'updates', { update: it.raw });
  }
  // A clicked browser notification: the new message, or the one new grade, assignment or update, opens. More than one,
  // and the bell opens with the list. When Schoology doesn't have it yet, it's asked
  // for again a few times, until the student does something else.
  function alertOpen() {
    if (!FSX.alert) return;
    if (FSX.alert === 'due') { FSX.alert = ''; return; }
    var timers = [], stop = function () { FSX.alert = ''; timers.forEach(clearTimeout); ['pointerdown', 'keydown'].forEach(function (ev) { window.removeEventListener(ev, stop, true); }); window.removeEventListener('fs:notis', look); };
    var look = function () {
      if (!FSX.alert) { stop(); return true; }
      var l = ((window.FSD && window.FSD.NT) || []).filter(function (it) { return it.unread && !FSX.seen.has(it.kind, it.raw) && (FSX.alert === 'any' || (it.k === FSX.alert && (it.k !== 'new' || it.kind === 'a'))); })
        .sort(function (a, b) { return a.ago - b.ago; });
      if (!l.length) return false;
      var bell = document.getElementById('ntBtn'), one = FSX.alert === 'msg' || l.length === 1; stop();
      if (one) newsOpen(l[0]); else if (bell) bell.click();
      return true;
    };
    var late = FSX.alert === 'late';   // Messages opened an older unread one: it opens the new one itself when it comes in
    if (!late && look()) return;
    ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, stop, true); });
    if (!late) window.addEventListener('fs:notis', look);
    timers = [2, 6, 12, 22, 34].map(function (s) { return setTimeout(notisCheck, s * 1000); }).concat(setTimeout(stop, 45000));
  }
  window.addEventListener('fs:ready', function () { setTimeout(alertOpen, 900); });
  function notePop(items) {
    var N = window.AveragesNote, D = window.FSD; if (!N || !D || !window.FSX) return;
    var cname = function (id) { var c = D.C && D.C[id]; return c ? c.name : ''; };
    N.notify(items.filter(function (it) { return it.unread && !FSX.seen.has(it.kind, it.raw); }).map(function (it) {
      var cls = cname(it.c), from = String(it.d || '').split(' · ')[0], msg = String(it.t || '').split(': ');
      return {
        // one key per item, so a page that opens later knows this one already popped up; a regrade or a new reply
        // found by the background check (rev) pops up again under the same key
        key: it.kind + ':' + it.raw, again: !!it.rev,
        icon: it.k === 'graded' ? 'grade' : it.k === 'msg' ? 'message' : it.k === 'new' ? (it.kind === 'a' ? 'new' : 'material') : 'update',
        title: it.k === 'new' ? (it.kind === 'a' ? 'New assignment' : 'New file') + (cls ? ' in ' + cls : '') : it.k === 'graded' ? (it.changed ? 'Grade changed' : 'New grade') + (cls ? ' in ' + cls : '') : it.k === 'msg' ? 'Message from ' + (msg.length > 1 ? msg[0] : 'your teacher') : (from || 'Your teacher') + (cls ? ' posted in ' + cls : ' posted an update'),
        body: it.k === 'new' ? it.t : it.k === 'graded' ? (it.t || 'Assignment') + (it.got != null && it.of ? ': ' + it.got + ' / ' + it.of : '') : it.k === 'msg' ? (msg.length > 1 ? msg.slice(1).join(': ') : it.t) : it.t,
        onClick: function () {
          newsOpen(it);
        },
      };
    }), { openAll: function () { var b = document.getElementById('ntBtn'); if (b) b.click(); } });
  }
  // ---------- every Copy button (the two-boxes icon): the front box slides onto the back one, then a check ----------
  (function () {
    var NS = 'http://www.w3.org/2000/svg';
    function calmNow() { try { return document.body.classList.contains('potato-mode') || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button, a, [role="button"]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
      var use = b.querySelector('use[href="#i-copy"]'), svg = use && use.closest('svg'); if (!svg || svg.getAttribute('data-copying')) return;
      svg.setAttribute('data-copying', '1');
      var hadBox = svg.hasAttribute('viewBox'); if (!hadBox) svg.setAttribute('viewBox', '0 0 24 24');
      var g = document.createElementNS(NS, 'g');
      g.innerHTML = '<path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/><rect x="8" y="8" width="12" height="12" rx="2"/><path d="m5 12.5 4.5 4.5L19 7.5" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1;opacity:0"/>';
      svg.replaceChild(g, use);
      var back = g.children[0], front = g.children[1], check = g.children[2], boxes = [back, front];
      boxes.concat(check).forEach(function (el) { el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center'; });
      // its label says Copied while the check shows ("Copy", "Copy email", "Copy link" …)
      var label = null; for (var n = b.lastChild; n; n = n.previousSibling) { if ((n.nodeType === 3 || (n.nodeType === 1 && !n.querySelector('svg') && n.tagName !== 'svg')) && /^Copy\b/.test((n.textContent || '').trim())) { label = n; break; } }
      var said = label ? label.textContent : null; if (label) label.textContent = said.replace(/Copy\b/, 'Copied');
      var done = function () { if (!g.parentNode) return; svg.replaceChild(use, g); if (!hadBox) svg.removeAttribute('viewBox'); svg.removeAttribute('data-copying'); if (label && label.isConnected) label.textContent = said; };
      if (calmNow() || !front.animate) {   // no motion: just the check for a moment
        boxes.forEach(function (el) { el.style.opacity = '0'; }); check.style.opacity = '1'; check.style.strokeDashoffset = '0';
        setTimeout(done, 1100); return;
      }
      var ease = 'cubic-bezier(.2, .8, .2, 1)';
      front.animate([{ transform: 'none' }, { transform: 'translate(-4px, -4px)' }, { transform: 'translate(-4px, -4px) scale(.55)', opacity: 0 }], { duration: 420, easing: ease, fill: 'forwards' });
      back.animate([{ opacity: 1 }, { opacity: 1, offset: .45 }, { opacity: 0, transform: 'scale(.55)' }], { duration: 420, easing: ease, fill: 'forwards' });
      check.animate([{ opacity: 0, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 1, offset: .2 }, { opacity: 1, strokeDashoffset: 0 }], { duration: 320, delay: 330, easing: ease, fill: 'forwards' });
      setTimeout(function () {   // back to the two boxes, quietly
        check.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
        front.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 120, easing: ease, fill: 'forwards' });
        back.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 120, easing: ease, fill: 'forwards' }).onfinish = done;
      }, 1500);
    }, true);
  })();
  document.addEventListener('click', function (e) { var m = e.target.closest && e.target.closest('[data-mailto]'); if (!m) return; e.preventDefault(); FSX.mailTo(m.getAttribute('data-mailto')); }, true);
  window.addEventListener('fs:notis', function (e) { notePop((e.detail && e.detail.added) || []); });
  // ---------- the sidebar's count for new grades (Grades). Assignments and Messages keep their own counts; Courses has
  // none (its posts and files are in the bell).
  // Dots (the collapsed sidebar) are only for news that clears when you look: Messages (unread), Grades (cleared by
  // opening the Grades page) and Assignments only when something was assigned since you last opened that page.
  // Opening the Grades page clears its own count only (averages_grades_counted, each grade at its score): the bell keeps
  // those grades until they're opened. Only an assignment's own page or a conversation that's open marks them seen.
  var gradeKey = function (it) { return String(it.raw) + '@' + it.got + '/' + it.of; };
  function sideCounts() {
    var D = window.FSD; if (!D || !Array.isArray(D.NT) || !window.FSX) return;
    var counted = lget('averages_grades_counted'); counted = Array.isArray(counted) ? counted.map(String) : [];
    if (page === 'grades') {
      var ng = D.NT.filter(function (it) { return it.k === 'graded' && !FSX.seen.has(it.kind, it.raw) && counted.indexOf(gradeKey(it)) < 0; }).map(gradeKey);
      if (ng.length) { counted = counted.concat(ng).slice(-300); lset('averages_grades_counted', counted); }
    }
    var asg = D.NT.filter(function (it) { return it.kind === 'a' && it.k === 'new'; }).map(function (it) { return String(it.raw); });
    var known = lget('averages_asg_known');
    if (!Array.isArray(known) || page === 'assignments') { known = (Array.isArray(known) ? known.map(String) : []).concat(asg.filter(function (id) { return !Array.isArray(known) || known.indexOf(id) < 0; })).slice(-300); lset('averages_asg_known', known); }
    var asgNew = asg.some(function (id) { return known.indexOf(id) < 0 && !FSX.seen.has('a', id); });
    document.documentElement.classList.toggle('asg-new', asgNew);
    try { localStorage.setItem('averages_asg_dot', asgNew ? '1' : '0'); } catch (e) { /* the next page works it out */ }
    var live = D.NT.filter(function (it) { return !FSX.seen.has(it.kind, it.raw); });
    var g = live.filter(function (it) { return it.k === 'graded' && counted.indexOf(gradeKey(it)) < 0; }).length;
    var nav = document.querySelector('.side .nav'); if (!nav) return;
    // Courses has no number or dot: its posts and files are in the bell
    var cl = nav.querySelector('a[data-title="Courses"]') || nav.querySelector('a[data-open="page:Courses"], a[title="Courses"]');
    if (cl) [].forEach.call(cl.querySelectorAll('em.count, i.pip'), function (x) { x.remove(); });
    [['Grades', g]].forEach(function (x) {
      // the page's own link (data-title), not a Recents entry that points at the same page
      var a = nav.querySelector('a[data-title="' + x[0] + '"]') || nav.querySelector('a[data-open="page:' + x[0] + '"], a[title="' + x[0] + '"]');
      if (!a) return;
      var em = a.querySelector('em.count'), pip = a.querySelector('i.pip');
      if (!em) { em = document.createElement('em'); em.className = 'count fade'; a.appendChild(em); }
      if (!pip) { pip = document.createElement('i'); pip.className = 'pip'; a.appendChild(pip); }
      var t = x[1] ? String(x[1] > 99 ? '99+' : x[1]) : '';
      if ((em.dataset.n || em.textContent.trim()) !== t) { em.textContent = t; delete em.dataset.n; }
      em.hidden = !x[1]; if (pip) pip.hidden = !x[1];
    });
    [].forEach.call(document.querySelectorAll('#sideClasses .cdot'), function (x) { x.remove(); });   // no dots on the classes (an older page's copy may carry some)
    if (window.FS_INK) try { window.FS_INK(); } catch (e) { /* the numbers stay as text */ }
  }
  ['fs:ready', 'fs:notis', 'fs:seen', 'fs:synced'].forEach(function (ev) { window.addEventListener(ev, function () { setTimeout(sideCounts, ev === 'fs:ready' ? 400 : 0); }); });
  window.addEventListener('storage', function (e) { if (e.key === 'averages_seen') { stickCache = null; try { window.dispatchEvent(new CustomEvent('fs:seen', { detail: { pulled: true } })); } catch (x) { sideCounts(); } } });   // another tab: fs:seen recounts the sidebar and the bell
  // a color that isn't one of the seven was swapped for the default red (averages-fs.js): the account's copy gets it too
  window.addEventListener('fs:ready', function () { if (window.__fsAccentReset) { window.__fsAccentReset = false; setTimeout(function () { FSX.syncPush(); }, 2500); } });
  // What's been seen on the student's other devices: read again when this tab comes back and with each background check,
  // not only when a page opens. A page left open on one device used to keep showing a notification that was already
  // seen on another, until it was reloaded. Only ever adds to this device's list (seenPull), at most every 10 s.
  var seenPulledAt = 0;
  function seenRefresh() {
    if (Date.now() - seenPulledAt < 10000) return;
    seenPulledAt = Date.now();
    session().then(function (me) { return seenPull(me && me.mode === 'live' ? me : null); }).catch(function () {});
  }
  window.addEventListener('fs:ready', function () {
    seenPulledAt = Date.now();   // the page's own pull just ran
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') seenRefresh(); });
    window.addEventListener('focus', seenRefresh);
    // and every minute while it's on screen: a device left in front (a phone on the page, a second screen) never gets
    // a focus or visibility event, so what was opened on another device stayed New there until a reload
    setInterval(function () { if (document.visibilityState === 'visible') seenRefresh(); }, 60 * 1000);
  });
  // the synced settings: on open, every 5 minutes, and when the tab comes back (FSX.syncPull)
  window.addEventListener('fs:ready', function () {
    setTimeout(function () { FSX.syncPull(); }, 1500);
    setInterval(function () { if (document.visibilityState === 'visible') FSX.syncPull(); }, 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') FSX.syncPull(); });
  });
  // Sync brought news: Sync (the Refresh button) reloads the page when something changed, and the reloaded page's
  // list already has it, so a regrade or a new reply wouldn't pop up (only brand-new ones did). Next to the list from
  // before the reload, it pops up just what the background check would have. Runs before the popups below, so
  // nothing pops up twice.
  window.addEventListener('fs:ready', function () {
    var snap = null; try { snap = JSON.parse(sget('averages_fs_sync_nt') || 'null'); } catch (e) { snap = null; }
    sdel('averages_fs_sync_nt');
    var D = window.FSD; if (!snap || !Array.isArray(snap.nt) || !(Date.now() - snap.at < 60000) || !D || !Array.isArray(D.NT) || !window.FSX) return;
    var news = newsIn(D, snap.nt), now = Date.now();
    if (!news.added.length) return;
    var pop = news.added.map(function (it) {
      if (!news.have[it.id]) return it;
      if (it.kind === 'm') FSX.seen.unmark('m', it.raw);
      return Object.assign({}, it, { rev: now });   // a copy: the list's own entry keeps no rev, so it doesn't pop up again
    });
    FSX.seen.ages(news.added);
    notePop(pop);
    var look = FSX.looking;
    if (look && document.visibilityState === 'visible') news.added.forEach(function (it) { try { if (look(it)) FSX.seen.mark(it.kind, it.raw); } catch (e) { /* stays unread */ } });
  });
  window.addEventListener('fs:ready', function () { setTimeout(function () { if (window.FSD) notePop(window.FSD.NT || []); }, 600); });
  window.addEventListener('fs:ready', function () {
    if (window.FSX) window.FSX.notisCheck = notisCheck;   // also: check now
    // after the page's first sync has had its turn (it asks Schoology for everything once)
    var cacheAt = 0; try { cacheAt = (JSON.parse(sessionStorage.getItem('averages_bundle_cache') || 'null') || {}).at || 0; } catch (e) { /* none */ }
    // a page that opened from this tab's copy (from a page before) checks for anything new right after it shows
    var stale = cacheAt && Date.now() - cacheAt > 10000;
    // Background refresh off (Settings > Account): no checking on a timer; a page still checks once when it
    // opens from this tab's copy, and Sync checks now
    var bgOn = function () { return (lget('averages_settings_options') || {}).backgroundRefresh !== false; };
    setTimeout(function () { notisAt = Date.now(); if (stale) setTimeout(notisCheck, 800); setInterval(function () { if (bgOn() && Date.now() - notisAt >= refreshEvery()) notisCheck(); }, 5000); setInterval(syncShow, 30000); }, 1000);
    document.addEventListener('visibilitychange', function () { if (bgOn() && document.visibilityState === 'visible' && Date.now() - notisAt >= refreshEvery()) notisCheck(); });
  });
  (function () { var st = document.createElement('style'); st.textContent = '.fs-pav{width:28px;height:28px;flex:none;display:grid;place-items:center;border-radius:50%;color:#fff;font-size:11px;font-weight:800;letter-spacing:.01em;background:#8a8d99}.fs-pav.sq{border-radius:8px}'; (document.head || document.documentElement).appendChild(st); })();
  // While a popup is open (a right-click menu, Save to, the profile menu, a card's options...) the page doesn't
  // scroll: not by wheel, touch, keys or the scroll bar. The popup itself still scrolls. Popups that open on hover
  // (.tip, .gpop: chart tips, Home's grade trend) aren't in SEL, so they never stop the page.
  (function () {
    var SEL = '[role="menu"], [role="listbox"], .pop, .card-pop, .fold-pop, .mp-act', held = null;
    function shown() {
      var l = document.querySelectorAll(SEL);
      for (var i = 0; i < l.length; i++) {
        if (l[i].hidden || !l[i].getClientRects().length) continue;
        var cs = getComputedStyle(l[i]);
        if (cs.visibility !== 'hidden' && cs.pointerEvents !== 'none') return true;   // not opacity: menus fade in from 0
      }
      return false;
    }
    function check() {
      var open = shown();
      if (open && !held) {
        var sc = document.getElementById('scroller');
        held = { sc: sc, top: sc ? sc.scrollTop : 0, x: window.scrollX, y: window.scrollY };
      } else if (!open) held = null;
    }
    // once, just after the next frame is laid out: asked in the middle of drawing a page, this made the browser lay all of it out
    var due = false, soon = function () { if (due) return; due = true; requestAnimationFrame(function () { setTimeout(function () { due = false; check(); }, 0); }); };
    // from when the page is up: nothing can be open before that
    window.addEventListener('fs:ready', function () { setTimeout(function () {
      new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'open', 'aria-hidden'] }); soon();
    }, 400); }, { once: true });
    document.addEventListener('contextmenu', function () { setTimeout(check, 0); }, true);
    var inPop = function (t) { return !!(t && t.closest && t.closest(SEL)); };
    var stop = function (e) { if (held && !inPop(e.target)) e.preventDefault(); };
    window.addEventListener('wheel', stop, { passive: false, capture: true });
    window.addEventListener('touchmove', stop, { passive: false, capture: true });
    var KEYS = { ' ': 1, PageUp: 1, PageDown: 1, Home: 1, End: 1, ArrowUp: 1, ArrowDown: 1 };
    window.addEventListener('keydown', function (e) {
      if (!held || !KEYS[e.key] || inPop(e.target) || (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]'))) return;
      e.preventDefault();
    }, true);
    // the scroll bar (and anything else): put it back where it was
    document.addEventListener('scroll', function (e) {
      if (!held) return;
      if (held.sc && e.target === held.sc && held.sc.scrollTop !== held.top) held.sc.scrollTop = held.top;
      else if (e.target === document && (window.scrollY !== held.y || window.scrollX !== held.x)) window.scrollTo(held.x, held.y);
    }, true);
  })();
  window.addEventListener('fs:ready', function () {
    setTimeout(function () {
      var me = window.FSD && window.FSD.me, prof = lget('averages_profile') || {};
      if (!me || me.incognito || seenSyncOff() || sget('averages_fs_photo_pulled') || (typeof prof.photo === 'string' && /^data:image\//.test(prof.photo))) return;
      sset('averages_fs_photo_pulled', '1');
      window.FSX.api('/sync/settings').then(function (rec) {
        var p = rec && rec.settings && rec.settings.profile, ref = p && typeof p.photo === 'string' ? p.photo : '';
        if (!/^r2:photo:/.test(ref)) return null;
        return fetch(API + '/media/photo', { credentials: 'include' }).then(function (r) { return r.ok ? r.blob() : null; });
      }).then(function (blob) {
        if (!blob || !/^image\/(png|jpeg|webp|gif)$/.test(blob.type) || blob.size > 2 * 1024 * 1024) return;
        var fr = new FileReader();
        fr.onload = function () {
          var url = String(fr.result || ''); if (!/^data:image\//.test(url)) return;
          var cur = lget('averages_profile') || {}; cur.photo = url; lset('averages_profile', cur);
          var fp = lget('fsmock_profile2') || {}; fp.photo = url; if (!fp.name) fp.name = cur.name || me.name || ''; lset('fsmock_profile2', fp);
          window.dispatchEvent(new StorageEvent('storage', { key: 'fsmock_profile2' }));
          document.querySelectorAll('[data-av]').forEach(function (el) { el.classList.add('photo'); el.style.backgroundImage = 'url("' + url + '")'; el.style.backgroundSize = 'cover'; el.textContent = ''; });
        };
        fr.readAsDataURL(blob);
      }).catch(function () { /* the initials stay */ });
    }, 2500);
  });
  window.addEventListener('fs:ready', function () { setTimeout(function () { if (window.FSX && FSX.people) FSX.people(); }, 4000); });
  window.addEventListener('fs:ready', function () { setTimeout(noteRecent, 50); setTimeout(function () { if (window.FSX && FSX.syncFirst) FSX.syncFirst(); }, 1200); });
  window.addEventListener('hashchange', function () { setTimeout(noteRecent, 50); });

  // ---------- the sidebar and top bar between pages ----------
  var potato = function () { try { return JSON.parse(localStorage.getItem('fsmock_potato')) === true; } catch (e) { return false; } };
  // the two pieces that stay put get their names only while the pages swap (a name all the time would change how the
  // top bar's popups stack over the sidebar)
  function vtNames(vt) {
    var top = document.querySelector('.app > .top'), side = document.getElementById('side');
    if (!vt || !top || !side) return;
    if (potato()) { vt.skipTransition(); return; }
    top.style.viewTransitionName = 'fs-top'; side.style.viewTransitionName = 'fs-side';
    var off = function () { top.style.viewTransitionName = ''; side.style.viewTransitionName = ''; };
    vt.finished.then(off, off);
  }
  window.addEventListener('pageswap', function (e) { vtNames(e.viewTransition); });
  window.addEventListener('pagereveal', function (e) { vtNames(e.viewTransition); });
  // a copy of them as you leave, for the next page (15 seconds; build-fs's script after the sidebar reads it)
  window.addEventListener('pagehide', function () {
    try {
      var app = document.getElementById('app'), side = document.getElementById('side'), cls = document.getElementById('sideClasses');
      if (!app || !side || root.classList.contains('fs-wait')) return;
      var av = document.querySelector('.top [data-av]'), ct = {};
      ['cntAssign', 'cntMsg', 'ntCt'].forEach(function (id) {
        var el = document.getElementById(id); if (!el) return;
        ct[id] = { n: el.querySelector('canvas.ink') ? (el.dataset.n || '') : el.textContent.trim(), h: !!el.hidden };
      });
      // every sidebar link's count and dot by its name (Grades and Courses are added after the page draws)
      var nv = {};
      [].forEach.call(document.querySelectorAll('.side .nav a'), function (a) {
        var lb = a.querySelector('span.fade'), em = a.querySelector('em.count'), pip = a.querySelector('i.pip'); if (!lb || (!em && !pip)) return;
        nv[lb.textContent.trim()] = { n: em ? (em.querySelector('canvas.ink') ? (em.dataset.n || '') : em.textContent.trim()) : '', h: !em || !!em.hidden, p: !pip || !!pip.hidden };
      });
      sessionStorage.setItem('averages_fs_chrome', JSON.stringify({
        at: Date.now(), cls: cls ? cls.innerHTML : '', ct: ct, nv: nv, st: (document.getElementById('sideScroll') || side).scrollTop || 0,
        hold: !app.classList.contains('pinned') && (side.matches(':hover') || side.dataset.in === '1' || Date.now() - (+side.dataset.hit || 0) < 4000 || side.classList.contains('hold')),
        av: av ? { c: av.className, s: av.getAttribute('style') || '', t: av.textContent } : null,
      }));
    } catch (e) { /* storage off: the next page draws them itself */ }
  });

  // the file previews' pdf.js (FSX.prev): the same self-hosted copy the calendar import uses
  var PREV_DOCS = {}, PREV_ORDER = [], PREV_Q = Promise.resolve(), PREV_IO = null, PREV_LIB = null, PDFJS_DIR = '/vendor/pdfjs-4.10.38/';
  function prevPdfjs() {
    return PREV_LIB || (PREV_LIB = import(PDFJS_DIR + 'pdf.min.mjs').then(function (lib) { lib.GlobalWorkerOptions.workerSrc = PDFJS_DIR + 'pdf.worker.min.mjs'; return lib; }, function (e) { PREV_LIB = null; throw e; }));
  }
  // thumbnails anywhere on the page, whenever a page draws some
  if (window.MutationObserver) new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { clearTimeout(PREV_IO_T); PREV_IO_T = setTimeout(function () { if (window.FSX) FSX.prev.thumbs(document); }, 60); return; } }).observe(document.documentElement, { childList: true, subtree: true });
  var PREV_IO_T = 0;
  // File pictures, drawn politely: none until the page and its data are in, one at a time with a short gap, none
  // while a sync runs, and none while Schoology asks us to wait (its Retry-After). Each one drawn is kept on this
  // device (Cache Storage, per student; sign-out deletes it), so a file's picture is drawn once until the file changes.
  var FS_READY = false, PREV_BAD = {}, PREV_HOLD_UNTIL = 0, PREV_HOLD_P = null, PREV_START = null, PREV_STORE = null;
  var PREV_MAX_BYTES = 10 * 1024 * 1024, PREV_KEEP = 400, PREV_GAP_MS = 120;
  function prevDelay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function prevGate() {
    if (!PREV_START) PREV_START = new Promise(function (ok) {
      var idle = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(function () { ok(); }, { timeout: 1500 }); };
      var loaded = function () { if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true }); };
      if (FS_READY || !document.querySelector('.fs-wait')) loaded();
      else { window.addEventListener('fs:ready', loaded, { once: true }); setTimeout(loaded, 8000); }
    });
    var wait = function () {
      if (PREV_HOLD_P) return PREV_HOLD_P.then(wait);
      var ms = PREV_HOLD_UNTIL - Date.now();
      if (ms > 0) return prevDelay(ms).then(wait);
      if (document.visibilityState === 'hidden') return new Promise(function (r) { document.addEventListener('visibilitychange', function v() { if (document.visibilityState !== 'hidden') { document.removeEventListener('visibilitychange', v); r(); } }); }).then(wait);
    };
    return PREV_START.then(wait);
  }
  function prevStore() {
    if (PREV_STORE) return PREV_STORE;
    var me = window.FSD && window.FSD.me;
    if (!window.caches || !me || !me.uid || me.incognito || me.mode === 'demo') return Promise.resolve(null);
    var name = 'averages-thumbs-' + me.uid;
    PREV_STORE = caches.open(name).then(function (c) {
      caches.keys().then(function (ks) { ks.forEach(function (k) { if (k.indexOf('averages-thumbs-') === 0 && k !== name) caches.delete(k); }); }, function () {});
      return c;
    }, function () { return null; });
    return PREV_STORE;
  }
  // File previews off, or Incognito: none kept (and any kept before are deleted)
  window.addEventListener('fs:ready', function () {
    var me = window.FSD && window.FSD.me;
    if (!window.caches || (FSX.prev.on() && me && !me.incognito)) return;
    PREV_STORE = Promise.resolve(null);
    caches.keys().then(function (ks) { ks.forEach(function (k) { if (k.indexOf('averages-thumbs-') === 0) caches.delete(k); }); }, function () {});
  });
  function prevReq(ck) { return new Request(location.origin + '/__thumbs/' + encodeURIComponent(ck)); }
  function prevKept(ck) {
    return prevStore().then(function (c) { return c && c.match(prevReq(ck)); }).then(function (r) {
      if (!r || !window.createImageBitmap) return null;
      var ratio = r.headers.get('X-Ratio') || '';
      return r.blob().then(function (b) { return createImageBitmap(b); }).then(function (bm) {
        var c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0);
        c.style.aspectRatio = ratio || (bm.width + ' / ' + bm.height); if (bm.close) bm.close();
        return c;
      });
    }).catch(function () { return null; });
  }
  function prevKeep(ck, canvas) {
    if (!canvas.toBlob) return;
    prevStore().then(function (c) {
      if (!c) return;
      canvas.toBlob(function (b) {
        if (!b) return;
        c.put(prevReq(ck), new Response(b, { headers: { 'Content-Type': b.type || 'image/png', 'X-Ratio': canvas.style.aspectRatio || '' } })).then(function () {
          return c.keys().then(function (ks) { for (var i = 0; i < ks.length - PREV_KEEP; i++) c.delete(ks[i]); });
        }).catch(function () {});
      }, 'image/webp', .82);
    }, function () {});
  }

  // ---------- caches ----------
  var FIVE_MIN = 5 * 60 * 1000, HOUR = 60 * 60 * 1000;
  // What the check right after the page opens (notisCheck) brings up to date, so an older copy can show until then
  function keepFor(key) {
    if (/^averages_(bundle_cache$|extras_(people$|updates$|fs_classmates$|fs_files$|fs_subs_))/.test(key)) return HOUR;
    return key === 'averages_extras_messages' && (page === 'home' || page === 'messages') ? HOUR : FIVE_MIN;
  }
  function cacheRead(key, field, who) {
    var raw = sget(key); if (!raw) return undefined;
    try {
      var p = JSON.parse(raw);
      // kept for a different time zone (Settings changed it): ask again, so dates and times follow it
      if (Date.now() - p.at < keepFor(key) && p.at <= Date.now() && (who === undefined || p.who === who) && (p.z === undefined || p.z === zone())) return p[field];
    } catch (e) { /* unreadable */ }
    sdel(key); return undefined;
  }
  /** Checked just now and nothing had changed. */
  function stillNew(key) {
    try { var p = JSON.parse(sget(key)); p.at = Date.now(); if (p.bundle) p.bundle.generatedAt = new Date().toISOString(); sset(key, JSON.stringify(p)); } catch (e) { /* nothing kept */ }
  }
  function keptAt(key) { try { return JSON.parse(sget(key)).at || 0; } catch (e) { return 0; } }
  // The background refresh's asks: each sends back the fingerprint of the last answer (?since=), and the API answers
  // { unchanged: true } when nothing changed (X-Averages-Fp, the API's src/fingerprint.ts). null then.
  var FP = {};
  function getFresh(key, path) {
    var q = FP[key] ? (path.indexOf('?') < 0 ? '?' : '&') + 'since=' + FP[key] : '';
    return fetch(API + newest(path + q), { credentials: 'include', cache: 'no-store', signal: within45() }).then(function (r) {
      if (r.status === 401) { sdel('averages_session_state'); throw { signedOut: true }; }
      if (!r.ok) throw { status: r.status };
      var fp = r.headers.get('X-Averages-Fp');
      return r.json().then(function (j) {
        if (fp && /^[a-f0-9]{16}$/.test(fp)) FP[key] = fp;
        return j && j.unchanged === true ? null : j;
      });
    });
  }
  // Opened from a notification: past the API's own copies too (it shares its reads for 30 seconds), until what's new is in
  function newest(path) { return (window.FSX && window.FSX.alert !== undefined ? window.FSX.alert : ALERT) ? path + (path.indexOf('?') < 0 ? '?' : '&') + 'fresh=1' : path; }
  // a server that never answers counts as no answer: the page says so, and the background check can run again
  function within45() { return window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined; }
  function getJSON(path) {
    return fetch(API + newest(path), { credentials: 'include', cache: 'no-store', signal: within45() }).then(function (r) {
      if (r.status === 401) { sdel('averages_session_state'); throw { signedOut: true }; }
      if (!r.ok) throw { status: r.status };
      return r.json();
    });
  }
  function session() {
    var raw = sget('averages_session_state');
    if (raw) { try { var p = JSON.parse(raw); if (Date.now() - p.at < 60000 && p.state && p.state.mode === 'live' && p.state.uid) return Promise.resolve(p.state); } catch (e) { /* ask */ } }
    return getJSON('/auth/me').then(function (d) {
      var state = { mode: d && d.demo ? 'demo' : 'live', name: d && d.name, incognito: !!(d && d.incognito), schoolOff: d && Array.isArray(d.schoolOff) ? d.schoolOff : [], schoolIncognito: !!(d && d.schoolIncognito), provider: 'schoology', uid: d && d.uid != null ? String(d.uid) : undefined, email: d && d.email || '', picture: d && d.pictureUrl || '' };
      sset('averages_session_state', JSON.stringify({ at: Date.now(), state: state }));
      return state;
    });
  }
  function bundle() {
    var hit = cacheRead('averages_bundle_cache', 'bundle');
    if (hit) return Promise.resolve(hit);
    return newBundle();
  }
  function newBundle() {
    var tz = zone();
    sset('averages_asked_at', String(Date.now()));
    return getJSON('/data/bundle' + (tz ? '?tz=' + encodeURIComponent(tz) : '')).then(function (b) {
      sset('averages_bundle_cache', JSON.stringify({ at: Date.now(), z: zone(), bundle: b }));
      return b;
    });
  }
  function extra(name, path, key, who) {
    var hit = cacheRead('averages_extras_' + key, 'data', who), tr = window.AvI18n;
    if (hit !== undefined) { if (tr) tr.harvest(hit); return Promise.resolve(hit); }
    return getJSON(path).then(function (d) {
      sset('averages_extras_' + key, JSON.stringify({ at: Date.now(), z: zone(), who: who, data: d }));
      if (tr) tr.harvest(d);
      return d;
    });
  }
  // What each page shows beyond the bundle. Same paths and cache keys as app/lib/extras.ts where they overlap.
  function extrasFor(who, bundleP, held) {
    var x = extrasPlan(), out = {};
    Object.keys(x).forEach(function (k) {
      // kept from a moment ago: no cost, so it comes with the page; otherwise asked for once the page is up
      if (x[k][0] !== '@for' && x[k][2] === '@later' && held && cacheRead('averages_extras_' + x[k][1], 'data', who) === undefined) { held[k] = x[k]; return; }
      if (x[k][0] === '@for') {
        var ask = function () { return bundleP.then(function (b) { var q = subsQuery(b); return q ? extra(k, '/data/submissions?' + q, subsKey(q), who) : { files: [] }; }); };
        var b0 = x[k][2] === '@later' && held && cacheRead('averages_bundle_cache', 'bundle'), q0 = b0 && subsQuery(b0);
        if (x[k][2] === '@later' && held && !(b0 && (!q0 || cacheRead('averages_extras_' + subsKey(q0), 'data', who) !== undefined))) held[k] = ask; else out[k] = ask();
      }
      else if (x[k][2] === '@people' && out.people) out[k] = settle(out.people, 8000).then(function () { return extra(k, x[k][0], x[k][1], who); });
      else if (x[k][2] === '@after') out[k] = bundleP.then(function () { return extra(k, x[k][0], x[k][1], who); });
      else out[k] = extra(k, x[k][0], x[k][1], who);
    });
    return out;
  }
  /**
   * The work whose turn-ins the page shows, as "section:assignment,..." (at most 20): what's past due and not graded
   * yet, newest first, then today's, then what's due soon. Only work that's turned in here (not discussions, tests,
   * outside tools or work with no dropbox), and nothing already graded: that's done either way.
   * (It used to take the first 10 of the bundle's OVERDUE, which is oldest first and has everything ever past
   * due, so recent work that was turned in still showed as overdue.)
   */
  function turnedInFor(b) {
    var out = [], L = function (v) { return Array.isArray(v) ? v : []; };
    var graded = {};
    var gb = (b && b.GRADEBOOK) || {};
    // a teacher's Missing mark comes with a 0 from Schoology: that's not a grade, so it's still asked about
    Object.keys(gb).forEach(function (c) { L(gb[c] && gb[c].categories).forEach(function (cat) { L(cat && cat.assignments).forEach(function (a) { if (a && a.graded && typeof a.score === 'number' && !a.missing) graded[c + ':' + a.id] = true; }); }); });
    var ok = function (a) { return a && !a.outside && !a.noDropbox && a.type !== 'discussion' && a.type !== 'assessment'; };
    var add = function (a) { var k = String(a.courseId) + ':' + String(a.id); if (/^\d+:\d+$/.test(k) && out.indexOf(k) < 0 && !graded[k] && ok(a)) out.push(k); };
    L(b && b.OVERDUE).slice().reverse().forEach(add);   // newest past due first
    L(b && b.TODAY).forEach(add);
    L(b && b.UPCOMING).forEach(add);
    return out.slice(0, 20).join(',');   // 20 histories: with the bundle, still inside Schoology's 50 calls per 5 s
  }
  /** Past-due discussions not graded yet, newest first (at most 10): has the student posted in them? */
  function postedFor(b) {
    var out = [], L = function (v) { return Array.isArray(v) ? v : []; }, graded = {};
    var gb = (b && b.GRADEBOOK) || {};
    Object.keys(gb).forEach(function (c) { L(gb[c] && gb[c].categories).forEach(function (cat) { L(cat && cat.assignments).forEach(function (a) { if (a && ((a.graded && typeof a.score === 'number' && !a.missing) || a.excused)) graded[c + ':' + a.id] = true; }); }); });
    L(b && b.OVERDUE).slice().reverse().forEach(function (a) {
      var k = String(a.courseId) + ':' + String(a.id);
      if (a && a.type === 'discussion' && /^\d+:\d+$/.test(k) && out.indexOf(k) < 0 && !graded[k]) out.push(k);
    });
    return out.slice(0, 10).join(',');
  }
  function subsKey(q) { return 'fs_subs_' + q.length + '_' + q.slice(-24); }
  /** GET /data/submissions for this page: turned-in files (for=) and posted-in discussions (posted=). '' when there's nothing to ask. */
  function subsQuery(b) {
    var f = turnedInFor(b), p = postedFor(b);
    return f || p ? 'for=' + f + (p ? '&posted=' + p : '') : '';
  }
  /** What a course hub needs beyond the bundle for one class: [path, cache key]. Shared with the prefetch below. */
  function hubPlan(id) {
    var now = new Date(), tz = zone(), zq = tz ? '&tz=' + encodeURIComponent(tz) : '', q = encodeURIComponent(id);
    var hs = ymd(addDays(now, -60)), he = ymd(addDays(now, 120));
    return {
      folders: ['/data/folders?course=' + q, 'folders_' + id],
      gradebook: ['/data/gradebook?course=' + q, 'gradebook_' + id],
      hubEvents: ['/data/events?start=' + hs + '&end=' + he + '&course=' + q + zq, 'events_' + hs + '_' + he + '_' + id],
    };
  }
  var COUNT_ONLY = { messages: 1, contacts: 1, settings: 1 };
  var REDRAWS = { home: 1, grades: 1, assignments: 1, calendar: 1, courses: 1 };
  function extrasPlan() {
    var now = new Date(), tz = zone(), zq = tz ? '&tz=' + encodeURIComponent(tz) : '';
    // Drawn as soon as grades, assignments and turned-in work are in; teachers, course updates, messages and files come
    // a moment later (@later), so the first round stays inside Schoology's 50 calls per 5 s. Past that, Schoology makes
    // the page wait up to 5 s more, and turned-in work could come too late to count. The pages that show a teacher take
    // them in place (REDRAWS); Messages, Contacts, Files and a class page need them to draw at all.
    var later = REDRAWS[page] || page === 'settings' ? '@later' : '';
    var x = { people: ['/data/people', 'people', later], updates: ['/data/updates', 'updates', page === 'course-hub' ? '' : '@later'] };
    if (page === 'calendar') {
      var s = ymd(addDays(now, -120)), e = ymd(addDays(now, 240));
      x.events = ['/data/events?start=' + s + '&end=' + e + zq, 'events_' + s + '_' + e];
    }
    if (page === 'messages' || page === 'home' || page === 'contacts') x.messages = ['/messages', 'messages', later]; // Home: after the bundle, which has just read the inbox
    if (page === 'files' || page === 'home' || page === 'course-hub' || page === 'assignments') x.files = ['/data/files', 'fs_files', page === 'files' ? '' : later || '@after']; // Assignments: Contains attachment
    // what's been turned in (files), so finished work isn't called missing. Every page asks: the sidebar's
    // to-do count and each class's missing count show on all of them.
    // Messages, Contacts and Settings show nothing else from it, so there it comes later and the count waits for it.
    x.submissions = page === 'files' ? ['/data/submissions', 'fs_submissions'] : ['@for', '', COUNT_ONLY[page] ? '@later' : ''];
    // after the teachers: both read the same class lists, which the API then has at hand
    if (page === 'contacts' || page === 'course-hub' || page === 'messages') x.classmates = ['/data/classmates', 'fs_classmates', '@people'];
    // a class page needs only its own class's files, unless every class's are already here
    if (page === 'course-hub' && /^\d+$/.test(courseQ || '') && cacheRead('averages_extras_fs_files', 'data') === undefined) x.files = ['/data/files?course=' + courseQ, 'fs_files_' + courseQ, '@after'];
    if (page === 'course-hub' && courseQ) { var h = hubPlan(courseQ); Object.keys(h).forEach(function (k) { x[k] = h[k]; }); }
    return x;
  }
  function settle(p, ms) {
    return new Promise(function (resolve) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; resolve(undefined); } }, ms);
      p.then(function (v) { if (!done) { done = true; clearTimeout(t); resolve(v); } }, function (err) { if (!done) { done = true; clearTimeout(t); resolve(err && err.signedOut ? { __signedOut: true } : undefined); } });
    });
  }

  // ---------- running the page ----------
  var domReady = new Promise(function (r) { if (document.readyState !== 'loading') r(); else document.addEventListener('DOMContentLoaded', r, { once: true }); });
  function runPage() {
    // the real page goes back into the layout first, so the page's scripts measure it as it will be shown
    // (nothing paints in between: this all runs in one go)
    root.classList.remove('fs-wait');
    var sk = document.querySelectorAll('.fs-skel'); for (var j = 0; j < sk.length; j++) sk[j].remove();
    var held = document.querySelectorAll('script[type="text/fs-wait"]');
    var run = function (old) {
      var s = document.createElement('script');
      if (old.id) s.id = old.id;
      s.textContent = old.textContent;
      old.parentNode.replaceChild(s, old);
    };
    // Potato mode: one piece at a time, so a slow laptop can show the page and answer a click in between
    if (document.body.classList.contains('potato-mode')) {
      var turn = function () { return new Promise(function (r) { setTimeout(r, 0); }); }, all = Promise.resolve();
      [].forEach.call(held, function (old) { all = all.then(turn).then(function () { run(old); }); });
      return all.then(turn).then(pageUp);
    }
    for (var i = 0; i < held.length; i++) run(held[i]);
    pageUp();
  }
  function pageUp() {
    FS_READY = true;
    window.dispatchEvent(new CustomEvent('fs:ready'));
    var kept = sget('averages_fs_saved'); if (kept) { sdel('averages_fs_saved'); setTimeout(function () { saved(kept); }, 400); }   // a change that reloaded the page
    var said = sget('averages_fs_toast'); if (said) { sdel('averages_fs_toast'); setTimeout(function () { if (typeof window.toast === 'function') window.toast(said); }, 400); }
    setTimeout(touchPush, 1500);
  }
  function touchPush() {
    if (!lget0('averages_push_endpoint') && !lget0('averages_push_pending_delete')) return;
    var go = function () { try { var r = window.AveragesPush && window.AveragesPush.touchIfDue && window.AveragesPush.touchIfDue(); if (r && r.catch) r.catch(function () {}); } catch (e) {} };
    if (window.AveragesPush) { go(); return; }
    var sc = document.createElement('script'); sc.src = (function (q) { var m = window.AVG_JSV || {}; return m['averages-push.js'] ? q + '?v=' + m['averages-push.js'] : q; })('/js/averages-push.js'); sc.onload = go; document.head.appendChild(sc);
  }
  function lget0(k) { try { return window.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function fail(text) {
    domReady.then(function () {
      root.classList.remove('fs-wait');
      if (window.__averagesSplash) window.__averagesSplash.hide();
      var d = document.createElement('div'); d.className = 'fs-fail'; d.setAttribute('role', 'alert');
      d.innerHTML = '<div><b>We couldn’t load your classes</b>' + text + '<br><button type="button">Try again</button></div>';
      d.querySelector('button').addEventListener('click', function () { sdel('averages_bundle_cache'); window.location.reload(); });
      document.body.appendChild(d);
    });
  }

  var earlyBundle = bundle(); earlyBundle.catch(function () {});

  // Their school turned Averages Plus off: a banner for a student who's paying (averages-school-plus.js, loaded only then)
  function schoolPlus() {
    var me = window.FSD && window.FSD.me;
    if (!me || !me.uid || !Array.isArray(me.schoolOff) || me.schoolOff.indexOf('plus') < 0) return;
    var v = (window.AVG_JSV || {})['averages-school-plus.js'], sc = document.createElement('script');
    sc.src = '/js/averages-school-plus.js' + (v ? '?v=' + v : '');
    sc.onload = function () { if (window.AvSchoolPlus) window.AvSchoolPlus(me, getJSON); };
    document.head.appendChild(sc);
  }

  // ---------- what comes after the page is drawn (@later in extrasPlan) ----------
  // Asked for once the page is up, together. When they're in, FSD takes them in place (the page's own references keep
  // working), the bell gets what they add (quietly: it's not news, just late) and the page hears 'fs:more'.
  var HELD = {};
  // The first reveal and this meet here. LATE: sections still showing placeholders wait for it, so they land once, with
  // everything in (it used to redraw the page under them: the placeholders went all at once and the rows came in twice).
  // It comes in at FIRST_AT at the earliest, and never while rows are still rising (WAVE_END).
  var LATE_IN, LATE = new Promise(function (r) { LATE_IN = r; }), FIRST_AT = 0, WAVE_END = 0;
  // Schoology's 50 calls are back about 3 s after the first one. What can wait for that does, unless it all fits anyway.
  var REFILL_MS = 3300, CAN_WAIT = { people: 1, updates: 1, files: 1 };
  function refillIn() {
    var b = window.FSD.raw.bundle, n = ((b && b.COURSES) || []).length, work = subsQuery(b).split(/[,&]/).length;
    if (12 + n * 6 + work <= 50) return 0;
    return Math.max(0, Math.min(REFILL_MS, (Number(sget('averages_asked_at')) || 0) + REFILL_MS - Date.now()));
  }
  function loadLater() {
    var keys = Object.keys(HELD), D = window.FSD;
    if (!keys.length || !D || !D.me) { LATE_IN(); return; }
    var who = D.me.uid, wait = refillIn();
    var ask = function (k) { return typeof HELD[k] === 'function' ? HELD[k]() : extra(k, HELD[k][0], HELD[k][1], who); };
    Promise.all(keys.map(function (k) {
      return settle(wait && CAN_WAIT[k] ? new Promise(function (r) { setTimeout(r, wait); }).then(function () { return ask(k); }) : ask(k), 25000);
    })).then(function (got) {
      return new Promise(function (r) { (function still() { var ms = Math.max(FIRST_AT, WAVE_END) - performance.now(); if (ms > 0) setTimeout(still, ms + 5); else r(got); })(); });
    }).then(function (got) {
      var D2 = window.FSD; if (!D2 || !window.FSA) return;
      var raw = Object.assign({}, D2.raw), have = [];
      keys.forEach(function (k, i) { if (got[i] !== undefined && !(got[i] && got[i].__signedOut)) { raw[k] = got[i]; have.push(k); } });
      if (!have.length) return;
      var fresh; try { fresh = window.FSA.adapt(raw); } catch (e) { return; }
      mergeLater(D2, fresh, raw);
      window.dispatchEvent(new CustomEvent('fs:more', { detail: { keys: have } }));
      // Home redraws itself on 'fs:more'; the others the way they take a background update, but quietly
      if (page !== 'home' && REDRAWS[page]) {
        var root = document.documentElement; root.classList.add('fs-quiet');
        try { window.dispatchEvent(new CustomEvent('fs:fresh', { detail: { asg: [], work: [], classes: [], updates: [], regraded: [], msgs: [], term: true } })); } catch (e) { /* the page keeps what it showed */ }
        setTimeout(function () { root.classList.remove('fs-quiet'); }, 100);
      }
    }).then(LATE_IN, LATE_IN);
  }
  /**
   * Home and Courses: once the page and its late lists are in, each class's hub data (materials, gradebook,
   * its calendar) and the classmates list are read in the background and kept for 5 minutes, so opening a class is
   * instant. One class at a time, a moment apart, so it stays well inside Schoology's 50 calls every 5 seconds and our
   * own limit; skipped with Data Saver, on a slow connection or a low battery, and while the tab is hidden.
   */
  function prefetchHubs() {
    if (page !== 'home' && page !== 'courses') return;
    var D = window.FSD; if (!D || !D.me || !D.me.uid || saving()) return;
    var who = D.me.uid, ids = (D.CLASSES || []).map(function (c) { return c.id; }).filter(function (id) { return /^\d+$/.test(id); }).slice(0, 12);
    var jobs = [['classmates', '/data/classmates', 'fs_classmates']];
    ids.forEach(function (id) { var h = hubPlan(id); Object.keys(h).forEach(function (k) { jobs.push([k, h[k][0], h[k][1]]); }); });
    jobs = jobs.filter(function (j) { return cacheRead('averages_extras_' + j[2], 'data', who) === undefined; });
    var i = 0;
    var next = function () {
      if (i >= jobs.length) return;
      if (document.visibilityState === 'hidden') { setTimeout(next, 5000); return; }
      var group = jobs.slice(i, i + 3); i += 3;   // one class's three lists together, then a pause
      Promise.all(group.map(function (j) { return extra(j[0], j[1], j[2], who).catch(function () {}); })).then(function () { setTimeout(next, 1500); });
    };
    setTimeout(next, 2500);
  }
  function mergeLater(D, fresh, raw) {
    D.raw = raw;
    // the classes: teachers and how many new posts, onto the same objects the page already holds
    (D.CLASSES || []).forEach(function (c) { var f = fresh.C && fresh.C[c.id]; if (f) { c.teacher = f.teacher; c.teacherIds = f.teacherIds; c.teachers = f.teachers; c.updates = f.updates; } });
    ['updates', 'people', 'classmates', 'exampleTeacher', 'counts'].forEach(function (k) { if (fresh[k] !== undefined) D[k] = fresh[k]; });
    // the sidebar's count of work to do, where it waited for what's been turned in
    if (HELD.submissions && raw.submissions) {
      D.ASG = refill(D.ASG, fresh.ASG);
      var n = document.getElementById('cntAssign'), pip = document.getElementById('pipAssign'), a = D.counts.assign;
      if (n) { n.textContent = a || ''; n.hidden = !a; } if (pip) pip.hidden = !a;
    }
    // the bell: what's new from the late lists, into the same list the page already holds
    var have = {}, seenIds = {};
    (D.NT || []).forEach(function (it) { have[it.id] = true; });
    (fresh.NT_SEEN_IDS || []).forEach(function (id) { seenIds[id] = true; });
    var add = (fresh.NT || []).filter(function (it) { return !have[it.id] && !seenIds[it.id]; });
    if (Array.isArray(D.NT) && add.length) { window.FSX.seen.ages(add); add.forEach(function (it) { D.NT.push(it); }); window.dispatchEvent(new CustomEvent('fs:notis', { detail: { added: [] } })); }
  }
  function seenSyncOff() {
    var o = lget('averages_settings_options') || {};
    // Classic always syncs; Incognito never does (there's no switch of its own)
    try { return LS.getItem('averages_account_mode') === 'incognito'; } catch (e) { return true; }
  }
  /* Seen ids are kept for 15 days (the API's sync.ts SEEN_DAYS): averages_seen_at holds the day each
     was marked seen. Anything posted more than 15 days ago counts as seen anyway (FSX.seen.has), so older ids go. */
  var SEEN_DAYS = 15, seenAge = {}, GVER = {};
  // A grade's seen mark carries its score ("id@18/20"), so a regrade (same assignment, a new score) is new again.
  // A plain id is a mark from before scores were kept: it still counts as seen, unless a scored mark replaced it.
  function seenKey(kind, id) { var s = String(id == null ? '' : id); return kind === 'g' && GVER[s] ? s + '@' + GVER[s] : s; }
  // A plain id can also come from another device (scores never leave this one, seenBase): it counts unless the
  // grade was posted on a later day than the one it was marked seen (a regrade since).
  function gradeSeen(l, s) {
    if (GVER[s]) { if (l.indexOf(s + '@' + GVER[s]) >= 0) return true; if (l.some(function (x) { return x.indexOf(s + '@') === 0; })) return false; }
    return plainSeen(l, 'g', s, s);
  }
  function plainSeen(l, kind, key, gradeId) {
    if (l.indexOf(key) < 0) return false;
    var day = (seenAtRead()[kind] || {})[key], posted = seenAge['g:' + gradeId];
    return !(typeof day === 'number' && posted && Math.floor(posted / 86400000) > day);
  }
  /** What leaves this device: every id without a grade's score ("9@18/20" goes as "9"). The API's sync.ts does the same. */
  function seenBase(id) { var s = String(id), at = s.indexOf('@'); return at < 0 ? s : s.slice(0, at); }
  function seenOut(v, at) {
    var out = {}, outAt = {};
    Object.keys(v || {}).forEach(function (k) {
      if (!Array.isArray(v[k])) return;
      var l = []; v[k].forEach(function (id) { var b = seenBase(id); if (l.indexOf(b) < 0) l.push(b); }); out[k] = l;
    });
    Object.keys(at || {}).forEach(function (k) {
      var m = at[k]; if (!m || typeof m !== 'object') return; outAt[k] = {};
      Object.keys(m).forEach(function (id) { var b = seenBase(id); if (!(outAt[k][b] >= m[id])) outAt[k][b] = m[id]; });
    });
    return { seen: out, seenAt: outAt };
  }
  function today() { return Math.floor(Date.now() / 86400000); }
  // 's' is every page's New stickers (FSX.stickers), so it keeps more (the API's sync.ts STICKER_CAP)
  function seenCap(k) { return k === 's' ? 600 : 300; }
  function seenAtRead() { var v = lget('averages_seen_at'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function seenTrim() {
    var v = lget('averages_seen'), at = seenAtRead(), d = today(), changed = false;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    ['u', 'g', 'm', 'a', 'f', 's'].forEach(function (k) {
      if (!Array.isArray(v[k])) return;
      var m = at[k] && typeof at[k] === 'object' ? at[k] : {}, keep = [], km = {};
      v[k].map(String).forEach(function (id) { var day = typeof m[id] === 'number' ? m[id] : d; if (day >= d - SEEN_DAYS) { keep.push(id); km[id] = day; } });
      if (keep.length !== v[k].length || Object.keys(m).length !== keep.length) changed = true;
      v[k] = keep; at[k] = km;
    });
    lset('averages_seen_at', at);
    if (changed) lset('averages_seen', v);
  }
  var seenPushT = 0;
  function seenSend(keepalive) {
    seenPushT = 0;
    seenTrim();
    fetch(API + '/sync/seen', { method: 'POST', credentials: 'include', keepalive: !!keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(seenOut(lget('averages_seen'), lget('averages_seen_at'))) }).catch(function () {});
  }
  function seenPush() {
    if (seenSyncOff()) return;
    clearTimeout(seenPushT);
    seenPushT = setTimeout(seenSend, 1500);
  }
  // Leaving the page (or the app going to the background) right after marking something seen, or changing a
  // setting: it's sent now, not lost with the page. "Mark all as seen" and then switching devices used to leave the
  // other device showing them all.
  function flushSync() {
    if (seenPushT) { clearTimeout(seenPushT); seenSend(true); }
    if (FSX._syncT) {
      clearTimeout(FSX._syncT); FSX._syncT = 0;
      var mine = FSX._syncOn() && FSX._syncMine(), meta = (FSX.lget('averages_sync_meta') || {}).settingsUpdatedAt;
      // with the copy this device had: refused if another device saved since, and the next page puts the two together (AvSync.dirty stays)
      if (mine && meta) fetch(API + '/sync/settings', { method: 'PUT', credentials: 'include', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: mine, base: meta }) }).catch(function () {});
    }
  }
  window.addEventListener('pagehide', flushSync);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushSync(); });
  function seenPull(me) {
    seenTrim();   // this device's list: the last 15 days only
    if (!me || me.incognito || seenSyncOff()) return Promise.resolve();
    var got = fetch(API + '/sync/seen', { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.seen || typeof j.seen !== 'object') return;
      var local = lget('averages_seen'); local = local && typeof local === 'object' && !Array.isArray(local) ? local : {};
      var out = Object.assign({}, local), added = false, theirsMissing = false, at = seenAtRead(), theirAt = j.seenAt && typeof j.seenAt === 'object' ? j.seenAt : {};
      ['u', 'g', 'm', 'a', 'f', 's'].forEach(function (k) {
        var mine = Array.isArray(local[k]) ? local[k].map(String) : [], theirs = Array.isArray(j.seen[k]) ? j.seen[k].map(String) : [];
        // each id keeps the later day either side knows (the server drops what's over 15 days)
        theirs.forEach(function (x) { var d = theirAt[k] && theirAt[k][x]; if (typeof d === 'number') { at[k] = at[k] || {}; if (!(at[k][x] >= d)) at[k][x] = d; } });
        var all = mine.slice(); theirs.forEach(function (x) { if (all.indexOf(x) < 0) all.push(x); }); all = all.slice(-seenCap(k));
        if (all.length > mine.length) added = true;
        if (mine.some(function (x) { return theirs.indexOf(seenBase(x)) < 0; })) theirsMissing = true;
        if (all.length) out[k] = all;
      });
      if (added) lset('averages_seen', out);
      lset('averages_seen_at', at); seenTrim();
      // arrived after the page drew (the page waits 1.5 s at most): its counts update now, not on the next refresh
      if (added) { try { window.dispatchEvent(new CustomEvent('fs:seen', { detail: { pulled: true } })); } catch (e) { /* fine */ } }
      if (theirsMissing) seenPush();
    }).catch(function () {});
    return settle(got, 1500);   // never holds the page up for long
  }
  var started = session().then(function (me) {
    if (!me || me.mode !== 'live' || !me.uid) { window.location.replace('/'); return null; }
    // signed in for sure: "/" can show Home again right away (worker/index.js marks it bounced for 15 s, so a page
    // that finds the session gone gets the sign-in page instead of a loop)
    try { document.cookie = 'averages_bounced=; Path=/; Max-Age=0; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) { /* cookies off */ }
    var who = me.uid, owner = sget('averages_bundle_who');
    if (owner && owner !== who) { dropCopies(); earlyBundle = newBundle(); }
    sset('averages_bundle_who', who);
    var bP = earlyBundle, xs = extrasFor(who, bP, HELD), names = Object.keys(xs), sP = seenPull(me);
    // (turned-in work gets a little longer: without it, finished work would show as missing)
    var main = function (n) { return (page === 'files' && n === 'files') || (page === 'course-hub' && (n === 'files' || n === 'folders')); };
    return Promise.all([bP, sP].concat(names.map(function (n) { return settle(xs[n], main(n) ? 25000 : n === 'submissions' ? 12000 : 8000); }))).then(function (all) {
      all.splice(1, 1);   // the seen lists are in place now; they aren't part of the data
      var raw = { me: me, bundle: all[0] };
      names.forEach(function (n, i) { raw[n] = all[i + 1] && all[i + 1].__signedOut ? undefined : all[i + 1]; });
      return raw;
    });
  });
  started.then(function (raw) {
    if (!raw) return;
    window.FSD = window.FSA.adapt(raw);
    if (HELD.submissions) window.FSD.counts.assign = 0;   // not known yet: no count, rather than one that's too high
    // class names for Advanced translation, the ones the student didn't rename (averages-i18n.js)
    if (window.AvI18n && window.FSD && window.FSD.CLASSES) window.AvI18n.items(window.FSD.CLASSES.filter(function (c) { return c.name === c.origName; }).map(function (c) { return c.name; }));
    // a course hub needs one of the student's classes; anything else goes to Courses
    if (page === 'course-hub' && !window.FSD.C[courseQ]) {
      // From an old address (/course-home?id=<class>, /assignment?id=<assignment>; scripts/build-fs.mjs): find the class, then go there
      var qid = Q.get('id') || '', F = window.FSD, cid = F.C[qid] ? qid : '';
      if (!cid && qid) { var a = F.ASG.filter(function (x) { return x.id === qid; })[0]; if (a) cid = a.c; }
      if (!cid && qid) Object.keys(F.gradebook).forEach(function (c) { if (!cid && F.C[c] && ((F.gradebook[c] || {}).categories || []).some(function (k) { return (k.assignments || []).some(function (x) { return String(x.id) === qid; }); })) cid = c; });
      window.location.replace(cid ? '/course-hub?course=' + encodeURIComponent(cid) + (cid !== qid ? '#materials/' + encodeURIComponent(qid) : (location.hash || '')) : '/courses');
      return;
    }
    return domReady.then(runPage).then(loadLater).then(prefetchHubs).then(schoolPlus);
  }).catch(function (err) {
    if (err && err.signedOut) { window.location.replace('/'); return; }
    if (window.console) console.error('[fs] load failed', err);
    fail('Schoology didn’t answer, or the connection dropped.');
  });

  // ---------- acting for real ----------
  function schoologyHost() {
    var host = '';
    try { var s = (JSON.parse(LS.getItem('averages_login_school') || 'null') || {}).schoology; host = s && s.domain || ''; } catch (e) { /* none saved */ }
    host = String(host).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    // any web address: most schools are <name>.schoology.com, but some use their own (lms.lausd.net). The sign-in
    // page only ever saves an address the API accepts, so this check is only against a damaged value.
    return /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ? host : 'app.schoology.com';
  }
  // When each piece of graded work was turned in, and whether Schoology called it late: { 'course:assignment': { at, late } },
  // or { none: true } when nothing was turned in. It can't change once it's graded, so it's kept for this tab; asked 20 at a time.
  var WHO_KEY = 'averages_who', whoMem = null, whoWait = {};
  function whoLoad() { if (!whoMem) { try { whoMem = JSON.parse(sget(WHO_KEY) || 'null') || {}; } catch (e) { whoMem = {}; } } }
  var TI_KEY = 'averages_turnin_times', tiMem = null;
  function tiLoad() { if (!tiMem) { try { tiMem = JSON.parse(sget(TI_KEY) || 'null') || {}; } catch (e) { tiMem = {}; } } return tiMem; }
  function turninTimes(keys) {
    tiLoad();
    var ask = keys.filter(function (k) { return /^\d{1,24}:\d{1,24}$/.test(k) && !(k in tiMem); }).slice(0, 20);
    if (!ask.length) return Promise.resolve(tiMem);
    return getJSON('/data/submissions?for=' + encodeURIComponent(ask.join(','))).then(function (d) {
      var got = {};
      (Array.isArray(d && d.turnins) ? d.turnins : []).forEach(function (x) { if (x && x.course && x.assignment) got[x.course + ':' + x.assignment] = { at: +x.at || 0, late: !!x.late }; });
      // a partial answer (Schoology didn't say for some) leaves those to ask again next time
      ask.forEach(function (k) { if (got[k]) tiMem[k] = got[k]; else if (!(d && d.partial)) tiMem[k] = { none: true }; });
      sset(TI_KEY, JSON.stringify(tiMem));
      return tiMem;
    });
  }
  // ---------- grading terms: which one each class shows ----------
  // With more than one grading term (the bundle's TERMS), Grades, each class's page, Courses and Home show each class
  // in one term. The choice is kept on this device (averages_term, also synced) until a new term starts, then it's
  // Automatic again:
  //   auto   every class shows the current term (TERM)
  //   final  every class shows the whole course
  //   adv    each class shows its own pick (per), else the one picked for every class (all), else Automatic
  // A change redraws every page in place (the same 'fs:fresh' a background update sends, with term: true, then 'fs:term').
  var TERM_MODES = { auto: 1, final: 1, adv: 1 };
  function termHas(TERMS, id) { return (TERMS || []).some(function (t) { return t.id === id; }); }
  /** The saved choice, as { mode, all, per }; Automatic when nothing's saved, it's someone else's, or a new term started. */
  function termPlanOf(TERMS, TERM, uid) {
    var s = lget('averages_term'), plan = { mode: 'auto', all: '', per: {} };
    if (!s || s.who !== uid || s.now !== TERM) return plan;
    var ok = function (x) { return x === 'auto' || termHas(TERMS, x); };
    if (TERM_MODES[s.mode]) {
      plan.mode = s.mode;
      plan.all = ok(s.all) ? s.all : '';
      if (s.per && typeof s.per === 'object') Object.keys(s.per).forEach(function (c) { if (ok(s.per[c])) plan.per[c] = s.per[c]; });
      if (plan.mode === 'final' && !termHas(TERMS, 'final')) plan.mode = 'auto';
      return plan;
    }
    // saved by an older version: one term for everything
    if (s.id === 'final' && termHas(TERMS, 'final')) plan.mode = 'final';
    else if (s.id && s.id !== 'auto' && termHas(TERMS, s.id)) { plan.mode = 'adv'; plan.all = s.id; }
    return plan;
  }
  /** The term a class shows under a choice (a term id or 'final'). */
  function termFor(TERMS, TERM, plan, cid) {
    var now = termHas(TERMS, TERM) ? TERM : ((TERMS && TERMS[0]) || {}).id || '';
    if (!plan || plan.mode === 'auto') return now;
    if (plan.mode === 'final') return termHas(TERMS, 'final') ? 'final' : now;
    var x = (cid && plan.per[cid]) || plan.all || 'auto';
    return x !== 'auto' && termHas(TERMS, x) ? x : now;
  }
  /** The terms whose work counts in one term (itself and the terms inside it, as { id: true }); null for the whole course. */
  function termScope(TERMS, id) {
    if (!id || id === 'final') return null;
    var out = {}, walk = function (tid) { if (out[tid]) return; out[tid] = true; (TERMS || []).forEach(function (t) { if (t.id === tid) (t.kids || []).forEach(walk); }); };
    walk(id);
    return out;
  }
  /** Tidy a choice: Advanced with every class on the same thing is that thing (Automatic or Everything when it's one of those). */
  function termTidy(plan, cids) {
    if (plan.mode !== 'adv') return { mode: plan.mode, all: '', per: {} };
    var per = {}, all = plan.all || 'auto';
    Object.keys(plan.per).forEach(function (c) { if (plan.per[c] !== all) per[c] = plan.per[c]; });
    var vals = (cids || []).map(function (c) { return per[c] || all; }), one = vals.length ? vals[0] : all;
    if (vals.every(function (v) { return v === one; })) {
      if (one === 'auto') return { mode: 'auto', all: '', per: {} };
      if (one === 'final') return { mode: 'final', all: '', per: {} };
      return { mode: 'adv', all: one, per: {} };
    }
    return { mode: 'adv', all: all, per: per };
  }

  var termPop = null, termMenu = null;
  var TERM_CSS = '.fs-term-back{position:fixed;inset:0;z-index:96;display:grid;place-items:center;padding:16px;background:rgba(10,11,16,.48)}'
    + '.fs-term-pop{position:relative;width:min(520px,100%);max-height:min(640px,calc(100vh - 32px));display:flex;flex-direction:column;padding:20px 8px 8px;border-radius:16px;background:var(--field,#fff);color:var(--ink,#14151f);box-shadow:0 16px 40px rgba(20,21,31,.22),0 0 0 1px var(--inner,#e4e5ea);transform-origin:center}'
    + '.fs-term-pop.in{animation:fsTermIn .18s cubic-bezier(.2,.8,.2,1) backwards}@keyframes fsTermIn{from{opacity:0;transform:translateY(-6px) scale(.96)}}'
    + '.fs-term-pop h3{margin:0;padding:0 52px 16px 12px;font-size:20px;font-weight:800;color:var(--ink,#14151f)}'
    + '.fs-term-rows{overflow-y:auto;padding:0 4px 4px;display:grid;gap:4px}'
    + '.fs-term-row{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:12px;min-height:56px;padding:8px;border-radius:12px}'
    + '.fs-term-row:not(.all):hover{background:var(--panel,#f1f2f6)}.fs-term-row:not(.all):hover .fs-term-dd{background:var(--inner,#e4e5ea)}'
    + '.fs-term-row.all{grid-template-columns:minmax(0,1fr) auto;margin-bottom:8px;padding:8px 8px 8px 12px;background:var(--panel,#f1f2f6)}'
    + '.fs-term-row .emo{width:36px;height:36px;display:grid;place-items:center;border-radius:10px;font-size:20px;line-height:1;background:color-mix(in srgb,var(--c,#6b6d80) 22%,transparent)}.fs-term-row .emo svg{width:22px;height:22px}'
    + '.fs-term-row .tx{display:grid;min-width:0}.fs-term-row .tx b{font-size:14px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.fs-term-row .tx small{font-size:12px;font-weight:700;color:var(--muted,#6b6d80);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.fs-term-dd{display:inline-flex;align-items:center;gap:8px;min-width:168px;height:36px;padding:0 8px 0 12px;border:0;border-radius:10px;background:var(--panel,#f1f2f6);color:var(--ink,#14151f);font:inherit;font-size:13px;font-weight:800;cursor:pointer;justify-content:space-between}'
    + '.fs-term-row.all .fs-term-dd{background:var(--field,#fff)}'
    + '.fs-term-dd:hover{background:var(--inner,#e4e5ea)}.fs-term-dd:focus-visible,.fs-term-x:focus-visible,.fs-term-o:focus-visible{outline:2px solid var(--focus,#4f7fe0);outline-offset:2px}'
    + '.fs-term-dd svg,.fs-term-o svg,.fs-term-x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;flex:none}'
    + '.fs-term-m{position:fixed;z-index:97;min-width:220px;max-height:min(320px,60vh);overflow-y:auto;padding:4px;border-radius:12px;background:var(--field,#fff);color:var(--ink,#14151f);box-shadow:0 12px 32px rgba(20,21,31,.2),0 0 0 1px var(--inner,#e4e5ea)}'
    + '.fs-term-o{display:grid;grid-template-columns:minmax(0,1fr) auto 16px;align-items:center;gap:8px;width:100%;min-height:40px;padding:4px 8px 4px 12px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;font-size:13px;font-weight:800;text-align:left;cursor:pointer}'
    + '.fs-term-o:hover,.fs-term-o:focus-visible{background:var(--panel,#f1f2f6)}.fs-term-o:focus{outline:none}'
    + '.fs-term-o .g{font-weight:700;color:var(--muted,#6b6d80);white-space:nowrap}.fs-term-o .ck{opacity:0}.fs-term-o[aria-selected=true] .ck{opacity:1}'
    + '.fs-term-o small{display:block;font-size:12px;font-weight:700;color:var(--muted,#6b6d80)}.fs-term-o small em{font-style:normal;color:var(--accent,#e5484d)}'
    + '.fs-term-x{position:absolute;top:12px;right:12px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:8px;background:none;color:var(--muted,#6b6d80);cursor:pointer}'
    + '.fs-term-x:hover{background:var(--panel,#f1f2f6);color:var(--ink,#14151f)}'
    + '.potato-mode .fs-term-pop.in{animation:none}@media (prefers-reduced-motion:reduce){.fs-term-pop.in{animation:none}}'
    + '.fs-saved-stack{position:fixed;right:20px;bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:98;width:min(340px,calc(100vw - 40px));transition:height .3s cubic-bezier(.2,.8,.2,1)}'
    + '.fs-saved-stack .fs-saved{position:absolute;right:0;bottom:0;transform-origin:center bottom;transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .3s ease}'
    + '.fs-saved-stack.calm,.fs-saved-stack.calm .fs-saved{transition:none}'
    + '.fs-saved{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;min-height:56px;padding:8px 8px 8px 16px;border-radius:14px;background:#ecfdf3;color:#0b6b3a;box-shadow:0 12px 32px rgba(20,21,31,.16),inset 0 0 0 1px #a6e9c2;font-size:15px;font-weight:800}'
    + '.fs-saved .ok{width:20px;height:20px;flex:none;border-radius:50%;display:grid;place-items:center;background:#12965a;color:#fff}.fs-saved .ok svg{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}'
    + '.fs-saved .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fs-saved.back{overflow:hidden}.fs-saved.back>*{opacity:0}'
    + '.fs-saved button{width:32px;height:32px;flex:none;display:grid;place-items:center;border:0;border-radius:8px;background:none;color:inherit;cursor:pointer}.fs-saved button:hover{background:rgba(18,150,90,.12)}.fs-saved button:focus-visible{outline:2px solid #12965a;outline-offset:2px}'
    + '.fs-saved button svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round}'
    + 'html[data-theme=dark] .fs-saved{background:#0f2a1c;color:#7be0a8;box-shadow:0 12px 32px rgba(0,0,0,.45),inset 0 0 0 1px #1e5a3a}html[data-theme=dark] .fs-saved .ok{background:#2fbf7a;color:#0f2a1c}'
    + '[data-term-open]{cursor:pointer}'
    + '.fs-term-chip{display:inline-flex;align-items:center;gap:8px}';
  function termCss() { if (document.getElementById('fsTermCss')) return; var st = document.createElement('style'); st.id = 'fsTermCss'; st.textContent = TERM_CSS; document.head.appendChild(st); }
  function termEsc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function termT(s) { return window.AvI18n ? window.AvI18n.t(s) : s; }
  function termOf(id) { var D = window.FSD; return ((D && D.TERMS) || []).filter(function (t) { return t.id === id; })[0] || null; }
  /** "Sep 1 – Oct 31", from a term's own dates (the days Schoology gives, so read as UTC days). */
  function termDates(t) {
    if (!t || !t.start || !t.end) return '';
    var loc = (window.AvI18n && window.AvI18n.locale) || 'en-US', f = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString(loc, { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
    return f(t.start) + ' – ' + f(t.end);
  }
  /** One class's grade in one term, for the menus: "A- · 91.2%", or '' when it has none there. */
  function termGrade(cid, id) {
    var b = (window.FSD && window.FSD.raw && window.FSD.raw.bundle) || {};
    var c = (b.COURSES || []).filter(function (x) { return x && String(x.id) === String(cid); })[0];
    var t = c && c.terms && c.terms[id];
    return t && !t.none && typeof t.pct === 'number' ? (t.grade || letterOf(t.pct)) + ' · ' + t.pct.toFixed(1) + '%' : '';
  }
  /** Every class's average in one term (the classes graded in it): "B+ · 88.4%", or ''. */
  function termAvg(id) {
    var b = (window.FSD && window.FSD.raw && window.FSD.raw.bundle) || {}, v = [];
    (b.COURSES || []).forEach(function (c) { var t = c && c.terms && c.terms[id]; if (t && !t.none && typeof t.pct === 'number') v.push(t.pct); });
    if (!v.length) return '';
    var a = v.reduce(function (x, y) { return x + y; }, 0) / v.length;
    return letterOf(a) + ' · ' + a.toFixed(1) + '%';
  }
  function termCids() { var D = window.FSD; return ((D && D.CLASSES) || []).map(function (c) { return String(c.id); }); }
  /** Save a choice ({ mode, all, per }) and redraw every page in that view. */
  function termPlanSet(next) {
    var D = window.FSD; if (!D || !D.TERMS || !D.TERMS.length) return;
    var plan = termTidy({ mode: TERM_MODES[next.mode] ? next.mode : 'auto', all: next.all || '', per: next.per || {} }, termCids());
    var cur = D.termPlan || { mode: 'auto', all: '', per: {} };
    if (JSON.stringify(plan) === JSON.stringify(termTidy(cur, termCids()))) return false;
    // id: what an older version of the app reads (one term for everything)
    var legacy = plan.mode === 'auto' ? 'auto' : plan.mode === 'final' ? 'final' : plan.all && plan.all !== 'auto' ? plan.all : 'auto';
    lset('averages_term', { who: (D.me && D.me.uid) || '', mode: plan.mode, all: plan.all, per: plan.per, id: legacy, now: D.TERM, at: Date.now() });
    if (window.AvPrefs) window.AvPrefs.changed('averages_term');   // the choice goes to the student's other devices too
    var fresh = window.FSA.adapt(D.raw), was = {};
    var ids = function (l) { return (l || []).map(function (x) { return String(x.id); }); }, both = function (a, b) { b.forEach(function (x) { if (a.indexOf(x) < 0) a.push(x); }); return a; };
    (D.CLASSES || []).forEach(function (c) { was[c.id] = c.pct; });
    var ch = { asg: ids(D.ASG), work: ids(D.WORK), classes: ids(D.CLASSES), updates: [], regraded: [], msgs: [], term: true };
    Object.keys(fresh).forEach(function (k) { if (k === 'me' || k === 'fmt') return; D[k] = refill(D[k], fresh[k]); });
    both(ch.asg, ids(D.ASG)); both(ch.work, ids(D.WORK));
    // a term switch redraws in place without the "this just changed" outlines and rolling numbers a sync uses
    var root = document.documentElement; root.classList.add('fs-quiet');
    try { window.dispatchEvent(new CustomEvent('fs:fresh', { detail: ch })); } catch (e) { /* the page keeps what it showed */ }
    sideFresh(ch.classes, was);
    try { window.dispatchEvent(new CustomEvent('fs:term', { detail: { term: D.term } })); } catch (e) { /* fine */ }
    requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(function () { root.classList.remove('fs-quiet'); }, 50); }); });
    if (termPop) termDraw();
    return true;
  }
  /** The older one-term call: 'auto', 'final' or a term id for every class. */
  function termSet(id) {
    if (id === 'auto' || id === 'final') termPlanSet({ mode: id });
    else termPlanSet({ mode: 'adv', all: id, per: {} });
  }

  // ---- the Advanced popup: every class with its own term, and a row that sets every class at once ----
  var CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var TERM_CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
  /** The choices in a class's menu (or the every-class menu when cid is ''). */
  function termChoices(cid) {
    var D = window.FSD, cT = termOf(D.TERM);
    var out = [{ v: 'auto', t: termT('Automatic'), sub: cT ? termT('Now') + ': ' + cT.title : '', g: cid ? termGrade(cid, D.TERM) : '' }];
    D.TERMS.forEach(function (t) {
      if (t.id === 'final') out.push({ v: 'final', t: termT('Everything'), sub: '', g: cid ? termGrade(cid, 'final') : termAvg('final') });
      else out.push({ v: t.id, t: t.title, sub: termDates(t), now: t.id === D.TERM, g: cid ? termGrade(cid, t.id) : termAvg(t.id) });
    });
    // the whole course last, as in the Settings menu
    var f = out.filter(function (o) { return o.v === 'final'; });
    return out.filter(function (o) { return o.v !== 'final'; }).concat(f);
  }
  function choiceLabel(v) { if (v === 'auto') return termT('Automatic'); if (v === 'final') return termT('Everything'); var t = termOf(v); return t ? t.title : termT('Automatic'); }
  /** What a class is set to in the popup ('auto', 'final' or a term id); cid '' is the every-class row. */
  function choiceOf(cid) {
    var p = window.FSD.termPlan || { mode: 'auto', all: '', per: {} };
    if (p.mode === 'auto') return 'auto';
    if (p.mode === 'final') return 'final';
    if (!cid) { var cids = termCids(), vals = cids.map(function (c) { return p.per[c] || p.all || 'auto'; }); return vals.every(function (v) { return v === vals[0]; }) ? (vals[0] || 'auto') : ''; }
    return p.per[cid] || p.all || 'auto';
  }
  /**
   * "Saved" cards, bottom right (where the A.I. search's starting card shows). Each change adds one; they pile into a
   * stack (the newest in front, the older ones peeking out above it, smaller) and spread out while the mouse is on
   * them. Each goes after 4 seconds, and none goes while the mouse is on the stack.
   */
  var stack = null, cards = [], stackOpen = false, aiWatch = null;
  var GAP = 8, PEEK = 10, SHOWN = 3, LIFE = 4000;
  function stackCalm() { return document.body.classList.contains('potato-mode') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function stackLay() {
    if (!stack) return;
    stack.classList.toggle('calm', stackCalm());
    var live = cards.filter(function (c) { return !c.gone; }), y = 0;
    live.forEach(function (c) { c.el.style.height = ''; });
    var front = live.length ? live[live.length - 1].el.offsetHeight : 0;
    live.slice().reverse().forEach(function (c, i) {   // i: 0 is the newest
      var h = c.el.offsetHeight, back = !stackOpen && i > 0;
      // piled up, the ones behind are as tall as the front one and blank, so a longer message never sticks out
      c.el.classList.toggle('back', back);
      if (back) c.el.style.height = front + 'px';
      c.el.style.zIndex = String(100 - i);
      if (stackOpen) { c.el.style.transform = 'translateY(' + (-y) + 'px)'; c.el.style.opacity = '1'; }
      else { c.el.style.transform = 'translateY(' + (-i * PEEK) + 'px) scale(' + (1 - i * 0.05) + ')'; c.el.style.opacity = i < SHOWN ? '1' : '0'; }
      c.el.style.pointerEvents = stackOpen || i === 0 ? '' : 'none';
      y += h + GAP;
    });
    stack.style.height = (stackOpen ? Math.max(0, y - GAP) : front + Math.min(live.length - 1, SHOWN - 1) * PEEK) + 'px';
  }
  function cardGo(c) {
    if (c.gone) return; c.gone = true; clearTimeout(c.t);
    c.el.style.pointerEvents = 'none';
    var done = function () { c.el.remove(); cards = cards.filter(function (x) { return x !== c; }); if (!cards.length && stack) { stack.remove(); stack = null; stackOpen = false; if (aiWatch) { aiWatch.disconnect(); aiWatch = null; } } else stackLay(); };
    if (stackCalm()) { done(); return; }
    c.el.style.opacity = '0'; c.el.style.transform += ' translateY(8px)';
    setTimeout(done, 220);
    stackLay();
  }
  function cardTimer(c) { clearTimeout(c.t); c.t = setTimeout(function () { if (!stackOpen) cardGo(c); }, LIFE); }
  function saved(text) {
    // the A.I. search's starting card sits in the same corner: while it shows, the page's plain note says it instead
    if (document.querySelector('.av-ai-init')) { if (typeof window.toast === 'function') window.toast(text); return; }
    termCss();
    if (!stack || !stack.isConnected) {
      stack = document.createElement('div'); stack.className = 'fs-saved-stack'; stack.setAttribute('role', 'status'); stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack); cards = []; stackOpen = false;
      stack.addEventListener('mouseenter', function () { stackOpen = true; cards.forEach(function (c) { clearTimeout(c.t); }); stackLay(); });
      stack.addEventListener('mouseleave', function () { stackOpen = false; cards.forEach(function (c) { if (!c.gone) cardTimer(c); }); stackLay(); });
      // the A.I. search's starting card takes the corner: every saved card leaves right away (its usual way out)
      if (window.MutationObserver) {
        aiWatch = new MutationObserver(function () { if (document.querySelector('.av-ai-init')) { stackOpen = false; cards.slice().forEach(cardGo); } });
        aiWatch.observe(document.body, { childList: true });
      }
    }
    var el = document.createElement('div');
    el.className = 'fs-saved';
    el.innerHTML = '<span class="ok" aria-hidden="true">' + CK + '</span><span class="t">' + termEsc(termT(text || 'Changes saved')) + '</span><button type="button" aria-label="' + termEsc(termT('Close')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    var c = { el: el, gone: false, t: 0 };
    el.querySelector('button').addEventListener('click', function () { cardGo(c); });
    // comes up from below the stack, then settles into place
    el.style.opacity = '0'; el.style.transform = 'translateY(16px)';
    stack.appendChild(el); cards.push(c);
    // always one line: a message too long for the card (a long name, a longer language) says "Changes saved" instead
    var t = el.querySelector('.t'); if (t.scrollWidth > t.clientWidth) t.textContent = termT('Changes saved');
    void el.offsetHeight;
    stackLay();
    if (!stackOpen) cardTimer(c);
  }
  function choose(cid, v) {
    var p = window.FSD.termPlan || { mode: 'auto', all: '', per: {} };
    if (!cid) { if (termPlanSet({ mode: 'adv', all: v, per: {} })) saved('Grading period updated'); return; }
    var per = {}, cids = termCids(), base = p.mode === 'auto' ? 'auto' : p.mode === 'final' ? 'final' : (p.all || 'auto');
    cids.forEach(function (c) { var cur = p.mode === 'adv' ? (p.per[c] || base) : base; if (cur !== base) per[c] = cur; });
    per[cid] = v;
    if (termPlanSet({ mode: 'adv', all: base, per: per })) saved('Grading period updated');
  }
  /** A class's emoji as the page draws it (its Twemoji art when the page has it), else the emoji itself. */
  function termEmoji(e) {
    if (!e) return '';
    try { if (typeof EMOJI_SVG !== 'undefined' && EMOJI_SVG && EMOJI_SVG[e]) return EMOJI_SVG[e]; } catch (x) { /* none on this page */ }
    return termEsc(e);
  }
  function termDraw() {
    var D = window.FSD; if (!termPop || !D) return;
    var rows = termPop.el.querySelector('.fs-term-rows'), had = document.activeElement && document.activeElement.getAttribute('data-cid');
    var dd = function (cid, label) { var v = choiceOf(cid); return '<button class="fs-term-dd" type="button" data-cid="' + termEsc(cid) + '" aria-haspopup="listbox" aria-expanded="false" aria-label="' + termEsc(label) + ': ' + termEsc(v ? choiceLabel(v) : termT('Mixed')) + '"><span>' + termEsc(v ? choiceLabel(v) : termT('Mixed')) + '</span>' + TERM_CHEV + '</button>'; };
    rows.innerHTML = '<div class="fs-term-row all"><span class="tx"><b>' + termEsc(termT('Every class')) + '</b><small>' + termEsc(termT('Sets all of them at once')) + '</small></span>' + dd('', termT('Every class')) + '</div>'
      + (D.CLASSES || []).map(function (c) {
        var shown = termFor(D.TERMS, D.TERM, D.termPlan, String(c.id)), g = termGrade(c.id, shown);
        return '<div class="fs-term-row"><span class="emo" style="--c:' + termEsc(c.color || '#6b6d80') + '" aria-hidden="true">' + termEmoji(c.emoji) + '</span><span class="tx"><b>' + termEsc(c.name) + '</b><small>' + termEsc(g || termT('No grade in this term yet')) + '</small></span>' + dd(String(c.id), c.name) + '</div>';
      }).join('');
    if (had != null) { var again = rows.querySelector('[data-cid="' + had + '"]'); if (again) again.focus({ preventScroll: true }); }
  }
  function menuClose(focus) { if (!termMenu) return; var m = termMenu; termMenu = null; m.el.remove(); if (m.b.isConnected) { m.b.setAttribute('aria-expanded', 'false'); if (focus) m.b.focus({ preventScroll: true }); } }
  function menuOpen(b) {
    if (termMenu) { var same = termMenu.b === b; menuClose(false); if (same) return; }
    var cid = b.getAttribute('data-cid') || '', now = choiceOf(cid), list = termChoices(cid);
    var m = document.createElement('div');
    m.className = 'fs-term-m'; m.setAttribute('role', 'listbox');
    m.innerHTML = list.map(function (o) {
      return '<button class="fs-term-o" type="button" role="option" data-v="' + termEsc(o.v) + '" aria-selected="' + (o.v === now) + '" tabindex="-1"><span>' + termEsc(o.t)
        + (o.sub || o.now ? '<small>' + termEsc(o.sub) + (o.now ? (o.sub ? ' · ' : '') + '<em>' + termEsc(termT('Now')) + '</em>' : '') + '</small>' : '') + '</span><span class="g">' + termEsc(o.g) + '</span><span class="ck">' + CK + '</span></button>';
    }).join('');
    document.body.appendChild(m);
    termMenu = { el: m, b: b, cid: cid };
    var r = b.getBoundingClientRect(), w = Math.max(r.width, 260), h = m.offsetHeight, below = innerHeight - r.bottom - 8 >= h + 6;
    m.style.width = w + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    m.style.top = (below ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
    b.setAttribute('aria-expanded', 'true');
    (m.querySelector('[aria-selected="true"]') || m.querySelector('.fs-term-o')).focus({ preventScroll: true });
    m.addEventListener('click', function (e) { var o = e.target.closest('.fs-term-o'); if (!o) return; var v = o.getAttribute('data-v'); menuClose(true); choose(cid, v); });
    m.addEventListener('keydown', function (e) {
      var os = [].slice.call(m.querySelectorAll('.fs-term-o')), i = os.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); os[(i + (e.key === 'ArrowDown' ? 1 : -1) + os.length) % os.length].focus(); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); os[e.key === 'Home' ? 0 : os.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); menuClose(true); }
      else if (e.key === 'Tab') { e.preventDefault(); menuClose(true); }
      else return;
      e.stopPropagation();
    });
  }
  function termClose(focus) {
    if (!termPop) return; menuClose(false);
    var p = termPop, el = p.el, pop = el.firstElementChild; termPop = null;
    // closes the way the search popup does: the dimmed page fades while the panel lifts a little
    var calm = document.body.classList.contains('potato-mode') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (calm || !el.animate || !pop) el.remove();
    else { el.style.pointerEvents = 'none'; el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease', fill: 'forwards' });
      pop.animate([{ transform: 'none' }, { transform: 'translateY(-6px) scale(.98)' }], { duration: 160, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).onfinish = function () { el.remove(); }; }
    if (p.from) { p.from.setAttribute('aria-expanded', 'false'); if (focus && p.from.isConnected) p.from.focus({ preventScroll: true }); }
  }
  /** The Advanced popup (Settings' Grading period menu and the Grades page's icon open it). */
  function termOpen(from) {
    var D = window.FSD; if (!D || !D.TERMS || !D.TERMS.length) return;
    if (termPop) termClose(false);
    termCss();
    var back = document.createElement('div');
    back.className = 'fs-term-back';
    back.innerHTML = '<div class="fs-term-pop' + (document.body.classList.contains('potato-mode') ? '' : ' in') + '" role="dialog" aria-modal="true" aria-labelledby="fsTermT">'
      + '<h3 id="fsTermT">' + termEsc(termT('Grading periods')) + '</h3>'
      + '<button class="fs-term-x" type="button" aria-label="' + termEsc(termT('Close')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
      + '<div class="fs-term-rows"></div></div>';
    document.body.appendChild(back);
    termPop = { el: back, from: from || null };
    if (from) from.setAttribute('aria-expanded', 'true');
    termDraw();
    var first = back.querySelector('.fs-term-dd'); if (first) first.focus({ preventScroll: true });
    back.querySelector('.fs-term-x').addEventListener('click', function () { termClose(true); });
    back.addEventListener('click', function (e) { var b = e.target.closest('.fs-term-dd'); if (b) menuOpen(b); });
    back.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); termClose(true); return; }
      if (e.key !== 'Tab') return;
      // focus stays in the popup
      var f = [].slice.call(back.querySelectorAll('.fs-term-x,.fs-term-dd')), i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    });
    back.querySelector('.fs-term-rows').addEventListener('scroll', function () { menuClose(false); }, { passive: true });
  }
  // a click on the dimmed page around the popup closes it; a click outside a menu closes the menu
  document.addEventListener('pointerdown', function (e) {
    if (termMenu && !termMenu.el.contains(e.target) && e.target !== termMenu.b && !termMenu.b.contains(e.target)) menuClose(false);
    if (termPop && e.target === termPop.el) termClose(false);
  });
  window.addEventListener('resize', function () { menuClose(false); });
  // anything marked data-term-open opens the Advanced popup (the Grades page's icon)
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-term-open]'); if (!t || !window.FSD || !window.FSD.term) return; e.preventDefault(); e.stopPropagation(); termOpen(t); }, true);
  document.addEventListener('keydown', function (e) { var t = e.target.closest && e.target.closest('[data-term-open]'); if (!t || t.tagName === 'BUTTON' || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); termOpen(t); });

  var FSX = window.FSX = {
    API: API,
    turninTimes: turninTimes,
    /**
     * Grading terms: term.on() when there's more than one. Each class shows its own term (term.forClass); the pages'
     * header chip shows the one every class is in, or "Custom" when they differ.
     */
    term: {
      on: function () { return !!(window.FSD && window.FSD.term); },
      /** The term every class shows ('final' for the whole course), or 'mixed' when classes differ. */
      id: function () { return (window.FSD && window.FSD.term) || ''; },
      /** The term one class shows. */
      forClass: function (cid) { var D = window.FSD; return D && D.TERMS && D.TERMS.length ? termFor(D.TERMS, D.TERM, D.termPlan, String(cid)) : ''; },
      title: function (id) { var D = window.FSD, x = id || (D && D.term); if (x === 'mixed') return termT('Custom'); var t = termOf(x); return t ? (t.id === 'final' ? termT('Everything') : t.title) : ''; },
      now: function () { var D = window.FSD; return !!(D && D.term && D.term === D.TERM); },
      dates: function (id) { return termDates(termOf(id || (window.FSD && window.FSD.term))); },
      /** 'auto', 'final' or 'adv' (Advanced: picked per class). */
      mode: function () { var D = window.FSD; return (D && D.termPlan && D.termPlan.mode) || 'auto'; },
      /** Change the choice: set('auto' | 'final' | a term id for every class), or plan({ mode, all, per }). */
      set: termSet,
      plan: termPlanSet,
      open: termOpen,
      /** The shown term's name as a page header item (text only); cid: one class's term instead. */
      chip: function (icon, lead, cid) {
        termCss(); var t = termEsc(FSX.term.title(cid ? FSX.term.forClass(cid) : ''));
        return '<span class="fs-term-chip" aria-label="Grading term: ' + t + '">' + (icon || '') + '<span class="t">' + (lead || '') + t + '</span></span>';
      },
      /** Whether every class follows the current term (Automatic) rather than a picked one. */
      auto: function () { return FSX.term.mode() === 'auto'; },
      /** A term's name by id ("p123"): from the term list, else as the grades name it (a school with one term). */
      name: function (gp) { var D = window.FSD, t = termOf(gp); return t ? t.title : (D && D.PERIOD_NAMES && D.PERIOD_NAMES[gp]) || ''; },
      /** An assignment's term id, by class and assignment id ('' when Schoology didn't say). */
      of: function (c, id) { var D = window.FSD; return (D && D.gpOf && D.gpOf[c + ':' + id]) || ''; },
      /**
       * Whether a class's assignment belongs in lists: its term is the one the class shows (or inside it), it has no
       * term, the class shows the whole course, or it's missing (overdue work from another term never hides).
       */
      has: function (c, id, missing) {
        var D = window.FSD; if (!D || !D.term || missing) return true;
        var gp = FSX.term.of(c, id); if (!gp) return true;
        var scope = termScope(D.TERMS, FSX.term.forClass(c));
        return !scope || !!scope[gp];
      },
      /** For the page adapter (FSA.adapt): the saved choice, each class's term, and which terms count in one. */
      _planOf: termPlanOf, _for: termFor, _scope: termScope,
    },
    glow: glow,
    pop: pop,
    /** The green "it's saved" card, for a setting that just changed. Errors and notes stay on the page's toast(). */
    saved: saved,
    /** After 'fs:fresh': a page's own copies of the classes (by id) take the new numbers, keeping how the page shows them. */
    freshClasses: function (map) {
      var KEYS = ['pct', 'grade', 'none', 'trend', 'trendHas', 'trendPosted', 'steps', 'due', 'missing', 'updates', 'next', 'predicted', 'predictedPct', 'odds', 'dir', 'updated', 'points', 'dates', 'titles'];
      ((window.FSD && window.FSD.CLASSES) || []).forEach(function (f) { var c = map && map[f.id]; if (!c || c === f) return; KEYS.forEach(function (k) { if (k in f) c[k] = f[k]; }); if (f.teacher) { c.teacher = f.teacher; c.teacherIds = f.teacherIds; c.teachers = f.teachers || []; } });
    },
    turninKnown: function (k) { return tiLoad()[k]; },
    page: page,
    course: courseQ,
    q: Q,
    url: function (p, params, hash) {
      var u = '/' + p, qs = [];
      Object.keys(params || {}).forEach(function (k) { if (params[k] != null && params[k] !== '') qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k])); });
      return u + (qs.length ? '?' + qs.join('&') : '') + (hash ? '#' + String(hash).replace(/^#/, '') : '');
    },
    go: function (p, params, hash) { window.location.href = FSX.url(p, params, hash); },
    /** Everyone whose school email we know: your teachers (from Schoology's profiles) and people you added (from the
     *  can-message check). [{ id, name, email }], each once. For "email <name>" in search. */
    emails: function () {
      var out = [], have = {}, D = window.FSD || {};
      var add = function (id, name, email) { id = String(id); if (!email || have[id] || !/^[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}$/.test(email)) return; have[id] = 1; out.push({ id: id, name: String(name || email).slice(0, 120), email: String(email).slice(0, 254), photo: '' }); };
      ((D.people && D.people.CONTACTS) || []).forEach(function (c) { add(c.id, c.name, c.email); });
      var dir = FSX.lget('fsct_dir') || {}, added = FSX.lget('fsct_added') || [], can = FSX.lget('fsct_can') || {};
      (Array.isArray(added) ? added : []).forEach(function (id) { var v = can[String(id)]; if (v && v.e) add(id, dir[String(id)], v.e); });
      return out;
    },
    /** Opens a new email to them in the student's mail app (Gmail in a new tab when Gmail handles mailto links). */
    mailTo: function (email) {
      if (!/^[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}$/.test(String(email || ''))) return;
      var w = window.open('mailto:' + encodeURIComponent(email).replace(/%40/g, '@'), '_blank', 'noopener');
      if (!w) window.location.href = 'mailto:' + encodeURIComponent(email).replace(/%40/g, '@');
    },
    people: function () {
      var D = window.FSD || {}, out = [], have = {}, cname = function (id) { return D.C && D.C[id] ? D.C[id].name : ''; };
      ((D.people && D.people.CONTACTS) || []).forEach(function (p) {
        if (!p || !p.id || have[p.id]) return; have[p.id] = 1;
        out.push({ id: String(p.id), name: p.name || 'Teacher', teacher: true, sub: (p.role || 'Teacher') + ((p.courses || []).length ? ' · ' + (p.courses || []).map(cname).filter(Boolean).slice(0, 2).join(', ') : ''), photo: FSX.facultyPhoto(p.photo) });
      });
      var mates = D.classmates;
      if (!mates || !Object.keys(mates).length) { try { var c = JSON.parse(sessionStorage.getItem('averages_extras_fs_classmates') || 'null'); mates = c && c.data && c.data.CLASSMATES || {}; } catch (e) { mates = {}; } }
      if ((!mates || !Object.keys(mates).length) && FSX.loadClassmates) FSX.loadClassmates();
      var me = D.me && D.me.uid ? String(D.me.uid) : '';
      Object.keys(mates || {}).forEach(function (cid) { (mates[cid] || []).forEach(function (m) {
        if (!m || !m.id || String(m.id) === me) return;
        if (have[m.id]) { var x = out.filter(function (o) { return o.id === String(m.id); })[0]; if (x && !x.teacher && cname(cid) && x.sub.indexOf(cname(cid)) < 0) x.sub += ', ' + cname(cid); return; }
        have[m.id] = 1; out.push({ id: String(m.id), name: m.name || 'Classmate', teacher: false, sub: 'Classmate · ' + cname(cid), photo: m.photo || '' });
      }); });
      // people you added on the Contacts page (Add contacts)
      var dir = FSX.lget('fsct_dir') || {}, added = FSX.lget('fsct_added') || [];
      (Array.isArray(added) ? added : []).forEach(function (id) {
        id = String(id); var n = dir[id];
        if (!n || have[id] || id === me) return; have[id] = 1;
        out.push({ id: id, name: String(n).slice(0, 120), teacher: false, sub: 'Added by you · In Schoology', photo: '' });
      });
      return out;
    },
    loadClassmates: function () {
      if (FSX._matesAsked || !window.FSD || !window.FSD.me || !window.FSD.me.uid) return; FSX._matesAsked = true;
      var who = window.FSD.me.uid;
      fetch(API + '/data/classmates', { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (!d || !d.CLASSMATES) return;
        sset('averages_extras_fs_classmates', JSON.stringify({ at: Date.now(), z: zone(), who: who, data: d }));
        window.dispatchEvent(new CustomEvent('fs:people'));
      }).catch(function () { /* search still finds your teachers */ });
    },
    /**
     * A faculty member's Schoology picture to show, or '': only a real upload on Schoology's picture server (the API
     * already drops defaults and Schoology's built-in avatars, and sends none without Plus while billing is on), and
     * only while Settings > Privacy > Contacts > Faculty photos is on.
     */
    facultyPhoto: function (url) {
      if ((FSX.lget('averages_settings_options') || {}).facultyPhotos === false) return '';
      var u = typeof url === 'string' ? url : '';
      return /^https:\/\/([a-z0-9-]+\.)*schoology\.com\/[^?#"'<>\s]*\/pictures\/picture-[A-Za-z0-9_.-]+\.(png|jpe?g|gif|webp)$/i.test(u) ? u : '';
    },
    /**
     * A teacher's picture: { id }, or { c: a class, name }. A class's only teacher is them however the name is written;
     * with several, only an exact name counts. '' when there's none to show (facultyPhoto's rules).
     */
    teacherPhoto: function (who) {
      var D = window.FSD || {}, L = who.id ? (D.people && D.people.CONTACTS) || [] : (D.C && D.C[who.c] && D.C[who.c].teachers) || [], n = String(who.name || '').trim().toLowerCase();
      var p = L.filter(function (x) { return x && (who.id ? String(x.id) === String(who.id) : String(x.name || '').trim().toLowerCase() === n); })[0] || (!who.id && L.length === 1 ? L[0] : null);
      return p ? FSX.facultyPhoto(p.photo) : '';
    },
    /** A small picture of a person for lists: square for teachers, round for students. */
    /**
     * Someone's Schoology profile (GET /messages/who): { position, role }, and with `about` everything else they wrote
     * there. Asked for when their conversation or card opens, kept for this tab. {} when Schoology won't say.
     */
    whoKept: function (id) { whoLoad(); return whoMem[id] || null; },
    who: function (id, about) {
      whoLoad(); id = String(id); var had = whoMem[id], key = id + (about ? '+' : '');
      if (!/^\d{1,20}$/.test(id)) return Promise.resolve({});
      if (had && (!about || had.all)) return Promise.resolve(had);
      if (!whoWait[key]) whoWait[key] = getJSON('/messages/who?ids=' + id + (about ? '&about=1' : '')).then(function (j) {
        whoMem[id] = Object.assign({}, whoMem[id], (j && j.who && j.who[id]) || {}, about ? { all: true } : {});
        sset(WHO_KEY, JSON.stringify(whoMem)); return whoMem[id];
      }, function () { return whoMem[id] || {}; });
      return whoWait[key];
    },
    /** Their profile as rows for a card: [{ k (the key), label, text, href }], what's filled in only. */
    aboutRows: function (w) {
      return [['position', 'Position'], ['role', 'Role'], ['department', 'Department'], ['subjects', 'Subjects taught'], ['grades', 'Levels taught'], ['bio', 'Bio'], ['interests', 'Interests'], ['activities', 'Activities'],
        ['phone', 'Phone'], ['website', 'Website'], ['school', 'School']].filter(function (x) { return w && w[x[0]] && !(x[0] === 'role' && w.position); }).map(function (x) {
        var t = String(w[x[0]]), href = x[0] === 'website' && /^https?:\/\//i.test(t) ? t : x[0] === 'phone' && t.replace(/\D/g, '').length >= 7 ? 'tel:' + t.replace(/[^\d+]/g, '') : '';
        return { k: x[0], label: x[1], text: x[0] === 'website' ? t.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') : t, href: href };
      });
    },
    personAv: function (p) {
      var A = window.AveragesAvatar, st = p.photo ? 'background-image:url(&quot;' + String(p.photo).replace(/["<>&]/g, '') + '&quot;);background-size:cover;background-position:center' : A ? 'background:' + A.background(p.name) : '';
      var ini = p.photo ? '' : (A ? A.initials(p.name) : String(p.name || '?').charAt(0)) || '?';
      return '<span class="fs-pav' + (p.teacher ? ' sq' : '') + '" style="' + st + '" aria-hidden="true">' + String(ini).replace(/[&<>"]/g, '') + '</span>';
    },
    /** A new assignment or file from the bell: the assignment's page, or the material the file is in. */
    newGo: function (it) { if (it.kind === 'a') FSX.hub(it.c, '', { a: it.raw }); else FSX.hub(it.c, 'materials' + (it.mat ? '/' + it.mat : '')); },
    /** When this tab last got fresh grades and updates, for the bell ("Last refreshed today at 7:38 PM"). */
    lastRefreshed: function () {
      var at = 0; try { at = (JSON.parse(sessionStorage.getItem('averages_bundle_cache') || 'null') || {}).at || 0; } catch (e) { /* unreadable */ }
      if (!at) return 'just now';
      var mins = Math.round((Date.now() - at) / 60000);
      if (mins < 1) return 'just now';
      if (mins < 60) return mins + (mins === 1 ? ' minute ago' : ' minutes ago');
      var d = new Date(at), today = new Date().toDateString() === d.toDateString();
      return (today ? 'today' : d.toLocaleDateString((window.AvI18n ? window.AvI18n.locale : 'en-US'), { weekday: 'long' })) + ' at ' + d.toLocaleTimeString((window.AvI18n ? window.AvI18n.locale : 'en-US'), FSX.tOpt());
    },
    hub: function (course, tab, params) { FSX.go('course-hub', Object.assign({ course: course }, params || {}), tab || ''); },
    hubUrl: function (course, tab, params) { return FSX.url('course-hub', Object.assign({ course: course }, params || {}), tab || ''); },
    newTab: function (u) { var w = window.open(u, '_blank', 'noopener'); if (w) w.opener = null; },
    apiBase: API,
    /**
     * Sync across devices (Classic only), once a tab: an account with no copy yet gets this device's
     * (PUT /sync/settings: settingsOptions, appearance, darkMode, profile).
     */
    syncFirst: function () {
      // also the language picked in onboarding: sent once when the account's copy has none yet,
      // so a language chosen on another device is never overwritten
      var me = window.FSD && window.FSD.me, LSs = window.sessionStorage;
      try { if (LSs.getItem('averages_fs_wt') === '1') return; LSs.setItem('averages_fs_wt', '1'); } catch (e) { return; }
      var opts = FSX.lget('averages_settings_options') || {};
      if (!me || me.incognito) return;
      try { if (LS.getItem('averages_account_mode') === 'incognito') return; } catch (e) { return; }
      FSX.api('/sync/settings').then(function (rec) {
        // the account has no copy yet (set up before onboarding saved one): this device's becomes it
        if (rec && rec.settings === null) { FSX.seedSync(); return; }
        var st = rec && rec.settings; if (!st || typeof st !== 'object' || typeof rec.settingsUpdatedAt !== 'string') return;
        var so = st.settingsOptions && typeof st.settingsOptions === 'object' ? st.settingsOptions : {}, add = {};
        if (typeof opts.language === 'string' && typeof so.language !== 'string') add.language = opts.language;
        if (!Object.keys(add).length) return;
        var mine = (FSX.lget('averages_sync_meta') || {}).settingsUpdatedAt === rec.settingsUpdatedAt;
        var next = Object.assign({}, st, { settingsOptions: Object.assign({}, so, add) });
        return FSX.api('/sync/settings', { method: 'PUT', json: { settings: next, base: rec.settingsUpdatedAt } }).then(function (r) {
          // this device agreed with the account's copy before: it still does
          if (mine && r && typeof r.settingsUpdatedAt === 'string') { FSX.lset('averages_sync_meta', { settingsUpdatedAt: r.settingsUpdatedAt }); if (window.AvSync) window.AvSync.setBase(next); }
        });
      }).catch(function () {});
    },
    /** The account's synced copy, from this device, when the account has none (app/lib/averages.ts seedSyncedRecord). */
    seedSync: function () {
      var me = window.FSD && window.FSD.me, raw = function (k) { try { return LS.getItem(k); } catch (e) { return null; } };
      if (!me || me.incognito || raw('averages_account_mode') === 'incognito' || raw('averages_onboarded') !== '1') return;
      var opts = FSX.lget('averages_settings_options') || {}; delete opts.browserNotifications; delete opts.syncAcrossDevices;   // per browser / not a setting (Classic always syncs)
      var settings = { settingsOptions: opts, appearance: FSX.lget('averages_appearance'), darkMode: raw('averages_dark_mode') || 'auto', profile: FSX.lget('averages_profile') };
      var cd = FSX.lget('averages_calendar_dates'); if (Array.isArray(cd)) settings.calendarDates = cd.slice(-600);
      var ask = FSX.askSync(); if (ask) settings.askAi = ask;
      var pf = window.AvPrefs && window.AvPrefs.collect(); if (pf) settings.prefs = pf;
      // base '': only while the account has no copy (another device may have just made one)
      FSX.api('/sync/settings', { method: 'PUT', json: { settings: settings, base: '' } }).then(function (r) {
        if (r && typeof r.settingsUpdatedAt === 'string') { FSX.lset('averages_sync_meta', { settingsUpdatedAt: r.settingsUpdatedAt }); if (window.AvSync) window.AvSync.setBase(settings); }
      }).catch(function () {});
    },
    /**
     * Ask A.I.'s choices for the synced record: whether it was authorized, and the boxes ticked in Authorize
     * (averages-ask.js). Undefined when this device never set them, so the API keeps the account's copy.
     */
    askSync: function () {
      var on; try { on = LS.getItem('averages_ask_on'); } catch (e) { return undefined; }
      if (on !== '1' && on !== '0') return undefined;
      var p = FSX.lget('averages_ask_perms');
      return { on: on === '1', perms: on === '1' && Array.isArray(p) ? p.slice(0, 32).map(function (x) { return x === true; }) : [] };
    },
    /**
     * Recent searches: one list for every search box (Home's
     * search and search anything on every page), 8 at most, newest first. A search counts when you open a result or
     * get an A.I. answer.
     */
    recentSearches: function () { var v = lget('fsmock_srecent'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 8) : []; },
    recentAdd: function (q) {
      q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!q) return;
      try { LS.setItem('fsmock_srecent', JSON.stringify([q].concat(FSX.recentSearches().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 8))); } catch (e) { /* storage off */ }
    },
    recentRemove: function (q) { try { LS.setItem('fsmock_srecent', JSON.stringify(FSX.recentSearches().filter(function (x) { return x !== q; }))); } catch (e) { /* storage off */ } },
    /** This device's settings, as the account's copy holds them; null while a picture waits to be uploaded. */
    _syncMine: function () {
      var raw = function (k) { try { return LS.getItem(k); } catch (e) { return null; } };
      var opts = FSX.lget('averages_settings_options') || {}; delete opts.browserNotifications; delete opts.syncAcrossDevices;   // per browser / not a setting (Classic always syncs)
      var media = FSX.lget('averages_sync_media') || {}, ok = true;
      var ref = function (kind, v) {
        if (typeof v !== 'string' || !/^data:image\//.test(v)) return v;
        var k = media[kind]; if (k && k.v) return 'r2:' + kind + ':' + k.v;
        ok = false; return v;
      };
      var ap = FSX.lget('averages_appearance'), pr = FSX.lget('averages_profile');
      if (ap && typeof ap === 'object') { ap = Object.assign({}, ap); delete ap.background; }   // old uploaded backgrounds are gone
      if (pr && typeof pr === 'object') pr = Object.assign({}, pr, { photo: ref('photo', pr.photo) });
      if (!ok) return null;
      var settings = { settingsOptions: opts, appearance: ap, darkMode: raw('averages_dark_mode') || 'auto', profile: pr };   // 'auto' = System, so it syncs too
      // the dates added from the school's calendar, when this device has them (none: the API keeps the account's)
      var cd = FSX.lget('averages_calendar_dates'); if (Array.isArray(cd)) settings.calendarDates = cd.slice(-600);
      // Ask A.I.'s Authorize choices, when this device has them (none: the API keeps the account's)
      var ask = FSX.askSync(); if (ask) settings.askAi = ask;
      // the pages' own choices (Home layout, shortcuts, folders, pins...: AvPrefs), the ones this device has
      var pf = window.AvPrefs && window.AvPrefs.collect(); if (pf) settings.prefs = pf;
      return settings;
    },
    _syncOn: function () {
      var me = window.FSD && window.FSD.me, raw = function (k) { try { return LS.getItem(k); } catch (e) { return null; } };
      return !!me && !me.incognito && raw('averages_account_mode') !== 'incognito';   // Classic always syncs
    },
    /** A setting changed on this device: saved to the account's copy shortly (several changes go as one). */
    syncPush: function () {
      if (FSX._adopting || !window.AvSync) return;   // the account's copy being put on this device isn't a change of its own
      var me = window.FSD && window.FSD.me;
      if (me && !FSX._syncOn()) return;
      window.AvSync.setDirty(true);
      clearTimeout(FSX._syncT);
      FSX._syncT = setTimeout(function () { FSX._syncT = 0; FSX._syncSave(0); }, 800);
    },
    /**
     * Saves this device's changes on top of the copy it last had (base). If another device saved since, the API says
     * so (409) with the newer copy: this device's own changes go on top of that one (AvSync.merge) and it's sent
     * again, and whatever the other device changed comes to this one.
     */
    _syncSave: function (tries, theirs) {
      var S = window.AvSync, mark = S && S.dirty();
      if (!S || !mark || !FSX._syncOn()) return Promise.resolve(false);
      var mine = FSX._syncMine(); if (!mine) return Promise.resolve(false);
      var meta = (FSX.lget('averages_sync_meta') || {}).settingsUpdatedAt || '';
      var next = theirs ? S.merge(S.base(), mine, theirs.settings) : mine, base = theirs ? theirs.settingsUpdatedAt : meta;
      // nothing of this device's own on top of the newer copy (an automatic save from an old one): only taken here
      if (theirs && S.same(next, theirs.settings)) { S.clean(mark); return FSX._adopt(theirs.settings, theirs.settingsUpdatedAt); }
      return FSX.api('/sync/settings', { method: 'PUT', json: { settings: next, base: base } }).then(function (r) {
        var at = r && r.settingsUpdatedAt; if (typeof at !== 'string' || !at) return false;
        S.clean(mark);
        if (S.same(next, mine)) { S.setBase(next); FSX.lset('averages_sync_meta', { settingsUpdatedAt: at }); return false; }
        return FSX._adopt(next, at);
      }, function (e) {
        var b = e && e.body;
        if (e && e.status === 409 && b && b.settings && typeof b.settingsUpdatedAt === 'string' && tries < 3) return FSX._syncSave(tries + 1, { settings: b.settings, settingsUpdatedAt: b.settingsUpdatedAt });
        return false;
      });
    },
    /**
     * Sync across devices, the other way:
     * the account's copy comes back to this device when it changed somewhere else (on open, every 5 minutes, and
     * when the tab comes back). The same rules as setup's adoptSyncedRecord (app/lib/averages.ts): notifications
     * on/off stays this browser's; pictures come from /media/<kind> only when theirs is newer. Theme and accent
     * change on this page at once; the rest shows on the next page.
     */
    syncPull: function (force) {
      var me = window.FSD && window.FSD.me;
      var raw = function (k) { try { return LS.getItem(k); } catch (e) { return null; } };
      if (!me || me.incognito || raw('averages_account_mode') === 'incognito') return Promise.resolve(false);
      var SS = window.sessionStorage, last = 0;
      try { last = Number(SS.getItem('averages_fs_sync_pulled') || 0); } catch (e) { /* none */ }
      if (!force && !(window.AvSync && window.AvSync.dirty()) && Date.now() - last < 5 * 60 * 1000) return Promise.resolve(false);
      try { SS.setItem('averages_fs_sync_pulled', String(Date.now())); } catch (e) { /* fine */ }
      if (FSX._syncPulling) return FSX._syncPulling;
      // a change of this device's that wasn't saved yet (the page closed first): saved now, on top of the newest copy
      if (window.AvSync && window.AvSync.dirty() && !FSX._syncT) return (FSX._syncPulling = FSX._syncSave(0).then(function (x) { FSX._syncPulling = null; return x; }));
      return (FSX._syncPulling = FSX.api('/sync/settings').then(function (rec) {
        var st = rec && rec.settings, stamp = rec && rec.settingsUpdatedAt;
        if (!st || typeof st !== 'object' || typeof stamp !== 'string' || !stamp) return false;
        // choices this device made before they synced (AvPrefs) that the account doesn't have: they go up once
        var upMine = window.AvPrefs && window.AvPrefs.missing(st.prefs).length > 0;
        if ((FSX.lget('averages_sync_meta') || {}).settingsUpdatedAt === stamp) { if (window.AvSync && !window.AvSync.base()) window.AvSync.setBase(st); if (upMine) FSX.syncPush(); return false; }
        if (window.AvSync && window.AvSync.dirty()) return false;   // a change on its way (FSX._syncSave) puts the two together
        return FSX._adopt(st, stamp).then(function (x) { if (upMine) FSX.syncPush(); return x; });
      }).catch(function () { return false; }).then(function (x) { FSX._syncPulling = null; return x; }));
    },
    /** The account's copy (st, saved at stamp), put on this device. Resolves true when something here changed. */
    _adopt: function (st, stamp) {
      return Promise.resolve().then(function () {
        var known = FSX.lget('averages_sync_media') || {}, media = Object.assign({}, known), REF = /^r2:(photo|background):([A-Za-z0-9._-]{1,128})$/;
        var isImg = function (v) { return typeof v === 'string' && /^data:image\//.test(v); };
        var hashOf = function (t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (d) { return Array.from(new Uint8Array(d).slice(0, 12), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }); };
        // a picture: undefined = keep this device's
        var picture = function (kind, ref, local) {
          if (typeof ref !== 'string' || ref.indexOf('r2:') !== 0) return Promise.resolve(ref);
          var m = REF.exec(ref); if (!m || m[1] !== kind) return Promise.resolve(undefined);
          var have = known[kind];
          if (have && have.v === m[2] && !have.pending && isImg(local)) return Promise.resolve(local);
          return fetch(API + '/media/' + kind, { credentials: 'include' }).then(function (r) {
            if (!r.ok) return undefined;
            var v = (r.headers.get('X-Media-Version') || m[2]).replace(/"/g, '');
            return r.blob().then(function (b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result)); }; fr.onerror = rej; fr.readAsDataURL(b); }); })
              .then(function (url) { if (!isImg(url)) return undefined; return hashOf(url).then(function (h) { media[kind] = { v: v, h: h }; return url; }); });
          }).catch(function () { return undefined; });
        };
        var localPr = FSX.lget('averages_profile');
        var apP = Promise.resolve(null);   // (the appearance has no picture any more)
        var prP = st.profile && typeof st.profile === 'object' ? picture('photo', st.profile.photo, localPr && localPr.photo) : Promise.resolve(null);
        return Promise.all([apP, prP]).then(function (pics) {
          FSX._adopting = true;   // these writes are the account's, not changes to send back (FSX.syncPush)
          var put = function (k, v) { try { if (LS.getItem(k) !== v) { LS.setItem(k, v); return true; } } catch (e) { /* storage off */ } return false; };
          var changed = false;
          if (st.settingsOptions && typeof st.settingsOptions === 'object') {
            var o = Object.assign({}, st.settingsOptions), mine = (FSX.lget('averages_settings_options') || {}).browserNotifications;
            delete o.browserNotifications; delete o.syncAcrossDevices; if (mine !== undefined) o.browserNotifications = mine;
            changed = put('averages_settings_options', JSON.stringify(o)) || changed;
          }
          var redAgain = false;
          if (st.appearance && typeof st.appearance === 'object') {
            var ap = Object.assign({}, st.appearance);
            // there are seven colors: anything else comes in as the default red, and goes back up so
            // every device agrees (same rule as averages-fs.js)
            if (ap.accent && ['#b8352f', '#2f5fb3', '#2e7d4f', '#7a3fa0', '#b25600', '#0f7470', '#44465a'].indexOf(String(ap.accent).toLowerCase()) < 0) { ap.accent = '#b8352f'; redAgain = true; }
            delete ap.background;   // old uploaded backgrounds are gone
            changed = put('averages_appearance', JSON.stringify(ap)) || changed;
          }
          if (st.profile && typeof st.profile === 'object') {
            var pr = Object.assign({}, st.profile);
            if (pics[1] === undefined) { if (localPr && localPr.photo) pr.photo = localPr.photo; else delete pr.photo; } else pr.photo = pics[1];
            changed = put('averages_profile', JSON.stringify(pr)) || changed;
            if (typeof pr.name === 'string' && pr.name.trim()) put('averages_profile_name', pr.name.trim());
          }
          // the dates added from the school's calendar: the account's list, when it has one
          if (Array.isArray(st.calendarDates)) changed = put('averages_calendar_dates', JSON.stringify(st.calendarDates.slice(-600))) || changed;
          // Ask A.I.: authorized or not, and what was ticked, as chosen on another device
          var aa = st.askAi;
          if (aa && typeof aa === 'object' && typeof aa.on === 'boolean') {
            var askOn = put('averages_ask_on', aa.on ? '1' : '0');
            var askPerms = put('averages_ask_perms', JSON.stringify(aa.on && Array.isArray(aa.perms) ? aa.perms.slice(0, 32).map(function (x) { return x === true; }) : []));
            if (askOn || askPerms) { changed = true; try { window.dispatchEvent(new CustomEvent('askai:synced')); } catch (e) { /* fine */ } }
          }
          // the pages' own choices made on another device (AvPrefs): each page reads them when it opens
          var prefJoined = [];
          if (window.AvPrefs && st.prefs) { var pc = window.AvPrefs.apply(st.prefs, window.AvPrefs.firstTime()); prefJoined = pc.joined || []; if (pc.length) { changed = true; try { window.dispatchEvent(new CustomEvent('fs:synced-prefs', { detail: { keys: pc } })); } catch (e) { /* fine */ } } }
          // the theme and accent on this page now: averages-fs.js turns fsset into both (and back into averages_*)
          var dm = st.darkMode === 'dark' || st.darkMode === 'light' || st.darkMode === 'auto' ? st.darkMode : null;
          var fsset = FSX.lget('fsset') || {}, before = JSON.stringify(fsset);
          if (dm) fsset.theme = dm;
          var acc = String((FSX.lget('averages_appearance') || {}).accent || '').toLowerCase(), KEYS = { '#b8352f': 'punch', '#2f5fb3': 'blue', '#2e7d4f': 'green', '#7a3fa0': 'plum', '#b25600': 'orange', '#0f7470': 'teal', '#44465a': 'graphite' };
          if (KEYS[acc]) fsset.accent = KEYS[acc];
          if (JSON.stringify(fsset) !== before) { changed = true; try { LS.setItem('fsset', JSON.stringify(fsset)); } catch (e) { /* storage off */ } }
          FSX.lset('averages_sync_media', media);
          FSX.lset('averages_sync_meta', { settingsUpdatedAt: stamp });
          if (window.AvSync) window.AvSync.setBase(st);
          FSX._adopting = false;
          if (redAgain) FSX.syncPush();
          // this device's own stars, pins and folders joined the account's on its first sync: they go up too
          prefJoined.forEach(function (k) { window.AvPrefs.changed(k); });
          if (changed) try { window.dispatchEvent(new CustomEvent('fs:synced-settings')); } catch (e) { /* fine */ }
          return changed;
        });
      }).catch(function () { FSX._adopting = false; return false; });
    },
    /**
     * The last step of centering a count's number in its bubble (the pages' centerInk): draws it once where the
     * measurement says, at this screen's own pixel size, looks where its ink really landed, and returns how far to
     * move it [x, y] (CSS px) so its outline sits in the middle. The measurement alone came out a pixel right on
     * some screens.
     */
    inkNudge: function (text, font, x, y, w, h, dpr) {
      var key = [text, font, x, y, w, h, dpr].join('|'), memo = FSX._inkNudge || (FSX._inkNudge = new Map());
      if (memo.has(key)) return memo.get(key);
      var out = [0, 0];
      try {
        var cv = FSX._inkCv || (FSX._inkCv = document.createElement('canvas')), W = Math.round(w * dpr), H = Math.round(h * dpr);
        cv.width = W; cv.height = H;
        var c = cv.getContext('2d', { willReadFrequently: true });
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.font = font; c.fillStyle = '#000'; c.textBaseline = 'alphabetic'; c.fillText(text, x, y);
        var d = c.getImageData(0, 0, W, H).data, L = W, R = -1, T = H, B = -1, sx = 0, sw = 0;
        for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) {
          var a = d[(yy * W + xx) * 4 + 3];
          if (a) { sx += a * (xx + 0.5); sw += a; }
          if (a < 128) continue;   // the solid part of the ink, not its soft edge
          if (xx < L) L = xx; if (xx > R) R = xx; if (yy < T) T = yy; if (yy > B) B = yy;
        }
        // Across: halfway between the outline's middle and where the ink's weight is. The outline alone looked off for
        // "11": a 1's thin flag widens its outline to the left, so its heavy stem sat right of center.
        // The weight alone pushed "17" the other way. Up and down: the outline (digits are all one height).
        if (R >= 0) out = [Math.round(W / 2 - ((L + R + 1) / 2 + sx / sw) / 2) / dpr, Math.round(H / 2 - (T + B + 1) / 2) / dpr];
      } catch (e) { /* drawn where measured */ }
      if (memo.size > 200) memo.clear();
      memo.set(key, out);
      return out;
    },
    schoology: function (path) { return 'https://' + schoologyHost() + (path || ''); },
    schoologyHost: schoologyHost,
    api: function (path, opts) {
      opts = opts || {};
      var init = { method: opts.method || 'GET', credentials: 'include', cache: 'no-store', headers: {} };
      if (opts.json !== undefined) { init.body = JSON.stringify(opts.json); init.headers['content-type'] = 'application/json'; }
      else if (opts.body !== undefined) init.body = opts.body;
      if (opts.headers) Object.keys(opts.headers).forEach(function (k) { init.headers[k] = opts.headers[k]; });
      return fetch(API + path, init).then(function (r) {
        if (r.status === 401) { sdel('averages_session_state'); window.location.replace('/'); throw new Error('signed_out'); }
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j && j.error || 'http_' + r.status); e.status = r.status; e.body = j; throw e; } if (window.AvI18n && path.indexOf('/translate') !== 0) window.AvI18n.harvest(j); return j; });
      });
    },
    /** Drops the cached answers so the next load asks Schoology again (Refresh buttons). */
    refresh: dropCopies,
    /** The kind of news a clicked browser notification was about ('msg'), until it's been opened. */
    alert: ALERT,
    reload: function () { FSX.refresh(); window.location.reload(); },
    /**
     * Rows come in one after another, from the top to the last one on the screen, however long the list is: the more
     * rows, the closer together, so it always takes about as long. What's further down is simply there.
     * o: y (how far they rise), rise and fade (ms), step (the most between two rows), span (the most for all), start.
     */
    cascade: function (els, o) {
      els = [].slice.call(els); o = o || {};
      if (!els.length || !els[0].animate || document.body.classList.contains('potato-mode') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var top = 0, end = window.innerHeight;
      for (var p = els[0].parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowY)) { var b = p.getBoundingClientRect(); top = Math.max(top, b.top); end = Math.min(end, b.bottom); }
      }
      // a bit past the edge too: rows from there can move up into view while the page settles
      var seen = 0, on = els.filter(function (el) { var r = el.getBoundingClientRect(); if (!r.height || r.bottom <= top || r.top > end + 320) return false; if (r.top < end) seen++; return true; });
      var rise = o.rise || 560, start = o.start == null ? 40 : o.start, step = Math.min(o.step || 35, (o.span || 560) / Math.max(1, seen - 1)), ease = o.rise ? 'cubic-bezier(.2, .8, .2, 1)' : 'cubic-bezier(.16, 1, .3, 1)';
      on.forEach(function (el, i) {
        var d = start + i * step;
        el.animate([{ transform: 'translateY(' + (o.y == null ? 10 : o.y) + 'px)' }, { transform: 'none' }], { duration: rise, delay: d, easing: ease, fill: 'backwards' });
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: o.fade || Math.min(420, rise), delay: d, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'backwards' });
      });
      WAVE_END = Math.max(WAVE_END, performance.now() + start + step * Math.max(0, seen - 1) + rise);
    },
    sync: function (first) {
      var S = { first: !!first, changed: false, failed: false };
      if (first) {
        // Everything's here but what comes later (HELD). A section that shows some of that waits for it, the others only
        // for a moment, so they all land together when it's quick. Without it they land one right after the other.
        var n = 0, late = REDRAWS[page] && Object.keys(HELD).length > 0;
        FIRST_AT = performance.now() + 290;
        S.wait = function (keys) {
          var d = 260 + (late ? 0 : Math.min(n++, 8) * 35), shown = new Promise(function (r) { setTimeout(r, d); });
          if (!late) return shown;
          // grades and assignments show without it (a teacher's name goes in after); messages, updates and files can't
          var ks = [].concat(keys || []), needs = ks.indexOf('bundle') < 0 && ks.some(function (k) { return HELD[k]; });
          return Promise.all([shown, settle(LATE, needs ? 8000 : 700)]);
        };
        S.say = function (t) { return t; };
        return S;
      }
      var me = window.FSD && window.FSD.me, old = (window.FSD && window.FSD.raw) || {}, plan = extrasPlan(), tz = zone(), P = {};
      // what counts as different: anything but when it was asked, and times only to the hour (answers carry times
      // worked out when they're asked, so two answers seconds apart never match to the second). Labels worked out from
      // the clock ("5m ago", the New and unread marks that run out after a day or two) change by themselves as time
      // passes, and marks changed on this page (a conversation read) aren't news either: none of them count. A new
      // message, grade or post still does, by its id, score or text.
      var norm = function (v) { try { return JSON.stringify(v, function (k, x) {
        if (k === 'generatedAt' || k === 'unread' || k === 'isNew') return undefined;
        if (typeof x === 'string' && /^(just now|\d+[mhd] ago)$/.test(x)) return '';
        if (typeof x === 'number' && x > 1e12 && x < 1e13) return Math.round(x / 36e5);
        if (typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(x)) return x.slice(0, 13);
        return x;
      }); } catch (e) { return ''; } };
      var ask = function (key, path, store) {
        P[key] = getJSON(path).then(function (d) { store(d); var same = norm(d) === norm(old[key]); if (!same) { S.changed = true; (S.which = S.which || []).push(key); try { sset('averages_fs_sync_changed', key); } catch (e) {} } return same; },
          function (err) { if (err && err.signedOut) { window.location.replace('/'); return new Promise(function () {}); } S.failed = true; return true; });
      };
      ask('bundle', '/data/bundle' + (tz ? '?tz=' + encodeURIComponent(tz) : ''), function (b) { sset('averages_bundle_cache', JSON.stringify({ at: Date.now(), z: zone(), bundle: b })); if (window.FSD) window.FSD.generatedAt = (b && b.generatedAt) || new Date().toISOString(); notisAt = Date.now(); });
      Object.keys(plan).forEach(function (k) {
        var path = plan[k][0], key = plan[k][1];
        if (path === '@for') { var q = subsQuery(old.bundle); if (!q) return; path = '/data/submissions?' + q; key = subsKey(q); }
        ask(k, path, function (d) { sset('averages_extras_' + key, JSON.stringify({ at: Date.now(), who: me && me.uid, data: d })); });
      });
      S.wait = function (keys) {
        var ks = keys === 'all' || !keys ? Object.keys(P) : [].concat(keys).filter(function (k) { return P[k]; });
        if (!ks.length) ks = ['bundle'];
        return Promise.all(ks.map(function (k) { return P[k]; })).then(function (same) { return same.every(Boolean) ? undefined : new Promise(function () {}); });
      };
      S.say = function (t) { return S.failed ? 'Couldn\u2019t reach Schoology just now. This is what you had.' : t; };
      FSX.prev.hold(Promise.all(Object.keys(P).map(function (k) { return P[k]; })));   // the file pictures wait for the sync
      S.done = Promise.all(Object.keys(P).map(function (k) { return P[k]; })).then(function () {
        if (!S.changed) return;
        sset('averages_fs_toast', 'Up to date. New things came in.');
        // the notifications as they were, so the reloaded page can pop up what's news (see 'Sync brought news')
        try { sset('averages_fs_sync_nt', JSON.stringify({ at: Date.now(), nt: (window.FSD && window.FSD.NT) || [] })); } catch (e) { /* no popups this time */ }
        window.location.reload();
      });
      return S;
    },
    /** Refresh buttons: ask Schoology again, then say so on the reloaded page. */
    reloadFresh: function (msg) { sset('averages_fs_toast', msg || 'Up to date.'); FSX.refresh(); window.location.reload(); },
    /** "Synced 3 min ago", from when the API built the bundle. */
    synced: function () {
      var at = Date.parse((window.FSD && window.FSD.generatedAt) || ''); if (!isFinite(at)) return 'Synced';
      var m = Math.round((Date.now() - at) / 60000);
      return m < 1 ? 'Synced just now' : m < 60 ? 'Synced ' + m + ' min ago' : 'Synced ' + Math.round(m / 60) + ' h ago';
    },
    signOut: function () { window.location.href = '/signout'; },
    /** Notifications already opened (averages_seen). kind: 'u' update, 'g' grade, 'm' message. */
    /** The student's course order: ids, or [] for the school's. */
    courseOrder: {
      get: function () { var v = lget('averages_course_order'); return Array.isArray(v) ? v.map(String) : []; },
      set: function (ids) { lset('averages_course_order', ids.map(String)); },
      clear: function () { try { LS.removeItem('averages_course_order'); } catch (e) {} },
    },
    seen: {
      read: function () { var v = lget('averages_seen'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; },
      has: function (kind, id) {
        var t = seenAge[kind + ':' + id];
        if (t && Date.now() - t > SEEN_DAYS * 86400000) return true;   // over 15 days old: not new on any device
        var l = FSX.seen.read()[kind]; if (!Array.isArray(l)) return false; l = l.map(String);
        return kind === 'g' ? gradeSeen(l, String(id)) : l.indexOf(String(id)) >= 0;
      },
      /** Each recent grade's score (id: '18/20'), so a changed grade is new again (seenKey). */
      scores: function (m) { Object.keys(m || {}).forEach(function (k) { if (m[k]) GVER[k] = m[k]; }); },
      /** When each notification's item was posted (from its "ago"), for has()'s 15-day rule. */
      ages: function (items) { var n = Date.now(); (items || []).forEach(function (it) { if (it && it.kind && it.raw != null && typeof it.ago === 'number' && it.ago < 99999) seenAge[it.kind + ':' + it.raw] = n - it.ago * 60000; }); },
      mark: function (kind, ids) {
        var v = FSX.seen.read(), l = Array.isArray(v[kind]) ? v[kind].map(String) : [];
        var at = seenAtRead(), d = today(); at[kind] = at[kind] && typeof at[kind] === 'object' ? at[kind] : {};
        [].concat(ids).forEach(function (id) {
          var s = seenKey(kind, id); if (!s || l.indexOf(s) >= 0) return;
          if (kind === 'g' && s.indexOf('@') > 0) { var base = s.slice(0, s.indexOf('@') + 1); l = l.filter(function (x) { return x.indexOf(base) !== 0; }); }   // only the newest score's mark
          l.push(s); at[kind][s] = d;
        });
        v[kind] = l.slice(-seenCap(kind)); lset('averages_seen', v); lset('averages_seen_at', at);
        seenPush(); try { window.dispatchEvent(new CustomEvent('fs:seen')); } catch (e) { /* fine */ }
      },
      unmark: function (kind, ids) {
        var v = FSX.seen.read(), drop = [].concat(ids).map(String), l = Array.isArray(v[kind]) ? v[kind].map(String) : [];
        if (kind === 'g') drop = drop.concat(drop.map(function (s) { return seenKey(kind, s); }));
        v[kind] = l.filter(function (id) { return drop.indexOf(id) < 0; }); lset('averages_seen', v);
        var at = seenAtRead(); if (at[kind]) { drop.forEach(function (id) { delete at[kind][id]; }); lset('averages_seen_at', at); }
        seenPush(); try { window.dispatchEvent(new CustomEvent('fs:seen')); } catch (e) { /* fine */ }
      },
    },
    /**
     * A page's New stickers, kept with the notifications' seen list (kind 's', "ns:id"), so looking at
     * something on one device clears its New on the others too. Works like the Set each page used to keep:
     * has(id) and add(id). legacy: the page's old list on this device, moved in once and then removed.
     */
    stickers: function (ns, legacy) {
      function key(id) {
        var s = ns + ':' + String(id);
        if (/^[A-Za-z0-9_.:@\/-]{1,96}$/.test(s)) return s;
        var h1 = 0x811c9dc5, h2 = 0x01000193;   // an id the sync can't take as it is (odd characters, too long): a short hash of it
        for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
        return ns + ':h' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
      }
      function all() { if (!stickCache) { var l = FSX.seen.read().s; stickCache = new Set(Array.isArray(l) ? l.map(String) : []); } return stickCache; }
      // a grade's sticker is kept at its score on this device and as the id alone on the others (seenBase)
      function scored(k) {
        var b = seenBase(k); if (b === k) return false;
        var l = Array.from(all()); if (l.some(function (x) { return x !== k && x.indexOf(b + '@') === 0; })) return false;
        return plainSeen(l, 's', b, b.slice(ns.length + 1));
      }
      if (legacy) {
        var old = lget(legacy);
        if (Array.isArray(old) && old.length) FSX.seen.mark('s', old.slice(-200).map(key));
        try { if (old != null) LS.removeItem(legacy); } catch (e) { /* stays */ }
      }
      var api = {
        has: function (id) { var k = key(id); return all().has(k) || scored(k); },
        add: function (id) { if (!api.has(id)) FSX.seen.mark('s', key(id)); return api; },
      };
      return api;
    },
    lget: lget,
    lset: lset,
    zone: zone,
    /** A class file's address on our API (a Materials document's or an assignment's); view: open it in the browser. */
    fileUrl: function (f, view) {
      return API + '/data/attachment?section=' + encodeURIComponent(f.course) + '&' + (f.kind === 'document' ? 'document' : 'assignment') + '=' + encodeURIComponent(f.parent) + '&file=' + encodeURIComponent(f.id) + (view ? '&view=1' : '');
    },
    prev: {
      kind: function (name) {
        var x = (String(name || '').match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
        return x === 'pdf' ? 'pdf' : /^(png|jpe?g|gif|webp)$/.test(x) ? 'image' : /^(txt|csv|md|json)$/.test(x) ? 'text' : /^(mp3|m4a|wav|ogg)$/.test(x) ? 'audio' : /^(mp4|webm|mov)$/.test(x) ? 'video' : '';
      },
      pdf: function (url) {
        if (PREV_DOCS[url]) return PREV_DOCS[url];
        var p = Promise.all([prevPdfjs(), fetch(url, { credentials: 'include' }).then(function (r) { if (!r.ok) { var e = new Error('http_' + r.status); e.status = r.status; e.retry = +r.headers.get('Retry-After') || 0; throw e; } return r.arrayBuffer(); })])
          .then(function (v) { return v[0].getDocument({ data: new Uint8Array(v[1]), isEvalSupported: false, verbosity: 0 }).promise; });
        PREV_DOCS[url] = p; PREV_ORDER.push(url);
        p.catch(function () { delete PREV_DOCS[url]; });
        while (PREV_ORDER.length > 8) { var old = PREV_ORDER.shift(), d = PREV_DOCS[old]; delete PREV_DOCS[old]; if (d && !Object.keys(PREV_DOCS).some(function (k) { return PREV_DOCS[k] === d; })) d.then(function (doc) { doc.destroy(); }, function () {}); }
        return p;
      },
      /** Page n (0 first) of a PDF into a canvas, sized for a box cssWidth wide. Resolves { pages, ratio }. */
      page: function (url, n, canvas, cssWidth) {
        return FSX.prev.pdf(url).then(function (doc) {
          var k = Math.max(0, Math.min(doc.numPages - 1, n));
          return doc.getPage(k + 1).then(function (pg) {
            var v1 = pg.getViewport({ scale: 1 }), dpr = Math.min(2, window.devicePixelRatio || 1), vp = pg.getViewport({ scale: Math.max(.2, cssWidth / v1.width) * dpr });
            var c2 = document.createElement('canvas'); c2.width = Math.round(vp.width); c2.height = Math.round(vp.height);
            return pg.render({ canvasContext: c2.getContext('2d'), viewport: vp }).promise.then(function () {
              canvas.width = c2.width; canvas.height = c2.height; canvas.getContext('2d').drawImage(c2, 0, 0); canvas.style.aspectRatio = v1.width + ' / ' + v1.height;
              return { pages: doc.numPages, ratio: v1.width / v1.height };
            });
          });
        });
      },
      text: function (url) {
        return fetch(url, { credentials: 'include' }).then(function (r) { if (!r.ok) throw new Error('http_' + r.status); return r.text(); }).then(function (t) { return t.length > 200000 ? t.slice(0, 200000) + '\n…' : t; });
      },
      /** Settings › File previews (filePreviews, on unless turned off): small pictures of files in lists and tiles. */
      on: function () { return (lget('averages_settings_options') || {}).filePreviews !== false; },
      /**
       * A first-page picture box's attributes for a class file f (a CourseFile, from GET /data/files), url being the
       * address the page would open it from. Files with a pass (f.t) draw from GET /data/preview: one Schoology request,
       * its own rate lane. key: what makes the picture the same file (its id, size and upload time by default).
       */
      attrs: function (f, url, key) {
        var e = function (v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); };
        var src = f && f.t ? API + '/data/preview?t=' + encodeURIComponent(f.t) : url;
        var k = key || (f && f.id ? [f.id, f.size || 0, f.at || 0].join('-') : '');
        return 'data-pthumb="' + e(src) + '"' + (src !== url ? ' data-pthumb-alt="' + e(url) + '"' : '') + (k ? ' data-pthumb-key="' + e(k) + '"' : '') + (f && +f.size ? ' data-pthumb-size="' + (+f.size) + '"' : '');
      },
      /** Hold the pictures: for ms, or until a promise settles (a sync). */
      hold: function (what) {
        if (typeof what === 'number') { PREV_HOLD_UNTIL = Math.max(PREV_HOLD_UNTIL, Date.now() + what); return; }
        var mine = PREV_HOLD_P = Promise.race([Promise.resolve(what).catch(function () {}), prevDelay(20000)]).then(function () { return prevDelay(1500); }).then(function () { if (PREV_HOLD_P === mine) PREV_HOLD_P = null; });
      },
      /** First-page pictures for [data-pthumb="<url>"] boxes as they come into view (see prevGate). */
      thumbs: function (root) {
        if (!FSX.prev.on()) return;   // File previews off: the icons stay
        var els = (root || document).querySelectorAll('[data-pthumb]:not([data-pthumbed])'); if (!els.length) return;
        var draw = function (el) {
          el.setAttribute('data-pthumbed', '1');
          if ((+el.getAttribute('data-pthumb-size') || 0) > PREV_MAX_BYTES) { el.setAttribute('data-pthumb-skip', 'big'); return; }   // too big to fetch for a picture: its icon stays
          var w = +el.getAttribute('data-pthumb-w') || Math.max(80, Math.min(480, el.clientWidth || 160));
          var dpr = Math.min(2, window.devicePixelRatio || 1), wb = w > 480 ? w : Math.min(480, Math.ceil(w / 80) * 80);
          var key = el.getAttribute('data-pthumb-key'), ck = key ? key + '@' + wb + 'x' + dpr : '';
          var put = function (c) { c.className = 'pthumb'; el.textContent = ''; el.appendChild(c); el.classList.add('has-pthumb'); };
          (ck ? prevKept(ck) : Promise.resolve(null)).then(function (kept) {
            if (kept) { put(kept); return; }
            var tries = 0;
            var go = function (url) {
              return prevGate().then(function () {
                if (!el.isConnected) return;   // the list was drawn again meanwhile: its new box asks for itself
                var c = document.createElement('canvas'), alt = el.getAttribute('data-pthumb-alt');
                return FSX.prev.page(url, 0, c, wb).then(function () {
                  put(c); if (ck) prevKeep(ck, c);
                  if (alt && url !== alt && PREV_DOCS[url] && !PREV_DOCS[alt]) { PREV_DOCS[alt] = PREV_DOCS[url]; PREV_ORDER.push(alt); }   // opening the file reuses it
                }, function (err) {
                  var st = err && err.status;
                  if (st === 429 && ++tries < 3) { FSX.prev.hold(Math.min(120, Math.max(1, err.retry || 10)) * 1000); return go(url); }   // Schoology is busy: wait as asked, then this one again
                  if ((st === 403 || st === 400) && alt && url !== alt) { PREV_BAD[url] = 1; return go(alt); }   // an old pass (a list kept from hours ago): the usual way
                  el.setAttribute('data-pthumb-skip', st === 413 ? 'big' : 'fail');   // no picture: what's under it (or its icon) stays
                }).then(function () { return prevDelay(PREV_GAP_MS); });
              });
            };
            PREV_Q = PREV_Q.then(function () { var src = el.getAttribute('data-pthumb'), alt = el.getAttribute('data-pthumb-alt'); return go(PREV_BAD[src] && alt ? alt : src); });
          });
        };
        if (!window.IntersectionObserver) { [].forEach.call(els, draw); return; }
        if (!PREV_IO) PREV_IO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { PREV_IO.unobserve(e.target); draw(e.target); } }); }, { rootMargin: '200px' });
        [].forEach.call(els, function (el) { el.setAttribute('data-pthumbed', ''); PREV_IO.observe(el); });
      },
    },
    /** Schoology messages: a conversation, a reply, a new message (teachers only, in the app). */
    /** One conversation. peek: read it without marking it read on Schoology (the list's background previews). */
    thread: function (id, peek) { var z = zone(); return FSX.api('/messages/thread?id=' + encodeURIComponent(id) + (peek ? '&peek=1' : '') + (z ? '&tz=' + encodeURIComponent(z) : '')); },
    reply: function (id, message, fileIds) { return FSX.api('/messages/reply', { method: 'POST', json: { id: String(id), message: message, fileIds: fileIds || [] } }).then(function (r) { sdel('averages_extras_messages'); return r; }); },
    send: function (recipientIds, subject, message, fileIds) { return FSX.api('/messages', { method: 'POST', json: { recipientIds: recipientIds, subject: subject, message: message, fileIds: fileIds || [] } }).then(function (r) { sdel('averages_extras_messages'); return r; }); },
    msgUpload: function (file, onProgress) {
      var load = window.AveragesSubmit ? Promise.resolve(window.AveragesSubmit) : new Promise(function (ok, no) {
        var sc = document.createElement('script'); sc.src = (function (q) { var m = window.AVG_JSV || {}; return m['averages-submit.js'] ? q + '?v=' + m['averages-submit.js'] : q; })('/js/averages-submit.js'); sc.onload = function () { window.AveragesSubmit ? ok(window.AveragesSubmit) : no({ code: 'not_configured' }); }; sc.onerror = function () { no({ code: 'network' }); }; document.head.appendChild(sc);
      });
      return load.then(function (S) { return S.uploadFile({ purpose: 'message', blob: file, name: file.name, onProgress: function (x) { if (onProgress) onProgress(x.phase === 'hashing' ? x.fraction * 0.15 : 0.15 + x.fraction * 0.85); } }); }).then(function (r) { return r.fileId; });
    },
    /** Friendly words for a messages error. */
    msgError: function (e) {
      var c = e && e.message;
      return c === 'replies_off' ? 'Your school turned off messaging other students, so you can\u2019t reply here.' : c === 'school_blocks_new_messages' ? 'Your school\u2019s Schoology settings don\u2019t let students start a new message to them. You can still reply when they message you.' : c === 'recipient_not_allowed' ? 'Schoology doesn\u2019t let you message this person.' : c === 'too_long' || c === 'message_too_long' ? 'That message is too long.' : c === 'empty_subject' ? 'Add a subject first.' : c === 'empty_message' ? 'Write a message first.' : c === 'rate_limited' ? 'Too many messages at once. Wait a minute and try again.' : 'Couldn\u2019t send it. Try again in a moment.';
    },
    /** "Thursday at 8:12 PM": when the student was last here before this visit (a visit ends after 30 minutes away). */
    lastVisit: function () {
      var v = lget('averages_fs_visit') || {}, now = Date.now();
      if (!v.at || now - v.at > 30 * 60000) { v.prev = v.at || 0; }
      v.at = now; lset('averages_fs_visit', v);
      if (!v.prev) return 'your first visit';
      var d = new Date(v.prev), days = Math.round((new Date(new Date().toDateString()) - new Date(d.toDateString())) / 86400000);
      var t = d.toLocaleTimeString((window.AvI18n ? window.AvI18n.locale : 'en-US'), FSX.tOpt());
      return (days === 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? d.toLocaleDateString((window.AvI18n ? window.AvI18n.locale : 'en-US'), { weekday: 'long' }) : d.toLocaleDateString((window.AvI18n ? window.AvI18n.locale : 'en-US'), { month: 'short', day: 'numeric' })) + ' at ' + t;
    },
    /** A class by its name ("AP Chemistry"), for the few places a page only has the name. */
    classNamed: function (name) {
      var n = String(name || '').trim().toLowerCase(), l = (window.FSD && window.FSD.CLASSES) || [];
      for (var i = 0; i < l.length; i++) if (l[i].name.toLowerCase() === n) return l[i];
      return null;
    },
    /**
     * The pages' plain "where this goes" labels (data-toast="the Grades page", "the AP Chemistry course hub",
     * "your grades in Schoology, in a new tab" ...) as real moves. True when it went somewhere.
     */
    open: function (text) {
      var t = String(text || '').trim(), low = t.toLowerCase(), m, c;
      var PAGES = ['home', 'courses', 'grades', 'assignments', 'calendar', 'files', 'messages', 'contacts', 'settings'];
      if ((m = low.match(/^(?:the )?(home|courses|grades|assignments|calendar|files|messages|contacts|settings)(?: page)?$/))) { FSX.go(m[1]); return true; }
      if (/^the sign-in page$|^log in$/.test(low)) { window.location.href = '/'; return true; }
      if ((m = t.match(/^the (.+) course hub$/)) && (c = FSX.classNamed(m[1]))) { FSX.hub(c.id); return true; }
      if ((m = t.match(/^the (.+) page$/)) && (c = FSX.classNamed(m[1]))) { FSX.hub(c.id); return true; }
      if ((c = FSX.classNamed(t))) { FSX.hub(c.id); return true; }
      if ((m = t.match(/^the calendar, showing (.+) only$/i)) && (c = FSX.classNamed(m[1]))) { FSX.go('calendar', { course: c.id }); return true; }
      if (/^turn in, on the assignments page$/i.test(t)) { FSX.go('assignments', { turnin: 1 }); return true; }
      if (/your profile settings|edit profile/i.test(t)) { FSX.go('settings', { section: 'account', edit: 'profile' }); return true; }
      if (/in schoology|schoology, in a new tab|schoology account/i.test(t)) {
        var path = /grades|report card/i.test(t) ? '/grades/grades' : /calendar/i.test(t) ? '/calendar' : /messages/i.test(t) ? '/messages' : /courses|members/i.test(t) ? '/courses' : /account settings/i.test(t) ? '/settings' : '/home';
        if (FSX.course && /this course|this update/i.test(t)) path = '/course/' + FSX.course + (/update/i.test(t) ? '/updates' : '/materials');
        FSX.newTab(FSX.schoology(path)); return true;
      }
      for (var i = 0; i < PAGES.length; i++) if (new RegExp('on the ' + PAGES[i] + ' page$', 'i').test(t)) { FSX.go(PAGES[i]); return true; }
      if (window.console) console.warn('[fs] nothing wired for', t);
      return false;
    },
  };
  FSX.st = fsSt;
  /** A category's average (a row of FSD.CATS) with one more score in it: `got` of `of`. */
  FSX.catNext = function (cat, got, of) {
    var p = cat[2] || 0;
    return cat[4] ? (p * cat[5] + got / of * 100) / (cat[5] + 1) : (p * cat[3] / 100 + got) / (cat[3] + of) * 100;
  };
  /**
   * Blueprints from any page: its shortcuts and its line in search. They're only there for students who have it (its
   * switch, or the beta school). averages-fs.js asks, and loads averages-blueprints.js for them and nobody else.
   */
  FSX.bp = (function () {
    function on() { return !!(window.AvBlueprints && window.AvBlueprints.on()); }
    /** Folds this page up and goes there: to this class from its own page. */
    function open() { requestAnimationFrame(function () { if (on()) window.AvBlueprints.open(page === 'course-hub' ? courseQ : ''); }); }
    /** "blueprints", "open blueprints", or the start of it ("open bluep"). */
    function match(q) {
      var w = String(q || '').toLowerCase().replace(/[^a-z ]+/g, '').replace(/^\s*(open|go to|goto|show me|show)\s+/, '').trim();
      return on() && w.length > 2 && 'blueprints'.indexOf(w) === 0;
    }
    /** Its line in search anything, or nothing. The search window closes itself (data-cmdkx), then the click below opens it. */
    function row() { return on() ? '<button class="mi s-cmd" data-cmdkx data-bpgo><svg class="i" aria-hidden="true"><use href="#i-map"/></svg><span class="tx"><b>Open Blueprints</b><small>Try a score before you get it back</small></span></button>' : ''; }
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-bpgo]')) { e.preventDefault(); open(); } });
    return { on: on, open: open, match: match, row: row };
  })();
  /**
   * The top bar's shortcuts, the buttons left of your picture: up to 4, the same on every page, picked in Settings >
   * Personalization (synced: AvPrefs in averages-install.js). Drawn as soon as the bar is on the page (build-fs.mjs), and
   * again once your classes are known. Where a page has something closer, the button opens that: Home's popups, a
   * course page's own Grades tab, What-if, Turn in and calendar, and each page's own "Open in Schoology".
   */
  FSX.topBar = (function () {
    var KEY = 'averages_topbar', MAX = 4, DEF = ['cal', 'msg', 'grades'];
    // [id, name, icon, page, its address options]
    var ITEMS = [['cal', 'Calendar', 'cal', 'calendar'], ['msg', 'Messages', 'msg', 'messages'], ['grades', 'Grades', 'chart', 'grades'],
      ['whatif', 'What-if grades', 'calc', 'grades', { whatif: 1 }], ['turnin', 'Turn in', 'upload', 'assignments', { turnin: 1 }],
      ['asg', 'Assignments', 'inbox', 'assignments'], ['missing', 'Missing work', 'alert', 'assignments', { show: 'missing' }],
      ['courses', 'Courses', 'binder', 'courses'], ['files', 'Files', 'folder', 'files'], ['sgy', 'Open in Schoology', 'up'], ['bp', 'Blueprints', 'map']];
    var BY = {}, last = null;
    var shown = function (id) { return id !== 'bp' || FSX.bp.on(); };   // Blueprints: only for students who have it
    var def = function () { return shown('bp') ? DEF.concat('bp') : DEF.slice(); };
    ITEMS.forEach(function (x) { BY[x[0]] = x; });
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
    var ico = function (n) { return '<svg class="i" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
    var classes = function () { return (window.FSD && window.FSD.CLASSES) || null; };   // null until the page's data is in
    var classOf = function (id) { var l = classes() || []; for (var i = 0; i < l.length; i++) if ('c-' + l[i].id === id) return l[i]; return null; };
    /** The saved list (the default when there's none). A class you no longer have is left out; an empty list stays empty. */
    function get() {
      var v = FSX.lget(KEY), seen = {}; if (!Array.isArray(v)) return def();
      return v.filter(function (id) {
        if (typeof id !== 'string' || seen[id]) return false; seen[id] = 1;
        return (!!BY[id] && shown(id)) || (/^c-[\w-]{1,40}$/.test(id) && (!classes() || !!classOf(id)));
      }).slice(0, MAX);
    }
    function set(l) {
      try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); } catch (e) { /* storage off */ }
      if (window.AvPrefs) window.AvPrefs.changed(KEY);
      draw();
    }
    function button(id, first) {
      var x = BY[id], sm = first ? '' : ' hide-sm', to = '', label, tip, pic;
      if (!x) {
        var c = classOf(id); if (!c) return '<span class="ibtn' + sm + '" aria-hidden="true"></span>';   // its place, until the classes are in
        label = tip = c.name; to = 'data-go="' + esc(FSX.hubUrl(c.id)) + '"';
        pic = '<span class="badge" style="--c:' + esc(c.color) + '" aria-hidden="true">' + termEmoji(c.emoji) + '</span>';
      } else {
        label = tip = x[1]; pic = ico(x[2]);
        var hub = page === 'course-hub' && courseQ;
        var pop = page === 'home' && { cal: 'week', msg: 'threads', turnin: 'turnin', missing: 'missing' }[id];
        if (pop) to = 'data-pop="' + pop + '" aria-haspopup="dialog" aria-expanded="false"';
        else if (id === 'whatif' && (page === 'home' || page === 'grades' || hub)) to = 'data-whatif="' + (hub ? esc(courseQ) : '') + '" aria-haspopup="dialog"';
        else if (id === 'turnin' && page === 'assignments') to = 'data-asturnin="" aria-haspopup="dialog"';
        else if (id === 'turnin' && hub) to = 'data-turnin="" aria-haspopup="dialog"';
        else if (id === 'grades' && hub) to = 'data-hubtab="grades"';
        else if (id === 'cal' && hub) to = 'data-go="' + esc(FSX.url('calendar', { course: courseQ })) + '"';
        else if (id === 'sgy') to = 'data-sgy';
        else if (id === 'bp') to = 'data-bpgo';
        else to = 'data-go="' + esc(FSX.url(x[3], x[4])) + '"';
        if (hub && id === 'grades') label = 'This class grades';
        if (hub && id === 'whatif') label = 'What-if grades for this class';
        if (hub && id === 'cal') { label = 'This class calendar'; tip = 'Class calendar'; }
      }
      return '<button class="ibtn' + sm + '" ' + to + ' aria-label="' + esc(label) + '" data-tip="' + esc(tip) + '">' + pic + '</button>';
    }
    function draw() {
      var quick = document.querySelector('.top .quick'), box = quick && quick.querySelector('.quick-btns'); if (!box) return;
      // the page's own Schoology button (its script knows where it goes) stays on the page, out of sight unless it's picked
      var own = quick.querySelector('[data-own]'), keep = quick.querySelector('.quick-own');
      if (!own) { own = box.querySelector('#asSgy, #flSgy, [data-toast*="Schoology"]'); if (own) own.setAttribute('data-own', ''); }
      if (!keep) { keep = document.createElement('span'); keep.className = 'quick-own'; keep.hidden = true; quick.appendChild(keep); }
      var ids = get(), html = ids.map(function (id, i) { return button(id, !i); }).join('');
      if (html === last || box.querySelector('[aria-expanded="true"]')) return;   // its popup is open: next time
      last = html;
      if (own) keep.appendChild(own);
      box.innerHTML = html;
      var at = own && box.querySelector('[data-sgy]');
      if (at) { own.classList.toggle('hide-sm', at.classList.contains('hide-sm')); at.replaceWith(own); }
      quick.hidden = !ids.length;
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.top [data-sgy]')) { e.preventDefault(); FSX.newTab(FSX.schoology('/home')); }
    });
    window.addEventListener('fs:ready', draw);
    window.addEventListener('fs:fresh', draw);
    window.addEventListener('fs:synced-settings', draw);
    window.addEventListener('averages:blueprints', draw);
    window.addEventListener('storage', function (e) { if (e.key === KEY) draw(); });   // changed in another tab
    return { MAX: MAX, def: def, ITEMS: ITEMS, shown: shown, get: get, set: set, draw: draw };
  })();
  /** "Turned in" and when ("Turned in today"), or just "Turned in" when the time isn't known. */
  FSX.turnedIn = turnedIn;
  // Settings > Appearance: decimals on grades (97.3% or 97%), the calendar's first day, 12- or 24-hour time, due dates as countdowns
  FSX.dp = function () { return fsOpt().gradeDecimals === 'none' ? 0 : 1; };
  FSX.pf = function (v) { return (+v).toFixed(FSX.dp()); };
  FSX.weekStart = function () { return fsOpt().weekStart === 'mon' ? 1 : 0; };
  FSX.h24 = function () { return fsOpt().clock === '24'; };
  FSX.tOpt = function () { var o = { hour: 'numeric', minute: '2-digit' }; if (FSX.h24()) o.hourCycle = 'h23'; return o; };
  // a time the API sent as text ("3:15 PM"), in 24-hour time when that's picked
  FSX.clk = function (s) { return !s || !FSX.h24() ? s : String(s).replace(/\b(\d{1,2}):(\d{2})\s*([ap])\.?m\b\.?/gi, function (m, h, mm, ap) { return ('0' + (+h % 12 + (ap.toLowerCase() === 'p' ? 12 : 0))).slice(-2) + ':' + mm; }); };
  FSX.countdown = function () { return fsOpt().dueStyle === 'count'; };
  // Settings > Appearance > Hide locked assignments: work still to do whose submissions the teacher locked stays off
  // Home and Assignments, and missing work like that doesn't pause the on-time streak
  FSX.lockedHidden = function (a) { return !!(a && a.locked && (a.st === 'missing' || a.st === 'due') && fsOpt().hideLockedHome); };
  // Class leaderboards (averages-leaderboard.js) joined on this device: { class: what its grades and turn-ins looked like
  // when the points were last worked out }. When that changes, the API works them out again, on whichever page the
  // student is on, so classmates see new points without anyone opening the board.
  FSX.boards = (function () {
    var KEY = 'averages_leaderboards', busy = false;
    function all() { var v = lget(KEY); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
    function put(v) { try { LS.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage full or off */ } }
    function look(id) {
      var s = '';
      ((window.FSD && window.FSD.ASG) || []).forEach(function (a) { if (a.c === id && (a.got != null || a.turned)) s += a.id + ':' + (a.got != null ? a.got : '') + ':' + (a.turned ? 1 : 0) + ';'; });
      var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
      return h.toString(36) + '.' + new Date().getMonth();
    }
    function sync(id) {
      return FSX.api('/leaderboard/' + id + '/sync', { method: 'POST', json: {} }).then(function (r) {
        var v = all(); if (id in v) { v[id] = look(id); put(v); }
        if (window.AvLeaderboard) window.AvLeaderboard.fresh(id, r);
      }, function (e) { if (e && (e.message === 'not_joined' || e.message === 'not_in_class')) note(id, false); });
    }
    /** Whether the student is in this class's leaderboard (the board says so each time it's opened). */
    function note(id, on) { var v = all(); if (on === (id in v)) { if (!on) return; } if (on) v[id] = look(id); else delete v[id]; put(v); }
    /** Something was just turned in here. */
    function changed(id) { if (id in all()) setTimeout(function () { sync(id); }, 1500); }
    function check() {
      if (busy || !window.FSD || !window.FSD.me || window.FSD.me.incognito || lgetRaw('averages_account_mode') === 'incognito') return;
      var v = all(), due = Object.keys(v).filter(function (id) { return /^\d+$/.test(id) && v[id] !== look(id); }).slice(0, 3);
      if (!due.length) return; busy = true;
      due.reduce(function (p, id) { return p.then(function () { return sync(id); }); }, Promise.resolve()).then(function () { busy = false; });
    }
    function lgetRaw(k) { try { return LS.getItem(k) || ''; } catch (e) { return ''; } }
    // after the page has settled, and again when new grades arrive while it's open
    window.addEventListener('fs:ready', function () { setTimeout(check, 6000); });
    window.addEventListener('fs:fresh', function () { setTimeout(check, 1500); });
    return { note: note, changed: changed, check: check };
  })();
  // Anything with data-go="<address>" moves there (the pages use it for real links built from data).
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-go]');
    if (!a || e.defaultPrevented) return;
    var to = a.getAttribute('data-go');
    if (!/^\/(?!\/)/.test(to)) return;
    e.preventDefault();
    if (e.metaKey || e.ctrlKey) FSX.newTab(to); else window.location.href = to;
  });
})();

/* ===================== FSA: the API's answers -> the pages' shapes ===================== */
(function () {
  'use strict';
  var SUBJECTS = [
    [/\bchem/, '\u{1F9EA}', '#1b7f67'], [/\bbio|anatom|physiolog/, '\u{1F9EA}', '#387f33'], [/\bphysical ed|(^|[^a-z])p\.?e\.?($|[^a-z])|fitness|\bweight/, '\u{1F3C3}', '#c2562b'],
    [/\bhealth/, '\u{1FA7A}', '#c0404a'], [/\bphysics/, '⚛️', '#4a56b8'], [/astronom/, '\u{1F52D}', '#3b3f8f'], [/environment|\bearth|geolog/, '\u{1F30D}', '#2f7f63'],
    [/robotic/, '\u{1F916}', '#55697d'], [/computer|programming|coding|\bcs[ap]?\b|software/, '\u{1F4BB}', '#2d6f8f'], [/engineer/, '⚙️', '#6a6478'],
    [/government|civics|politic/, '\u{1F3DB}️', '#2f4f8a'], [/econ/, '\u{1F4C8}', '#2e7d4f'], [/psych/, '\u{1F9E0}', '#9a4583'], [/geog/, '\u{1F5FA}️', '#4c7a5a'],
    [/histor/, '\u{1F4DC}', '#9a5a2a'], [/statistic|\bstats?\b/, '\u{1F4CA}', '#2f72a8'], [/geometr|\btrig/, '\u{1F4D0}', '#3e64b0'], [/calc|algebra|\bmath/, '\u{1F9EE}', '#2f5fb3'],
    [/english|literature|\blit\b|writing|composition|language arts|reading/, '\u{1F4D6}', '#a63a4f'], [/spanish|french|german|chinese|mandarin|japanese|korean|latin|italian|\basl\b|sign language|language/, '\u{1F5E3}️', '#7a4fae'],
    [/theat|drama/, '\u{1F3AD}', '#a3364b'], [/music|band|choir|orchestra|chorus/, '\u{1F3B5}', '#6b48a8'], [/photo/, '\u{1F4F7}', '#4f5d6e'], [/culinary|cooking|\bfoods?\b|nutrition/, '\u{1F373}', '#b05a26'],
    [/\barts?\b|drawing|painting|ceramic|sculpt|design/, '\u{1F3A8}', '#b03f7a'], [/business|marketing|accounting|financ/, '\u{1F4BC}', '#3d5f6e'], [/journalism|yearbook|newspaper/, '\u{1F4F0}', '#5c5c6e'], [/science/, '\u{1F52C}', '#2b7b8c'],
  ];
  /** The color that goes with a class emoji (the first subject using it), or ''. */
  function emojiColor(e) { for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i][1] === e) return SUBJECTS[i][2]; return EXTRA_COLORS[e] || ''; }
  var EXTRA_COLORS = { '\u{1F4DA}': '#55697d', '\u{1F52C}': '#2f7f63', '\u{1F9EC}': '#387f33' };
  if (window.FSX) window.FSX.emojiColor = emojiColor;   // for Course info's emoji picker
  function subject(name) { var n = String(name || '').toLowerCase(); for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i][0].test(n)) return SUBJECTS[i]; return [null, '\u{1F4DA}', '#55697d']; }
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var obj = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  var DAY = 86400000;
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  (function () { var N = window.AvI18n && window.AvI18n.names(); if (N) { WD = N.wd; MON = N.mon3; } })();   // the student's language (averages-i18n.js)
  // dates and times in the time zone picked in Settings (averages-tz.js), else this device's
  function W(ms) { return window.averagesWallClock ? window.averagesWallClock(ms) : new Date(ms); }
  function startOfDay(t) { var d = W(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function dayLabel(ms, now) {
    var diff = Math.round((startOfDay(ms) - startOfDay(now)) / DAY), d = W(ms);
    if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow'; if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return WD[d.getDay()];
    return shortDate(ms);
  }
  // in the student's language when it isn't English (averages-i18n.js)
  function shortDate(ms) { var L = window.AvI18n && window.AvI18n.shortDate(ms); if (L) return L; var d = W(ms); return MON[d.getMonth()] + ' ' + d.getDate(); }
  function timeOf(ms) {
    var L = window.AvI18n && window.AvI18n.timeOf(ms); if (L) return L;
    var o = FSX.tOpt(), z = window.averagesManualTimeZone && window.averagesManualTimeZone(); if (z) o.timeZone = z;
    return new Date(ms).toLocaleTimeString((window.AvI18n ? window.AvI18n.locale : 'en-US'), o);
  }
  function initials(n) { return String(n || '').replace(/^(Dr|Mr|Mrs|Ms|Mx|Sra|Sr|Srta|Prof)\.?\s+/i, '').split(/\s+/).filter(Boolean).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase() || '?'; }
  /** "45/50" -> [45, 50]. */
  function pts(s) { var m = String(s || '').match(/^\s*([\d.]+)\s*\/\s*([\d.]+)\s*$/); return m ? [Number(m[1]), Number(m[2])] : [null, null]; }
  /** "6h ago", "1d ago", "Just now" -> minutes ago (rough, for ordering). */
  function agoMin(s) {
    var t = String(s || '').toLowerCase(), m;
    if (!t || /just now|now/.test(t)) return 0;
    if ((m = t.match(/(\d+)\s*m/)) && !/mo/.test(t)) return +m[1];
    if ((m = t.match(/(\d+)\s*h/))) return +m[1] * 60;
    if ((m = t.match(/(\d+)\s*d/))) return +m[1] * 1440;
    if ((m = t.match(/(\d+)\s*w/))) return +m[1] * 10080;
    if (/yesterday/.test(t)) return 1440;
    var d = Date.parse(t + ' ' + new Date().getFullYear()); if (isFinite(d)) return Math.max(0, Math.round((Date.now() - d) / 60000));
    return 99999;
  }

  /**
   * A class's grade as it stood at time `t`, worked out from its gradebook: each weighted category's
   * points so far, weighted (categories with nothing graded yet left out, the rest scaled up), or total
   * points when the class has no weights. Work with no graded time counts from the start. null: nothing yet.
   */
  // (k.each: the teacher averages percents, so every score counts the same, whatever it's out of)
  function gradeAt(cats, t) {
    var tw = 0, tv = 0, pe = 0, pp = 0, weighted = cats.some(function (c) { return c.weight > 0; });
    cats.forEach(function (c) {
      var e = 0, p = 0;
      arr(c.assignments).forEach(function (a) { if (a.graded && typeof a.score === 'number' && a.points > 0 && (!a.gradedAt || a.gradedAt <= t)) { e += c.each ? a.score / a.points : a.score; p += c.each ? 1 : a.points; } });
      pe += e; pp += p;
      if (p > 0 && c.weight > 0) { tw += c.weight; tv += c.weight * (e / p * 100); }
    });
    if (weighted) return tw > 0 ? tv / tw : null;
    return pp > 0 ? pe / pp * 100 : null;
  }
  /** Monday of this week and the 7 before it, oldest first: [ms, "Aug 24"]. */
  function weekStarts(now) {
    // weeks start on the day picked in Settings > Appearance > Week starts on (Sunday or Monday)
    var ws = 0; try { ws = (JSON.parse(localStorage.getItem('averages_settings_options') || '{}') || {}).weekStart === 'mon' ? 1 : 0; } catch (e) { /* storage off: Sunday */ }
    var d = W(now), back = (d.getDay() - ws + 7) % 7, mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back), out = [];
    for (var i = 7; i >= 0; i--) { var w = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - i * 7); out.push([w.getTime(), window.AvI18n ? window.AvI18n.monthDay(w) : MON[w.getMonth()] + ' ' + w.getDate()]); }
    return out;
  }
  /**
   * Each class's grade at the end of each of the last 8 weeks (this week: now), from its gradebook, lined
   * up with the grade Schoology reports today (the gap, if any, is spread back over every week evenly, so
   * the line ends on the real grade). Weeks before anything was graded repeat the first real value.
   */
  function weeklyTrend(cats, pct, weeks, now) {
    var vals = weeks.map(function (w, i) { return gradeAt(cats, i === weeks.length - 1 ? now : w[0] + 7 * DAY - 1); });
    var last = vals[vals.length - 1];
    if (last == null) return weeks.map(function () { return pct; });
    var off = pct - last, first = null;
    vals = vals.map(function (v) { return v == null ? null : Math.max(0, Math.min(110, v + off)); });
    vals.forEach(function (v) { if (first == null && v != null) first = v; });
    return vals.map(function (v) { return v == null ? first : Math.round(v * 10) / 10; });
  }

  /**
   * The class grade right after each graded assignment, oldest first: not the assignment's own score,
   * the overall grade it took the class to, worked out the same way as gradeAt. Lined up with the grade Schoology
   * reports today, like weeklyTrend: the gap, if any, is spread over every point so the last one is the real grade.
   * [{ v, t (title), at (graded time, 0 when unknown), id, got, of }]
   */
  function gradeSteps(cats, pct) {
    var list = [], weighted = cats.some(function (c) { return c.weight > 0; });
    cats.forEach(function (c, ci) { arr(c.assignments).forEach(function (a) { if (a.graded && typeof a.score === 'number' && a.points > 0) list.push({ ci: ci, a: a }); }); });
    list.sort(function (x, y) { return (x.a.gradedAt || x.a.due || 0) - (y.a.gradedAt || y.a.due || 0); });
    var e = cats.map(function () { return 0; }), p = cats.map(function () { return 0; }), out = [];
    list.forEach(function (x) {
      if (cats[x.ci].each) { e[x.ci] += x.a.score / x.a.points; p[x.ci] += 1; } else { e[x.ci] += x.a.score; p[x.ci] += x.a.points; }
      var tw = 0, tv = 0, pe = 0, pp = 0;
      cats.forEach(function (c, i) { pe += e[i]; pp += p[i]; if (p[i] > 0 && c.weight > 0) { tw += c.weight; tv += c.weight * (e[i] / p[i] * 100); } });
      var v = weighted ? (tw > 0 ? tv / tw : null) : (pp > 0 ? pe / pp * 100 : null);
      if (v != null) out.push({ v: v, t: x.a.title || 'Assignment', at: x.a.gradedAt || x.a.due || 0, id: String(x.a.id || ''), got: x.a.score, of: x.a.points });
    });
    if (!out.length || typeof pct !== 'number') return out;
    var off = pct - out[out.length - 1].v;
    out.forEach(function (o) { o.v = Math.round(Math.max(0, Math.min(110, o.v + off)) * 10) / 10; });
    return out;
  }

  /** The student's grade in each class, one value per day it was seen (this device), for the trend charts. */
  function weeklyHas(cats, weeks, now) {
    var times = [];
    cats.forEach(function (c) { arr(c.assignments).forEach(function (a) { if (a.graded && typeof a.score === 'number' && a.points > 0) times.push(a.gradedAt || 0); }); });
    var has = weeks.map(function (w, i) { var end = i === weeks.length - 1 ? now : w[0] + 7 * DAY - 1; return times.some(function (t) { return t <= end; }); });
    var posted = weeks.map(function (w, i) { var end = i === weeks.length - 1 ? now : w[0] + 7 * DAY - 1; return times.some(function (t) { return t && t >= w[0] && t <= end; }) || (i === 0 && times.some(function (t) { return t && t < w[0]; })); });
    return { has: has, posted: posted };
  }

  function gradeHistory(courses) {
    var key = 'averages_fs_grade_days', h = window.FSX.lget(key) || {}, today = new Date(), dk = today.getFullYear() + '-' + (today.getMonth() + 1) + '-' + today.getDate();
    courses.forEach(function (c) {
      if (typeof c.pct !== 'number' || !isFinite(c.pct)) return;
      var l = Array.isArray(h[c.id]) ? h[c.id] : [];
      if (l.length && l[l.length - 1][0] === dk) l[l.length - 1][1] = c.pct; else l.push([dk, c.pct, Date.now()]);
      h[c.id] = l.slice(-120);
    });
    window.FSX.lset(key, h);
    return h;
  }

  /** The work this device has seen, and when it first did: { id: ms } for what showed up after the first visit (new). */
  function knownWork(ids, now) {
    var v = null; try { v = JSON.parse(localStorage.getItem('averages_known_work') || 'null'); } catch (e) { v = null; }
    var first = !v || typeof v !== 'object' || typeof v.ids !== 'object';
    if (first) v = { at: now, ids: {} };
    var changed = first, out = {};
    // Work that was just posted when it turned up (v.np): newer than everything this device knew. Schoology numbers
    // work in the order it's posted, so that's not old work that only now shows up in the lists.
    var top = 0; Object.keys(v.ids).forEach(function (k) { var n = Number(k); if (n > top) top = n; });
    if (!v.np || typeof v.np !== 'object') v.np = {};
    Object.defineProperty(out, 'posted', { value: v.np });
    ids.forEach(function (id) {
      if (!(id in v.ids)) { v.ids[id] = first ? 0 : now; if (!first && Number(id) > top) v.np[id] = 1; changed = true; }
      if (v.ids[id] && now - v.ids[id] < 7 * DAY) out[id] = v.ids[id];
    });
    if (changed) { var k = Object.keys(v.ids); if (k.length > 600) k.slice(0, k.length - 600).forEach(function (x) { delete v.ids[x]; });
      Object.keys(v.np).forEach(function (x) { if (!(x in v.ids)) delete v.np[x]; }); try { localStorage.setItem('averages_known_work', JSON.stringify(v)); } catch (e) { /* full or off */ } }
    return out;
  }
  // ---------- grading terms (the bundle's TERMS and TERM, from the API's src/terms.ts) ----------
  // With more than one term, each class shows one: the saved choice (FSX.term: Automatic, Everything, or Advanced,
  // picked per class), kept until a new term starts. Notifications keep every term's grades.
  /** The bundle as the choice sees it: each class's grade, chart and gradebook, and the recent grades, in its own term. */
  function termView(b, plan, TERMS, TERM) {
    var T = window.FSX.term, scopes = {};
    var idOf = function (cid) { return T._for(TERMS, TERM, plan, String(cid)); };
    var scopeOf = function (cid) { var id = idOf(cid); if (!(id in scopes)) scopes[id] = T._scope(TERMS, id); return scopes[id]; };
    var ok = function (cid) { var sc = scopeOf(cid); return function (x) { return !sc || !x || !x.gp || !!sc[x.gp]; }; };
    var H = {}, G = {}, hist = obj(b.HISTORY), gb = obj(b.GRADEBOOK);
    var COURSES = arr(b.COURSES).map(function (c) {
      var t = c && c.terms && c.terms[idOf(c.id)];
      if (!t) return c;
      if (t.history) H[String(c.id)] = t.history;
      return Object.assign({}, c, { grade: t.grade, pct: t.pct, predicted: t.predicted, predictedPct: t.predictedPct, trend: t.trend, odds: t.odds });   // odds: the term that's on now only
    });
    Object.keys(hist).forEach(function (k) { if (!H[k]) H[k] = hist[k]; });
    Object.keys(gb).forEach(function (k) {
      var g = gb[k], keep = ok(k);
      G[k] = g && Array.isArray(g.categories) ? Object.assign({}, g, { categories: g.categories.map(function (cat) { return Object.assign({}, cat, { assignments: arr(cat && cat.assignments).filter(keep) }); }) }) : g;
    });
    var RECENT = arr(b.RECENT_GRADES).filter(function (x) { return ok(x && x.courseId)(x); });
    return Object.assign({}, b, { COURSES: COURSES, HISTORY: H, GRADEBOOK: G, RECENT_GRADES: RECENT });
  }
  /** The term every class shows, or 'mixed' when they differ (classes without term grades don't count). */
  function termShown(b, plan, TERMS, TERM) {
    var T = window.FSX.term, ids = arr(b.COURSES).filter(function (c) { return c && c.terms; }).map(function (c) { return T._for(TERMS, TERM, plan, String(c.id)); });
    if (!ids.length) return T._for(TERMS, TERM, plan, '');
    return ids.every(function (x) { return x === ids[0]; }) ? ids[0] : 'mixed';
  }
  function adapt(raw) {
    var now = Date.now();
    if (window.AvI18n) window.AvI18n.harvest(raw);   // Advanced translation: the school's words on these pages
    var bAll = obj(raw.bundle), people = obj(raw.people), me = raw.me || {};
    var TERMS = arr(bAll.TERMS).filter(function (t) { return t && t.id; }), TERM = String(bAll.TERM || '');
    if (TERMS.length < 2) TERMS = [];
    var plan = TERMS.length ? window.FSX.term._planOf(TERMS, TERM, me.uid) : { mode: 'auto', all: '', per: {} };
    var term = TERMS.length ? termShown(bAll, plan, TERMS, TERM) : '';
    var b = term ? termView(bAll, plan, TERMS, TERM) : bAll;
    var courses = arr(b.COURSES), history = obj(b.HISTORY), gradebook = obj(b.GRADEBOOK);
    var gbAll = obj(bAll.GRADEBOOK);   // the work itself (graded or not, missing, due): every term's, whichever term is shown
    var ct = obj(people.courseTeachers), T = obj(people.TEACHERS);
    var teacherOf = function (id) {
      var n = typeof ct[id] === 'string' ? ct[id].trim() : '';
      if (!n) Object.keys(T).forEach(function (k) { if (!n && T[k] && T[k].course === id) n = T[k].name; });
      return n;
    };
    var updates = raw.updates && Array.isArray(raw.updates.COURSE_UPDATES) ? raw.updates.COURSE_UPDATES : arr(b.COURSE_UPDATES);
    var overdue = arr(b.OVERDUE), upcoming = arr(b.UPCOMING), today = arr(b.TODAY);
    var mates = obj(raw.classmates && raw.classmates.CLASSMATES);
    var days = gradeHistory(arr(bAll.COURSES));   // each day's grade: the current term's, whichever one is shown
    var WEEKS = weekStarts(now);
    var seen = window.FSX.seen;
    seen.ages(updates.map(function (u) { return { kind: 'u', raw: u.id, ago: agoMin(u.when) }; }));

    // ---------- profile ----------
    // Incognito (under 13, or picked): the default name and photo only
    var incog = me.incognito; try { incog = incog || localStorage.getItem('averages_account_mode') === 'incognito'; } catch (e) { incog = true; }
    var prof = incog ? {} : window.FSX.lget('averages_profile') || {};
    var name = (typeof prof.name === 'string' && prof.name.trim()) || (me.name || '').trim() || 'You';
    var photo = typeof prof.photo === 'string' && /^data:image\//.test(prof.photo) ? prof.photo : '';
    var schoolSaved = ((window.FSX.lget('averages_login_school') || {}).schoology) || {};
    // "Schoology (app.schoology.com)" is a site, not a school: pages show none
    var school = typeof schoolSaved.name === 'string' && schoolSaved.name.trim() && schoolSaved.name !== 'Your school' && !/\(app\.schoology\.com\)/i.test(schoolSaved.name) ? schoolSaved.name.trim().slice(0, 120) : '';

    // ---------- classes ----------
    var CLASSES = courses.map(function (c, i) {
      var id = String(c.id), s = subject(c.name), hist = obj(history[id]), points = arr(hist.points).filter(function (v) { return typeof v === 'number'; });
      var cats = arr(obj(gradebook[id]).categories);
      var trend = weeklyTrend(cats, typeof c.pct === 'number' ? c.pct : 0, WEEKS, now);
      var wk = weeklyHas(cats, WEEKS, now);
      var due = upcoming.filter(function (a) { return a.courseId === id && Date.parse(a.dueAt) - now < 7 * DAY; });
      var nextUp = upcoming.filter(function (a) { return a.courseId === id; });
      var miss = overdue.filter(function (a) { return a.courseId === id && !a.outside; });
      var ups = updates.filter(function (u) { return u.courseId === id && u.unread && !seen.has('u', u.id); });
      var next = nextUp[0] ? [nextUp[0].title, dayLabel(Date.parse(nextUp[0].dueAt), now)] : null;
      var m = arr(mates[id]);
      var tcs = arr(people.CONTACTS).filter(function (p) { return arr(p.courses).indexOf(id) >= 0; });
      var tids = tcs.map(function (p) { return String(p.id); });
      // each teacher by name, for "Message a teacher" when a class has more than one
      var tlist = tcs.map(function (p) { return { id: String(p.id), name: String(p.name || 'Teacher'), photo: FSX.facultyPhoto(p.photo) }; });
      return {
        id: id, name: c.name || 'Class', short: initials(c.name), teacher: teacherOf(id), teacherIds: tids, teachers: tlist, period: typeof c.period === 'number' ? c.period : i + 1,
        hasPeriod: typeof c.period === 'number', room: '', students: m.length ? m.length + 1 : 0, pct: typeof c.pct === 'number' ? c.pct : 0, grade: c.grade || '',
        none: !(typeof c.pct === 'number' && c.pct > 0) && !cats.some(function (k) { return arr(k.assignments).some(function (a) { return a.graded; }); }),
        trend: trend, trendHas: wk.has, trendPosted: wk.posted, steps: gradeSteps(cats, typeof c.pct === 'number' ? c.pct : null), due: due.length, missing: miss.length, updates: ups.length, next: next, code: c.code || '', section: c.section || '',
        predicted: c.predicted || '', predictedPct: typeof c.predictedPct === 'number' ? c.predictedPct : c.pct, dir: c.trend || 'flat', updated: c.updated || '',
        // grade odds (Averages Plus): { low, high, letters: [[letter, percent], ...] }, from the API
        odds: c.odds && typeof c.odds.low === 'number' && Array.isArray(c.odds.letters) && c.odds.letters.length ? c.odds : null,
        points: points, dates: arr(hist.dates), titles: arr(hist.titles), emoji: s[1], color: s[2], lmsColor: c.color || '', order: i,
      };
    });
    var saved = arr(window.FSX.lget('averages_course_order')).map(String);
    if (saved.length) CLASSES.sort(function (x, y) { var a = saved.indexOf(String(x.id)), b = saved.indexOf(String(y.id)); return (a < 0 ? 1e6 : a) - (b < 0 ? 1e6 : b); });
    // your own name, emoji and color for a class (Course info on its page), kept on this device per class:
    // fshub_course_custom = { <class id>: { name, emoji, color } }. Schoology's are kept as orig* for Reset.
    var LOOKS = obj(window.FSX.lget('fshub_course_custom'));
    if ('name' in LOOKS || 'emoji' in LOOKS) LOOKS = {};   // the old one-for-every-class setting: not anyone's in particular
    CLASSES.forEach(function (c) {
      c.origName = c.name; c.origEmoji = c.emoji; c.origColor = c.color;
      var lk = obj(LOOKS[c.id]);
      if (typeof lk.name === 'string' && lk.name.trim()) c.name = lk.name.trim().slice(0, 80);
      if (typeof lk.emoji === 'string' && lk.emoji && lk.emoji.length <= 8) c.emoji = lk.emoji;
      if (typeof lk.color === 'string' && /^#[0-9a-f]{6}$/i.test(lk.color)) c.color = lk.color;
    });
    var C = {}; CLASSES.forEach(function (c) { C[c.id] = c; });

    // ---------- notifications (the bell): grades, course updates, messages ----------
    var NT = [];
    var gver = {}; arr(bAll.RECENT_GRADES).forEach(function (g) { if (g && g.id) gver[String(g.id)] = String(g.pts || (typeof g.pct === 'number' ? g.pct : '')); });
    seen.scores(gver);
    var seenG = (seen.read().g || []).map(String);
    arr(bAll.RECENT_GRADES).forEach(function (g) {
      if (!C[g.courseId] || !g.id) return;
      var p = pts(g.pts), id = String(g.id);
      // seen at another score: the teacher changed the grade
      var changed = !seen.has('g', id) && seenG.some(function (x) { return x.indexOf(id + '@') === 0; });
      NT.push({ id: 'g:' + g.id, kind: 'g', raw: g.id, ago: agoMin(g.when), c: g.courseId, k: 'graded', t: g.title || 'Assignment', got: p[0] != null ? p[0] : g.pct, of: p[1] != null ? p[1] : 100, d: (changed ? 'Grade changed ' : 'Graded ') + (g.when || ''), changed: changed, unread: !!g.isNew, aid: g.id });
    });
    updates.forEach(function (u) {
      if (!C[u.courseId] || !u.id) return;
      NT.push({ id: 'u:' + u.id, kind: 'u', raw: u.id, ago: agoMin(u.when), c: u.courseId, k: 'ann', t: String(u.body || '').slice(0, 220), d: (u.from || 'Your teacher') + ' · ' + (u.when || ''), unread: !!u.unread });
    });
    var muted = []; try { muted = JSON.parse(localStorage.getItem('fsmsg_muted') || '[]'); muted = Array.isArray(muted) ? muted.map(String) : []; } catch (e) { muted = []; }   // Hide alerts (messages' details sheet)
    arr(b.MESSAGES).forEach(function (m) {
      if (!m.id || muted.indexOf(String(m.id)) >= 0) return;
      var who = m.authorId ? arr(people.CONTACTS).filter(function (p) { return String(p.id) === String(m.authorId); })[0] : null;
      if (who && who.name && (!m.from || m.from === 'Teacher')) m = Object.assign({}, m, { from: who.name, courseId: m.courseId || (arr(who.courses).filter(function (c) { return C[c]; })[0] || '') });
      var cid = m.courseId && C[m.courseId] ? m.courseId : (CLASSES.filter(function (c) { return c.teacher && c.teacher === m.from; })[0] || {}).id;
      NT.push({ id: 'm:' + m.id, kind: 'm', raw: m.id, ago: agoMin(m.time), c: cid || '', k: 'msg', t: (m.from || 'Someone') + ': ' + (m.subject || 'Message'), d: (m.preview || '') + (m.time ? ' · ' + m.time : ''), unread: !!m.unread, thread: m.id });
    });
    var WORK_NOW = arr(b.OVERDUE).concat(arr(b.TODAY), arr(b.UPCOMING)).filter(function (a) { return a.id && C[a.courseId]; });
    var kw = knownWork(WORK_NOW.map(function (a) { return String(a.id); }), now), ntHave = {};
    // "New assignment" is for work still to do: not already graded or excused, and not past due when it turned up
    // (a list that changed shape, or a new device, isn't news) unless it was just posted past due
    var doneNow = {}, asgNew = {};
    Object.keys(gbAll).forEach(function (c) { arr(obj(gbAll[c]).categories).forEach(function (cat) { arr(cat.assignments).forEach(function (g) { if (g && ((g.graded && typeof g.score === 'number') || g.excused)) doneNow[c + ':' + g.id] = true; }); }); });
    WORK_NOW.forEach(function (a) {
      var id = String(a.id), at = kw[id]; if (!at || ntHave[id]) return; ntHave[id] = true;
      var dueMs = Date.parse(a.dueAt);
      if ((!isNaN(dueMs) && dueMs < at && !kw.posted[id]) || doneNow[a.courseId + ':' + id]) return;
      asgNew[id] = true;
      NT.push({ id: 'a:' + id, kind: 'a', raw: id, ago: Math.max(0, Math.round((now - at) / 60000)), c: a.courseId, k: 'new', ic: 'new', t: a.title || 'Assignment', d: a.due ? 'Due ' + a.due : 'New assignment', unread: true });
    });
    arr(raw.files && raw.files.files).forEach(function (f) {
      if (!f.id || !C[f.course] || !f.at || now - f.at > 2 * DAY || f.kind === 'submission') return;
      NT.push({ id: 'f:' + f.id, kind: 'f', raw: String(f.id), ago: Math.max(0, Math.round((now - f.at) / 60000)), c: f.course, k: 'new', ic: 'material', t: f.name || 'File', d: f.parentTitle ? 'In ' + f.parentTitle : 'New file', unread: true, mat: f.parent || '' });
    });
    // Only what's new to the student counts; seen ones are already "seen".
    seen.ages(NT);   // over 15 days old counts as seen (FSX.seen.has)
    var NT_SEEN_IDS = NT.filter(function (it) { return !it.unread || seen.has(it.kind, it.raw); }).map(function (it) { return it.id; });

    // ---------- every graded (or missing) piece of work, newest first ----------
    var fresh = {}; arr(b.RECENT_GRADES).forEach(function (g) { if (g.isNew && g.id && !seen.has('g', g.id)) fresh[g.id] = true; });
    var WORK = [], PENDING = [];   // PENDING: work worth points that isn't graded yet (not missing or excused), soonest due first
    CLASSES.forEach(function (c) {
      arr(obj(gradebook[c.id]).categories).forEach(function (cat) {
        arr(cat.assignments).forEach(function (a) {
          // marked missing: got is the score Schoology has for it (often 0, but a teacher can enter any score), null when there's none
          if (a.missing) { WORK.push({ c: c.id, n: a.title, got: a.graded && typeof a.score === 'number' ? a.score : null, of: a.points, on: a.due ? 'Due ' + shortDate(a.due) : 'Missing', ago: a.due ? Math.max(0, Math.round((now - a.due) / DAY)) : 0, at: a.due || 0, missing: true, id: a.id, cat: cat.name }); return; }
          if (!a.graded || typeof a.score !== 'number') { if (!a.excused && a.points > 0) PENDING.push({ c: c.id, n: a.title, of: a.points, due: a.due || 0, id: a.id, cat: cat.name, pending: true }); return; }
          var at = a.gradedAt || 0, ago = at ? Math.max(0, Math.round((startOfDay(now) - startOfDay(at)) / DAY)) : 999;
          WORK.push({ c: c.id, n: a.title, got: a.score, of: a.points, on: at ? dayLabel(at, now) : '', ago: ago, at: at, fresh: !!fresh[a.id], note: a.comment || '', id: a.id, cat: cat.name });
        });
      });
    });
    WORK.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
    PENDING.sort(function (x, y) { return (x.due || Infinity) - (y.due || Infinity); });

    // ---------- each class's grading categories: [name, weight %, your % so far (null: nothing
    // graded), points graded, every score counts the same, scores graded] ----------
    var CATS = {};
    CLASSES.forEach(function (c) {
      var cats = arr(obj(gradebook[c.id]).categories), weighted = cats.some(function (k) { return k.weight > 0; });
      CATS[c.id] = cats.filter(function (k) { return weighted ? k.weight > 0 : true; }).map(function (k) {
        var e = 0, pp = 0, sum = 0, n = 0;
        arr(k.assignments).forEach(function (a) { if (a.graded && typeof a.score === 'number' && a.points > 0) { e += a.score; pp += a.points; sum += a.score / a.points; n++; } });
        // Schoology's own average for the term on screen, when it gives one: it counts extra credit and dropped scores too
        var own = weighted ? obj(k.avg)[term || Object.keys(obj(k.avg))[0]] : null, pct = !n ? null : typeof own === 'number' ? own : (k.each ? sum / n : e / pp) * 100;
        return [k.name, weighted ? k.weight : Math.round(100 / Math.max(1, cats.length)), pct == null ? null : Math.round(pct * 100) / 100, pp, !!k.each, n];
      });
      if (!CATS[c.id].length) CATS[c.id] = [['All work', 100, null, 0]];
    });

    // ---------- every assignment we know about, one shape for Home, Assignments and the course hub ----------
    // st: 'missing' (past due, nothing turned in, not graded), 'due', 'turned' (files turned in, no grade yet)
    // or 'graded'. Discussions, tests and outside-tool work are done on Schoology (canTurnIn false).
    var subs = {};
    var posted = {}; arr(raw.submissions && raw.submissions.posted).forEach(function (k) { posted[String(k)] = true; });
    // past-due discussions: whether the student replied comes a moment after the bundle (GET /data/submissions). Until
    // it does, ones this device has seen replied to count as done, and the rest wait, so a discussion isn't shown
    // missing and then taken away. Kept on this device only: class and discussion ids, at most 200.
    var subsKnown = !!raw.submissions, DISC_KEY = 'averages_disc_posted', discMem = {};
    try { (JSON.parse(localStorage.getItem(DISC_KEY) || '[]') || []).forEach(function (k) { discMem[String(k)] = true; }); } catch (e) { /* storage off */ }
    if (subsKnown) {
      var memNew = Object.keys(posted).filter(function (k) { return !discMem[k] && /^\d+:\d+$/.test(k); });
      if (memNew.length) { memNew.forEach(function (k) { discMem[k] = true; }); try { localStorage.setItem(DISC_KEY, JSON.stringify(Object.keys(discMem).slice(-200))); } catch (e) { /* storage off */ } }
    }
    arr(raw.submissions && raw.submissions.files).forEach(function (f) {
      var k = f.course + ':' + f.assignment, s = subs[k] || (subs[k] = { at: 0, files: [] });
      // late: Schoology's own mark on the newest turned-in revision (for "what did I turn in late")
      if (f.at >= s.at) { s.at = f.at; s.late = !!f.late; }
      if (s.files.length < 20) s.files.push({ name: f.name, size: f.size ? (f.size < 1048576 ? Math.max(1, Math.round(f.size / 1024)) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB') : 'File', rev: f.revision });
    });
    // each asked-about assignment's newest turn-in, files or not: typed answers count as turned in,
    // and Schoology's late mark is known even without files
    var turnins = {};
    arr(raw.submissions && raw.submissions.turnins).forEach(function (x) { if (x && x.course && x.assignment) turnins[x.course + ':' + x.assignment] = { at: +x.at || 0, late: !!x.late }; });
    var gbById = {}, gbCat = {}, gpOf = {};
    CLASSES.forEach(function (c) { arr(obj(gbAll[c.id]).categories).forEach(function (cat) { arr(cat.assignments).forEach(function (a) { gbById[c.id + ':' + a.id] = a; gbCat[c.id + ':' + a.id] = cat.name || ''; if (a.gp) gpOf[c.id + ':' + a.id] = String(a.gp); }); }); });
    var today0 = startOfDay(now);
    var offOf = function (ms) { return ms == null ? null : Math.round((startOfDay(ms) - today0) / DAY); };
    var WORK_ALL = [], seenW = {};
    function addWork(c, a, dueMs, base) {
      var key = c + ':' + a.id; if (!C[c] || !a.id || seenW[key]) return; seenW[key] = true;
      var g = gbById[key] || {}, sub = subs[key], graded = g.graded && typeof g.score === 'number';
      if (g.excused && !graded && !sub) return;   // excused by the teacher (Schoology's exception 1): nothing to do
      var type = base.type || g.type || 'assignment', outside = !!(base.outside || g.outside);   // the gradebook says when it's a graded discussion or a test
      // submissions off or locked: from the due lists, or (work only in the gradebook) from the gradebook itself
      var noDropbox = !!(base.noDropbox || g.noDropbox), lockedNow = !!(base.locked || g.locked) && !noDropbox;
      // posted: a discussion the student has replied in (Schoology's discussion replies), done the way
      // Schoology's own To Do counts it. A teacher's "missing" in the gradebook still wins.
      var tin = turnins[key];
      var done = !sub && (!!posted[key] || !!tin);
      if (type === 'discussion' && !sub && !done && !graded && !g.missing && dueMs != null && dueMs < now) {
        if (!subsKnown && discMem[key]) done = true;
        else if (!subsKnown) return;
      }
      // an assignment with no dropbox has nothing to turn in: Schoology's To Do never lists it as overdue, even with
      // the teacher's Missing mark, so neither do we (it shows once it has a grade)
      var noDrop = noDropbox && type !== 'discussion';
      if (noDrop && !sub && !done && !(graded && !g.missing) && dueMs != null && dueMs < now) return;
      var st = graded ? 'graded' : sub || done ? 'turned' : dueMs != null && dueMs < now ? (outside ? 'due' : 'missing') : 'due';
      // the teacher's Missing mark wins over the 0 Schoology records with it, as on Schoology's own To Do
      if (g.missing && !sub && !noDrop) st = 'missing';
      WORK_ALL.push({
        id: String(a.id), c: c, gp: gpOf[key] || '', t: a.title || g.title || 'Assignment', type: type, kind: type === 'assessment' ? 'test' : 'assignment', disc: type === 'discussion', outside: outside, noDrop: noDropbox, locked: lockedNow,
        dueAt: dueMs, off: offOf(dueMs), day: dueMs != null ? WD[W(dueMs).getDay()] : '', time: dueMs != null ? timeOf(dueMs) : '',   // shown in the picked zone, not the label the API made
        pts: typeof g.points === 'number' && g.points > 0 ? g.points : null, st: st,
        fresh: !!asgNew[String(a.id)] && !seen.has('a', String(a.id)),   // new work: the Assignments page's NEW sticker
        marked: !!(g.missing && !sub && !noDrop),   // the teacher marked it missing (st 'missing' is also work that's only past due)
        turnedAt: sub ? sub.at : tin ? tin.at : 0, turned: sub ? (sub.at ? dayLabel(sub.at, now) : 'earlier') : tin && tin.at ? dayLabel(tin.at, now) : done ? 'earlier' : null, sent: sub ? sub.files : undefined, posted: (done && !tin) || undefined,
        // turned in late: Schoology says so, or it came in after the due date (graded tests taken in class have neither)
        turnedLate: !!((sub && (sub.late || (sub.at && dueMs != null && sub.at > dueMs + 60000))) || (tin && (tin.late || (tin.at && dueMs != null && tin.at > dueMs + 60000)))), cat: gbCat[key] || '',
        got: graded ? g.score : undefined, gradedAt: graded ? g.gradedAt || 0 : 0, graded: graded ? (g.gradedAt ? dayLabel(g.gradedAt, now) : 'earlier') : null, note: g.comment || '',
      });
    }
    overdue.concat(upcoming).forEach(function (a) { addWork(a.courseId, a, Date.parse(a.dueAt) || null, a); });
    Object.keys(subs).forEach(function (k) { var p = k.split(':'), f = arr(raw.submissions && raw.submissions.files).filter(function (x) { return x.course === p[0] && x.assignment === p[1]; })[0]; if (f) addWork(p[0], { id: p[1], title: f.assignmentTitle }, null, {}); });
    CLASSES.forEach(function (c) { arr(obj(gbAll[c.id]).categories).forEach(function (cat) { arr(cat.assignments).forEach(function (a) {
      if (a.graded && a.gradedAt && now - a.gradedAt < 21 * DAY) addWork(c.id, a, a.due || null, {});
      else if (!a.graded && a.due && a.due > now - 14 * DAY) addWork(c.id, a, a.due, {});
    }); }); });
    var canTurnIn = function (a) { return a.kind === 'assignment' && !a.disc && !a.outside && !a.noDrop; };

    // each class's missing count: what's really missing (past due, not turned in, posted, graded or excused), not
    // everything Schoology lists as past due
    CLASSES.forEach(function (c) { c.missing = WORK_ALL.filter(function (a) { return a.c === c.id && a.st === 'missing'; }).length; });
    var counts = {
      assign: WORK_ALL.filter(function (a) { return (a.st === 'missing' || a.st === 'due') && a.dueAt; }).length,
      msg: arr(b.MESSAGES).filter(function (m) { return m.unread && !seen.has('m', m.id); }).length,
    };

    return {
      exampleTeacher: (CLASSES.filter(function (c) { return c.teacher; })[0] || {}).teacher || 'your teacher',
      counts: counts, WORK: WORK, PENDING: PENDING, CATS: CATS, ASG: WORK_ALL, gpOf: gpOf, PERIOD_NAMES: obj(bAll.PERIOD_NAMES), canTurnIn: canTurnIn, subs: subs, WEEKS: WEEKS.map(function (w) { return w[1]; }), weekStarts: WEEKS.map(function (w) { return w[0]; }), gradeAt: gradeAt,
      raw: raw, now: now, me: { uid: me.uid, name: name, first: name.split(/\s+/)[0] || name, photo: photo, email: me.email || '', provider: me.provider || 'schoology', incognito: !!me.incognito, schoolOff: me.schoolOff || [], schoolIncognito: !!me.schoolIncognito, school: school },
      CLASSES: CLASSES, C: C, overdue: overdue, upcoming: upcoming, today: today, updates: updates, recentGrades: arr(b.RECENT_GRADES), messages: arr(b.MESSAGES),
      gradebook: gradebook, gradebookAll: gbAll, history: history, projectedGPA: typeof b.projectedGPA === 'number' ? b.projectedGPA : null, days: days, classmates: mates,
      people: people, NT: NT, NT_SEEN_IDS: NT_SEEN_IDS, generatedAt: b.generatedAt || '',
      oddsPlus: bAll.ODDS === 'plus',   // grade odds held back: they come with Averages Plus
      TERMS: TERMS, TERM: TERM, term: term, termPlan: plan, termAuto: plan.mode === 'auto',
      fmt: { dayLabel: dayLabel, shortDate: shortDate, timeOf: timeOf, initials: initials, pts: pts, agoMin: agoMin, subject: subject, startOfDay: startOfDay },
    };
  }
  window.FSA = { adapt: adapt, subject: subject };
})();

// Pages load this file as /js/<name>?v=<first 10 of its sha256> (scripts/build-fs.mjs), cached for a year:
// Cloudflare's cache key must keep the query string, or a deploy keeps serving the old copy under the new address.
/* Averages in other languages.
 *
 * 1. The app's own words. Pick a language in Settings > Language. Every page loads
 *    /i18n/<lang>.json, a list of the app's English text and its translation, and puts the
 *    translation in place of that text as the page draws, including attributes like
 *    placeholder, title and aria-label. Text with numbers in it is matched with each number
 *    as "#" ("3 due today" uses "# due today"). Anything not on the list stays in English.
 *    A place that shows the student's own words or a file name can opt out with data-no-t.
 * 2. Advanced translation (Averages Plus). This translates class names, assignment and test
 *    titles, teacher posts, messages and file names (as shown: the file keeps its own): the school's words, not the app's.
 *    It uses the browser's own translator, on the device (Chrome and Edge on a computer).
 *    Where there isn't one, it can use our server instead, but only if the student turns
 *    that on (Settings > Language). Hovering a translated name shows the original.
 *
 * Kept on this device: averages_lang (auto | en | es | fr | pt | de | zh), averages_tr_items,
 * averages_tr_server, the word list (averages_i18n_<lang>) and the translations made so far
 * (averages_trc_<lang>). They all start with averages_, so signing out clears them.
 */
(function () {
  'use strict';
  if (window.AvI18n) return;
  var LANGS = { en: 'English', es: 'Español', fr: 'Français', pt: 'Português', de: 'Deutsch', zh: '中文' };
  var LOCALE = { en: 'en-US', es: 'es', fr: 'fr', pt: 'pt-BR', de: 'de', zh: 'zh-CN' };
  var API = location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage full or off */ } },
  };

  function fromDevice() {
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    for (var i = 0; i < list.length; i++) { var b = String(list[i] || '').toLowerCase().split('-')[0]; if (LANGS[b]) return b; }
    return 'en';
  }
  // the choice syncs across devices with the other settings (averages_settings_options.language)
  function synced() { try { var o = JSON.parse(ls.get('averages_settings_options') || '{}') || {}; return typeof o.language === 'string' ? o.language : null; } catch (e) { return null; } }
  var choice = synced() || ls.get('averages_lang') || 'auto';
  if (choice !== 'auto' && !LANGS[choice]) choice = 'auto';
  var deviceLang = fromDevice();
  var lang = choice === 'auto' ? deviceLang : choice;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;

  // ---------- 1. the app's own words ----------
  var DICT = null, SCHOOL = null, done = new WeakMap();   // text node -> the text we put there (so our own change isn't redone)
  var PART = new WeakSet(), COMING = false;   // lines shown with a part still being translated
  var was = new WeakMap();   // text node -> its English, for a switch in place (live, below)
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip', 'data-ph'];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1, svg: 1 };
  var collect = ls.get('averages_i18n_collect') === '1', missing = collect ? new Map() : null;

  function look(s) {
    if (!DICT) return null;
    var k = s.trim();
    if (!k || k.length > 400 || !/[A-Za-z]/.test(k)) return null;
    var mine = own(k);
    if (mine != null) return s.replace(k, function () { return mine; });
    if (ITEM_ORIG.has(k)) return null;   // the school's words: never matched against "{x}"
    var raw = k; k = k.replace(/’/g, "'");
    // "{x}" stands for a name or title that stays as it is: "Turn in {x}" -> "Entregar {x}"
    var P = pats();
    for (var j = 0; j < P.length; j++) {
      if (P[j].one && k.indexOf(' · ') > 0) continue;   // "Due Thu · 50 points" is two things, each translated by itself
      var mm = k.startsWith(P[j].head) && k.endsWith(P[j].tail) ? P[j].re.exec(k) : null;
      if (mm) {
        // "Add at least one file" isn't "Add {x}": half a sentence in each language is worse than an English one
        if (P[j].loose && mm.slice(1).some(function (x) { return !ITEM_ORIG.has(x) && own(x) == null && /(^|\s)(a|an|the|your|this|that|these|is|are|it|to|at|and|one|another|by|as|so|for|first|last)(\s|$)/.test(x); })) continue;
        // each "#" and each "{x}" keeps its own order, so a language can put the name first ("{x} 有 # 项到期")
        var by = { '#': [], '{x}': [] };
        P[j].order.forEach(function (t, i) { by[t].push(mm[i + 1]); });
        var out = P[j].v.replace(/\{x\}|#/g, function (t) { var x = by[t].shift() || ''; return t === '#' ? x : inside(x); });
        return s.replace(raw, function () { return out; });
      }
    }
    if (missing) missing.set(k, (missing.get(k) || 0) + 1);
    return null;
  }
  /** One of the app's own words or phrases, with any numbers in it, or a date. Never needs a translator. */
  function own(k) {
    if (!DICT) return null;
    k = k.replace(/\s+/g, ' ');
    var hit = DICT[k];
    if (hit == null && k.indexOf('’') >= 0) hit = DICT[k = k.replace(/’/g, "'")];
    if (hit != null) return hit;
    var nums = k.match(/\d+(?:[.,:]\d+)*/g);
    if (!nums) return null;
    var p = DICT[k.replace(/\d+(?:[.,:]\d+)*/g, '#')];
    if (p != null) { var i = 0; return p.replace(/#/g, function () { return nums[i++] || ''; }); }
    return dateWords(k);
  }
  /** "Nov 3", "Mon, Jan 18", "Nov 3, 2026" in the app's language. */
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], WDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  function dateWords(k) {
    var m = /^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*,? )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:, (\d{4}))?$/.exec(k);
    if (!m) return null;
    var y = +m[4] || new Date().getFullYear(), at = function (yr) { return new Date(yr, MON.indexOf(m[2].toLowerCase()), +m[3]); }, d = at(y);
    if (m[1] && !m[4]) [y, y + 1, y - 1].some(function (yr) { if (at(yr).getDay() !== WDAY.indexOf(m[1].toLowerCase())) return false; d = at(yr); return true; });
    var o = { month: 'short', day: 'numeric' }; if (m[1]) o.weekday = 'short'; if (m[4]) o.year = 'numeric';
    try { return new Intl.DateTimeFormat(LOCALE[lang], o).format(d); } catch (e) { return null; }
  }
  /** What a "{x}" held: the school's words and the app's in it still get translated, each part on its own. */
  function inside(x) {
    return x.split(' · ').map(function (p) {
      var k = p.trim(), r = TR_ON ? item(p, null) : null;
      if (r == null && DICT) r = own(k);
      if (r == null && /^(today|tomorrow|yesterday),? /i.test(k)) r = look(p);
      var c = p.lastIndexOf(', ');   // "Unit 2 Quiz, Sat"
      if (r == null && c > 0 && TR_ON) { var t = item(p.slice(0, c), null); if (t != null) r = t + ', ' + (own(p.slice(c + 2)) || p.slice(c + 2)); }
      return r == null ? p : r;
    }).join(' · ');
  }
  var PATS = null, PATS_OF = null;
  function pats() {
    if (PATS_OF === DICT) return PATS;
    PATS_OF = DICT; PATS = [];
    Object.keys(DICT || {}).filter(function (k) { return k.indexOf('{x}') >= 0; }).sort(function (a, b) { return b.length - a.length; }).forEach(function (k) {
      var order = [], src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{x\}|#/g, function (t) { order.push(t); return t === '#' ? '(\\d+(?:[.,:]\\d+)*)' : '(.+?)'; });
      PATS.push({ re: new RegExp('^' + src + '$'), v: DICT[k], order: order, one: k.indexOf(' · ') < 0, loose: (k.match(/[A-Za-z']+/g) || []).length <= 2, head: k.split(/\{x\}|#/)[0], tail: k.split(/\{x\}|#/).pop() });
    });
    return PATS;
  }
  function optedOut(el) {
    for (var e = el; e && e !== document.documentElement; e = e.parentElement) {
      if (SKIP[e.nodeName] || (e.hasAttribute && (e.hasAttribute('data-no-t') || e.isContentEditable))) return true;
    }
    return false;
  }
  function doText(n) {
    var v = n.nodeValue;
    if (v && done.get(n) === v && PART.has(n)) v = was.get(n);   // part of it was still on its way: the whole line again
    else if (!v || done.get(n) === v) return;
    if (optedOut(n.parentElement)) return;
    PART.delete(n); COMING = false;
    var t = TR_ON ? item(v, n.parentElement) : null;
    if (t == null) t = look(v);
    var dot = t == null && /^\s*· /.exec(v);
    if (dot) { t = look(v.slice(dot[0].length)); if (t != null) t = dot[0] + t; }
    // "U.S. History · Discussion · 20 points": each part on its own
    if (t == null && v.indexOf(' · ') > 0) {
      var parts = v.split(' · '), hit = false;
      parts = parts.map(function (p) { var r = (TR_ON ? item(p, null) : null); if (r == null) r = look(p); if (r != null) { hit = true; return r; } return p; });
      if (hit) t = parts.join(' · ');
    }
    if (t != null && t !== v) { was.set(n, v); done.set(n, t); if (COMING) PART.add(n); if (n.nodeValue !== t) n.nodeValue = t; }
  }
  function doAttrs(el) {
    if (!el.getAttribute || optedOut(el.nodeName === 'TEXTAREA' || el.hasAttribute('data-ph') ? el.parentElement : el)) return;   // what you type is yours, the hint in the box is ours
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (!v || el['__t_' + a] === v) continue;
      COMING = false;
      var t = look(v);
      if (t != null && t !== v && !COMING) { el['__o_' + a] = v; el['__t_' + a] = t; el.setAttribute(a, t); }
    }
  }
  function walk(root) {
    if (!root || (!DICT && !TR_ON)) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1) return;
    if (SKIP[root.nodeName]) { if (DICT && root.nodeName === 'TEXTAREA') doAttrs(root); return; }
    if (DICT) doAttrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType !== 1 || !SKIP[n.nodeName]) return NodeFilter.FILTER_ACCEPT;
        if (DICT && n.nodeName === 'TEXTAREA') doAttrs(n);
        return NodeFilter.FILTER_REJECT;
      },
    });
    for (var n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) doText(n); else if (DICT) doAttrs(n); }
  }
  var mo = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'childList') { for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]); }
      else if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes' && DICT) doAttrs(m.target);
    }
  });
  /** Puts the page's English back (only where the text is still the one we put there). */
  function undo() {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) { if (was.has(n) && done.get(n) === n.nodeValue) { n.nodeValue = was.get(n); done.delete(n); } continue; }
      for (var i = 0; i < ATTRS.length; i++) { var a = ATTRS[i]; if (n['__o_' + a] != null && n.getAttribute(a) === n['__t_' + a]) { n.setAttribute(a, n['__o_' + a]); n['__t_' + a] = null; } }
    }
  }
  function start() {
    if (lang === 'en' && !TR_ON) return;   // English is the app's own words: nothing to do
    if (document.body.__avObs) return;
    document.body.__avObs = true;
    if (TR_ON) addCss();
    walk(document.body);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    document.title = look(document.title) || document.title;
  }
  // a blue band sweeping across the text (the text keeps its own color, --av-tr-c, everywhere else)
  var CSS = '.av-tr-wait{background-image:linear-gradient(100deg,var(--av-tr-c) 0,var(--av-tr-c) 38%,#4c9aff 50%,var(--av-tr-c) 62%,var(--av-tr-c) 100%);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:avTrWait 1.4s linear infinite}' +
    '@keyframes avTrWait{from{background-position:100% 0}to{background-position:0 0}}' +
    '.potato-mode .av-tr-wait{animation:none;background:none;-webkit-text-fill-color:#4c9aff}@media (prefers-reduced-motion:reduce){.av-tr-wait{animation:none;background:none;-webkit-text-fill-color:#4c9aff}}';
  function addCss() { if (document.getElementById('avTrCss')) return; var st = document.createElement('style'); st.id = 'avTrCss'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); }
  function whenBody(f) { if (document.body) f(); else document.addEventListener('DOMContentLoaded', f); }

  var READY = Promise.resolve();   // once this page's words are here (or can't be)
  if (lang !== 'en') {
    var key = 'averages_i18n_' + lang, ver = (window.AVG_I18NV && window.AVG_I18NV[lang]) || '';
    try { var kept = JSON.parse(ls.get(key) || 'null'); if (kept && kept.t) { DICT = kept.t; SCHOOL = kept.s || null; } } catch (e) { /* none kept */ }
    if (!DICT || !kept || kept.v !== ver || !ver) {
      var asked = fetch('/i18n/' + lang + '.json' + (ver ? '?v=' + ver : ''), { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.t) return;
          DICT = j.t; SCHOOL = j.s || null; ls.set(key, JSON.stringify({ v: ver, t: j.t, s: j.s }));
          whenBody(function () { walk(document.body); });
        })
        .catch(function () { /* stays English */ });
      if (!DICT) READY = asked;
    }
  }

  // ---------- 2. Advanced translation: the school's words ----------
  // Works in every language, English too: each name, title, post or message is checked for
  // the language it's written in, and only translated when that isn't the app's language. In English
  // that means a Spanish teacher's posts or a French class's titles come out in English.
  // the switches sync across devices with the other settings (averages_settings_options.trItems / trServer);
  // this device's own copy is the fallback
  function syncedFlag(key, own) { try { var o = JSON.parse(ls.get('averages_settings_options') || '{}') || {}; if (typeof o[key] === 'boolean') return o[key]; } catch (e) { /* none */ } return ls.get(own) === '1'; }
  function saveFlag(key, own, on) {
    ls.set(own, on ? '1' : '0');
    try { var o = JSON.parse(ls.get('averages_settings_options') || '{}') || {}; o[key] = !!on; ls.set('averages_settings_options', JSON.stringify(o)); } catch (e) { /* storage off */ }
    if (window.FSX && typeof window.FSX.syncPush === 'function') window.FSX.syncPush();
  }
  var TR_ON = syncedFlag('trItems', 'averages_tr_items');
  var SERVER_OK = syncedFlag('trServer', 'averages_tr_server');
  var ITEM_ORIG = new Set(), TRC = {}, trKey = 'averages_trc3_' + lang, queue = [], queued = new Set(), busy = false;
  var devices = {};           // the browser's translators, by source language
  var detector = null, detectorTried = false;   // the browser's language detector, once made
  var plusOk = null;          // null = not known yet
  try { localStorage.removeItem('averages_trc2_' + lang); } catch (e) { /* storage off */ }   // the old model's
  try { TRC = JSON.parse(ls.get(trKey) || '{}') || {}; } catch (e) { TRC = {}; }

  // the browser's translator can take its time (or never answer, in some builds): don't wait on it forever
  function within(p, ms, fallback) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(fallback); }, ms); })]); }
  function hasDevice() { return typeof window.Translator !== 'undefined' && typeof window.Translator.create === 'function'; }
  function hasDetector() { return typeof window.LanguageDetector !== 'undefined' && typeof window.LanguageDetector.create === 'function'; }
  // a name waiting for its translation shimmers (a soft band sweeping across it), so it's clearly not the
  // sync spinner; it stops when the translation comes in, or when nothing here can translate it
  var WAIT = new Set(), failed = new Set();
  function waiting(el, on) {
    if (!el || !el.classList) return;
    if (on) { if (WAIT.has(el)) return; try { el.style.setProperty('--av-tr-c', getComputedStyle(el).color); } catch (e) { /* keeps the fallback */ } el.classList.add('av-tr-wait'); WAIT.add(el); }
    else if (WAIT.has(el)) { el.classList.remove('av-tr-wait'); el.style.removeProperty('--av-tr-c'); WAIT.delete(el); }
  }
  function settleWaits() { WAIT.forEach(function (el) { if (!el.isConnected) { WAIT.delete(el); return; } var t = el.textContent.trim(); if (FILE_ORIG.has(t)) t = bare(t); else if (!ITEM_ORIG.has(t)) { waiting(el, false); return; } if (known(t) != null || TRC[t] != null || failed.has(t)) waiting(el, false); }); }
  function item(v, el) {
    var k = v.trim(), file = null;
    if (!k) return null;
    if (!ITEM_ORIG.has(k) && !FILE_MADE.has(k) && FILE_RE.test(k)) fileName(k);
    if (FILE_ORIG.has(k)) { file = k; k = bare(k); }
    else if (!ITEM_ORIG.has(k)) {
      // a list of classes: "U.S. History, Spanish III"
      var all = k.indexOf(', ') > 0 && k.length < 400 ? k.split(', ') : null;
      if (!all || !all.every(function (x) { return ITEM_ORIG.has(x); })) return null;
      return v.replace(k, function () { return all.map(function (x) { var t = item(x, null); return t == null ? x : t; }).join(lang === 'zh' ? '、' : ', '); });
    }
    var hit = known(k);
    if (hit == null) hit = TRC[k];
    if (hit == null) { if (!failed.has(k)) { COMING = true; want(k); waiting(el, true); } return null; }
    waiting(el, false);
    if (hit === '' || hit === k) return null;   // already in the app's language
    if (el && !el.hasAttribute('title')) el.setAttribute('title', (DICT && DICT['Original: #'] ? DICT['Original: #'].replace('#', '') : 'Original: ') + (file || k));
    if (file) { hit += file.slice(file.lastIndexOf('.')); FILE_MADE.add(hit); }
    return v.replace(file || k, function () { return hit; });
  }
  /** What needs no translator: the app's own words ("Assignment"), and common class and assignment names ("AP Human Geog A", "Unit 3 Test"). */
  function known(k) { var m = own(k); return m != null ? m : school(k); }
  var LEVEL = /^(?:[IVX]{1,4}|\d{1,3}[A-Za-z]?|[A-Z]|HL|SL)$/, HONORS = /^(?:\(?(?:honors|hon\.?)\)?|\(h\))$/i;
  function school(k) {
    if (!SCHOOL || plusOk === false || k.length > 80) return null;
    var low = k.toLowerCase().replace(/#(?=\d)/g, ''), nums = k.match(/\d+(?:[.,:]\d+)*/g) || [], i = 0;
    var hit = SCHOOL[low] || SCHOOL[low.replace(/\d+(?:[.,:]\d+)*/g, '#')];
    if (hit) return hit.replace(/#/g, function () { return nums[i++] || ''; });
    var parts = k.split(/ [-–] /);
    if (parts.length > 1) { parts = parts.map(function (p) { return known(p.trim()); }); return parts.some(function (p) { return p == null; }) ? null : parts.join(' - '); }
    var w = k.split(/\s+/), pre = /^(?:AP|IB|DE)$/.test(w[0]) ? w.shift() + ' ' : '', all = w.length;
    w = w.filter(function (x) { return !HONORS.test(x); });
    var hon = w.length < all;
    for (i = w.length; i > 0; i--) {
      hit = SCHOOL[w.slice(0, i).join(' ').toLowerCase()];
      if (hit && hit.indexOf('#') < 0) return pre + (hon && lang === 'zh' ? '荣誉' : '') + [hit].concat(w.slice(i)).join(' ') + (hon && lang !== 'zh' ? (lang === 'es' ? ' (Honores)' : ' (Honors)') : '');
      if (!LEVEL.test(w[i - 1])) return null;
    }
    return null;
  }
  // a file's name without its ending, and with spaces: "Unit_1-Notes.pdf" is "Unit 1 Notes". The file itself keeps its name
  var FILE_ORIG = new Set(), FILE_MADE = new Set(), FILE_RE = /^[^/\\:·]{1,180}\.(pdf|docx?|pptx?|xlsx?|png|jpe?g|gif|heic|txt|rtf|csv|mp[34]|mov|zip|pages|key|numbers)$/i;
  function bare(f) { return f.slice(0, f.lastIndexOf('.')).replace(/[_]+|(?<=[A-Za-z])-(?=[A-Za-z0-9])/g, ' ').replace(/\s+/g, ' ').trim(); }
  function fileName(f) { f = String(f || '').trim(); if (f.length < 200 && /^.+\.[A-Za-z0-9]{2,5}$/.test(f) && /[A-Za-zÀ-ÿ]{3}|[\u3400-\u9fff]/.test(bare(f)) && !/^(img|dsc|screen ?shot|scan)\b/i.test(bare(f))) FILE_ORIG.add(f); }
  function want(k) { if (queued.has(k)) return; queued.add(k); queue.push(k); pump(); }
  function saveTRC() {
    var keys = Object.keys(TRC);
    if (keys.length > 3000) keys.slice(0, keys.length - 3000).forEach(function (k) { delete TRC[k]; });
    ls.set(trKey, JSON.stringify(TRC));
  }
  var redrawT = 0;
  function redraw() { clearTimeout(redrawT); redrawT = setTimeout(function () { saveTRC(); walk(document.body); settleWaits(); }, 250); }
  function giveUp(list) { list.forEach(function (k) { failed.add(k); }); redraw(); }

  /* Which of the 6 languages a text is in, or null when it can't tell (short titles like "Lab 3").
     The browser's detector when there is one; otherwise a quick guess from the script and common words. */
  var WORDS = {
    en: 'the and of to is for on with your you this are be will by at from your please due today'
      + ' unit vocabulary chapter quiz test lab report essay draft homework reading read pages page worksheet project review notes practice workbook study guide',
    es: 'el la los las de del que y en un una para por con es su sus tu tus se al lo tarea examen clase mañana hoy'
      + ' mi mis proyecto prueba unidad vocabulario viaje ciudad conversacion conversación estacion estación hoja trabajo leccion lección capitulo capítulo'
      + ' lectura repaso ejercicio ejercicios gramatica gramática pregunta preguntas comprension comprensión presentacion presentación escribe escribir'
      + ' lee leer cuaderno pagina página practica práctica dialogo diálogo carta amigo familia verbo verbos palabras cuento ensayo semana sobre',
    fr: 'le la les des de du et en un une pour par avec est sur vos votre ton ta au aux devoir demain aujourd'
      + ' devoirs leçon chapitre lecture exercices écrire semaine verbes réguliers',
    pt: 'o a os as de do da dos das que e em um uma para por com no na é seu sua você tarefa prova amanhã hoje lição exercícios leitura',
    de: 'der die das und ist nicht mit für auf den dem ein eine zu im von bitte heute morgen aufgabe übung kapitel hausaufgaben',
  };
  var WORDSET = {}; Object.keys(WORDS).forEach(function (l) { WORDSET[l] = {}; WORDS[l].split(' ').forEach(function (w) { WORDSET[l][w] = 1; }); });
  function guess(t) {
    var cjk = (t.match(/[㐀-鿿]/g) || []).length;
    if (cjk >= 2 && cjk >= t.replace(/\s/g, '').length * 0.3) return 'zh';
    var low = t.toLowerCase(), ws = low.match(/[a-zà-ÿß]+/g) || [], score = { en: 0, es: 0, fr: 0, pt: 0, de: 0 };
    ws.forEach(function (w) { for (var l in WORDSET) if (WORDSET[l][w]) score[l] += w.length >= 5 ? 2 : 1; });   // a longer word like "tarea" is a stronger clue than "de"
    if (/[ñ¿¡]/.test(low)) score.es += 2;
    if (/ci[oó]n\b|\b[a-zá-ú]{3,}dad(es)?\b|[áíóú]/.test(low)) score.es += 1;   // lección, unidad, página: Spanish more often than not
    if (/[ãõ]|ção|ções/.test(low)) score.pt += 2;
    if (/[ß]|[äöü]/.test(low)) score.de += 2;
    if (/[èêëœ]|ç(?!ão)/.test(low)) score.fr += 1;
    var best = null, top = 0, second = 0;
    for (var l in score) { if (score[l] > top) { second = top; top = score[l]; best = l; } else if (score[l] > second) second = score[l]; }
    return top >= 2 && top > second ? best : null;
  }
  function makeDetector(gesture) {
    if (detector || !hasDetector() || (detectorTried && !gesture)) return Promise.resolve(detector);
    detectorTried = true;
    return within(window.LanguageDetector.availability(), 4000, 'unavailable').then(function (a) {
      if (a === 'unavailable') return null;
      if (a !== 'available' && !gesture && !(navigator.userActivation && navigator.userActivation.isActive)) return null;
      return within(window.LanguageDetector.create(), gesture ? 120000 : 8000, null).then(function (d) { if (d) detector = d; return d || null; });
    }).catch(function () { return null; });
  }
  function sourceOf(t) {
    var g = guess(t);
    if (!detector) return Promise.resolve(g);
    return within(detector.detect(t), 3000, null).then(function (r) {
      var top = r && r[0];
      var base = top ? String(top.detectedLanguage || '').toLowerCase().split('-')[0] : '';
      if (!top || top.confidence < 0.6) return g || (top && top.confidence >= 0.3 && LANGS[base] ? base : null);   // short titles ("Tarea 3") score low
      return LANGS[base] ? base : null;
    }).catch(function () { return g; });
  }
  // a short text the app can't place: assume English when translating into another language, leave it in English
  function fromOf(src) { return src || (lang === 'en' ? null : 'en'); }

  function checkPlus() {
    if (plusOk !== null) return Promise.resolve(plusOk);
    try { var kept = JSON.parse(sessionStorage.getItem('averages_plus_member') || 'null'); if (kept && typeof kept.plus === 'boolean' && Date.now() - kept.at < 600000) { plusOk = kept.plus; return Promise.resolve(plusOk); } } catch (e) { /* none */ }
    return fetch(API + '/billing/status', { credentials: 'include', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) {
        plusOk = !!(b && (b.plus === true || b.enabled === false));   // billing off = everything is free
        try { sessionStorage.setItem('averages_plus_member', JSON.stringify({ plus: plusOk, at: Date.now() })); } catch (e) { /* storage off */ }
        return plusOk;
      })
      .catch(function () { plusOk = false; return false; });
  }
  function makeDevice(from, gesture) {
    if (from in devices && !gesture) return Promise.resolve(devices[from]);   // asked already (a translator, or null for none): don't wait again
    if (!hasDevice() || from === lang) return Promise.resolve(null);
    devices[from] = null;
    return within(window.Translator.availability({ sourceLanguage: from, targetLanguage: lang }), 4000, 'unavailable').then(function (a) {
      if (a === 'unavailable') return null;
      if (a !== 'available' && !gesture && !(navigator.userActivation && navigator.userActivation.isActive)) return null;   // a download needs a click first
      return within(window.Translator.create({ sourceLanguage: from, targetLanguage: lang }), gesture ? 180000 : 8000, null).then(function (t) { if (t) devices[from] = t; return t || null; });
    }).catch(function () { return null; });
  }
  function pump() {
    if (busy || !queue.length || !TR_ON) return;
    busy = true;
    checkPlus().then(function (ok) {
      if (!ok) { giveUp(queue.splice(0)); return; }
      return READY.then(function () { return makeDetector(false); }).then(work);   // the app's own words first
    }).catch(function () { /* leave the originals */ }).then(function () { busy = false; if (queue.length) setTimeout(pump, 50); });
  }
  // a batch: find each text's language, translate on the device where it can, the rest on our server if that's on
  /** A translator gone wrong on a short name: it repeats itself, runs on, or loses the numbers. */
  function junk(k, out) {
    if (out.length > k.length * 3 + 40 || /(.{2,}?)[\s,，、.;；。]*(?:\1[\s,，、.;；。]*){2,}$/.test(out) || (/(.{4,})[,，]\s*\1/.test(out) && !/(.{4,}),\s*\1/.test(k))) return true;
    return k.length <= 60 && (k.match(/\d+/g) || []).some(function (n) { return out.indexOf(n) < 0; });
  }
  function work() {
    var batch = queue.splice(0, 30).filter(function (k) { return known(k) == null; }), server = [];
    return batch.reduce(function (p, k) {
      return p.then(function () {
        return sourceOf(k).then(function (src) {
          var from = fromOf(src);
          if (!from) { failed.add(k); return; }   // can't tell what it's in: left as it is, and tried again next visit (not remembered)
          if (from === lang) { TRC[k] = ''; return; }   // already in the app's language
          return makeDevice(from, false).then(function (t) {
            var next = function () { if (SERVER_OK) server.push([k, from]); else failed.add(k); };   // nothing here can translate it
            return t ? within(t.translate(k), 10000, null).catch(function () { return null; }).then(function (out) { if (out && !junk(k, out)) TRC[k] = out; else next(); }) : next();
          });
        });
      });
    }, Promise.resolve()).then(function () { redraw(); if (server.length) return byServer(server); });
  }
  // "Translate on our server" also needs the server-translate switch (off until PowerSchool agrees: src/flags.ts in the
  // API). Asked once per tab from /config/features.
  var serverSwitch = null;
  function serverAllowed() {
    if (serverSwitch) return serverSwitch;
    return (serverSwitch = fetch(API + '/config/features', { credentials: 'include' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (f) { return !!(f && f.features && f.features['server-translate']); }).catch(function () { return false; }));
  }
  function byServer(list) {
    return serverAllowed().then(function (ok) {
      if (!ok) { giveUp(list.map(function (x) { return x[0]; })); return; }
      // the API takes 12,000 characters a request
      var sets = [[]], n = 0;
      list.forEach(function (x) { if (n + x[0].length > 11000) { sets.push([]); n = 0; } sets[sets.length - 1].push(x); n += x[0].length; });
      return sets.reduce(function (p, set) { return p.then(function () { return byServerNow(set); }); }, Promise.resolve());
    });
  }
  function byServerNow(list) {
    return fetch(API + '/translate', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: lang, texts: list.map(function (x) { return x[0]; }), from: list.map(function (x) { return x[1]; }) }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        list.forEach(function (x, i) { var o = j && Array.isArray(j.texts) ? j.texts[i] : null; if (typeof o === 'string' && o) TRC[x[0]] = o; else failed.add(x[0]); });
        redraw();
      }).catch(function () { giveUp(list.map(function (x) { return x[0]; })); });
  }

  /* The school's words to translate, from the data the pages get (averages-fs-data.js calls this):
     class names (not ones the student renamed), assignment and test titles, teacher posts and
     messages. Long text is also split by line, since a page draws each line on its own. */
  function items(list) {
    if (!list || (lang === 'en' && !TR_ON)) return;   // collected in every other language, so the app's words never replace them; translated only with Advanced translation
    var added = 0;
    list.forEach(function (s) {
      if (typeof s !== 'string') return;
      var parts = [s.trim()].concat(s.indexOf('\n') >= 0 ? s.split(/\n+/) : []);
      // written with formatting (an assignment's instructions): the pieces the page shows
      if (/<[a-z][^>]*>/i.test(s) && s.length < 40000) { var doc = new DOMParser().parseFromString(s, 'text/html'), tw = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT); parts = []; while (tw.nextNode()) parts.push(tw.currentNode.nodeValue); parts.push(parts.join(' ').replace(/\s+/g, ' ').trim()); }
      parts.forEach(function (p) {
        p = p.trim();
        if (p.length < 2 || p.length > 2000 || !/[A-Za-zÀ-ÿ\u3400-\u9fff]/.test(p) || ITEM_ORIG.has(p)) return;
        if (FILE_RE.test(p)) { fileName(p); return; }
        if (/\.[A-Za-z0-9]{2,5}$/.test(p) && !/\s/.test(p)) return;   // looks like a file name
        if (/^(https?:|www\.)\S+$/.test(p)) return;
        ITEM_ORIG.add(p); added++;
      });
    });
    if (added && TR_ON) whenBody(function () { walk(document.body); });
  }

  /* Finds the school's words in data from our API: titles, subjects, previews, post and message
     text, and class names. Skips files (anything with a size or file type) and people. */
  var TEXT_KEYS = { title: 1, subject: 1, preview: 1, body: 1, message: 1, text: 1, description: 1, desc: 1 };
  var PEOPLE_KEYS = { people: 1, classmates: 1, CLASSMATES: 1, TEACHERS: 1, members: 1, from: 1, author: 1, me: 1, profile: 1, files: 1, attachments: 1, FILES: 1 };
  function harvest(data) {
    if (!data || (lang === 'en' && !TR_ON)) return;
    var out = [], seen = 0;
    (function go(v, depth) {
      if (!v || depth > 7 || seen > 8000) return;
      if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) go(v[i], depth + 1); return; }
      if (typeof v !== 'object') return;
      seen++;
      if ('ext' in v || 'filesize' in v || 'size' in v || 'mime' in v || 'download_path' in v || 'filename' in v) { fileName(v.name); fileName(v.title); fileName(v.filename); if (typeof v.description === 'string') out.push(v.description); return; }   // a file: only its name
      var course = ('grade' in v || 'pct' in v || 'section' in v || 'teacher' in v) && typeof v.name === 'string';
      for (var k in v) {
        if (!Object.prototype.hasOwnProperty.call(v, k) || PEOPLE_KEYS[k]) continue;
        var x = v[k];
        if (typeof x === 'string') { if (TEXT_KEYS[k] || (k === 'name' && course)) out.push(x); }
        else if (x && typeof x === 'object') go(x, depth + 1);
      }
    })(data, 0);
    items(out);
  }

  /* Short dates in the student's language ("14 nov."), for averages-fs-data.js's shortDate. */
  var dateFmt = null;
  function shortDate(ms) {
    if (lang === 'en') return null;
    // in the time zone picked in Settings (averages-tz.js), else this device's
    var z = (window.averagesManualTimeZone && window.averagesManualTimeZone()) || undefined;
    try { if (!dateFmt || dateFmt.z !== z) { dateFmt = new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', day: 'numeric', timeZone: z }); dateFmt.z = z; } return dateFmt.format(new Date(ms)); } catch (e) { return null; }
  }

  /* Month and weekday names in the student's language, or null in English. */
  var NAMES = null, EN_MON = { mon: 'January February March April May June July August September October November December'.split(' '), mon3: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ') };
  function names() {
    if (lang === 'en') return null;
    if (NAMES) return NAMES;
    try {
      var L = LOCALE[lang], m = function (o) { return new Intl.DateTimeFormat(L, o); }, trim = function (x) { return x.replace(/\.$/, ''); };
      var mon = [], mon3 = [], wd = [], wdl = [];
      for (var i = 0; i < 12; i++) { var d = new Date(2026, i, 15); mon.push(m({ month: 'long' }).format(d)); mon3.push(trim(m({ month: 'short' }).format(d))); }
      for (var j = 0; j < 7; j++) { var w = new Date(2026, 10, 15 + j); wd.push(trim(m({ weekday: 'short' }).format(w))); wdl.push(m({ weekday: 'long' }).format(w)); }   // Nov 15, 2026 is a Sunday
      var cap = function (x) { return x.charAt(0).toUpperCase() + x.slice(1); };
      NAMES = { mon: mon.map(cap), mon3: mon3.map(cap), wd: wd.map(cap), wdl: wdl.map(cap) };
    } catch (e) { NAMES = null; }
    return NAMES;
  }

  window.AvI18n = {
    LANGS: LANGS, lang: lang, choice: choice, locale: LOCALE[lang],
    t: function (s) { var r = look(String(s)); return r == null ? String(s) : r; },
    deviceLang: deviceLang,
    set: function (code) {
      code = LANGS[code] || code === 'auto' ? code : 'auto';
      ls.set('averages_lang', code);
      try { var o = JSON.parse(ls.get('averages_settings_options') || '{}') || {}; o.language = code; ls.set('averages_settings_options', JSON.stringify(o)); } catch (e) { /* storage off */ }
      if (window.FSX && typeof window.FSX.syncPush === 'function') window.FSX.syncPush();   // to your other devices
    },
    /** Resolves when the page's words are in (or right away in English). */
    ready: READY,
    /** Switches the page to another language where it is, no reload (setup, which has nothing dated on it). */
    live: function (code) {
      var api = this; api.set(code);
      var pick = LANGS[code] ? code : 'auto', next = pick === 'auto' ? deviceLang : pick, turn = api._turn = (api._turn || 0) + 1;
      var ver = (window.AVG_I18NV && window.AVG_I18NV[next]) || '', kept = null;
      try { kept = JSON.parse(ls.get('averages_i18n_' + next) || 'null'); } catch (e) { /* none kept */ }
      var get = next === 'en' ? Promise.resolve(null) : kept && kept.t && ver && kept.v === ver ? Promise.resolve(kept)
        : fetch('/i18n/' + next + '.json' + (ver ? '?v=' + ver : ''), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) { if (!j || !j.t) return null; ls.set('averages_i18n_' + next, JSON.stringify({ v: ver, t: j.t, s: j.s })); return j; }).catch(function () { return null; });
      return get.then(function (j) {
        if (turn !== api._turn) return;   // another language was picked meanwhile
        undo(); DICT = j ? j.t : null; SCHOOL = (j && j.s) || null; lang = next; choice = pick; NAMES = null;
        api.lang = lang; api.choice = choice; api.locale = LOCALE[lang];
        document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
        if (document.body.__avObs) walk(document.body); else start();
      });
    },
    switchTo: function (code) {
      var api = this, next = code === 'auto' ? deviceLang : code;
      var S = window.__averagesSplash; if (S && S.show) S.show(12000);
      try { sessionStorage.setItem('averages_fs_logo', String(Date.now())); } catch (e) { /* the logo just won't wait */ }
      api.set(code);
      var ver = (window.AVG_I18NV && window.AVG_I18NV[next]) || '';
      var get = next === 'en' ? Promise.resolve() : fetch('/i18n/' + next + '.json' + (ver ? '?v=' + ver : ''), { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.t) ls.set('averages_i18n_' + next, JSON.stringify({ v: ver, t: j.t, s: j.s })); })
        .catch(function () { /* the next page fetches it */ });
      return within(get, 4000).then(function () { setTimeout(function () { location.reload(); }, 300); });
    },
    items: items, harvest: harvest, shortDate: shortDate, names: names,
    /** "Jan 3" (or "January 3" when long) in the app's language. */
    monthDay: function (d, long) { var n = names() || EN_MON; return lang === 'en' || n === EN_MON ? EN_MON[long ? 'mon' : 'mon3'][d.getMonth()] + ' ' + d.getDate() : new Intl.DateTimeFormat(LOCALE[lang], { month: long ? 'long' : 'short', day: 'numeric' }).format(d); },
    /** "Jan 3 to 9", "Jan 31 to Feb 6"; or any two dates already written out. */
    span: function (a, b) {
      var to = ' ' + ({ es: 'a', fr: 'au', pt: 'a', de: 'bis', zh: '至' }[lang] || 'to') + ' ';
      if (typeof a === 'string') return a + to + b;
      return this.monthDay(a) + to + (lang === 'en' && a.getMonth() === b.getMonth() ? b.getDate() : this.monthDay(b));
    },
    timeOf: function (ms) { if (lang === 'en') return null; try { var z = (window.averagesManualTimeZone && window.averagesManualTimeZone()) || undefined; var o = { hour: 'numeric', minute: '2-digit', timeZone: z }; if (window.FSX && window.FSX.h24 && window.FSX.h24()) o.hourCycle = 'h23'; return new Date(ms).toLocaleTimeString(LOCALE[lang], o); } catch (e) { return null; } },
    /** Plus just started or ended (Settings > Plan). */
    plusChanged: function (ok) { plusOk = !!ok; },
    // Advanced translation
    trOn: function () { return TR_ON; },
    setItems: function (on) {
      saveFlag('trItems', 'averages_tr_items', on); TR_ON = !!on;
      // the click lets the browser download its detector and the likeliest translator (English into the app's language; Spanish into English)
      if (TR_ON) addCss();
      // turning it off also turns off "Translate on our server", so turning it back on never sends anything until that's chosen again
      if (!TR_ON) { WAIT.forEach(function (el) { waiting(el, false); }); saveFlag('trServer', 'averages_tr_server', false); SERVER_OK = false; }
      if (TR_ON) {
        // every other language into this one, started in the same click so each download is allowed; only the likeliest one is waited on
        var first = lang === 'en' ? 'es' : 'en';
        var rest = Object.keys(LANGS).filter(function (l) { return l !== lang && l !== first; }).map(function (l) { return makeDevice(l, true); });
        Promise.all(rest).then(function () { pump(); });
        return Promise.all([makeDetector(true), makeDevice(first, true)]).then(function (r) { if (!document.body.__avObs) start(); pump(); return { device: !!r[1] }; });
      }
      return Promise.resolve({ device: false });
    },
    setServer: function (on) { saveFlag('trServer', 'averages_tr_server', on); SERVER_OK = !!on; if (on) pump(); },
    serverOn: function () { return SERVER_OK; },
    deviceCan: function () {
      if (!hasDevice()) return Promise.resolve(false);
      return within(window.Translator.availability({ sourceLanguage: lang === 'en' ? 'es' : 'en', targetLanguage: lang }), 4000, 'unavailable').then(function (a) { return a !== 'unavailable'; }).catch(function () { return false; });
    },
    forget: function () { TRC = {}; try { localStorage.removeItem(trKey); } catch (e) { /* none */ } },
    _state: function () { return { items: ITEM_ORIG.size, cached: Object.keys(TRC).length, queue: queue.length, busy: busy, plus: plusOk, devices: Object.keys(devices), detector: !!detector, server: SERVER_OK, on: TR_ON }; },
    missing: function () { return missing ? Array.from(missing.entries()).sort(function (a, b) { return b[1] - a[1]; }) : []; },
  };
  whenBody(start);
})();

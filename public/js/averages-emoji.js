// Emoji for writing a message: the picker (every Twemoji, by kind, with a search) and the list that comes up while you
// type ":smi". Loaded the first time either is used. The emoji themselves are text, drawn by the Twemoji font
// (/vendor/twemoji-17/), so what's picked is an ordinary emoji. The names are the ones Discord uses.
(function () {
  'use strict';
  if (window.AveragesEmoji) return;
  // /vendor/* is kept by browsers for a year: a changed file needs a new folder name
  var DIR = '/vendor/twemoji-17/';
  var GROUPS = [['😀', 'Smileys'], ['👋', 'People'], ['🐻', 'Animals and nature'], ['🍔', 'Food and drink'], ['✈️', 'Travel and places'], ['⚽', 'Activities'], ['💡', 'Objects'], ['🔣', 'Symbols'], ['🏁', 'Flags']];
  var FIRST = '😂 ❤️ 👍 😭 🙏 🔥 💯 ✅ 🎉 😊 🤔 💀 👀 🙌 ✨ 😅 🥲 👏'.split(' ');
  var TONES = ['No skin tone', 'Light skin tone', 'Medium-light skin tone', 'Medium skin tone', 'Medium-dark skin tone', 'Dark skin tone'];
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var get = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var set = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } };
  var plain = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var closed = {};   // kinds folded up in the picker

  // ---------- the list: { e: emoji, l: label, n: names, w: other words, t: its five skin tones, g: kind } ----------
  var all = null, byE = {}, byN = {}, asked = null;
  function json(f) { return fetch(DIR + f).then(function (r) { if (!r.ok) throw new Error('emoji_' + r.status); return r.json(); }); }
  function load() {
    if (asked) return asked;
    var lang = ((window.AvI18n && window.AvI18n.lang) || document.documentElement.lang || 'en').slice(0, 2);
    asked = Promise.all([json('emoji.json'), /^(es|fr|pt|de|zh)$/.test(lang) ? json(lang + '.json').catch(function () { return null; }) : null]).then(function (got) {
      all = [];
      got[0].forEach(function (list, g) { list.forEach(function (x, i) {
        var own = got[1] && got[1][g] && got[1][g][i], o = { e: x[0], l: (own && own[0]) || x[1], n: x[2].split(' '), t: x[4] || null, g: g };
        o.w = plain(x[1] + ' ' + x[3] + (own ? ' ' + own.join(' ') : '')).split(/[\s,:]+/);
        all.push(o); byE[o.e] = o; o.n.forEach(function (n) { if (!byN[n]) byN[n] = o; });
        if (o.t) o.t.forEach(function (e) { byE[e] = o; });
      }); });
      return all;
    });
    asked.catch(function () { asked = null; });   // offline: asked again next time
    return asked;
  }
  function tone() { var t = get('averages_emoji_tone', 0); return t >= 0 && t <= 5 ? t : 0; }
  function shown(o) { var t = tone(); return t && o.t ? o.t[t - 1] : o.e; }
  function used(e) { var o = byE[e], u = get('averages_emoji_used', {}); e = o ? o.e : e; u[e] = [((u[e] || [0])[0] || 0) + 1, Date.now()]; var k = Object.keys(u); if (k.length > 60) { k.sort(function (a, b) { return u[a][1] - u[b][1]; }); delete u[k[0]]; } set('averages_emoji_used', u); }
  function often(n) {
    var u = get('averages_emoji_used', {}), l = Object.keys(u).filter(function (e) { return byE[e]; }).sort(function (a, b) { return u[b][0] - u[a][0] || u[b][1] - u[a][1]; });
    return l.concat(FIRST.filter(function (e) { return l.indexOf(e) < 0; })).slice(0, n).map(function (e) { return byE[e]; }).filter(Boolean);
  }
  /** Best match first: the name itself, a name that starts with it, then a word, then anywhere in a name. */
  function find(q, max, namesOnly) {
    q = plain(q).replace(/^:+|:+$/g, '').trim(); if (!q || !all) return [];
    var u = get('averages_emoji_used', {}), under = q.replace(/[\s-]+/g, '_'), words = q.split(/[\s_]+/).filter(Boolean), out = [];
    all.forEach(function (o, i) {
      var s = 0;
      o.n.forEach(function (n, k) { var v = n === under ? 100 : n.indexOf(under) === 0 ? 80 - k : n.indexOf('_' + under) >= 0 ? 50 : n.indexOf(under) >= 0 && under.length > 2 ? 30 : 0; if (v > s) s = v; });
      if (!namesOnly && s < 60 && words.length && words.every(function (w) { return o.w.some(function (x) { return x.indexOf(w) === 0; }) || (/[^\x00-\x7f]/.test(w) && o.w.join(' ').indexOf(w) >= 0); })) s = Math.max(s, 60);
      if (s) out.push([s + (u[o.e] ? 5 : 0), i, o]);
    });
    return out.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).slice(0, max).map(function (x) { return x[2]; });
  }

  var CSS = '.em-pop{padding:0!important;width:min(452px,calc(100% - 24px));display:flex;flex-direction:column;overflow:hidden;color:var(--ink)}'
    + '.em-top{display:flex;gap:8px;padding:12px;flex:none;position:relative}'
    + '.em-q{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;border-radius:12px;background:var(--panel);box-shadow:inset 0 0 0 2px transparent}'
    + '.em-q:focus-within{box-shadow:inset 0 0 0 2px var(--focus)}.em-q svg{width:18px;height:18px;flex:none;color:var(--muted)}'
    + '.em-q input{flex:1;min-width:0;border:0;outline:none;background:none;font-size:15px;font-weight:600;color:var(--ink);padding:0}.em-q input::placeholder{color:var(--muted)}'
    + '.em-tone{width:40px;height:40px;flex:none;border-radius:12px;font-size:22px;line-height:1;display:grid;place-items:center}.em-tone:hover,.em-tone[aria-expanded=true]{background:var(--panel)}'
    + '.em-tones{position:absolute;right:12px;top:56px;z-index:3;display:flex;gap:2px;padding:4px;border-radius:14px;background:var(--field);box-shadow:var(--pop-shadow),0 0 0 1px var(--inner)}.em-tones[hidden]{display:none}'
    + '.em-tones button{width:36px;height:36px;border-radius:10px;font-size:22px;line-height:1;display:grid;place-items:center}.em-tones button:hover,.em-tones button[aria-checked=true]{background:var(--inner)}'
    + '.em-mid{display:flex;flex:1;min-height:0;border-top:1px solid var(--inner)}'
    + '.em-rail{flex:none;width:48px;padding:6px 0;display:flex;flex-direction:column;align-items:center;gap:2px;overflow-y:auto;scrollbar-width:none;background:color-mix(in srgb,var(--panel) 45%,transparent)}.em-rail::-webkit-scrollbar{display:none}'
    + '.em-rail button{width:36px;height:32px;flex:none;border-radius:10px;font-size:18px;line-height:1;display:grid;place-items:center;filter:grayscale(1);opacity:.6}.em-rail button:hover{background:var(--inner);opacity:1}.em-rail button.on{filter:none;opacity:1;background:var(--inner)}'
    + '.em-list{flex:1;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:0 8px 8px;position:relative;scrollbar-width:thin}'
    + '.em-h{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:4px;width:100%;padding:10px 4px 6px;font-size:12px;font-weight:800;color:var(--muted);background:var(--field);text-align:left}.em-h:hover{color:var(--ink)}'
    + '.em-h svg{width:14px;height:14px;transition:transform .15s ease}.em-h[aria-expanded=false] svg{transform:rotate(-90deg)}'
    + '.em-g{display:grid;grid-template-columns:repeat(auto-fill,40px);justify-content:space-between;content-visibility:auto}.em-g[hidden]{display:none}'
    + '.em-g button{width:40px;height:40px;border-radius:10px;font-size:28px;line-height:1;display:grid;place-items:center;padding:0}.em-g button.on{background:var(--inner)}'
    + '.em-none{padding:48px 16px;text-align:center;color:var(--muted);font-weight:700;font-size:14px}.em-none span{display:block;font-size:36px;margin-bottom:8px}'
    + '.em-foot{flex:none;display:flex;align-items:center;gap:12px;height:52px;padding:0 16px;border-top:1px solid var(--inner);background:color-mix(in srgb,var(--panel) 45%,transparent)}'
    + '.em-foot span{font-size:30px;line-height:1}.em-foot b{min-width:0;font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.em-sug{position:absolute;left:12px;bottom:calc(100% - 4px);z-index:7;width:min(340px,calc(100% - 24px));max-height:var(--em-max,320px);overflow-y:auto;padding:8px;border-radius:16px;background:var(--field);box-shadow:var(--pop-shadow);scrollbar-width:thin}'
    + '.em-sug div{display:flex;align-items:center;gap:12px;height:36px;padding:0 10px;border-radius:10px;cursor:pointer;font-size:14px;font-weight:700;color:var(--ink)}.em-sug div span{font-size:20px;line-height:1;flex:none}.em-sug div b{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.em-sug div[aria-selected=true]{background:#2f62d9;color:#fff}'
    + '@media (hover:none){.em-foot{display:none}}';
  function style() { if (document.getElementById('emCss')) return; var s = document.createElement('style'); s.id = 'emCss'; s.textContent = CSS; document.head.appendChild(s); }
  var CHEV = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var LENS = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

  /** Fills `el` with the picker. pick(emoji) is called for each one chosen. */
  function picker(el, pick) {
    style(); el.classList.add('em-pop');
    el.innerHTML = '<div class="em-top"><label class="em-q">' + LENS + '<input type="text" placeholder="Find an emoji" aria-label="Find an emoji" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"></label>'
      + '<button type="button" class="em-tone" aria-label="Skin tone" title="Skin tone" aria-expanded="false" data-no-t></button><div class="em-tones" role="radiogroup" aria-label="Skin tone" hidden></div></div>'
      + '<div class="em-mid"><div class="em-rail" role="tablist" aria-orientation="vertical"></div><div class="em-list"></div></div><div class="em-foot" aria-hidden="true" data-no-t><span></span><b></b></div>';
    var q = el.querySelector('input'), list = el.querySelector('.em-list'), rail = el.querySelector('.em-rail'), foot = el.querySelector('.em-foot'), toneB = el.querySelector('.em-tone'), toneP = el.querySelector('.em-tones'), cur = null, raf = 0;
    var cell = function (o) { return '<button type="button" tabindex="-1" data-em="' + esc(o.e) + '" aria-label="' + esc(o.l) + '" data-no-t>' + shown(o) + '</button>'; };
    var show = function (b, scroll) {
      if (cur) cur.classList.remove('on'); cur = b || null; if (!b) { foot.lastChild.textContent = ''; foot.firstChild.textContent = ''; return; }
      b.classList.add('on'); var o = byE[b.dataset.em], t = tone(); foot.firstChild.textContent = shown(o);
      foot.lastChild.textContent = o.n.map(function (n) { return ':' + n + (t && o.t ? '_tone' + t : '') + ':'; }).join(' ');
      if (scroll) { var top = b.offsetTop, head = 34; if (top - head < list.scrollTop) list.scrollTop = Math.max(0, top - head); else if (top + 48 > list.scrollTop + list.clientHeight) list.scrollTop = top + 48 - list.clientHeight; }
    };
    var draw = function () {
      var s = q.value.trim(), html = '';
      if (s) { var hits = find(s, 180); html = hits.length ? '<div class="em-g" style="padding-top:8px">' + hits.map(cell).join('') + '</div>' : '<div class="em-none"><span data-no-t>🔍</span>No emoji found</div>'; }
      else {
        var sec = function (id, name, l) { return '<section data-emsec="' + id + '"><button type="button" class="em-h" tabindex="-1" aria-expanded="' + !closed[id] + '"><span>' + name + '</span>' + CHEV + '</button><div class="em-g"' + (closed[id] ? ' hidden' : '') + ' style="contain-intrinsic-height:auto ' + Math.ceil(l.length / 9) * 40 + 'px">' + l.map(cell).join('') + '</div></section>'; };
        html = sec('used', 'Used often', often(27)) + GROUPS.map(function (g, i) { return sec(i, g[1], all.filter(function (o) { return o.g === i; })); }).join('');
      }
      list.innerHTML = html; list.scrollTop = 0; rail.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('on', !s && !i); });
      show(list.querySelector('[data-em]'));
    };
    var tones = function () { var hand = byE['👋']; toneB.textContent = shown(hand); toneP.innerHTML = [hand.e].concat(hand.t || []).map(function (e, i) { return '<button type="button" role="radio" aria-checked="' + (i === tone()) + '" data-emtone="' + i + '" aria-label="' + TONES[i] + '" title="' + TONES[i] + '"><span data-no-t>' + e + '</span></button>'; }).join(''); };
    var toneOpen = function (on) { toneP.hidden = !on; toneB.setAttribute('aria-expanded', on); };
    var take = function (b) { var o = byE[b.dataset.em]; used(o.e); pick(shown(o)); };
    load().then(function () {
      if (!el.isConnected) return;
      rail.innerHTML = [['🕒', 'Used often', 'used']].concat(GROUPS.map(function (g, i) { return [g[0], g[1], i]; })).map(function (g) { return '<button type="button" role="tab" tabindex="-1" data-emgo="' + g[2] + '" aria-label="' + g[1] + '" title="' + g[1] + '"><span data-no-t>' + g[0] + '</span></button>'; }).join('');
      tones(); draw();
    }, function () { if (el.isConnected) list.innerHTML = '<div class="em-none">Emoji couldn\'t load. Check your connection and try again.</div>'; });
    q.addEventListener('input', function () { if (all) draw(); });
    // up and down go to the nearest emoji in the next row, whichever kind it's in
    var row = function (dir) {
      var l = [].filter.call(list.querySelectorAll('[data-em]'), function (b) { return !b.parentNode.hidden; }), i = l.indexOf(cur); if (i < 0) return l[0];
      var y = cur.offsetTop, x = cur.offsetLeft, at = null, best = null;
      for (var k = i + dir; k >= 0 && k < l.length; k += dir) { var t = l[k].offsetTop; if (t === y) continue; if (at === null) at = t; if (t !== at) break; if (!best || Math.abs(l[k].offsetLeft - x) < Math.abs(best.offsetLeft - x)) best = l[k]; }
      return best;
    };
    q.addEventListener('keydown', function (e) {
      if (e.isComposing || !all) return;
      var l, i, b, side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') b = row(e.key === 'ArrowDown' ? 1 : -1);
      else if (side && (!q.value || (q.selectionStart === q.value.length && (side > 0 || (cur && cur.previousElementSibling))))) { l = [].filter.call(list.querySelectorAll('[data-em]'), function (x) { return !x.parentNode.hidden; }); i = l.indexOf(cur); b = l[i + side]; }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (cur) take(cur); return; }
      else return;
      e.preventDefault(); e.stopPropagation(); if (b) show(b, true);
    });
    el.addEventListener('mouseover', function (e) { var b = e.target.closest('[data-em]'); if (b && b !== cur) show(b); });
    el.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });   // the search keeps the cursor
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-em]'); if (b) { take(b); return; }
      var h = e.target.closest('.em-h'); if (h) { var s = h.parentNode, id = s.dataset.emsec; closed[id] = !closed[id]; h.setAttribute('aria-expanded', !closed[id]); h.nextSibling.hidden = !!closed[id]; return; }
      var g = e.target.closest('[data-emgo]'); if (g) { if (q.value) { q.value = ''; draw(); } var to = list.querySelector('[data-emsec="' + g.dataset.emgo + '"]'); if (to) { list.scrollTop = to.offsetTop; list.scrollTop = to.offsetTop; } return; }
      var t = e.target.closest('[data-emtone]'); if (t) { set('averages_emoji_tone', +t.dataset.emtone); tones(); toneOpen(false); var y = list.scrollTop; draw(); list.scrollTop = y; return; }
      if (e.target.closest('.em-tone')) toneOpen(toneP.hidden);
    });
    list.addEventListener('scroll', function () { if (raf) return; raf = requestAnimationFrame(function () {
      raf = 0; if (q.value) return; var on = null; list.querySelectorAll('[data-emsec]').forEach(function (s) { if (s.offsetTop <= list.scrollTop + 8) on = s.dataset.emsec; });
      rail.querySelectorAll('button').forEach(function (b) { var is = b.dataset.emgo === on; if (is !== b.classList.contains('on')) { b.classList.toggle('on', is); if (is && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); } });
    }); }, { passive: true });
    if (window.matchMedia('(hover: hover)').matches) q.focus({ preventScroll: true });   // on a phone the keyboard would cover it
  }

  // ---------- ":smi" while writing ----------
  var sug = null;
  function shut() { if (!sug) return; sug.el.remove(); ['aria-controls', 'aria-activedescendant'].forEach(function (a) { sug.ta.removeAttribute(a); }); sug = null; }
  /** Puts `txt` in place of what's between a and b, so Undo still works. */
  function put(ta, a, b, txt) {
    ta.focus({ preventScroll: true }); ta.setSelectionRange(a, b);
    var ok = false; try { ok = document.execCommand('insertText', false, txt); } catch (e) { ok = false; }
    if (!ok) { ta.setRangeText(txt, a, b, 'end'); ta.dispatchEvent(new Event('input')); }
  }
  function choose(o) { var s = sug; shut(); used(o.e); put(s.ta, s.from, s.ta.selectionStart, shown(o)); }
  function mark(i) { sug.i = (i + sug.l.length) % sug.l.length; [].forEach.call(sug.el.children, function (d, k) { d.setAttribute('aria-selected', k === sug.i); }); sug.ta.setAttribute('aria-activedescendant', 'emS' + sug.i); sug.el.children[sug.i].scrollIntoView({ block: 'nearest' }); }
  function check(ta, box, typed) {
    if (ta.selectionStart !== ta.selectionEnd) return shut();
    var at = ta.selectionStart, before = ta.value.slice(0, at), whole = typed && /:([a-z0-9_+-]{2,60}):$/i.exec(before);
    // the whole name typed out, second colon and all: it becomes the emoji
    if (whole && !/https?:\/\/\S*$/i.test(before)) { load().then(function () { var n = whole[1].toLowerCase(), t = /^(.+)_tone([1-5])$/.exec(n), o = byN[n] || (t && byN[t[1]]); if (o && !/^\d+$/.test(n) && ta.value.slice(0, at) === before) { shut(); used(o.e); put(ta, at - whole[0].length, at, t && o.t ? o.t[t[2] - 1] : shown(o)); } }, function () {}); return; }
    var m = /(^|[^a-z0-9:]):([a-z0-9_+-]{2,40})$/i.exec(before); if (!m || /https?:\/\/\S*$/i.test(before)) return shut();
    load().then(function () {
      if (!ta.isConnected || ta.selectionStart !== at || ta.value.slice(0, at) !== before || document.activeElement !== ta) return;
      var l = find(m[2], 8, true); if (!l.length) return shut();
      if (!sug || sug.ta !== ta) { shut(); style(); box.insertAdjacentHTML('beforeend', '<div class="em-sug" id="emSug" role="listbox" aria-label="Emoji" data-no-t></div>'); sug = { ta: ta, el: box.lastElementChild }; ta.setAttribute('aria-controls', 'emSug');
        sug.el.style.setProperty('--em-max', Math.max(120, Math.min(320, box.getBoundingClientRect().top - 72)) + 'px');
        sug.el.addEventListener('mousedown', function (e) { e.preventDefault(); });
        sug.el.addEventListener('mousemove', function (e) { var d = e.target.closest('[data-i]'); if (d && sug && +d.dataset.i !== sug.i) mark(+d.dataset.i); });
        sug.el.addEventListener('click', function (e) { var d = e.target.closest('[data-i]'); if (d && sug) choose(sug.l[+d.dataset.i]); }); }
      sug.from = at - m[2].length - 1; sug.l = l; var s = m[2].toLowerCase();
      sug.el.innerHTML = l.map(function (o, i) { var n = o.n.filter(function (x) { return x.indexOf(s) === 0; })[0] || o.n.filter(function (x) { return x.indexOf(s) >= 0; })[0] || o.n[0]; return '<div role="option" id="emS' + i + '" data-i="' + i + '"><span>' + shown(o) + '</span><b>:' + esc(n) + ':</b></div>'; }).join(''); mark(0);
    }, function () {});
  }
  // ahead of the page's own keys: Enter picks here instead of sending
  document.addEventListener('keydown', function (e) {
    if (!sug || e.target !== sug.ta || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') mark(sug.i + (e.key === 'ArrowDown' ? 1 : -1));
    else if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) choose(sug.l[sug.i]);
    else if (e.key === 'Escape') shut();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  /** Watches a text box for ":name"; the list comes up inside `box` (which has position: relative). */
  function suggest(ta, box) {
    ta.setAttribute('aria-autocomplete', 'list');
    ta.addEventListener('input', function (e) { if (!e.isComposing) check(ta, box, true); });
    ta.addEventListener('click', function () { if (sug) check(ta, box); });
    ta.addEventListener('keyup', function (e) { if (sug && /^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) check(ta, box); });
    ta.addEventListener('blur', function () { if (sug && sug.ta === ta) shut(); });
  }
  window.AveragesEmoji = { load: load, picker: picker, suggest: suggest, used: used };
})();

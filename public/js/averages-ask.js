// Ask A.I.: ask anything about your classes, answered by our server (POST /ai/ask, Plus only).
// Loaded on every Fullscreen page. It adds three things when Ask A.I. is on for this student:
//   1. a button in the top bar that opens a small chat window,
//   2. an "Ask A.I." page (the sidebar link, or the window's expand button),
//   3. the "Ask A.I." row in search anything (public/js/averages-ai.js draws it, this opens it).
// Nothing is kept: closing the window or leaving the page clears the chat. Free students see none of it.
// On when: the `ai-ask` switch is on, the account has Plus, it isn't Incognito, and it was authorized in Settings > A.I. Models.
// Kept on this device: averages_ask_on ("1" = authorized in Settings > A.I. Models), averages_ask_perms (what was ticked there).
(function () {
  'use strict';
  if (window.AvAsk) return;
  var API = location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  var LS = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off */ } } };
  var t = function (s) { return window.AvI18n ? window.AvI18n.t(s) : s; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // ---------- is it on? ----------
  var ALLOWED = false, KNOWN = false;
  var HELD = false;   // Settings holds it back while Ask A.I. is still starting up after Authorize
  function userOn() { return LS.get('averages_ask_on') === '1'; }
  function incog() { try { return !!(window.FSD && window.FSD.me && window.FSD.me.incognito); } catch (e) { return false; } }
  function on() { return ALLOWED && userOn() && !incog() && !HELD; }
  // what this student lets it read; messages only when they turned that on
  // what the student ticked in Authorize, in the order the list is shown there; the API gets only these
  var PERM_IDS = ['courses', 'grades', 'assignments', 'calendar', 'files', 'materials', 'gpa', 'turnins', 'contacts'];   // then updates, then messages
  function ticks() { try { var a = JSON.parse(LS.get('averages_ask_perms') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function perms() { var t = ticks(); return PERM_IDS.filter(function (id, i) { return t[i] === true; }); }
  function msgsOn() { return ticks()[10] === true; }
  function who() { try { return String((window.FSD && window.FSD.me && window.FSD.me.uid) || ''); } catch (e) { return ''; } }
  // kept 10 minutes in this tab, for this account only; a failed or signed-out answer is never kept
  function check() {
    try { var k = JSON.parse(sessionStorage.getItem('averages_ask_ok') || 'null'); if (k && Date.now() - k.at < 600000 && k.who === who()) return Promise.resolve(k.ok); } catch (e) { /* none */ }
    var j = function (p) { return fetch(API + p, { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    return Promise.all([j('/config/features'), j('/billing/status')]).then(function (r) {
      var f = r[0] && r[0].features, b = r[1];
      var ok = !!(f && f['ai-ask'] && b && (b.plus === true || b.enabled === false));
      if (r[0] && r[1]) try { sessionStorage.setItem('averages_ask_ok', JSON.stringify({ ok: ok, at: Date.now(), who: who() })); } catch (e) { /* storage off */ }
      return ok;
    });
  }

  // ---------- look ----------
  var LOGO = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M12 2.5c.8 0 1.5.5 1.8 1.2l6.9 16.1a1.6 1.6 0 0 1-1.5 2.2h-2.4a1.6 1.6 0 0 1-1.5-1l-1-2.6H9.7l-1 2.6a1.6 1.6 0 0 1-1.5 1H4.8a1.6 1.6 0 0 1-1.5-2.2l6.9-16.1c.3-.7 1-1.2 1.8-1.2zM10.35 10.6a.95.95 0 0 1 .95.95v1.5a.95.95 0 0 1-1.9 0v-1.5a.95.95 0 0 1 .95-.95zM13.65 10.6a.95.95 0 0 1 .95.95v1.5a.95.95 0 0 1-1.9 0v-1.5a.95.95 0 0 1 .95-.95z"/></svg>';
  var ic = function (d, w) { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I_NEW = ic('<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8 8 16l1.2-4z"/>');
  var I_BIG = ic('<path d="M3 9V4a1 1 0 0 1 1-1h5M15 3h5a1 1 0 0 1 1 1v5M21 15v5a1 1 0 0 1-1 1h-5M9 21H4a1 1 0 0 1-1-1v-5"/>');
  var I_X = ic('<path d="M6 6l12 12M18 6 6 18"/>', 2);
  var I_SEND = ic('<path d="M12 19V5M5 12l7-7 7 7"/>', 2.2);
  var I_OK = ic('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 2.4);

  var CSS = [
    '.ask-btn{position:relative;display:inline-grid;place-items:center;width:34px;height:34px;border:0;border-radius:10px;background:none;color:var(--ink-2);cursor:pointer;flex:none}',
    '.ask-btn[hidden]{display:none}.ask-btn:hover,.ask-btn[aria-expanded=true]{background:var(--inner);color:var(--ink)}',
    '.ask-btn:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    'body.ask-on .ask-btn{display:none}',
    '.ask-pop{position:fixed;z-index:70;top:56px;right:16px;width:min(400px,calc(100vw - 32px));height:min(540px,calc(100vh - 80px));display:flex;flex-direction:column;border-radius:18px;background:var(--sheet);color:var(--ink);box-shadow:var(--pop-shadow,0 16px 40px rgba(20,21,31,.18)),inset 0 0 0 1px var(--inner);overflow:hidden;animation:askIn .2s cubic-bezier(.2,.8,.2,1) backwards}',
    '@keyframes askIn{from{opacity:0;transform:translateY(-6px) scale(.98)}}',
    '.ask-pop[hidden],.ask-pg[hidden]{display:none}',
    '.ask-bar{display:flex;align-items:center;gap:2px;padding:8px 8px 4px;flex:none}',
    '.ask-bar i{flex:1}',
    '.ask-ib{display:inline-grid;place-items:center;width:32px;height:32px;border:0;border-radius:9px;background:none;color:var(--muted);cursor:pointer}',
    '.ask-ib:hover{background:var(--inner);color:var(--ink)}',
    '.ask-ib:focus-visible{outline:2px solid var(--accent);outline-offset:1px}.ask-q:focus,.ask-q:focus-visible{outline:none;box-shadow:none}',
    '.ask-log{flex:1;min-height:0;overflow:auto;padding:8px 14px;display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain}',
    '.ask-em{margin:auto;text-align:center;color:var(--muted);display:grid;gap:8px;justify-items:center;font-size:14px;font-weight:700}',
    '.ask-em .lg{width:44px;height:44px;border-radius:14px;background:var(--panel);display:grid;place-items:center;color:var(--ink)}',
    '.ask-em .lg svg{width:26px;height:26px}',
    '.ask-u{align-self:flex-end;max-width:85%;padding:9px 14px;border-radius:18px;background:var(--panel);font-size:14px;font-weight:600;line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}',
    '.ask-a{display:grid;gap:8px;font-size:14px;line-height:1.5;font-weight:600}',
    '.ask-a p{margin:0;overflow-wrap:anywhere}',
    '.ask-a .src{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}',
    '.ask-a .src a{font-size:12px;font-weight:800;padding:2px 9px;border-radius:999px;background:var(--panel);color:var(--ink-2);text-decoration:none}',
    '.ask-a .src a:hover{background:var(--inner);color:var(--ink)}',
    '.ask-a .err{color:var(--muted)}',
    '.ask-st{display:grid;gap:4px;font-size:13px;font-weight:700;color:var(--muted)}',
    '.ask-st summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px}',
    '.ask-st summary::-webkit-details-marker{display:none}',
    '.ask-st ul{margin:2px 0 0;padding:0 0 0 4px;list-style:none;display:grid;gap:4px}',
    '.ask-st li{display:flex;align-items:center;gap:8px}',
    '.ask-st li svg{width:14px;height:14px;color:var(--muted)}',
    '.ask-sp{width:14px;height:14px;border-radius:50%;border:2px solid var(--inner);border-top-color:var(--ink-2);animation:askSp .8s linear infinite;flex:none}',
    '@keyframes askSp{to{transform:rotate(360deg)}}',
    'body.potato-mode .ask-sp,body.potato-mode .ask-pop{animation:none}',
    '@media (prefers-reduced-motion:reduce){.ask-sp,.ask-pop{animation:none}}',
    '.ask-f{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px;margin:6px 12px 6px;padding:6px 6px 6px 16px;border-radius:18px;background:var(--field);box-shadow:inset 0 0 0 2px var(--inner)}',
    '.ask-f:focus-within{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 38%,transparent)}',
    '.ask-q{border:0;outline:0;resize:none;background:none;color:var(--ink);font:inherit;font-size:14px;font-weight:600;line-height:22px;max-height:120px;padding:6px 0;min-height:34px;box-sizing:border-box;display:block}',
    '.ask-q::placeholder{color:var(--muted)}',
    '.ask-s{width:34px;height:34px;border:0;border-radius:11px;background:var(--ink);color:var(--field);display:grid;place-items:center;cursor:pointer;visibility:hidden}',
    '.ask-s.has{visibility:visible}',
    '.ask-note{flex:none;margin:0 12px 10px;text-align:center;font-size:12px;font-weight:700;color:var(--muted)}',
    '.ask-pg{position:absolute;z-index:20;display:flex;flex-direction:column;background:var(--frame,var(--sheet));color:var(--ink)}',
    '.ask-pg .ask-log{padding:20px max(16px,calc((100% - 760px)/2)) 8px}',
    '.ask-pg .ask-f,.ask-pg .ask-note{width:min(760px,calc(100% - 32px));margin-left:auto;margin-right:auto;box-sizing:border-box}',
    '.ask-pg .ask-bar{padding:10px 16px 0}',
    '#side .nav a#sideAsk[hidden]{display:none}',
  ].join('');

  // ---------- one conversation (the window and the page each have one) ----------
  var STEPS = { courses: ['Reading your classes', 'Read your classes'], grades: ['Reading your grades', 'Read your grades'], assignments: ['Reading your assignments', 'Read your assignments'] };
  var ERR = {
    cooling_down: 'Ask A.I. is cooling down. You have reached today\'s limit, so try again tomorrow.',
    plus_required: 'Ask A.I. comes with Averages Plus.',
    feature_off: 'Ask A.I. isn\'t available right now.',
    ask_unavailable: 'Ask A.I. couldn\'t answer just now. Try again in a moment.',
    question_not_allowed: 'I can\'t help with that question.',
    not_available_under_13: 'Ask A.I. is off in Incognito mode.',
    not_available_in_demo: 'Ask A.I. isn\'t available in the demo.',
    not_authenticated: 'Sign in again to use Ask A.I.',
    ask_data_unavailable: 'Ask A.I. couldn\'t read your classes just now. Try again in a moment.',
    ask_not_configured: 'Ask A.I. isn\'t available right now.',
    invalid_body: 'That question is too long or empty. Try a shorter one.',
    network: 'Couldn\'t reach Averages. Check your connection and try again.',
  };
  // the same rules as the server (averages.api src/ask.ts piecesFrom): a class needs "courses", its grade "courses" and "grades"
  function stepList() {
    var p = perms(), has = function (x) { return p.indexOf(x) >= 0; }, out = [];
    if (has('courses')) out.push(STEPS.courses);
    if (has('courses') && has('grades')) out.push(STEPS.grades);
    if (has('assignments')) out.push(STEPS.assignments);
    out.push(['Writing the answer', 'Wrote the answer']);
    return out;
  }
  function Chat(root) {
    var log = root.querySelector('.ask-log'), form = root.querySelector('.ask-f'), q = root.querySelector('.ask-q'), send = root.querySelector('.ask-s');
    var EMPTY = log.innerHTML, busy = false, gen = 0;
    function fit() { q.style.height = 'auto'; q.style.height = Math.min(120, q.scrollHeight) + 'px'; send.classList.toggle('has', !!q.value.trim()); }
    function down() { log.scrollTop = log.scrollHeight; }
    function reset() { log.innerHTML = EMPTY; q.value = ''; fit(); busy = false; gen++; }
    // the window's conversation, moved to the page when it is opened from there
    function take() { if (log.querySelector('.ask-em')) return null; var n = [].slice.call(log.childNodes); return { nodes: n, busy: busy }; }
    function adopt(c) { if (!c) return; log.innerHTML = ''; c.nodes.forEach(function (x) { log.appendChild(x); }); down(); }
    function ask(text) {
      text = String(text || '').trim();
      if (!text || busy) return;
      busy = true; var mine = gen;
      var em = log.querySelector('.ask-em'); if (em) em.remove();
      var u = document.createElement('div'); u.className = 'ask-u'; u.textContent = text; u.setAttribute('data-no-t', ''); log.appendChild(u);
      var a = document.createElement('div'); a.className = 'ask-a'; log.appendChild(a);
      var steps = stepList(), shown = 0, t0 = Date.now();
      a.innerHTML = '<details class="ask-st" open><summary><i class="ask-sp"></i><span>' + esc(t('Working…')) + '</span></summary><ul></ul></details>';
      var ul = a.querySelector('ul'), head = a.querySelector('summary span'), spin = a.querySelector('.ask-sp');
      function tick() {
        if (!a.isConnected || shown >= steps.length - 1) return;
        var last = ul.lastElementChild; if (last) { last.querySelector('i').outerHTML = I_OK; }
        var li = document.createElement('li'); li.innerHTML = '<i class="ask-sp"></i><span>' + esc(t(steps[shown][0])) + '</span>'; ul.appendChild(li); shown++; down();
      }
      tick(); var timer = setInterval(function () { if (!a.isConnected) clearInterval(timer); else tick(); }, 900);
      function finish(res) {
        clearInterval(timer); if (mine === gen) busy = false;
        if (!a.isConnected) return;
        var secs = Math.max(1, Math.round((Date.now() - t0) / 1000)), det = a.querySelector('.ask-st');
        if (res.parts) {
          ul.innerHTML = steps.map(function (s) { return '<li><span>' + esc(t(s[1])) + '</span></li>'; }).join('');
          head.textContent = t('Used') + ' ' + steps.length + ' ' + t('steps') + ' · ' + secs + 's'; spin.remove(); det.removeAttribute('open');
          res.parts.forEach(function (p) {
            var d = document.createElement('div'), s = (p.sources || []).filter(function (x) { return /^\/|^https?:\/\//.test(x.href || ''); });
            d.innerHTML = '<p data-no-t>' + esc(p.text) + '</p>' + (s.length ? '<div class="src">' + s.map(function (x) { return '<a href="' + esc(x.href) + '" data-no-t>' + esc(x.title) + '</a>'; }).join('') + '</div>' : '');
            a.appendChild(d);
          });
        } else {
          det.remove();
          var p = document.createElement('p'); p.className = 'err'; p.textContent = t(ERR[res.error] || ERR.ask_unavailable) + (res.error ? ' (' + res.error + ')' : ''); a.appendChild(p);
        }
        down();
      }
      fetch(API + '/ai/ask', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: text, useMessages: msgsOn(), lang: (window.AvI18n && window.AvI18n.lang) || 'en', perms: perms() }) })
        .then(function (r) { return r.json().then(function (j) { return r.ok ? j : { error: (j && j.error) || 'ask_unavailable' }; }, function () { return { error: 'ask_unavailable' }; }); })
        .catch(function () { return { error: 'network' }; })
        .then(finish);
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); var v = q.value; q.value = ''; fit(); ask(v); });
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    q.addEventListener('input', fit);
    return { ask: ask, reset: reset, take: take, adopt: adopt, focus: function () { q.focus(); } };
  }
  function shell(cls, label) {
    var d = document.createElement('div'); d.className = cls; d.hidden = true; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', label);
    d.innerHTML = '<div class="ask-bar"><button type="button" class="ask-ib" data-a="new" aria-label="New chat" title="New chat">' + I_NEW + '</button><i></i>' +
      (cls === 'ask-pop' ? '<button type="button" class="ask-ib" data-a="big" aria-label="Open as a page" title="Open as a page">' + I_BIG + '</button><button type="button" class="ask-ib" data-a="x" aria-label="Close" title="Close">' + I_X + '</button>' : '<button type="button" class="ask-ib" data-a="x" aria-label="Close" title="Close">' + I_X + '</button>') + '</div>' +
      '<div class="ask-log"><div class="ask-em"><span class="lg">' + LOGO + '</span><span>' + esc(t(cls === 'ask-pop' ? 'Ask anything' : 'Ask anything about your classes')) + '</span></div></div>' +
      '<form class="ask-f"><textarea class="ask-q" rows="1" placeholder="' + esc(t('Ask anything')) + '" aria-label="' + esc(t('Ask anything')) + '"></textarea><button type="submit" class="ask-s" aria-label="Send">' + I_SEND + '</button></form>' +
      '<p class="ask-note">' + esc(t('Ask A.I. uses A.I. Check for mistakes.')) + '</p>';
    return d;
  }

  // ---------- build ----------
  var pop, pg, popChat, pgChat, btn, link, built = false;
  function popOpen() { if (!on()) return; pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); popChat.focus(); }
  function popClose() { if (!pop || pop.hidden) return; pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); popChat.reset(); }
  // the page sits over the content only: the top bar and the sidebar stay
  function place() { var sc = document.getElementById('scroller'), ap = pg.offsetParent || pg.parentNode; if (!sc || !ap) return; var a = sc.getBoundingClientRect(), b = ap.getBoundingClientRect(); pg.style.left = (a.left - b.left) + 'px'; pg.style.top = (a.top - b.top) + 'px'; pg.style.width = a.width + 'px'; pg.style.height = a.height + 'px'; }
  function pageOpen(q, fromPop) {
    if (!on() || !pg) return;
    var moved = fromPop && pop && !pop.hidden ? popChat.take() : null;
    popClose(); pg.hidden = false; if (moved) pgChat.adopt(moved); place(); document.body.classList.add('ask-on'); if (link) { link.classList.add('on'); }
    if (q) pgChat.ask(q); else pgChat.focus();
  }
  function pageClose() { if (pg.hidden) return; pg.hidden = true; document.body.classList.remove('ask-on'); if (link) link.classList.remove('on'); pgChat.reset(); }
  function build() {
    if (built) return; built = true;
    var st = document.createElement('style'); st.id = 'askCss'; st.textContent = CSS; document.head.appendChild(st);
    var nt = document.getElementById('ntBtn'), scroller = document.getElementById('scroller'), nav = document.querySelector('#side .nav');
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ask-btn'; btn.id = 'askBtn'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Ask A.I.'); btn.title = t('Ask A.I.'); btn.innerHTML = LOGO; btn.hidden = true;
    if (nt && nt.parentNode) nt.parentNode.insertBefore(btn, nt); else { built = false; btn = null; return; }   // pages without the top bar (sign in) get nothing
    pop = shell('ask-pop', 'Ask A.I.'); document.body.appendChild(pop); popChat = Chat(pop);
    if (scroller) { pg = shell('ask-pg', 'Ask A.I.'); (scroller.parentNode).appendChild(pg); pg.style.position = 'absolute'; pgChat = Chat(pg); }
    if (nav) {
      link = document.createElement('a'); link.href = '#'; link.id = 'sideAsk'; link.hidden = true; link.title = t('Ask A.I.');
      link.innerHTML = '<span style="display:inline-flex;width:20px;flex:none">' + LOGO.replace('width="20" height="20"', 'width="20" height="20"') + '</span><span class="fade">' + esc(t('Ask A.I.')) + '</span>';
      nav.appendChild(link);
      link.addEventListener('click', function (e) { e.preventDefault(); pg && !pg.hidden ? pageClose() : pageOpen(); });
    }
    window.addEventListener('resize', function () { if (pg && !pg.hidden) place(); });
    if (scroller && window.ResizeObserver) new ResizeObserver(function () { if (pg && !pg.hidden) place(); }).observe(scroller);
    btn.addEventListener('click', function () { pop.hidden ? popOpen() : popClose(); });
    pop.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a; if (a === 'new') popChat.reset(); else if (a === 'x') { popClose(); btn.focus(); } else if (a === 'big' && pg) pageOpen('', true); });
    if (pg) pg.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'new') pgChat.reset(); else pageClose(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !e.isTrusted) return;
      var mine = function (el) { return el && (el.contains(e.target) || e.target === document.body || e.target === document.documentElement); };
      if (pop && !pop.hidden && mine(pop)) { popClose(); btn.focus(); } else if (pg && !pg.hidden && mine(pg)) pageClose();
    });
    document.addEventListener('pointerdown', function (e) { if (pop && !pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) popClose(); }, true);
    // the "Ask A.I." row in search anything (averages-ai.js draws it)
    document.addEventListener('click', function (e) {
      var row = e.target.closest && e.target.closest('.av-ai-row[data-avask]'); if (!row) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var q = row.getAttribute('data-q') || '', inp = document.querySelector('.cmdk input') || document.getElementById('bigInput');
      if (inp) inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      pageOpen(q);
    }, true);
  }
  function show() {
    if (!built || !btn) return;
    var o = on();
    btn.hidden = !o; if (link) link.hidden = !o;
    if (!o) { popClose(); if (pg) pageClose(); }
    window.dispatchEvent(new CustomEvent('askai:state', { detail: { on: o } }));
  }

  window.AvAsk = {
    on: on, known: function () { return KNOWN; }, allowed: function () { return ALLOWED && !incog(); }, userOn: userOn,
    setOn: function (v) { LS.set('averages_ask_on', v ? '1' : '0'); if (!v) LS.set('averages_ask_perms', '[]'); show(); },
    hold: function (v) { v = !!v; if (v !== HELD) { HELD = v; show(); } },
    setPerms: function (list) { LS.set('averages_ask_perms', JSON.stringify((list || []).map(Boolean))); },
    open: pageOpen, popup: popOpen, ready: function () { return check(); },
  };
  function start() {
    build();
    check().then(function (ok) { ALLOWED = ok; KNOWN = true; show(); });
    window.addEventListener('fs:ready', show);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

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
    '.ask-a{display:grid;gap:10px;font-size:14.5px;line-height:1.55;font-weight:600}',
    '.ask-a p{margin:0;overflow-wrap:anywhere}',
    '.ask-a p.ask-hd{font-size:13px;font-weight:800;color:var(--ink-2);margin-top:4px}',
    '.ask-a p.ask-more{width:auto;height:auto;font-size:13px;color:var(--muted)}',
    '.ask-a .ask-err{color:var(--muted)}',
    // names of classes and assignments in the answer: underlined, and they open that very item
    '.ask-a a.ask-ln{color:inherit;text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:3px;text-decoration-color:color-mix(in srgb,var(--accent) 70%,transparent);border-radius:3px}',
    '.ask-a a.ask-ln:hover{text-decoration-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}',
    '.ask-a a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
    // a line of a list our code made: the item, linked, and its class / due date / score under it
    '.ask-li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;align-items:start;padding:8px 12px;border-radius:12px;background:var(--panel);color:var(--ink);text-decoration:none}',
    '.ask-li + .ask-li{margin-top:-4px}',
    '.ask-li:hover{background:var(--inner)}',
    '.ask-li .ask-ic,.ask-card .ask-ic{grid-row:span 2;align-self:center;width:30px;height:30px;padding:0;margin:0;border-radius:8px;display:flex;align-items:center;justify-content:center;line-height:0;background:var(--inner);color:var(--ink-2)}',
    '.ask-li .ask-ic svg,.ask-card .ask-ic svg{width:16px;height:16px;display:block;margin:0;flex:none}',
    '.ask-li .ask-ic.ask-em1,.ask-card .ask-ic.ask-em1{background:color-mix(in srgb,var(--c,#9ca3af) 18%,#ffffff)}.ask-li .ask-ic.ask-em1 svg,.ask-card .ask-ic.ask-em1 svg{width:19px;height:19px;display:block}',
    '.ask-li b,.ask-card b{font-size:14px;font-weight:800;text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:3px;text-decoration-color:color-mix(in srgb,var(--accent) 60%,transparent);overflow-wrap:anywhere}',
    '.ask-li small,.ask-card small{font-size:12.5px;font-weight:700;color:var(--muted);overflow-wrap:anywhere}',
    // sources: readable cards that open the item
    '.ask-srcs{display:grid;gap:8px;margin-top:4px}',
    '.ask-srch{font-size:12.5px;font-weight:800;color:var(--muted);letter-spacing:.02em}',
    '.ask-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}',
    '.ask-card{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;align-items:start;padding:10px 12px;border-radius:12px;box-shadow:inset 0 0 0 1.5px var(--inner);color:var(--ink);text-decoration:none}',
    '.ask-card:hover{background:var(--panel)}',
    '.ask-card[hidden]{display:none}',
    '.ask-srcs .ask-all{justify-self:start;border:0;background:none;color:var(--ink-2);font:inherit;font-size:13px;font-weight:800;cursor:pointer;padding:2px 0}',
    // the steps: a header that opens a list; each step opens to what it ran and what came back
    '.ask-st{display:grid;gap:8px;font-size:13.5px;font-weight:700;color:var(--muted)}',
    '.ask-sh{display:inline-flex;align-items:center;gap:8px;justify-self:start;border:0;background:none;color:var(--muted);font:inherit;padding:2px 4px 2px 0;cursor:pointer;border-radius:6px}',
    '.ask-sh .cv,.ask-sr .cv{width:14px;height:14px;flex:none;transition:transform .15s ease}',
    '.ask-sh[aria-expanded=true] .cv{transform:rotate(180deg)}',
    '.ask-sl{border-radius:14px;box-shadow:inset 0 0 0 1.5px var(--inner);overflow:hidden}',
    '.ask-sl[hidden]{display:none}',
    '.ask-si + .ask-si{border-top:1.5px solid var(--inner)}',
    '.ask-sr{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--ink-2);font:inherit;text-align:left;padding:10px 14px;cursor:pointer}',
    '.ask-sr .tt{flex:1;min-width:0}',
    '.ask-sr[aria-expanded=true] .cv{transform:rotate(90deg)}',
    '.ask-sr[disabled]{cursor:default}.ask-sr[disabled] .cv{visibility:hidden}',
    '.ask-sr .ok{display:grid;place-items:center;width:14px;height:14px;flex:none;color:var(--muted)}.ask-sr .ok svg{width:14px;height:14px}',
    '.ask-sd{display:grid;gap:8px;padding:0 14px 14px}',
    '.ask-sd[hidden]{display:none}',
    '.ask-sd .run{padding:10px 12px;border-radius:10px;background:var(--panel);font:600 12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--ink);overflow-wrap:anywhere;white-space:pre-wrap}',
    '.ask-sd .outs{display:grid;gap:2px;font-size:13px;font-weight:600;line-height:1.5;color:var(--muted);overflow-wrap:anywhere}',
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
  // what the server is doing while it works (its real steps replace these when the answer comes back)
  var STEPS = { courses: 'Reading your classes', grades: 'Reading your grades', assignments: 'Reading your assignments' };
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
    schoology_busy: 'Schoology is busy right now. Try again in a minute.',
    ask_not_configured: 'Ask A.I. isn\'t available right now.',
    invalid_body: 'That question is too long or empty. Try a shorter one.',
    network: 'Couldn\'t reach Averages. Check your connection and try again.',
  };
  // the same rules as the server (averages.api src/ask.ts piecesFrom): a class needs "courses", its grade "courses" and "grades"
  function stepList() {
    var p = perms(), has = function (x) { return p.indexOf(x) >= 0; }, out = [];
    if (has('courses') || has('assignments')) out.push(STEPS.courses);
    if (has('grades') && (has('courses') || has('assignments'))) out.push(STEPS.grades);
    if (has('assignments')) out.push(STEPS.assignments);
    out.push('Writing the answer');
    return out;
  }
  var I_DOWN = ic('<path d="m6 9 6 6 6-6"/>', 2).replace('<svg ', '<svg class="cv" ');
  var I_RIGHT = ic('<path d="m9 6 6 6-6 6"/>', 2).replace('<svg ', '<svg class="cv" ');
  var I_WORK = ic('<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2"/><path d="m9 14 2 2 4-4"/>');
  var I_CLASS = ic('<path d="M4 19V6a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h12"/>');
  var okHref = function (h) { return /^\/(?!\/)|^https:\/\//.test(String(h || '')); };
  var iconOf = function (k) { return k === 'class' ? I_CLASS : I_WORK; };
  // the answer's text, escaped, with every class and assignment it names linked to that item (longest names first)
  function linkify(text, refs) {
    var byName = {}, names = [];
    (refs || []).forEach(function (r) { var k = String(r.title || '').toLowerCase(); if (k.length >= 3 && okHref(r.href) && !byName[k]) { byName[k] = r; names.push(r.title); } });
    if (!names.length) return esc(text);
    names.sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(^|[^\\p{L}\\p{N}])(' + names.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
    var out = '', at = 0, m;
    while ((m = re.exec(text))) {
      var s = m.index + m[1].length, r = byName[m[2].toLowerCase()];
      out += esc(text.slice(at, s)) + '<a class="ask-ln" href="' + esc(r.href) + '" title="' + esc(r.sub ? r.title + ' · ' + r.sub : r.title) + '" data-no-t>' + esc(m[2]) + '</a>';
      at = s + m[2].length;
    }
    return out + esc(text.slice(at));
  }
  // **bold** from the model, after escaping
  var bold = function (h) { return h.replace(/\*\*([^*]{1,200})\*\*/g, '<b>$1</b>'); };
  // the app's own look: a class's emoji (the one the student picked, if any) on its color; an assignment's type
  // emoji (📝, 📋 test or quiz, 🧪 lab, as on the class page) on its class's color. The line icon when there is none.
  var TYPE_SVG = {"📝": "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 36 36\"><path fill=\"#CCD6DD\" d=\"M31 32a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v28z\"/><path fill=\"#99AAB5\" d=\"M27 24a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1zm-16 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h4a1 1 0 0 1 1 1zM27 8a1 1 0 0 1-1 1H6a1 1 0 0 1 0-2h20a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1z\"/><path fill=\"#66757F\" d=\"M31 6.272c-.827-.535-1.837-.579-2.521-.023l-.792.646-1.484 1.211-.1.08-2.376 1.938-11.878 9.686c-.437.357-.793 1.219-1.173 2.074-.378.85-.969 2.852-1.443 4.391-.148.25-1.065 1.846-.551 2.453.52.615 2.326.01 2.568-.076 1.626-.174 3.731-.373 4.648-.58.924-.211 1.854-.395 2.291-.752.008-.006.01-.018.017-.023l11.858-9.666.792-.646.144-.118V6.272z\"/><path fill=\"#D99E82\" d=\"M18.145 22.526s-1.274-1.881-2.117-2.553c-.672-.843-2.549-2.116-2.549-2.116-.448-.446-1.191-.48-1.629-.043-.437.438-.793 1.366-1.173 2.291-.472 1.146-1.276 4.154-1.768 5.752-.083.272.517-.45.503-.21-.01.187.027.394.074.581l-.146.159.208.067c.025.082.05.154.068.21l.159-.146c.187.047.394.084.58.074.24-.014-.483.587-.21.503 1.598-.493 4.607-1.296 5.752-1.768.924-.381 1.854-.736 2.291-1.174.439-.435.406-1.178-.043-1.627z\"/><path fill=\"#EA596E\" d=\"M25.312 4.351a2.238 2.238 0 0 0 0 3.168l3.167 3.168a2.242 2.242 0 0 0 3.168 0l3.169-3.168a2.242 2.242 0 0 0 0-3.168l-3.169-3.168a2.24 2.24 0 0 0-3.168 0l-3.167 3.168z\"/><path fill=\"#FFCC4D\" d=\"m11.849 17.815 3.17 3.17 3.165 3.166 11.881-11.879-6.337-6.336-11.879 11.879z\"/><path fill=\"#292F33\" d=\"M11.298 26.742s-2.06 1.133-2.616.576c-.557-.558.581-2.611.581-2.611s1.951.036 2.035 2.035z\"/><path fill=\"#CCD6DD\" d=\"m23.728 5.935 3.96-3.96 6.336 6.337-3.96 3.96z\"/><path fill=\"#99AAB5\" d=\"m26.103 3.558.792-.792 6.336 6.335-.792.792zM24.52 5.142l.791-.791 6.336 6.335-.792.792z\"/></svg>", "📋": "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 36 36\"><path fill=\"#C1694F\" d=\"M32 34a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h24a2 2 0 0 1 2 2v27z\"/><path fill=\"#FFF\" d=\"M29 32a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v23z\"/><path fill=\"#CCD6DD\" d=\"M25 3h-4a3 3 0 1 0-6 0h-4a2 2 0 0 0-2 2v5h18V5a2 2 0 0 0-2-2z\"/><circle cx=\"18\" cy=\"3\" r=\"2\" fill=\"#292F33\"/><path fill=\"#99AAB5\" d=\"M20 14a1 1 0 0 1-1 1h-9a1 1 0 0 1 0-2h9a1 1 0 0 1 1 1zm7 4a1 1 0 0 1-1 1H10a1 1 0 0 1 0-2h16a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H10a1 1 0 1 1 0-2h16a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H10a1 1 0 1 1 0-2h16a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1h-9a1 1 0 1 1 0-2h9a1 1 0 0 1 1 1z\"/></svg>"};
  function emojiSvg(e) { try { if (typeof EMOJI_SVG !== 'undefined' && EMOJI_SVG && EMOJI_SVG[e]) return EMOJI_SVG[e]; } catch (x) { /* page without it */ } return TYPE_SVG[e] || ''; }
  function classOf(href) {
    var m = /[?&]course=([^&#]+)/.exec(String(href || '')), C = (window.FSD && window.FSD.CLASSES) || [];
    if (!m) return null; var id = decodeURIComponent(m[1]);
    for (var i = 0; i < C.length; i++) if (String(C[i].id) === id) return C[i];
    return null;
  }
  function tile(r) {
    var c = classOf(r.href), color = c && /^#[0-9a-f]{3,8}$|^rgb|^hsl/i.test(String(c.color || '')) ? String(c.color) : '';
    var e = r.kind === 'class' ? (c && c.emoji) || '📚' : /\b(test|quiz|quizzes|exam|midterm|final|assessment|prueba|examen)\b/i.test(r.title) ? '📋' : /\blabs?\b|laboratory/i.test(r.title) ? '🧪' : '📝';
    var svg = emojiSvg(e) || (e === '🧪' ? TYPE_SVG['📝'] : '');
    if (!svg) return '<span class="ask-ic">' + iconOf(r.kind) + '</span>';
    return '<span class="ask-ic ask-em1"' + (color ? ' style="--c:' + esc(color) + '"' : '') + '>' + svg + '</span>';
  }
  function card(r, cls) {
    return '<a class="' + cls + '" href="' + esc(r.href) + '" data-no-t>' + tile(r) + '<b>' + esc(r.title) + '</b><small>' + esc(r.sub || (r.kind === 'class' ? 'Class' : 'Assignment')) + '</small></a>';
  }
  function stepsHtml(list, open) {
    return '<button type="button" class="ask-sh" aria-expanded="' + !!open + '"><span></span>' + I_DOWN + '</button><div class="ask-sl"' + (open ? '' : ' hidden') + '>' +
      list.map(function (s) {
        var has = !!(s.run || (s.out && s.out.length));
        return '<div class="ask-si"><button type="button" class="ask-sr" aria-expanded="false"' + (has ? '' : ' disabled') + '><span class="tt">' + esc(t(s.title)) + '</span>' + I_RIGHT + '</button>' +
          (has ? '<div class="ask-sd" hidden data-no-t>' + (s.run ? '<div class="run">' + esc(s.run) + '</div>' : '') + (s.out && s.out.length ? '<div class="outs">' + s.out.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>' : '') + '</div>' : '') + '</div>';
      }).join('') + '</div>';
  }
  function Chat(root) {
    var log = root.querySelector('.ask-log'), form = root.querySelector('.ask-f'), q = root.querySelector('.ask-q'), send = root.querySelector('.ask-s');
    var EMPTY = log.innerHTML, busy = false, gen = 0, turns = [];
    function fit() { q.style.height = 'auto'; q.style.height = Math.min(120, q.scrollHeight) + 'px'; send.classList.toggle('has', !!q.value.trim()); }
    function down() { log.scrollTop = log.scrollHeight; }
    function reset() { log.innerHTML = EMPTY; q.value = ''; fit(); busy = false; gen++; turns = []; }
    // the window's conversation, moved to the page when it is opened from there
    function take() { if (log.querySelector('.ask-em')) return null; var n = [].slice.call(log.childNodes); return { nodes: n, busy: busy, turns: turns }; }
    function adopt(c) { if (!c) return; log.innerHTML = ''; c.nodes.forEach(function (x) { log.appendChild(x); }); turns = c.turns || []; down(); }
    // the steps open and close; each step opens to what it ran
    log.addEventListener('click', function (e) {
      var h = e.target.closest('.ask-sh'); if (h) { var o = h.getAttribute('aria-expanded') !== 'true'; h.setAttribute('aria-expanded', String(o)); h.nextElementSibling.hidden = !o; return; }
      var r = e.target.closest('.ask-sr'); if (r && !r.disabled) { var o2 = r.getAttribute('aria-expanded') !== 'true'; r.setAttribute('aria-expanded', String(o2)); r.nextElementSibling.hidden = !o2; return; }
      var all = e.target.closest('.ask-all'); if (all) { all.parentNode.querySelectorAll('.ask-card[hidden]').forEach(function (x) { x.hidden = false; }); all.remove(); }
    });
    function ask(text) {
      text = String(text || '').trim();
      if (!text || busy) return;
      busy = true; var mine = gen, myTurns = turns;
      var em = log.querySelector('.ask-em'); if (em) em.remove();
      var u = document.createElement('div'); u.className = 'ask-u'; u.textContent = text; u.setAttribute('data-no-t', ''); log.appendChild(u);
      var a = document.createElement('div'); a.className = 'ask-a'; log.appendChild(a);
      var guess = stepList(), shown = 0, t0 = Date.now();
      var st = document.createElement('div'); st.className = 'ask-st'; a.appendChild(st);
      st.innerHTML = '<div class="ask-sh" style="cursor:default"><i class="ask-sp"></i><span>' + esc(t('Working…')) + '</span></div><div class="ask-sl"></div>';
      var sl = st.querySelector('.ask-sl');
      function tick() {
        if (!a.isConnected || shown >= guess.length) return;
        var last = sl.lastElementChild; if (last) { var sp = last.querySelector('.ask-sp'); if (sp) sp.outerHTML = '<span class="ok">' + I_OK + '</span>'; }
        var row = document.createElement('div'); row.className = 'ask-si';
        row.innerHTML = '<div class="ask-sr" style="cursor:default"><i class="ask-sp"></i><span class="tt">' + esc(t(guess[shown])) + '</span></div>';
        sl.appendChild(row); shown++; down();
      }
      tick(); var timer = setInterval(function () { if (!a.isConnected) clearInterval(timer); else tick(); }, 900);
      function finish(res) {
        clearInterval(timer); if (mine === gen) busy = false;
        if (!a.isConnected) return;
        var secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
        if (!res.parts) {
          st.remove();
          var p = document.createElement('p'); p.className = 'ask-err'; p.textContent = t(ERR[res.error] || ERR.ask_unavailable) + (res.error ? ' (' + res.error + ')' : ''); a.appendChild(p);
          down(); return;
        }
        var steps = (res.steps && res.steps.length) ? res.steps : guess.map(function (g) { return { title: g.replace('Reading', 'Read').replace('Writing', 'Wrote') }; });
        st.innerHTML = stepsHtml(steps, false);
        st.querySelector('.ask-sh span').textContent = t('Used') + ' ' + steps.length + ' ' + t(steps.length === 1 ? 'step' : 'steps') + ' · ' + secs + 's';
        var refs = (res.refs || []).filter(function (r) { return okHref(r.href); });
        var body = document.createElement('div'); body.className = 'ask-body'; body.style.cssText = 'display:grid;gap:8px';
        var cited = [];
        res.parts.forEach(function (pt) {
          var src = (pt.sources || []).filter(function (x) { return okHref(x.href); });
          if (pt.item && src[0]) { body.insertAdjacentHTML('beforeend', card(src[0], 'ask-li')); return; }
          var el = document.createElement('p');
          if (/:$/.test(pt.text) && !src.length && /\(\d+\):$/.test(pt.text)) el.className = 'ask-hd';
          else if (/^and \d+ more$/.test(pt.text)) el.className = 'ask-more';
          el.setAttribute('data-no-t', '');
          el.innerHTML = bold(linkify(pt.text, refs));
          body.appendChild(el);
          src.forEach(function (x) { if (!cited.some(function (c) { return c.href === x.href && c.title === x.title; })) cited.push(x); });
        });
        a.appendChild(body);
        // sources: what the answer's own words came from (the list lines are their own links)
        if (cited.length) {
          var box = document.createElement('div'); box.className = 'ask-srcs';
          box.innerHTML = '<div class="ask-srch">' + esc(t('Sources')) + '</div><div class="ask-cards">' + cited.map(function (r, i) { return card(r, 'ask-card').replace('<a ', i >= 4 ? '<a hidden ' : '<a '); }).join('') + '</div>' +
            (cited.length > 4 ? '<button type="button" class="ask-all">' + esc(t('Show all')) + ' ' + cited.length + '</button>' : '');
          a.appendChild(box);
        }
        // kept in this chat only, so a follow-up ("and in Biology?") knows what came before
        // (into this chat's own list, even if it moved from the window to the page meanwhile)
        myTurns.push({ q: text, a: res.parts.map(function (x) { return x.text; }).join('\n').slice(0, 1900) });
        while (myTurns.length > 4) myTurns.shift();
        down();
      }
      fetch(API + '/ai/ask', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: text, useMessages: msgsOn(), lang: (window.AvI18n && window.AvI18n.lang) || 'en', perms: perms(), history: turns.slice(-4) }) })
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

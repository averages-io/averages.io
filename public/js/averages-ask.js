// Pages load this file as /js/<name>?v=<first 10 of its sha256> (scripts/build-fs.mjs), cached for a year:
// Cloudflare's cache key must keep the query string, or a deploy keeps serving the old copy under the new address.
// Ask A.I.: ask anything about your classes, answered by our server (POST /ai/ask, Plus only).
// Loaded on every Fullscreen page. It adds three things when Ask A.I. is on for this student:
//   1. a button in the top bar that opens a small chat window,
//   2. an "Ask A.I." page (the sidebar link, or the window's expand button),
//   3. the "Ask A.I." row in search anything (public/js/averages-ai.js draws it, this opens it).
// Nothing is kept: closing the window or leaving the page clears the chat. Free students see none of it.
// Except with "Chat history and on-device prep" on (Settings > A.I. Models > Ask A.I.), which only works in the Averages app
// installed on a computer (window.AVI, averages-install.js):
//   - chat history: each chat is saved in this browser only (IndexedDB "averages_ask_history"), filed by student, until
//     it's deleted. Nothing about it goes to our servers. Signing out deletes it (fs-src/signin.html), and so does
//     another student signing in on this computer, turning the setting off, or Incognito.
//     Saved chats are found in the history switcher and in search anything (a "Saved chats" group); either opens one.
//   - on-device prep: when A.I. search is already running on this device (averages-ai.js), it looks a question up
//     the way search anything does, and the items it finds go with the question (`rows`). The API checks each one
//     against the student's Schoology data and writes the answer from them, skipping its own lookup: fewer neurons.
// On when: the `ai-ask` switch is on, the account has Plus, it isn't Incognito, and it was authorized in Settings > A.I. Models.
// Incognito (under 13, or picked in Settings): never on, and its choice is deleted from our servers, since Incognito stores nothing.
// Kept by the API (GET/PUT /ai/perms: each question's pass is for only these), with a copy on this device and in the account's
// Sync Across Devices copy (settings.askAi): averages_ask_on ("1" = authorized in Settings > A.I. Models), averages_ask_perms
// (what was ticked there).
(function () {
  'use strict';
  if (window.AvAsk) return;
  var API = location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  var LS = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off */ } } };
  var t = function (s) { return window.AvI18n ? window.AvI18n.t(s) : s; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // ---------- is it on? ----------
  var ALLOWED = false, KNOWN = false, FEAT = false;   // FEAT: the `ai-ask` switch is on (Settings shows Ask A.I. as Unavailable in Incognito)
  var HELD = false;   // Settings holds it back while Ask A.I. is still starting up after Authorize
  function userOn() { return LS.get('averages_ask_on') === '1'; }
  // under 13 (sealed into the sign-in), or Incognito picked in Settings (kept on this device only)
  function incog() { try { return !!(window.FSD && window.FSD.me && window.FSD.me.incognito) || LS.get('averages_account_mode') === 'incognito'; } catch (e) { return false; } }
  function on() { return ALLOWED && userOn() && !incog() && !HELD; }
  // what this student lets it read; messages only when they turned that on
  // what the student ticked in Authorize, in the order the list is shown there; the API gets only these
  var PERM_IDS = ['courses', 'grades', 'assignments', 'calendar', 'files', 'materials', 'gpa', 'turnins', 'contacts', 'updates'];   // then messages (11th), then drafts (12th, added Dec 2026 so older choices keep their places)
  function ticks() { try { var a = JSON.parse(LS.get('averages_ask_perms') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function perms() { var t = ticks(); return PERM_IDS.filter(function (id, i) { return t[i] === true; }).concat(t[11] === true ? ['drafts'] : []); }
  function msgsOn() { return ticks()[10] === true; }
  function who() { try { return String((window.FSD && window.FSD.me && window.FSD.me.uid) || ''); } catch (e) { return ''; } }
  // kept 10 minutes in this tab, for this account only; a failed or signed-out answer is never kept
  function check() {
    try { var k = JSON.parse(sessionStorage.getItem('averages_ask_ok') || 'null'); if (k && Date.now() - k.at < 600000 && k.who === who() && typeof k.feat === 'boolean') { FEAT = k.feat; return Promise.resolve(k.ok); } } catch (e) { /* none */ }
    var j = function (p) { return fetch(API + p, { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    return Promise.all([window.avFeatures ? window.avFeatures() : j('/config/features'), j('/billing/status')]).then(function (r) {
      var f = r[0] && r[0].features, b = r[1];
      FEAT = !!(f && f['ai-ask']);
      var ok = !!(FEAT && b && (b.plus === true || b.enabled === false));
      if (r[0] && r[1]) try { sessionStorage.setItem('averages_ask_ok', JSON.stringify({ ok: ok, feat: FEAT, at: Date.now(), who: who() })); } catch (e) { /* storage off */ }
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
  var I_HIST = ic('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/>');
  var I_EDIT = ic('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>');
  var I_CHAT = ic('<path d="M20 12.5a7.5 7.5 0 0 1-11 6.6L4 20l1-4.4A7.5 7.5 0 1 1 20 12.5z"/>');
  var I_FIND = ic('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>');
  var I_DEL = ic('<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>');
  var I_COPY = ic('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9"/>', 2);

  var CSS = [
    '.ask-btn{position:relative;display:inline-grid;place-items:center;width:34px;height:34px;border:0;border-radius:10px;background:none;color:var(--ink-2);cursor:pointer;flex:none}',
    '.ask-btn[hidden]{display:none}.ask-btn:hover,.ask-btn[aria-expanded=true]{background:var(--inner);color:var(--ink)}',
    '.ask-btn:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    'body.ask-on .ask-btn{display:none}',
    // the Ask A.I. page: the top bar's quick shortcuts make way for what Ask A.I. is doing right now
    'body.ask-on .qbox .quick{display:none!important}',
    '.ask-stat{display:none;align-items:center;gap:8px;height:36px;max-width:min(300px,45vw);padding:0 14px;border-radius:999px;background:var(--inner);color:var(--ink-2);font-size:13px;font-weight:800;white-space:nowrap}',
    'body.ask-on .ask-stat{display:inline-flex}',
    '.ask-stat span{overflow:hidden;text-overflow:ellipsis}',
    '.ask-stat code{font:700 12.5px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--ink)}',
    // the mascot: still and grey when ready; while it works, the one A.I. search shows while it waits (the logo's
    // red, #E5484D, with the loading logo's #FF7A50 glow sweeping up through it). Reduced motion blinks; Potato mode stays still.
    '.ask-stat i{flex:none;width:20px;height:20px;background:var(--muted);-webkit-mask:url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill-rule=%27evenodd%27 d=%27M12 2.5c.8 0 1.5.5 1.8 1.2l6.9 16.1a1.6 1.6 0 0 1-1.5 2.2h-2.4a1.6 1.6 0 0 1-1.5-1l-1-2.6H9.7l-1 2.6a1.6 1.6 0 0 1-1.5 1H4.8a1.6 1.6 0 0 1-1.5-2.2l6.9-16.1c.3-.7 1-1.2 1.8-1.2zM10.35 10.6a.95.95 0 0 1 .95.95v1.5a.95.95 0 0 1-1.9 0v-1.5a.95.95 0 0 1 .95-.95zM13.65 10.6a.95.95 0 0 1 .95.95v1.5a.95.95 0 0 1-1.9 0v-1.5a.95.95 0 0 1 .95-.95z%27/%3E%3C/svg%3E\") center/contain no-repeat;mask:url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill-rule=%27evenodd%27 d=%27M12 2.5c.8 0 1.5.5 1.8 1.2l6.9 16.1a1.6 1.6 0 0 1-1.5 2.2h-2.4a1.6 1.6 0 0 1-1.5-1l-1-2.6H9.7l-1 2.6a1.6 1.6 0 0 1-1.5 1H4.8a1.6 1.6 0 0 1-1.5-2.2l6.9-16.1c.3-.7 1-1.2 1.8-1.2zM10.35 10.6a.95.95 0 0 1 .95.95v1.5a.95.95 0 0 1-1.9 0v-1.5a.95.95 0 0 1 .95-.95zM13.65 10.6a.95.95 0 0 1 .95.95v1.5a.95.95 0 0 1-1.9 0v-1.5a.95.95 0 0 1 .95-.95z%27/%3E%3C/svg%3E\") center/contain no-repeat}',
    '.ask-stat.busy i{background:linear-gradient(to top,#E5484D 0%,#E5484D 30%,#FF7A50 45%,#FFB08F 50%,#FF7A50 55%,#E5484D 70%,#E5484D 100%) 0 0/100% 300% no-repeat;animation:askUp 1.2s cubic-bezier(.45,0,.35,1) infinite}',
    '@keyframes askUp{from{background-position:0 0}to{background-position:0 100%}}',
    '@keyframes askBlink{0%,100%{opacity:1}50%{opacity:.35}}',
    '@media (prefers-reduced-motion:reduce){.ask-stat.busy i{animation:askBlink 1.4s ease-in-out infinite;background:#E5484D}}',
    'body.potato-mode .ask-stat.busy i{animation:none;background:#E5484D}',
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
    // the words of an answer read a little larger on the page; what's laid out under them is averages-ask-view.js's
    '.ask-pg .ask-a{font-size:15.5px;gap:14px}.ask-body{display:grid;gap:10px}.ask-pg .ask-body{gap:14px}.ask-pg .ask-body.laid>p[data-no-t]{font-size:17px;line-height:1.5}',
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
    'button.ask-li{width:100%;border:0;font:inherit;text-align:left;cursor:pointer}.ask-li.ask-ex b{text-decoration:none}.ask-li.ask-ex.off{opacity:.7}',
    '.ask-li.ask-ex:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '.ask-li:hover{background:var(--inner)}',
    '.ask-li .ask-ic,.ask-card .ask-ic{grid-row:span 2;align-self:center;width:30px;height:30px;padding:0;margin:0;border-radius:8px;display:flex;align-items:center;justify-content:center;line-height:0;background:var(--inner);color:var(--ink-2)}',
    '.ask-ic.ask-face{position:relative;overflow:hidden}.ask-ic.ask-face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
    '.ask-li .ask-ic svg,.ask-card .ask-ic svg{width:16px;height:16px;display:block;margin:0;flex:none}',
    '.ask-li .ask-ic.ask-fi,.ask-card .ask-ic.ask-fi{background:none}.ask-li .ask-ic.ask-fi svg,.ask-card .ask-ic.ask-fi svg{width:26px;height:26px}',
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
    // every dropdown points right when shut and down when open
    '.ask-sh[aria-expanded=true] .cv{transform:rotate(90deg)}',
    '.ask-sl{border-radius:14px;box-shadow:inset 0 0 0 1.5px var(--inner);overflow:hidden}',
    '.ask-sl[hidden]{display:none}',
    '.ask-si + .ask-si{border-top:1.5px solid var(--inner)}',
    '.ask-sr{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--ink-2);font:inherit;text-align:left;padding:10px 14px;cursor:pointer}',
    '.ask-sr .tt{flex:1;min-width:0}',
    '.ask-sr[aria-expanded=true] .cv{transform:rotate(90deg)}',
    '.ask-sr[disabled]{cursor:default}.ask-sr[disabled] .cv{visibility:hidden}',
    '.ask-sr .ok{display:grid;place-items:center;width:14px;height:14px;flex:none;color:var(--muted)}.ask-sr .ok svg{width:14px;height:14px}',
    '.ask-sd{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:0 14px 14px}.ask-sd>*{min-width:0}',
    '.ask-sd[hidden]{display:none}',
    '.ask-sd .run{padding:10px 12px;border-radius:10px;background:var(--panel);font:600 12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--ink);white-space:pre}',
    // a step's commands, colored like a terminal: the prompt gray, the command blue, what's passed to it green
    '.ask-sd .run{max-height:240px;overflow:auto;display:grid;grid-template-columns:2ch 1fr}.ask-sd .run .cmds{grid-column:2;min-width:max-content}.ask-sd .run .ln{display:block}.ask-sd .run .pr{grid-column:1;position:sticky;top:0;align-self:start}',
    '.ask-sd .run .pr{color:var(--muted)}.ask-sd .run .cm{color:#1a66d6}.ask-sd .run .ar{color:#2c7a36}',
    'html[data-theme="dark"] .ask-sd .run .cm{color:#6cb6ff}html[data-theme="dark"] .ask-sd .run .ar{color:#a3d877}',
    // under an answer, shown on hover: copy it, the tokens it used, when it was written
    '.ask-ft{display:flex;align-items:center;gap:10px;min-height:24px;font-size:12.5px;font-weight:600;color:var(--muted);opacity:0;transition:opacity .15s}',
    '.ask-a:hover .ask-ft,.ask-ft:focus-within{opacity:1}@media (hover:none){.ask-ft{opacity:1}}',
    '.ask-cp{border:0;background:none;color:inherit;padding:3px;border-radius:6px;cursor:pointer;display:grid;place-items:center}.ask-cp:hover{color:var(--ink);background:var(--panel)}.ask-cp svg{width:16px;height:16px}',
    '.ask-sd .outs{display:grid;gap:3px;padding:0 2px;font:600 12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--muted);white-space:pre;overflow-x:auto}',
    // a refusal from the API stands out: red, in light and dark
    '.ask-sd .outs .deny{color:#c4281c}html[data-theme="dark"] .ask-sd .outs .deny{color:#ff7b72}',
    // the API's reply to each command, as it came: one row a command, opened to read the whole of it
    '.ask-rs{display:grid;gap:2px;min-width:0}',
    '.ask-rp{min-width:0;font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
    '.ask-rp>summary{display:flex;gap:8px;align-items:baseline;padding:2px 2px;cursor:pointer;color:var(--ink-2);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;list-style:none}.ask-rp>summary::-webkit-details-marker{display:none}',
    '.ask-rp>summary .st{flex:none;color:#2c7a36}.ask-rp>summary .st.bad{color:#c4281c}.ask-rp>summary .c{min-width:0;overflow:hidden;text-overflow:ellipsis}.ask-rp>summary:hover .c{color:var(--ink)}',
    'html[data-theme="dark"] .ask-rp>summary .st{color:#a3d877}html[data-theme="dark"] .ask-rp>summary .st.bad{color:#ff7b72}',
    '.ask-rp pre{margin:4px 0 8px;padding:10px 12px;border-radius:10px;background:var(--panel);max-height:320px;overflow:auto;white-space:pre;color:var(--ink)}',
    '.ask-rp small{display:block;padding:0 2px 8px;color:var(--muted)}',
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
    '.ask-note{position:relative;padding:0 28px}',
    '.ask-uw{position:absolute;right:0;top:50%;transform:translateY(-50%);display:flex}',
    '.ask-uw[hidden]{display:none}',
    '.ask-ub{width:24px;height:24px;border:0;border-radius:8px;background:none;color:var(--muted);display:grid;place-items:center;cursor:default;padding:0}',
    '.ask-ub:hover,.ask-uw:focus-within .ask-ub{background:var(--inner)}',
    '.ask-ub:focus-visible{outline:2px solid var(--focus,var(--accent));outline-offset:2px}',
    '.ask-ub svg{transform:rotate(-90deg)}',
    '.ask-ub svg.inf{transform:none;color:var(--ink)}',
    '.ask-ub .tk{stroke:var(--inner)}.ask-ub:hover .tk,.ask-uw:focus-within .ask-ub .tk{stroke:color-mix(in srgb,var(--ink) 18%,transparent)}',
    '.ask-ub .fl{stroke:var(--series,#3e64b0)}.ask-up .bar i{background:var(--series,#3e64b0)}',
    '.ask-uw.out .ask-ub .fl{stroke:var(--bad,#a12d28)}.ask-uw.out .ask-up .bar i{background:var(--bad,#a12d28)}',
    '.ask-up{display:none;font-weight:400;position:absolute;right:-4px;bottom:calc(100% + 8px);width:288px;max-width:calc(100vw - 48px);box-sizing:border-box;padding:12px 16px 16px;border-radius:14px;background:var(--sheet);color:var(--ink);box-shadow:var(--pop-shadow,0 16px 40px rgba(20,21,31,.18)),inset 0 0 0 1px var(--inner);text-align:left;z-index:5}',
    '.ask-uw:hover .ask-up,.ask-uw:focus-within .ask-up{display:block}',
    '.ask-up::after{content:"";position:absolute;left:0;right:0;top:100%;height:8px}',
    '.ask-up .h{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:600;color:var(--muted);margin-bottom:12px}',
    '.ask-up .h a{color:var(--ink);text-decoration:none;font-weight:700}.ask-up .h a:hover{text-decoration:underline}',
    '.ask-up .r{display:flex;align-items:baseline;gap:8px;font-size:13px}',
    '.ask-up .r b{flex:1;font-weight:700}.ask-up .r .rs{color:var(--muted);font-weight:600}.ask-up .r .pc{font-weight:700;font-variant-numeric:tabular-nums}',
    '.ask-up .bar{display:block;height:4px;border-radius:2px;background:var(--inner);margin-top:8px;overflow:hidden}',
    '.ask-up .bar i{display:block;height:100%;border-radius:2px}',
    '.ask-up .sm{display:block;margin-top:8px;font-size:12px;font-weight:600;color:var(--muted)}',
    '.ask-note{flex:none;margin:0 12px 10px;text-align:center;font-size:12px;font-weight:700;color:var(--muted)}',
    '.ask-pg{position:absolute;z-index:20;display:flex;flex-direction:column;background:var(--frame,var(--sheet));color:var(--ink)}',
    '.ask-pg .ask-log{padding:20px max(16px,calc((100% - 760px)/2)) 8px}',
    '.ask-pg .ask-f,.ask-pg .ask-note{width:min(760px,calc(100% - 32px));margin-left:auto;margin-right:auto;box-sizing:border-box}',
    '.ask-pg .ask-bar{padding:10px 16px 0}',
    '#side .nav a#sideAsk[hidden]{display:none}',
    // chat history: a quick switcher over the chat, in the window and the page
    '.ask-ib[hidden]{display:none}.ask-ib[aria-pressed=true]{background:var(--inner);color:var(--ink)}',
    '.ask-pop,.ask-pg{isolation:isolate}',
    '.ask-qs{position:absolute;inset:0;z-index:5;display:flex;justify-content:center;align-items:flex-start;padding:48px 12px 12px;background:rgba(10,10,15,.32);border-radius:inherit;animation:askFade .14s ease-out}',
    '.ask-qs[hidden]{display:none}.ask-pg .ask-qs{padding:44px 16px 16px}',
    '@keyframes askFade{from{opacity:0}}',
    '.ask-qb{width:100%;max-height:100%;min-height:0;display:flex;flex-direction:column;border-radius:16px;background:var(--sheet);color:var(--ink);box-shadow:var(--pop-shadow,0 16px 40px rgba(20,21,31,.18)),inset 0 0 0 1px var(--inner);overflow:hidden}',
    '.ask-pg .ask-qb{width:min(780px,100%);max-height:min(560px,100%)}',
    '.ask-qi{flex:none;display:flex;align-items:center;gap:10px;height:52px;padding:0 14px 0 16px;border-bottom:1px solid var(--inner);color:var(--muted)}',
    '.ask-qi svg{flex:none;width:18px;height:18px}',
    '.ask-qi input{flex:1;min-width:0;height:100%;border:0;background:none;color:var(--ink);font:inherit;font-size:15px;font-weight:600;outline:0;padding:0}',
    '.ask-qi input::-webkit-search-cancel-button{display:none}',
    '.ask-qs kbd{display:inline-block;padding:1px 6px;border-radius:5px;box-shadow:inset 0 0 0 1px var(--inner);color:var(--ink-2);font:inherit;font-size:11px;font-weight:800;line-height:16px;white-space:nowrap}',
    '.ask-qm{flex:1;min-height:0;display:flex}',
    '.ask-pg .ask-qm{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}',
    '.ask-hl{flex:1;min-height:0;max-height:100%;overflow:auto;padding:6px;display:flex;flex-direction:column;gap:1px;overscroll-behavior:contain}',
    '.ask-pop .ask-hl{min-height:120px}',
    '.ask-hg{font-size:12px;font-weight:800;color:var(--muted);margin:10px 10px 2px}.ask-hg:first-child{margin-top:4px}',
    '.ask-qr{flex:none;display:flex;align-items:center;gap:6px;min-height:44px;padding:6px 6px 6px 12px;border-radius:10px;cursor:pointer}',
    '.ask-qr.sel{background:var(--inner);background:color-mix(in srgb,var(--accent) 14%,transparent)}.ask-qr.sel .ask-qt b,.ask-qr.cur .ask-qt b{color:var(--accent)}',
    '.ask-qr.ask{cursor:default;background:var(--inner)}',
    '.ask-qt{flex:1;min-width:0;display:grid;gap:1px}',
    '.ask-qt b{font-size:13.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ask-qt i{font-style:normal;font-size:12.5px;font-weight:600;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ask-qt small{font-size:11.5px;font-weight:700;color:var(--muted)}',
    '.ask-qw{flex:none;font-size:11.5px;font-weight:700;color:var(--muted);padding-right:6px}',
    '.ask-qs mark{background:none;color:var(--accent);text-decoration:underline;text-underline-offset:2px}',
    '.ask-qr .ask-ib{width:28px;height:28px;display:none}.ask-qr:hover .ask-ib{display:grid}.ask-qr:hover .ask-qw{display:none}',
    '@media (hover:none){.ask-qr.sel .ask-ib{display:grid}.ask-qr.sel .ask-qw{display:none}}',
    '.ask-qr input{flex:1;min-width:0;height:32px;margin:0 4px 0 -6px;border:0;border-radius:8px;background:var(--sheet);color:var(--ink);padding:0 10px;font:inherit;font-size:13.5px;font-weight:700;box-shadow:inset 0 0 0 2px var(--accent)}',
    '.ask-qp{min-width:0;overflow:auto;border-left:1px solid var(--inner);padding:14px 16px;display:flex;flex-direction:column;gap:10px;background:var(--panel,var(--inner))}',
    '.ask-qp:empty{display:none}',
    '.ask-qpm{font-size:12px;font-weight:800;color:var(--muted)}',
    '.ask-qpu{align-self:flex-end;max-width:88%;padding:8px 12px;border-radius:14px;background:var(--sheet);font-size:13px;font-weight:700;overflow-wrap:anywhere}',
    '.ask-qpa{font-size:13px;line-height:1.5;color:var(--ink);overflow-wrap:anywhere}',
    '.ask-qf{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;padding:8px 8px 8px 14px;border-top:1px solid var(--inner);font-size:11.5px;font-weight:700;color:var(--muted)}',
    '.ask-qf kbd{margin-right:4px}.ask-pop .ask-qf{gap:4px 10px;font-size:11px;padding-left:12px}',
    '.ask-qf .ask-hb{margin-left:auto;height:26px;padding:0 8px;font-size:11.5px}.ask-qf .ask-hb[hidden]{display:none}',
    '.ask-hb{flex:none;height:30px;padding:0 10px;border:0;border-radius:9px;background:none;color:var(--ink-2);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap}',
    '.ask-hb:hover{background:var(--sheet);color:var(--ink)}.ask-hb.dng{color:#d33a3f}.ask-hb:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '.ask-hq{flex:1;min-width:0;font-size:13px;font-weight:800;color:var(--ink)}',
    '.ask-he{margin:auto;text-align:center;color:var(--muted);font-size:13.5px;font-weight:700;padding:20px;display:grid;gap:4px}.ask-he small{font-size:12px}',
    // a chat opened from a search: the message that matched, for a moment
    '.av-chat-ic{flex:none;width:22px;height:22px;margin:0 7px;display:grid;place-items:center;color:var(--ink-2)}.av-chat-ic svg{width:20px;height:20px}',
    '.ask-flash{animation:askFlash 1.8s ease-out}.ask-a.ask-flash{border-radius:12px}',
    '@keyframes askFlash{0%,45%{background:color-mix(in srgb,var(--accent) 14%,transparent);box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 14%,transparent)}100%{background:transparent;box-shadow:0 0 0 6px transparent}}',
    'body.potato-mode .ask-qs,body.potato-mode .ask-flash{animation:none}',
    '@media (prefers-reduced-motion:reduce){.ask-qs,.ask-flash{animation:none}}',
    '.ask-old{align-self:center;margin:0;padding:6px 12px;border-radius:999px;background:var(--inner);font-size:12.5px;font-weight:700;color:var(--muted);text-align:center}',
  ].join('');

  // ---------- today's allowance, in neurons (Workers AI's unit), as the last answer reported it ----------
  // kept on this device for Settings > A.I. Models > Ask A.I.: just the numbers and the day (UTC, when the API resets them)
  function fmtN(n) { n = Number(n) || 0; return n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString(); }
  function saveDay(nr) { LS.set('averages_ask_day', JSON.stringify({ day: new Date().toISOString().slice(0, 10), pct: nr.pct, left: nr.left, limit: nr.limit, unlimited: !!nr.unlimited, who: who() })); showLeft(); }
  // the Averages.io school has no daily limit (the API says so): Twemoji's infinity sign (without its blue circle) instead of the ring
  var INF = '<svg class="inf" width="20" height="10" viewBox="3.2 10.8 29.6 14.4" aria-hidden="true"><path fill="currentColor" d="M25.565 11.295c-2.116 0-4.195 1.322-5.799 2.712.609.669 1.021 1.198 1.147 1.364.172.227.423.534.733.882 1.236-1.084 2.689-2.044 3.919-2.044 2.09 0 3.79 1.7 3.79 3.79s-1.7 3.79-3.79 3.79c-2.337 0-5.484-3.456-6.402-4.668-.45-.596-4.521-5.826-8.729-5.826-3.697 0-6.705 3.008-6.705 6.705s3.008 6.704 6.705 6.704c2.055 0 4.073-1.248 5.657-2.594-.67-.726-1.122-1.307-1.255-1.483-.151-.199-.366-.462-.624-.757-1.204 1.032-2.594 1.919-3.778 1.919-2.09 0-3.79-1.7-3.79-3.79s1.7-3.79 3.79-3.79c2.338 0 5.484 3.456 6.402 4.668.45.596 4.521 5.826 8.729 5.826 3.697 0 6.704-3.007 6.704-6.704.001-3.696-3.006-6.704-6.704-6.704z"/></svg>';
  // next to the send button (the window and the page): a ring of today's share used; hovering or focusing it shows the
  // daily limit, when it resets (midnight UTC, in the student's own time) and how many neurons are left
  var RING_C = 2 * Math.PI * 8;
  var USAGE = '<span class="ask-uw" hidden><button type="button" class="ask-ub">' +
    '<svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><circle class="tk" cx="10" cy="10" r="8" fill="none" stroke-width="3"/>' +
    '<circle class="fl" cx="10" cy="10" r="8" fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 ' + RING_C.toFixed(2) + '" visibility="hidden"/></svg></button>' +
    '<span class="ask-up" role="tooltip"></span></span>';
  var upN = 0;
  // the limit resets at midnight UTC every day, so it's the same local time each day: "Resets 4 PM daily"
  function resetLabel() {
    var d = new Date(), at = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)), z = window.averagesManualTimeZone && window.averagesManualTimeZone();
    var o = { hour: 'numeric', minute: '2-digit' }, s;
    if (window.FSX && window.FSX.h24 && window.FSX.h24()) o.hourCycle = 'h23';   // Settings > Appearance > Time
    if (z) o.timeZone = z;
    try { s = at.toLocaleTimeString(window.AvI18n ? window.AvI18n.locale : 'en-US', o); } catch (e) { s = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
    // on a 12-hour clock a whole hour reads "4 PM", not "4:00 PM"; 24-hour clocks keep "16:00"
    return s.replace(/:00(?=\s*[^\d\s:]+$)/, '');
  }
  function showLeft() {
    var d = usageToday();
    [].forEach.call(document.querySelectorAll('.ask-uw'), function (w) {
      if (!d) { w.hidden = true; return; }
      var tip0 = w.querySelector('.ask-up'), btn0 = w.querySelector('.ask-ub'), ring = btn0.querySelector('svg:not(.inf)'), inf = btn0.querySelector('svg.inf');
      if (!tip0.id) tip0.id = 'ask-up-' + (++upN);
      if (d.unlimited) {
        w.hidden = false; w.classList.remove('out'); w.classList.add('unl');
        if (ring) ring.style.display = 'none';
        if (!inf) btn0.insertAdjacentHTML('beforeend', INF);
        btn0.setAttribute('aria-describedby', tip0.id);
        btn0.setAttribute('aria-label', t('Ask A.I. usage') + ': ' + t('no daily limit'));
        tip0.innerHTML = '<span class="h"><span>' + esc(t('Ask A.I. usage')) + '</span><a href="/settings?section=ai&amp;model=ask-ai">' + esc(t('Settings')) + ' &rarr;</a></span>' +
          '<span class="r"><b>' + esc(t('No daily limit')) + '</b><span class="pc">&infin;</span></span>' +
          '<span class="sm">' + esc(t('Your school has unlimited Ask A.I.')) + '</span>';
        return;
      }
      w.classList.remove('unl');
      if (inf) inf.remove();
      if (ring) ring.style.display = '';
      var limit = Number(d.limit) || 0, left = Math.max(0, Number(d.left) || 0);
      var pct = typeof d.pct === 'number' ? d.pct : limit ? ((limit - left) / limit) * 100 : 0;
      pct = Math.max(0, Math.min(100, pct));
      var shown = Math.round(pct), out = left <= 0;
      w.hidden = false; w.classList.toggle('out', out);
      w.querySelector('.fl').setAttribute('stroke-dasharray', (RING_C * pct / 100).toFixed(2) + ' ' + RING_C.toFixed(2));
      // nothing used: no arc at all (its round caps would still draw a dot)
      w.querySelector('.fl').setAttribute('visibility', pct > 0 ? 'visible' : 'hidden');
      var tip = w.querySelector('.ask-up'), btn = w.querySelector('.ask-ub');
      if (!tip.id) tip.id = 'ask-up-' + (++upN);
      btn.setAttribute('aria-describedby', tip.id);
      btn.setAttribute('aria-label', t('Ask A.I. usage') + ': ' + shown + '% ' + t('used today'));
      tip.innerHTML = '<span class="h"><span>' + esc(t('Ask A.I. usage')) + '</span><a href="/settings?section=ai&amp;model=ask-ai">' + esc(t('Settings')) + ' &rarr;</a></span>' +
        '<span class="r"><b>' + esc(t('Daily limit')) + '</b><span class="rs">' + esc(t('Resets ' + resetLabel() + ' daily')) + '</span><span class="pc">' + shown + '%</span></span>' +
        '<span class="bar"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
        '<span class="sm">' + (out ? esc(t('All used for today')) : esc(t((left % 1 ? fmtN(left) : String(left)) + ' of ' + Math.round(limit) + ' neurons left'))) + '</span>';
    });
  }
  // what the API says is left today, before the first question (and when the window opens)
  function loadLeft() {
    if (!on()) return;
    fetch(API + '/ai/usage', { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (u) { if (u && (u.unlimited || typeof u.left === 'number')) saveDay(u); }).catch(function () { /* stays as it was */ });
  }
  function usageToday() {
    try { var d = JSON.parse(LS.get('averages_ask_day') || 'null'); if (d && d.day === new Date().toISOString().slice(0, 10) && d.who === who()) return d; } catch (e) { /* none */ }
    return null;
  }

  // ---------- chat history and on-device prep: one setting, in the Averages app on a computer only ----------
  var LABS_KEY = 'averages_ask_labs';
  /** Running as the Averages app installed on a computer (not a browser tab, not a phone). */
  function webApp() { try { return !!(window.AVI && window.AVI.installed && window.AVI.installed()); } catch (e) { return false; } }
  function labsWanted() { return LS.get(LABS_KEY) === '1'; }
  /** Both on: the setting, the app, and Ask A.I. itself (Plus, authorized, not Incognito). */
  function labsOn() { return labsWanted() && webApp() && on(); }

  // Saved chats: this browser's IndexedDB only, one record a chat, filed by the student's Schoology id
  var HDB = 'averages_ask_history', hdbP = null;
  function hdb() {
    if (hdbP) return hdbP;
    hdbP = new Promise(function (yes, no) {
      if (!window.indexedDB) { no(new Error('no_storage')); return; }
      var r;
      try { r = indexedDB.open(HDB, 1); } catch (e) { no(e); return; }
      r.onupgradeneeded = function () { var st = r.result.createObjectStore('chats', { keyPath: 'id' }); st.createIndex('uid', 'uid'); };
      // sign-out deletes the database: this page lets go of it at once, so the delete isn't held up
      r.onsuccess = function () { var d = r.result; d.onversionchange = function () { d.close(); hdbP = null; }; yes(d); };
      r.onerror = function () { no(r.error || new Error('open_failed')); };
      r.onblocked = function () { no(new Error('blocked')); };
    });
    hdbP.catch(function () { hdbP = null; });
    return hdbP;
  }
  function hTx(mode, fn) {
    return hdb().then(function (d) {
      return new Promise(function (yes, no) {
        var tx = d.transaction('chats', mode), st = tx.objectStore('chats'), out = { v: undefined };
        fn(st, out);
        tx.oncomplete = function () { yes(out.v); };
        tx.onerror = tx.onabort = function () { no(tx.error || new Error('tx_failed')); };
      });
    });
  }
  // every one of this student's chats (or everyone's, for the clean-up), newest first
  function hEach(st, uid, each) {
    var rq = uid ? st.index('uid').openCursor(IDBKeyRange.only(uid)) : st.openCursor();
    rq.onsuccess = function () { var c = rq.result; if (c) { each(c); c.continue(); } };
  }
  var H = {
    all: function () {
      var me = who(); if (!me) return Promise.resolve([]);
      return hTx('readonly', function (st, out) { out.v = []; hEach(st, me, function (c) { out.v.push(c.value); }); })
        .then(function (l) { return (l || []).sort(function (a, b) { return (b.up || 0) - (a.up || 0); }); });
    },
    get: function (id) {
      var me = who();
      return hTx('readonly', function (st, out) { var rq = st.get(id); rq.onsuccess = function () { out.v = rq.result && rq.result.uid === me ? rq.result : null; }; });
    },
    put: function (c) { return hTx('readwrite', function (st) { st.put(c); }); },
    del: function (id) { var me = who(); return hTx('readwrite', function (st) { var rq = st.get(id); rq.onsuccess = function () { if (rq.result && rq.result.uid === me) st.delete(id); }; }); },
    /** This student's chats, all gone. */
    clear: function () { var me = who(); if (!me) return Promise.resolve(); return hTx('readwrite', function (st) { hEach(st, me, function (c) { c.delete(); }); }); },
    /** Chats of anyone but the student signed in now (another student used this computer before): deleted. */
    purgeOthers: function () {
      var me = who(); if (!me || !window.indexedDB) return Promise.resolve(0);
      return hTx('readwrite', function (st, out) { out.v = 0; hEach(st, '', function (c) { if (c.value.uid !== me) { c.delete(); out.v++; } }); });
    },
    /** The whole database (Incognito: nothing is kept). */
    drop: function () { hdbP = null; try { if (window.indexedDB) indexedDB.deleteDatabase(HDB); } catch (e) { /* storage off */ } return Promise.resolve(); },
  };
  // a saved answer: what it said and linked to, nothing it read (the steps, with their Schoology replies, aren't kept)
  function slimRef(r) { r = r || {}; var o = { title: String(r.title || '').slice(0, 300), href: String(r.href || '').slice(0, 600), sub: String(r.sub || '').slice(0, 300), kind: String(r.kind || '').slice(0, 30) }; if (r.type) o.type = String(r.type).slice(0, 30); return o; }
  function slim(res) {
    return {
      parts: (res.parts || []).slice(0, 80).map(function (p) { var o = { text: String(p.text || '').slice(0, 4000), sources: (p.sources || []).slice(0, 8).map(slimRef) }; if (p.item) o.item = true; return o; }),
      refs: (res.refs || []).slice(0, 40).map(slimRef),
      neurons: res.neurons ? { question: Number(res.neurons.question) || 0, unlimited: !!res.neurons.unlimited } : null,
    };
  }
  var MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function clock(at) { try { return new Date(at).toLocaleTimeString(window.AvI18n ? window.AvI18n.locale : 'en-US', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
  function dayLabel(at) { var d = new Date(at), n = new Date(); return MON3[d.getMonth()] + ' ' + d.getDate() + (d.getFullYear() !== n.getFullYear() ? ', ' + d.getFullYear() : ''); }
  function sod(ms) { var d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
  /** Today, Yesterday, Previous 7 days, Previous 30 days, then by month. */
  function groupOf(at) {
    var t0 = sod(Date.now()), d = sod(at), days = Math.round((t0 - d) / 864e5);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return 'Previous 7 days';
    if (days < 30) return 'Previous 30 days';
    var x = new Date(at); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][x.getMonth()] + (x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : '');
  }
  function titleOf(q) { var s = String(q || '').replace(/\s+/g, ' ').trim(); return s.length > 70 ? s.slice(0, 67).replace(/\s+\S*$/, '') + '…' : s; }

  // On-device prep: what A.I. search finds for the question, as rows ("Quiz 1 · Algebra 2A · Due Fri")
  var PREP_MS = 3000;
  // the searches whose finds are things the API can check (classes and assignments) and the box each needs
  var PREP_TOOLS = { find_work: 'assignments', find_grades: 'courses' };
  // a follow-up ("and in bio?", "the first one") needs the chat before it, which the on-device search doesn't see
  function followUpish(q) { var x = String(q || '').trim(); return x.split(/\s+/).length <= 3 || /\b(it|its|it's|that|this|those|these|them|they|the (?:first|last|other|next|second|third) one|what about|how about|and|also|instead)\b/i.test(x); }
  function className(id) { var C = (window.FSD && window.FSD.C) || {}, c = C[id]; return c ? String(c.origName || c.name || '') : ''; }
  function shownName(id) { var C = (window.FSD && window.FSD.C) || {}, c = C[id]; return c ? String(c.name || '') : ''; }
  /** The items in A.I. search's result rows, as the API knows them: Schoology's own class names, not ones renamed here. */
  // grades: without "Read your grades" ticked, only each item's title and class go (no scores, no letter grades)
  function prepRows(html, grades) {
    var box = document.createElement('div'), out = [];
    box.innerHTML = (html || []).join('');
    [].forEach.call(box.querySelectorAll('.av-ai-r'), function (b) {
      var go = String(b.getAttribute('data-go') || ''), cm = /[?&]course=([^&#]+)/.exec(go), am = /[?&]a=([^&#]+)/.exec(go);
      var title = ((b.querySelector('b') || {}).textContent || '').trim(), sub = ((b.querySelector('small') || {}).textContent || '').trim();
      if (!title) return;
      var id = cm ? decodeURIComponent(cm[1]) : '', cls = id ? className(id) : '', shownAs = id ? shownName(id) : '';
      // the line under it starts with the class as it's shown here: said once, by its Schoology name
      if (shownAs && sub.indexOf(shownAs) === 0) sub = sub.slice(shownAs.length).replace(/^\s*·\s*/, '');
      if (!grades) sub = '';
      // a class's own row (its grade): its Schoology name; an assignment's: its title, then its class
      var row = cm && !am && /course-hub/.test(go) && cls ? cls + (sub ? ' · ' + sub : '') : title + (cls ? ' · ' + cls : '') + (sub ? ' · ' + sub : '');
      out.push(row.slice(0, 590));
    });
    return out;
  }
  function callLine(c) {
    var a = c.args || {};
    return c.name + Object.keys(a).filter(function (k) { return a[k] !== '' && a[k] != null && a[k] !== 'any'; }).map(function (k) { return ' ' + k + '=' + JSON.stringify(a[k]); }).join('');
  }
  /** The rows for a question, or null when it goes to the server as before. Never waits more than PREP_MS. */
  function prep(text, hist, boxes) {
    if (!labsOn() || !window.AvAI || typeof window.AvAI.loaded !== 'function' || !window.AvAI.loaded()) return Promise.resolve(null);
    if ((hist && hist.length && followUpish(text)) || boxes.indexOf('courses') < 0) return Promise.resolve(null);
    var timer, t0 = Date.now();
    var late = new Promise(function (yes) { timer = setTimeout(function () { yes(null); }, PREP_MS); });
    var work = Promise.resolve().then(function () { return window.AvAI.ask(text); }).then(function (r) {
      if (!r || r.kind !== 'call') return null;
      var calls = r.calls && r.calls.length ? r.calls : [{ name: r.name, args: r.args }];
      if (calls.length !== 1) return null;   // two questions in one: the server's lookups handle that
      var c = calls[0], a = c.args || {}, need = PREP_TOOLS[c.name];
      if (!need || boxes.indexOf(need) < 0) return null;
      // grades need the grades box, and the GPA is worked out by the server's lookup
      if (c.name === 'find_grades' && (boxes.indexOf('grades') < 0 || String(a.show || '').toLowerCase() === 'gpa')) return null;
      var out = window.AvAI.run(c, text);
      if (!out || out.go || out.words != null) return null;
      var rows = prepRows(out.rows, boxes.indexOf('grades') >= 0).slice(0, 20);
      if (!rows.length) return null;
      var titles = rows.slice(0, 5).map(function (x) { return x.split(' · ')[0]; });
      return { rows: rows, step: { title: 'Searched on this device', run: '', out: [
        'A.I. search on this device: ' + callLine(c) + ' (' + Math.max(1, Date.now() - t0) + ' ms)',
        'Found ' + rows.length + (rows.length === 1 ? ' item' : ' items') + ': ' + titles.join(', ') + (rows.length > 5 ? ', …' : ''),
      ] } };
    }).catch(function () { return null; });
    return Promise.race([work, late]).then(function (x) { clearTimeout(timer); return x; });
  }

  // ---------- one conversation (the window and the page each have one) ----------
  // what the server is doing while it works (its real steps replace these when the answer comes back)
  var ERR = {
    cooling_down: 'You\'ve used all of today\'s Ask A.I. neurons. They refill tomorrow.',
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
  var I_RIGHT = ic('<path d="m9 6 6 6-6 6"/>', 2).replace('<svg ', '<svg class="cv" ');
  var I_WORK = ic('<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2"/><path d="m9 14 2 2 4-4"/>');
  var I_CLASS = ic('<path d="M4 19V6a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h12"/>');
  var okHref = function (h) { return /^\/(?!\/)|^https:\/\//.test(String(h || '')); };
  var I_PERSON = ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'), I_CAL = ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>');
  var iconOf = function (k) { return k === 'class' ? I_CLASS : k === 'person' ? I_PERSON : k === 'event' ? I_CAL : I_WORK; };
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
  var TYPE_SVG = {"📁": "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 36 36\"><path fill=\"#269\" d=\"M0 29a4 4 0 0 0 4 4h24a4 4 0 0 0 4-4V12a4 4 0 0 0-4-4h-9c-3.562 0-3-5-8.438-5H4a4 4 0 0 0-4 4v22z\"/><path fill=\"#55ACEE\" d=\"M30 10h-6.562C18 10 18.562 15 15 15H6a4 4 0 0 0-4 4v10a1 1 0 1 1-2 0 4 4 0 0 0 4 4h26a4 4 0 0 0 4-4V14a4 4 0 0 0-4-4z\"/></svg>", "💬": "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 36 36\"><path fill=\"#BDDDF4\" d=\"M18 1C8.059 1 0 7.268 0 15c0 4.368 2.574 8.268 6.604 10.835C6.08 28.144 4.859 31.569 2 35c5.758-.96 9.439-3.761 11.716-6.416 1.376.262 2.805.416 4.284.416 9.941 0 18-6.268 18-14S27.941 1 18 1z\"/><circle cx=\"18\" cy=\"15\" r=\"2\" fill=\"#2A6797\"/><circle cx=\"26\" cy=\"15\" r=\"2\" fill=\"#2A6797\"/><circle cx=\"10\" cy=\"15\" r=\"2\" fill=\"#2A6797\"/></svg>", "📝": "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 36 36\"><path fill=\"#CCD6DD\" d=\"M31 32a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v28z\"/><path fill=\"#99AAB5\" d=\"M27 24a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1zm-16 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h4a1 1 0 0 1 1 1zM27 8a1 1 0 0 1-1 1H6a1 1 0 0 1 0-2h20a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H6a1 1 0 1 1 0-2h20a1 1 0 0 1 1 1z\"/><path fill=\"#66757F\" d=\"M31 6.272c-.827-.535-1.837-.579-2.521-.023l-.792.646-1.484 1.211-.1.08-2.376 1.938-11.878 9.686c-.437.357-.793 1.219-1.173 2.074-.378.85-.969 2.852-1.443 4.391-.148.25-1.065 1.846-.551 2.453.52.615 2.326.01 2.568-.076 1.626-.174 3.731-.373 4.648-.58.924-.211 1.854-.395 2.291-.752.008-.006.01-.018.017-.023l11.858-9.666.792-.646.144-.118V6.272z\"/><path fill=\"#D99E82\" d=\"M18.145 22.526s-1.274-1.881-2.117-2.553c-.672-.843-2.549-2.116-2.549-2.116-.448-.446-1.191-.48-1.629-.043-.437.438-.793 1.366-1.173 2.291-.472 1.146-1.276 4.154-1.768 5.752-.083.272.517-.45.503-.21-.01.187.027.394.074.581l-.146.159.208.067c.025.082.05.154.068.21l.159-.146c.187.047.394.084.58.074.24-.014-.483.587-.21.503 1.598-.493 4.607-1.296 5.752-1.768.924-.381 1.854-.736 2.291-1.174.439-.435.406-1.178-.043-1.627z\"/><path fill=\"#EA596E\" d=\"M25.312 4.351a2.238 2.238 0 0 0 0 3.168l3.167 3.168a2.242 2.242 0 0 0 3.168 0l3.169-3.168a2.242 2.242 0 0 0 0-3.168l-3.169-3.168a2.24 2.24 0 0 0-3.168 0l-3.167 3.168z\"/><path fill=\"#FFCC4D\" d=\"m11.849 17.815 3.17 3.17 3.165 3.166 11.881-11.879-6.337-6.336-11.879 11.879z\"/><path fill=\"#292F33\" d=\"M11.298 26.742s-2.06 1.133-2.616.576c-.557-.558.581-2.611.581-2.611s1.951.036 2.035 2.035z\"/><path fill=\"#CCD6DD\" d=\"m23.728 5.935 3.96-3.96 6.336 6.337-3.96 3.96z\"/><path fill=\"#99AAB5\" d=\"m26.103 3.558.792-.792 6.336 6.335-.792.792zM24.52 5.142l.791-.791 6.336 6.335-.792.792z\"/></svg>", "📋": "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 36 36\"><path fill=\"#C1694F\" d=\"M32 34a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h24a2 2 0 0 1 2 2v27z\"/><path fill=\"#FFF\" d=\"M29 32a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v23z\"/><path fill=\"#CCD6DD\" d=\"M25 3h-4a3 3 0 1 0-6 0h-4a2 2 0 0 0-2 2v5h18V5a2 2 0 0 0-2-2z\"/><circle cx=\"18\" cy=\"3\" r=\"2\" fill=\"#292F33\"/><path fill=\"#99AAB5\" d=\"M20 14a1 1 0 0 1-1 1h-9a1 1 0 0 1 0-2h9a1 1 0 0 1 1 1zm7 4a1 1 0 0 1-1 1H10a1 1 0 0 1 0-2h16a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H10a1 1 0 1 1 0-2h16a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1H10a1 1 0 1 1 0-2h16a1 1 0 0 1 1 1zm0 4a1 1 0 0 1-1 1h-9a1 1 0 1 1 0-2h9a1 1 0 0 1 1 1z\"/></svg>"};
  function emojiSvg(e) { try { if (typeof EMOJI_SVG !== 'undefined' && EMOJI_SVG && EMOJI_SVG[e]) return EMOJI_SVG[e]; } catch (x) { /* page without it */ } return TYPE_SVG[e] || ''; }
  function classOf(href) {
    var m = /[?&]course=([^&#]+)/.exec(String(href || '')), C = (window.FSD && window.FSD.CLASSES) || [];
    if (!m) return null; var id = decodeURIComponent(m[1]);
    for (var i = 0; i < C.length; i++) if (String(C[i].id) === id) return C[i];
    return null;
  }
  function tile(r) {
    var c = classOf(r.href), color = c && /^#[0-9a-f]{3,8}$|^rgb|^hsl/i.test(String(c.color || '')) ? String(c.color) : '';
    var pid = r.kind === 'person' && /[?&]person=([^&#]+)/.exec(String(r.href || '')), face = pid && window.FSX && window.FSX.teacherPhoto ? window.FSX.teacherPhoto({ id: decodeURIComponent(pid[1]) }) : '';
    if (face) return '<span class="ask-ic ask-face">' + iconOf('person') + '<img src="' + esc(face) + '" alt="" onerror="this.remove()"></span>';
    if (r.kind === 'person' || r.kind === 'event') return '<span class="ask-ic">' + iconOf(r.kind) + '</span>';
    // a file or course material: its file type's icon (PDF, Word, link, page…); a folder stays a folder
    if ((r.kind === 'file' || r.kind === 'material') && window.AveragesFileIcons) {
      var ty = String(r.type || ''), folder = ty === 'folder' || (!ty && /·\s*Folder\b/.test(String(r.sub || '')));
      if (!folder && ty !== 'assignment') return '<span class="ask-ic ask-fi">' + window.AveragesFileIcons.html(ty || (r.kind === 'file' ? r.title : ''), { size: 26 }) + '</span>';
    }
    var e = r.kind === 'example' ? '💬' : r.kind === 'class' ? (c && c.emoji) || '📚' : r.kind === 'file' || r.kind === 'material' ? (r.type === 'assignment' ? '📝' : '📁') : r.kind === 'message' || r.kind === 'post' ? '💬' : /\b(test|quiz|quizzes|exam|midterm|final|assessment|prueba|examen)\b/i.test(r.title) ? '📋' : /\blabs?\b|laboratory/i.test(r.title) ? '🧪' : '📝';
    var svg = emojiSvg(e) || (e === '🧪' ? TYPE_SVG['📝'] : '');
    if (!svg) return '<span class="ask-ic">' + iconOf(r.kind) + '</span>';
    return '<span class="ask-ic ask-em1"' + (color ? ' style="--c:' + esc(color) + '"' : '') + '>' + svg + '</span>';
  }
  // "What Ask A.I. can do": each row's example (Try: "…") goes into the question box when clicked, not sent
  function exampleOf(r) { var m = /^Try:\s*"(.+)"\s*$/.exec(String(r.sub || '')); return m ? m[1] : ''; }
  function card(r, cls) {
    if (r.kind === 'example') {
      var ex = exampleOf(r);
      return (ex ? '<button type="button" class="' + cls + ' ask-ex" data-ex="' + esc(ex) + '">' : '<div class="' + cls + ' ask-ex off">') + tile(r) + '<b data-no-t>' + esc(r.title) + '</b><small>' + esc(r.sub || '') + '</small>' + (ex ? '</button>' : '</div>');
    }
    // the title stays as written; the line under it (our own words: due dates, scores) follows the app's language
    // a file's card shows its type's label on hover, like the Files page
    return '<a class="' + cls + (r.kind === 'file' || r.kind === 'material' ? ' avfi-host' : '') + '" href="' + esc(r.href) + '">' + tile(r) + '<b data-no-t>' + esc(r.title) + '</b><small>' + esc(r.sub || (r.kind === 'class' ? 'Class' : r.kind === 'assignment' ? 'Assignment' : '')) + '</small></a>';
  }
  // taking the question in, picking the lookups and writing the answer are the model thinking: one plain line each, nothing to open
  function thinking(s) { return /^(Got your question|Picked what to look up|Wrote the answer)$/.test(String(s && s.title || '')); }
  /** A step's command lines, colored: `$ use find_assignments class="Spanish 2A"`. Anything else stays as it is. */
  function shellHtml(run) {
    var cmds = false;
    var body = String(run).split('\n').map(function (line) {
      var m = /^\$ (\S+)(?: ([\s\S]*))?$/.exec(line);
      if (!m) return '<span class="ln">' + esc(line) + '</span>';
      cmds = true;
      var name = m[1], rest = m[2] || '', tool = '';
      if (name === 'use') { var k = /^(\S+)(?: ([\s\S]*))?$/.exec(rest) || []; tool = k[1] || ''; rest = k[2] || ''; }
      return '<span class="ln"><span class="cm">' + esc(name) + '</span>' + (tool ? ' <span class="cm">' + esc(tool) + '</span>' : '') + (rest ? ' <span class="ar">' + esc(rest) + '</span>' : '') + '</span>';
    }).join('');
    // one $ at the top, in its own column: it moves down with the box as the commands scroll by
    return cmds ? '<span class="pr">$</span><span class="cmds">' + body + '</span>' : '<span class="cmds">' + body + '</span>';
  }
  /** What a reply is, in a few words, from the command it answers: "Listed Courses", "Access denied". */
  var REPLY_NAMES = [
    [/^(dir|cat) \/schoology\/users\/\d+\/sections\b/, 'Listed Courses'],
    [/^(dir|cat) \/schoology\/users\/\d+\/grades\b/, 'Listed Grades'],
    [/^(dir|cat) \/schoology\/users\/\d+\/events\b/, 'Listed Calendar'],
    [/^(dir|cat) \/schoology\/users\/\d+$/, 'Read Profile'],
    [/^cat \/schoology\/sections\/\d+\/assignments\/\d+/, 'Read Assignment'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/assignments\b/, 'Listed Assignments'],
    [/^cat \/schoology\/sections\/\d+\/documents\/\d+/, 'Read File'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/documents\b/, 'Listed Files'],
    [/^(dir|cat) \/schoology\/courses\/\d+\/folder\b/, 'Listed Materials'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/grading_categories\b/, 'Listed Grade Categories'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/discussions\b/, 'Listed Discussions'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/enrollments\b/, 'Listed Teachers'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/updates\b/, 'Listed Updates'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/events\b/, 'Listed Calendar'],
    [/^dir \/calendar\/school\b/, 'Listed School Calendar'],
    [/^(dir|cat) \/schoology\/sections\/\d+\/submissions\b/, 'Read Turn-in'],
    [/^cat \/schoology\/messages\//, 'Read Message'],
    [/^(dir|cat) \/schoology\/messages\//, 'Listed Messages'],
    [/^(dir|cat) \/drive\/drafts\b/, 'Listed Drafts'],
    [/^dir \/ai\/tools\b/, 'Listed Matching Tools'],
    [/^ls \/ai\/outputs\b/, 'Listed Lookups'],
    [/^use /, 'Got Access'],
    [/^grant /, 'Got a Pass'],
    [/^date\b/, 'Got the Date'],
    [/^calc\b/, 'Worked It Out'],
    [/^perms\b/, 'Listed Permissions'],
  ];
  function replyName(x) {
    if (x.status === 403) return 'Access denied';
    if (x.status === 429) return 'Schoology is busy';
    if (!(x.status >= 200 && x.status < 300)) return 'Failed';
    var c = String(x.cmd || '').replace(/^\$\s*/, '');
    for (var i = 0; i < REPLY_NAMES.length; i++) if (REPLY_NAMES[i][0].test(c)) return REPLY_NAMES[i][1];
    return 'Done';
  }
  /** What the API answered each command: the status and what it was, opened for the whole reply as it came. */
  function repliesHtml(res) {
    if (!res || !res.length) return '';
    return '<div class="ask-rs">' + res.map(function (x) {
      var raw = String(x.body || ''), body = raw;
      try { body = JSON.stringify(JSON.parse(raw), null, 2); } catch (e) { /* not JSON: as it came */ }
      var bad = !(x.status >= 200 && x.status < 300);
      // the row says what came back ("Listed Courses"); open it for the data itself. The command is on hover.
      return '<details class="ask-rp" title="' + esc(x.cmd) + '"><summary><span class="st' + (bad ? ' bad' : '') + '">' + esc(x.status) + '</span><span class="c">' + esc(t(replyName(x))) + '</span></summary><pre>' + esc(body) + '</pre>' +
        (x.cut ? '<small>' + esc(x.cut.toLocaleString()) + ' ' + esc(t('more characters not shown')) + '</small>' : '') + '</details>';
    }).join('') + '</div>';
  }
  /** "now", "4 minutes ago", in the app's language. */
  function ago(at) {
    var s = Math.round((Date.now() - at) / 1000), lang = (window.AvI18n && window.AvI18n.lang) || 'en';
    var u = s < 60 ? ['second', 0] : s < 3600 ? ['minute', Math.floor(s / 60)] : s < 86400 ? ['hour', Math.floor(s / 3600)] : ['day', Math.floor(s / 86400)];
    try { return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-u[1], u[0]); } catch (e) { return u[1] ? u[1] + ' ' + u[0] + (u[1] === 1 ? '' : 's') + ' ago' : 'now'; }
  }
  /** A step worth listing: something it ran or found, to open. The model's thinking isn't listed (it's shown only while it's happening). */
  function shown(s) { return !!s && !thinking(s) && !!(s.run || (s.out && s.out.length) || (s.res && s.res.length)); }
  /** One step: its title, opened to what it sent, what came back and the API's replies. `done` adds the tick (while it's working). */
  function stepRow(s, done) {
    return '<div class="ask-si"><button type="button" class="ask-sr" aria-expanded="false">' + (done ? '<span class="ok">' + I_OK + '</span>' : '') + '<span class="tt">' + esc(t(s.title)) + '</span>' + I_RIGHT + '</button>' +
      '<div class="ask-sd" hidden data-no-t>' + (s.run ? '<div class="run">' + shellHtml(s.run) + '</div>' : '') + (s.out && s.out.length ? '<div class="outs">' + s.out.map(function (l) { return '<div' + (/\b403 Access denied\b/.test(l) ? ' class="deny"' : '') + '>' + esc(String(l).replace(/^\u2192\s*/, '')) + '</div>'; }).join('') + '</div>' : '') + repliesHtml(s.res) + '</div></div>';
  }
  function stepsHtml(list, open) {
    return '<button type="button" class="ask-sh" aria-expanded="' + !!open + '"><span></span>' + I_RIGHT + '</button><div class="ask-sl"' + (open ? '' : ' hidden') + '>' +
      list.filter(shown).map(function (s) { return stepRow(s, false); }).join('') + '</div>';
  }
  /** A streamed answer: each line's event as it comes, then the answer ({done}) or its error. */
  function lines(r, each) {
    var rd = r.body.getReader(), dec = new TextDecoder(), buf = '', end = null;
    function one(l) { if (!l.trim()) return; var o; try { o = JSON.parse(l); } catch (e) { return; } if (o.done) end = o.done; else if (o.error) end = { error: o.error }; else each(o); }
    function pump() {
      return rd.read().then(function (x) {
        if (x.done) { one(buf); return end || { error: 'ask_unavailable' }; }
        buf += dec.decode(x.value, { stream: true });
        for (var i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) { one(buf.slice(0, i)); buf = buf.slice(i + 1); }
        return pump();
      });
    }
    return pump();
  }
  // what the answer's layouts (averages-ask-view.js) use from here
  var VIEW = { tile: function (r) { return tile(r); }, ok: function (h) { return okHref(h); }, may: function (p) { return perms().indexOf(p) >= 0; } };
  function Chat(root, onStatus) {
    var status = function (x) { if (onStatus) onStatus(x); };
    var log = root.querySelector('.ask-log'), form = root.querySelector('.ask-f'), q = root.querySelector('.ask-q'), send = root.querySelector('.ask-s');
    var EMPTY = log.innerHTML, busy = false, gen = 0, turns = [];
    // chat history (labsOn): which saved chat this is (its id comes with its first answer) and its saves, one at a
    // time. One object, so it moves with the conversation from the window to the page, like `turns`.
    var meta = { id: null, title: '', q: Promise.resolve() };
    function fit() { q.style.height = 'auto'; q.style.height = Math.min(120, q.scrollHeight) + 'px'; send.classList.toggle('has', !!q.value.trim()); }
    function down() { log.scrollTop = log.scrollHeight; }
    function reset() { log.innerHTML = EMPTY; q.value = ''; fit(); busy = false; gen++; turns = []; meta = { id: null, title: '', q: Promise.resolve() }; status(null); }
    // the window's conversation, moved to the page when it is opened from there
    function take() { if (log.querySelector('.ask-em')) return null; var n = [].slice.call(log.childNodes); return { nodes: n, busy: busy, turns: turns, meta: meta }; }
    function adopt(c) { if (!c) return; log.innerHTML = ''; c.nodes.forEach(function (x) { log.appendChild(x); }); turns = c.turns || []; meta = c.meta || { id: null, title: '', q: Promise.resolve() }; down(); }
    /** A saved chat, back on screen as it was: ask more and it carries on (its last 4 turns go with the next question). */
    function open(c) {
      gen++; busy = false; status(null);
      log.innerHTML = '';
      var note = document.createElement('p'); note.className = 'ask-old'; note.textContent = t('Saved chat from') + ' ' + dayLabel(c.at) + '. ' + t('Grades and due dates may have changed since.'); log.appendChild(note);
      (c.turns || []).forEach(function (tn) {
        var u = document.createElement('div'); u.className = 'ask-u'; u.textContent = tn.q; u.setAttribute('data-no-t', ''); log.appendChild(u);
        var a = document.createElement('div'); a.className = 'ask-a'; log.appendChild(a);
        var st = document.createElement('div'); st.className = 'ask-st'; a.appendChild(st);
        if (tn.res && tn.res.parts) paint(a, st, tn.res, tn.secs || 1, tn.at || c.at, true);
      });
      turns = (c.turns || []).slice(-4).map(function (tn) { return { q: tn.q, a: ((tn.res && tn.res.parts) || []).map(function (x) { return x.text; }).join('\n').slice(0, 1900) }; });
      meta = { id: c.id, title: c.title, q: Promise.resolve() };
      down();
    }
    /** To turn n's question (or its answer), lit up for a moment: where a search of the saved chats found it. */
    function jump(n, answer) {
      var u = log.querySelectorAll('.ask-u')[n]; if (!u) return;
      var el = answer && u.nextElementSibling && u.nextElementSibling.classList.contains('ask-a') ? u.nextElementSibling : u;
      if (el.scrollIntoView) el.scrollIntoView({ block: answer ? 'start' : 'center' });
      el.classList.remove('ask-flash'); void el.offsetWidth; el.classList.add('ask-flash');
      setTimeout(function () { el.classList.remove('ask-flash'); }, 2000);
    }
    /** After an answer: saved to this chat's record (made with its first answer), when chat history is on. */
    function keep(m, text, res, secs) {
      var me = who();
      if (!labsOn() || !me) return;
      LS.set('averages_ask_hist', '1');   // there may be saved chats here: each page checks they're this student's
      if (!m.id) { m.id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); m.title = titleOf(text); }
      var turn = { q: text.slice(0, 2000), at: Date.now(), secs: secs, res: slim(res) };
      m.q = m.q.then(function () { return H.get(m.id); }).then(function (c) {
        if (!c) c = { id: m.id, uid: me, title: m.title, at: turn.at, turns: [] };
        c.turns.push(turn);
        if (c.turns.length > 200) c.turns = c.turns.slice(-200);
        c.up = turn.at;
        return H.put(c);
      }).then(function () { window.dispatchEvent(new CustomEvent('askai:history')); }, function () { /* not saved (storage full or off): the chat itself still works */ });
    }
    // the steps open and close; each step opens to what it ran
    log.addEventListener('click', function (e) {
      var h = e.target.closest('.ask-sh'); if (h && h.nextElementSibling) { var o = h.getAttribute('aria-expanded') !== 'true'; h.setAttribute('aria-expanded', String(o)); h.nextElementSibling.hidden = !o; return; }
      // a step opens to what it ran (the live row, what it's doing now, has nothing under it)
      var r = e.target.closest('button.ask-sr'); if (r && !r.disabled && r.nextElementSibling) { var o2 = r.getAttribute('aria-expanded') !== 'true'; r.setAttribute('aria-expanded', String(o2)); r.nextElementSibling.hidden = !o2; return; }
      var nx = e.target.closest('.ask-nx button'); if (nx) { var pk = null; try { pk = JSON.parse(nx.getAttribute('data-pick') || 'null'); } catch (x) { /* asked as typed */ } ask(nx.getAttribute('data-nx'), pk); return; }
      var ex = e.target.closest('button.ask-ex');
      if (ex) { q.value = ex.getAttribute('data-ex') || ''; fit(); q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch (x) { /* not a text box */ } return; }
      var cp = e.target.closest('.ask-cp');
      if (cp) {
        var said = cp.closest('.ask-a').querySelector('.ask-body');
        if (said && navigator.clipboard) navigator.clipboard.writeText(said.askText || said.innerText.trim()).then(function () { cp.innerHTML = I_OK; setTimeout(function () { cp.innerHTML = I_COPY; }, 1500); }, function () { /* not allowed */ });
        return;
      }
      var all = e.target.closest('.ask-all'); if (all) { all.parentNode.querySelectorAll('.ask-card[hidden]').forEach(function (x) { x.hidden = false; }); all.remove(); }
    });
    /** Questions to ask next, under the newest answer only. each: { text, pick (its lookup), label (when it isn't the question) }. */
    function suggest(a, list) {
      if (!list.length) return;
      var n = document.createElement('div'); n.className = 'ask-nx'; n.setAttribute('role', 'group'); n.setAttribute('aria-label', t('Ask next'));
      n.innerHTML = list.map(function (x) { return '<button type="button" data-no-t data-nx="' + esc(x.text) + '"' + (x.pick ? ' data-pick="' + esc(JSON.stringify(x.pick)) + '"' : '') + '>' + esc(x.label || x.text) + '</button>'; }).join('');
      a.appendChild(n);
    }
    // an answer as it's shown: the steps (or when it was saved), the text, its sources and the line under it
    function paint(a, st, res, secs, at, old, asked) {
      // the steps the API reported, exactly; an API that reports none shows none
      // (only the ones with something to open: the model's thinking was shown while it happened)
      var steps = (res.steps || []).filter(shown);
      if (old) st.innerHTML = '<div class="ask-sh" style="cursor:default"><span>' + esc(t('Saved') + ' ' + dayLabel(at) + ' · ' + clock(at)) + '</span></div>';
      else if (steps.length) {
        st.innerHTML = stepsHtml(steps, false);
        st.querySelector('.ask-sh span').textContent = t('Used') + ' ' + steps.length + ' ' + t(steps.length === 1 ? 'step' : 'steps') + ' · ' + secs + 's';
      } else st.innerHTML = '<div class="ask-sh" style="cursor:default"><span>' + esc(t('Answered in') + ' ' + secs + 's') + '</span></div>';
      var refs = (res.refs || []).filter(function (r) { return okHref(r.href); });
      var body = document.createElement('div'); body.className = 'ask-body';
      // Copy gives the answer's words and its list, however it's laid out
      body.askText = res.parts.map(function (p) { return (p.item ? '- ' : '') + String(p.text || '').replace(/\*\*/g, ''); }).join('\n');
      var cited = [];
      // laid out to fit the question (a week, a chart, a slider…) when the API says what it looked up. A saved chat
      // keeps its plain list: what's laid out would be today's numbers under an old answer.
      var V = !old && window.AvAskView ? window.AvAskView.make(res, VIEW) : null;
      if (V) body.classList.add('laid');
      (V ? res.parts.slice(0, V.lead) : res.parts).forEach(function (pt) {
        var src = (pt.sources || []).filter(function (x) { return x.kind === 'example' || okHref(x.href); });   // an example has no link
        if (pt.item && src[0]) { body.insertAdjacentHTML('beforeend', card(src[0], 'ask-li')); return; }
        var el = document.createElement('p');
        if (/:$/.test(pt.text) && !src.length && /\(\d+\):$/.test(pt.text)) el.className = 'ask-hd';
        else if (/^and \d+ more$/.test(pt.text)) el.className = 'ask-more';
        // the model writes in the student's language already; our list headings ("Assignments due this week (3):") are translated like the rest of the app
        if (!el.className) el.setAttribute('data-no-t', '');
        el.innerHTML = bold(linkify(pt.text, src.concat(refs)));   // its own sources first ("Ask A.I. settings" when a box is off)
        body.appendChild(el);
        src.forEach(function (x) { if (!cited.some(function (c) { return c.href === x.href && c.title === x.title; })) cited.push(x); });
      });
      a.appendChild(body);
      if (V) { cited = []; body.insertAdjacentHTML('beforeend', V.html); V.after(body.lastChild); }
      // sources: what the answer's own words came from (the list lines are their own links)
      if (cited.length) {
        var box = document.createElement('div'); box.className = 'ask-srcs';
        box.innerHTML = '<div class="ask-srch">' + esc(t('Sources')) + '</div><div class="ask-cards">' + cited.map(function (r, i) { return card(r, 'ask-card').replace('<a ', i >= 4 ? '<a hidden ' : '<a '); }).join('') + '</div>' +
          (cited.length > 4 ? '<button type="button" class="ask-all">' + esc(t('Show all')) + ' ' + cited.length + '</button>' : '');
        a.appendChild(box);
      }
      if (!old && window.AvAskView) suggest(a, window.AvAskView.next(res, V, VIEW, [].map.call(log.querySelectorAll('.ask-u'), function (x) { return x.textContent; }).concat(asked || '')));
      // under the answer, shown on hover: copy it, the neurons it used and today's share of the allowance (the tokens on
      // hover), and when. An older API without neurons shows the tokens, as before.
      var u = res.usage, used = u ? (Number(u.tokensIn) || 0) + (Number(u.tokensOut) || 0) : 0, nr = res.neurons;
      var tokTip = u ? Number(u.tokensIn || 0).toLocaleString() + ' ' + t('in') + ' · ' + Number(u.tokensOut || 0).toLocaleString() + ' ' + t('out') + ' · ' + u.calls + ' ' + t(u.calls === 1 ? 'model call' : 'model calls') : '';
      if (nr && !old) saveDay(nr);
      var ft = document.createElement('div'); ft.className = 'ask-ft';
      ft.innerHTML = '<button type="button" class="ask-cp" aria-label="' + esc(t('Copy')) + '" title="' + esc(t('Copy')) + '">' + I_COPY + '</button>' +
        (nr && nr.unlimited ? '<span title="' + esc((tokTip ? tokTip + ' · ' : '') + t('No daily limit')) + '">' + esc(fmtN(nr.question) + ' ' + t('neurons') + ' · ' + t('no daily limit')) + '</span>'
          : nr && old ? '<span>' + esc(fmtN(nr.question) + ' ' + t('neurons')) + '</span>'
          : nr ? '<span title="' + esc((tokTip ? tokTip + ' · ' : '') + Number(nr.left).toLocaleString() + ' ' + t('neurons left today')) + '">' + esc(fmtN(nr.question) + ' ' + t('neurons') + ' · ' + nr.pct + '% ' + t('of today\'s used')) + '</span>'
          : used ? '<span title="' + esc(tokTip) + '">' + esc(used.toLocaleString() + ' ' + t('tokens')) + '</span>' : '') +
        '<span class="ask-ago">' + esc(ago(at)) + '</span>';
      a.appendChild(ft);
      a.addEventListener('mouseenter', function () { ft.querySelector('.ask-ago').textContent = ago(at); });
    }
    /** pick: the lookup a suggested question is for (typed questions have none). */
    function ask(text, pick) {
      text = String(text || '').trim();
      if (!text || busy) return;
      busy = true; var mine = gen, myTurns = turns, myMeta = meta;
      var em = log.querySelector('.ask-em'); if (em) em.remove();
      log.querySelectorAll('.ask-nx').forEach(function (x) { x.remove(); });   // the last answer's suggestions
      var u = document.createElement('div'); u.className = 'ask-u'; u.textContent = text; u.setAttribute('data-no-t', ''); log.appendChild(u);
      var a = document.createElement('div'); a.className = 'ask-a'; log.appendChild(a);
      var t0 = Date.now();
      // only what the API says it did: real steps as they finish (streamed), and what it's doing now under them.
      // Nothing is made up: until the API says something, it just says it's thinking.
      var st = document.createElement('div'); st.className = 'ask-st'; a.appendChild(st);
      st.innerHTML = '<div class="ask-sh" style="cursor:default"><i class="ask-sp"></i><span>' + esc(t('Thinking') + '…') + '</span></div><div class="ask-sl"></div>';
      var sl = st.querySelector('.ask-sl');
      var head = st.querySelector('.ask-sh span'), live = document.createElement('div');
      live.className = 'ask-si'; live.innerHTML = '<div class="ask-sr" style="cursor:default"><i class="ask-sp"></i><span class="tt">' + esc(t('Thinking') + '…') + '</span></div>'; sl.appendChild(live);
      function nowHtml(x) { var m = /^Running (\w+)$/.exec(x); return m ? esc(t('Running')) + ' <code data-no-t>' + esc(m[1]) + '</code>' : esc(t(x)); }
      function event(o) {
        if (!a.isConnected) return;
        // a finished step that has something to open, as it comes (it can be opened right away); thinking only shows as what it's doing now
        if (o.step && o.step.title && shown(o.step)) {
          var row = document.createElement('div');
          row.innerHTML = stepRow(o.step, true);
          sl.insertBefore(row.firstChild, live);
        }
        if (o.status) { live.querySelector('.tt').innerHTML = nowHtml(o.status) + '…'; head.innerHTML = nowHtml(o.status) + '…'; status(o.status); }
        down();
      }
      function finish(res) {
        if (mine === gen) busy = false;
        status(null);
        if (!a.isConnected) return;
        var secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
        if (!res.parts) {
          st.remove();
          var p = document.createElement('p'); p.className = 'ask-err'; p.textContent = t(ERR[res.error] || ERR.ask_unavailable) + (res.error ? ' (' + res.error + ')' : ''); a.appendChild(p);
          if (/^(network|ask_unavailable|ask_data_unavailable|schoology_busy)$/.test(res.error || '')) suggest(a, [{ label: t('Try again'), text: text, pick: pick }]);
          down(); return;
        }
        if (window.AvAskView) res = window.AvAskView.examples(res);   // its example questions name this student's classes and work
        paint(a, st, res, secs, Date.now(), false, text);
        // kept in this chat only, so a follow-up ("and in Biology?") knows what came before
        // (into this chat's own list, even if it moved from the window to the page meanwhile)
        myTurns.push({ q: text, a: res.parts.map(function (x) { return x.text; }).join('\n').slice(0, 1900) });
        while (myTurns.length > 4) myTurns.shift();
        keep(myMeta, text, res, secs);
        // an answer taller than the chat starts at its question, not at its end
        var top = u.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 12;
        log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, Math.max(0, top));
      }
      status('Thinking');
      // the dates imported from the school's calendar (Calendar page; kept on this device): only with "Read your calendar" on
      var schoolDates = function (list) {
        if (!list || list.indexOf('calendar') < 0) return undefined;
        try { var d = JSON.parse(LS.get('averages_calendar_dates') || '[]'); return Array.isArray(d) ? d.slice(-600).map(function (x) { return x && { t: x.t, kind: x.kind, date: x.date, desc: x.desc || '' }; }).filter(Boolean) : undefined; } catch (e) { return undefined; }
      };
      var post = function (list, rows) {
        var b = { question: text, useMessages: msgsOn(), lang: (window.AvI18n && window.AvI18n.lang) || 'en', perms: list, history: turns.slice(-4), calendarDates: schoolDates(list) };
        if (pick) b.pick = pick;
        if (rows && rows.length) b.rows = rows;   // on-device prep: the items A.I. search found here
        return fetch(API + '/ai/ask', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson, application/json' }, body: JSON.stringify(b) })
          .then(function (r) {
            // streamed (one JSON line per event, then the answer); an API that answers once is read as before
            if (r.ok && /x-ndjson/.test(r.headers.get('content-type') || '') && r.body && r.body.getReader) return lines(r, event);
            return r.json().then(function (j) { return r.ok ? j : { error: (j && j.error) || 'ask_unavailable' }; }, function () { return { error: 'ask_unavailable' }; });
          })
          .catch(function () { return { error: 'network' }; });
      };
      // (not `mine`: that's this question's chat, which finish() checks before taking the next question)
      var boxes = perms();
      // on-device prep (chat history and on-device prep on, A.I. search running here): A.I. search looks the question up
      // first, and what it finds goes with it. Anything else, or nothing found in time, goes as before.
      var canPrep = !pick && labsOn() && window.AvAI && typeof window.AvAI.loaded === 'function' && window.AvAI.loaded();
      if (canPrep) event({ status: 'Searching on this device' });
      (canPrep ? prep(text, myTurns, boxes) : Promise.resolve(null)).then(function (pr) {
        if (pr) event({ step: pr.step });
        var rows = pr ? pr.rows : [];
        if (pr) event({ status: 'Thinking' });
        return post(boxes, rows).then(function (res) {
          // an API from before the Drafts box (Dec 2026) refuses the word: asked again without it, once
          if (res && res.error === 'invalid_body' && boxes.indexOf('drafts') >= 0) return post(boxes.filter(function (p) { return p !== 'drafts'; }), rows);
          // the items from this device didn't work out: asked again the usual way, once
          if (rows.length && res && (res.error === 'ask_unavailable' || res.error === 'invalid_body')) { pr = null; return post(boxes, []); }
          return res;
        }).then(function (res) {
          // the device's own step first, with the API's after it
          if (pr && res && res.parts) res.steps = [pr.step].concat(res.steps || []);
          return res;
        });
      }).then(finish);
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); var v = q.value; q.value = ''; fit(); ask(v); });
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    q.addEventListener('input', fit);
    return { ask: ask, reset: reset, take: take, adopt: adopt, open: open, jump: jump, id: function () { return meta.id; }, focus: function () { q.focus(); } };
  }
  // ---------- saved chats: search ----------
  // what search looks through, lower-cased once a load
  function chatPrep(c) {
    var ts = (c.turns || []).map(function (tn) { return { q: String(tn.q || ''), a: ((tn.res && tn.res.parts) || []).map(function (p) { return p.text; }).join(' ').replace(/\s+/g, ' ') }; });
    var nr = (c.turns || []).reduce(function (s, tn) { return s + ((tn.res && tn.res.neurons && Number(tn.res.neurons.question)) || 0); }, 0);
    return { c: c, title: String(c.title || ''), lt: String(c.title || '').toLowerCase(), ts: ts.map(function (x) { return { q: x.q, a: x.a, lq: x.q.toLowerCase(), la: x.a.toLowerCase() }; }), nr: nr };
  }
  function chatNeurons(n) { return (n ? (n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString()) : '0') + ' ' + t('neurons'); }
  function chatWhen(c) { var at = c.up || c.at; return groupOf(at) === 'Today' ? clock(at) : dayLabel(at); }
  function chatWords(v) { return v.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8); }
  function chatHasAll(s, ws) { for (var i = 0; i < ws.length; i++) if (s.indexOf(ws[i]) < 0) return false; return true; }
  // text with the searched words marked (escaped first, so a saved chat's text is only ever text)
  function chatMarked(s, ws) {
    if (!ws.length) return esc(s);
    var low = s.toLowerCase(), hits = [];
    ws.forEach(function (w) { var i = 0; while ((i = low.indexOf(w, i)) >= 0) { hits.push([i, i + w.length]); i += w.length; } });
    hits.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', at = 0;
    hits.forEach(function (h) { if (h[0] < at) { if (h[1] > at) { out += '<mark>' + esc(s.slice(at, h[1])) + '</mark>'; at = h[1]; } return; } out += esc(s.slice(at, h[0])) + '<mark>' + esc(s.slice(h[0], h[1])) + '</mark>'; at = h[1]; });
    return out + esc(s.slice(at));
  }
  // the part of a question or answer around the first word found
  function chatAround(s, ws) {
    var low = s.toLowerCase(), i = Math.min.apply(null, ws.map(function (w) { var k = low.indexOf(w); return k < 0 ? Infinity : k; }));
    if (!isFinite(i)) return s.slice(0, 80);
    var from = i > 24 ? i - 20 : 0, to = Math.min(s.length, from + 80);   // the word found stays in sight in a narrow row
    if (from > 0) { var sp = s.indexOf(' ', from); if (sp > 0 && sp < i) from = sp + 1; }
    return (from > 0 ? '…' : '') + s.slice(from, to).trim() + (to < s.length ? '…' : '');
  }
  /** Saved chats for a search (the switcher's and search anything's): chats whose name has every word first, then a question, then an answer; newest first within each. */
  function chatFind(items, v) {
    var ws = chatWords(v);
    if (!ws.length) return items.map(function (it) { return { it: it, turn: -1, line: '', ws: ws }; });
    var out = [];
    items.forEach(function (it) {
      if (chatHasAll(it.lt, ws)) { out.push({ it: it, rank: 0, turn: -1, line: '', ws: ws }); return; }
      for (var i = 0; i < it.ts.length; i++) if (chatHasAll(it.ts[i].lq, ws)) { out.push({ it: it, rank: 1, turn: i, part: 'q', line: chatAround(it.ts[i].q, ws), ws: ws }); return; }
      for (var j = 0; j < it.ts.length; j++) if (chatHasAll(it.ts[j].la, ws)) { out.push({ it: it, rank: 2, turn: j, part: 'a', line: chatAround(it.ts[j].a, ws), ws: ws }); return; }
    });
    return out.sort(function (a, b) { return a.rank - b.rank || (b.it.c.up || 0) - (a.it.c.up || 0); });
  }
  /**
   * The saved chats of a window or the page, as a quick switcher over the chat: type to search them (names, questions
   * and answers, on this device), ↑↓ to move, Enter to open (at the message that matched), Ctrl R to rename, Ctrl
   * Backspace to delete. With nothing typed it lists the latest. The page shows the highlighted chat beside the list.
   */
  function History(root, chat) {
    var ov = root.querySelector('.ask-qs'), box = ov.querySelector('.ask-qb'), list = ov.querySelector('.ask-hl'), find = ov.querySelector('.ask-qi input');
    var prev = ov.querySelector('.ask-qp'), allBtn = ov.querySelector('[data-h="all"]'), hb = root.querySelector('[data-a="hist"]');
    var items = [], rows = [], sel = 0, sure = false, failed = false, asking = '', naming = '', uid = 'q' + Math.random().toString(36).slice(2, 8);
    function isOpen() { return !ov.hidden; }
    function close(focus) {
      if (!isOpen()) return;
      ov.hidden = true; hb.setAttribute('aria-pressed', 'false'); sure = false; asking = ''; naming = '';
      if (focus) chat.focus();
    }
    function open(q) {
      ov.hidden = false; hb.setAttribute('aria-pressed', 'true'); find.value = q || ''; sel = 0; sure = false; asking = ''; naming = '';
      find.focus();
      load();
    }
    function load() { return H.all().then(function (l) { items = l.map(prepItem); failed = false; draw(); }, function () { items = []; failed = true; draw(); }); }
    var prepItem = chatPrep, neurons = chatNeurons, when = chatWhen, marked = chatMarked;
    function search(v) { return chatFind(items, v); }
    function rowHtml(r, i, cur) {
      var c = r.it.c, id = esc(c.id);
      if (asking === c.id) return '<div class="ask-qr ask" id="' + uid + i + '" role="option" aria-selected="' + (i === sel) + '" data-id="' + id + '"><span class="ask-hq">' + esc(t('Delete this chat?')) + '</span><button type="button" class="ask-hb dng" data-h="delok" tabindex="-1">' + esc(t('Delete')) + '</button><button type="button" class="ask-hb" data-h="delno" tabindex="-1">' + esc(t('Cancel')) + '</button></div>';
      return '<div class="ask-qr' + (i === sel ? ' sel' : '') + (c.id === cur ? ' cur' : '') + '" id="' + uid + i + '" role="option" aria-selected="' + (i === sel) + '" data-id="' + id + '" data-i="' + i + '">' +
        '<div class="ask-qt"><b data-no-t>' + marked(c.title || t('Chat'), r.turn < 0 ? r.ws : []) + '</b>' + (r.line ? '<i data-no-t>' + marked(r.line, r.ws) + '</i>' : '') + '<small>' + esc(neurons(r.it.nr)) + '</small></div>' +
        '<span class="ask-qw">' + esc(when(c)) + '</span>' +
        '<button type="button" class="ask-ib" data-h="ren" tabindex="-1" aria-label="' + esc(t('Rename')) + '" title="' + esc(t('Rename')) + ' (Ctrl R)">' + I_EDIT + '</button>' +
        '<button type="button" class="ask-ib" data-h="del" tabindex="-1" aria-label="' + esc(t('Delete')) + '" title="' + esc(t('Delete')) + ' (Ctrl Backspace)">' + I_DEL + '</button></div>';
    }
    function draw() {
      if (naming) return;   // renaming: the list stays as it is until that's done
      var v = find.value.trim(), cur = chat.id();
      rows = search(v);
      if (sel >= rows.length) sel = Math.max(0, rows.length - 1);
      allBtn.hidden = !items.length;
      var html = sure && items.length ? '<div class="ask-qr ask"><span class="ask-hq">' + esc(t('Delete all ' + items.length + ' saved ' + (items.length === 1 ? 'chat' : 'chats') + '?')) + '</span><button type="button" class="ask-hb dng" data-h="allok">' + esc(t('Delete all')) + '</button><button type="button" class="ask-hb" data-h="allno">' + esc(t('Cancel')) + '</button></div>' : '';
      if (failed) html += '<p class="ask-he">' + esc(t('Saved chats can\'t be read in this browser right now.')) + '</p>';
      else if (!rows.length) html += '<p class="ask-he">' + esc(v ? t('No saved chats match that.') : t('No saved chats yet.')) + '<small>' + esc(t('Saved on this computer only. Signing out deletes them.')) + '</small></p>';
      var g = '';
      rows.forEach(function (r, i) {
        if (!v) { var gg = groupOf(r.it.c.up || r.it.c.at); if (gg !== g) { g = gg; html += '<div class="ask-hg" role="presentation">' + esc(t(g)) + '</div>'; } }
        html += rowHtml(r, i, cur);
      });
      list.innerHTML = html;
      find.setAttribute('aria-activedescendant', rows.length ? uid + sel : '');
      peek();
    }
    // the page: the highlighted chat beside the list (its first question, or the one that matched, and the answer)
    function peek() {
      if (!prev) return;
      var r = rows[sel];
      if (!r) { prev.innerHTML = ''; return; }
      var c = r.it.c, k = Math.max(0, r.turn), tn = r.it.ts[k] || { q: '', a: '' }, at = ((c.turns || [])[k] || {}).at || c.up || c.at, more = r.it.ts.length - 1;
      var a = tn.a.length > 420 ? tn.a.slice(0, 400).replace(/\s+\S*$/, '') + '…' : tn.a;
      prev.innerHTML = '<div class="ask-qpm">' + esc((groupOf(at) === 'Today' ? t('Today') : dayLabel(at)) + ' · ' + clock(at)) + '</div>' +
        '<div class="ask-qpu" data-no-t>' + marked(tn.q, r.part === 'q' ? r.ws : []) + '</div><div class="ask-qpa" data-no-t>' + marked(a, r.part === 'a' ? r.ws : []) + '</div>' +
        (more > 0 ? '<div class="ask-qpm">+ ' + more + ' ' + esc(t(more === 1 ? 'more question' : 'more questions')) + '</div>' : '');
    }
    function pick(i) {
      if (!rows.length) return;
      sel = Math.max(0, Math.min(rows.length - 1, i));
      [].forEach.call(list.querySelectorAll('.ask-qr[data-i]'), function (x) { var on = +x.getAttribute('data-i') === sel; x.classList.toggle('sel', on); x.setAttribute('aria-selected', String(on)); if (on && x.scrollIntoView) x.scrollIntoView({ block: 'nearest' }); });
      find.setAttribute('aria-activedescendant', uid + sel);
      peek();
    }
    function go(i) {
      var r = rows[i]; if (!r) return;
      var id = r.it.c.id, turn = r.turn, part = r.part;
      H.get(id).then(function (c) { if (!c) { load(); return; } chat.open(c); close(); chat.focus(); if (turn >= 0) chat.jump(turn, part === 'a'); }, load);
    }
    function remove(id) {
      asking = '';
      H.del(id).then(function () { if (chat.id() === id) chat.reset(); window.dispatchEvent(new CustomEvent('askai:history')); return load(); }, load).then(function () { find.focus(); });
    }
    function rename(id) {
      var r = rows.filter(function (x) { return x.it.c.id === id; })[0], row = list.querySelector('.ask-qr[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (!r || !row) return;
      naming = id;
      row.innerHTML = '<input type="text" maxlength="100" aria-label="' + esc(t('Chat name')) + '" data-no-t>';
      var inp = row.querySelector('input'), done = false;
      inp.value = r.it.c.title || '';
      var finish = function (save) {
        if (done) return; done = true; naming = '';
        var v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 100);
        var back = function () { find.focus(); };
        if (!save || !v || v === r.it.c.title) { draw(); back(); return; }
        H.get(id).then(function (x) { if (!x) return; x.title = v; return H.put(x); }).then(function () { window.dispatchEvent(new CustomEvent('askai:history')); return load(); }, load).then(back);
      };
      inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
      inp.addEventListener('blur', function () { finish(true); });
      inp.focus(); inp.select();
    }
    find.addEventListener('input', function () { sel = 0; asking = ''; sure = false; draw(); list.scrollTop = 0; });
    find.addEventListener('keydown', function (e) {
      var k = e.key, cur = rows[sel], id = cur && cur.it.c.id;
      if (asking) {   // "Delete this chat?": Enter deletes, anything else keeps it
        if (k === 'Enter') { e.preventDefault(); remove(asking); return; }
        var was = asking; asking = ''; draw();
        if (k === 'Escape') { e.preventDefault(); return; }
        if (was && (k === 'Backspace' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); return; }
      }
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); pick(sel + (k === 'ArrowDown' ? 1 : -1)); return; }
      if ((k === 'PageDown' || k === 'PageUp') && rows.length) { e.preventDefault(); pick(sel + (k === 'PageDown' ? 8 : -8)); return; }
      if (k === 'Enter' && !e.isComposing) { e.preventDefault(); go(sel); return; }
      if (k === 'Escape') { e.preventDefault(); if (find.value) { find.value = ''; sel = 0; draw(); } else close(true); return; }
      if (k === 'Backspace' && (e.ctrlKey || e.metaKey) && id) { e.preventDefault(); asking = id; draw(); return; }
      if (((k === 'r' || k === 'R') && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey || k === 'F2') && id) { e.preventDefault(); rename(id); return; }
    });
    list.addEventListener('mousemove', function (e) { var r = e.target.closest('.ask-qr[data-i]'); if (r && +r.getAttribute('data-i') !== sel) pick(+r.getAttribute('data-i')); });
    list.addEventListener('mousedown', function (e) { if (!e.target.closest('input')) e.preventDefault(); });   // the search box keeps the keys
    ov.addEventListener('click', function (e) {
      if (e.target === ov) { close(true); return; }   // outside the box
      var b = e.target.closest('[data-h]'), row = e.target.closest('.ask-qr'), id = row && row.getAttribute('data-id');
      if (!b) { if (row && row.hasAttribute('data-i') && !naming) go(+row.getAttribute('data-i')); return; }
      var h = b.getAttribute('data-h');
      if (h === 'all') { sure = true; asking = ''; draw(); var ok = list.querySelector('[data-h="allok"]'); if (ok) ok.focus(); return; }
      if (h === 'allno') { sure = false; draw(); find.focus(); return; }
      if (h === 'allok') { sure = false; H.clear().then(function () { if (chat.id()) chat.reset(); window.dispatchEvent(new CustomEvent('askai:history')); return load(); }, load).then(function () { find.focus(); }); return; }
      if (!id) return;
      if (h === 'ren') { rename(id); return; }
      if (h === 'del') { asking = id; draw(); find.focus(); return; }
      if (h === 'delno') { asking = ''; draw(); find.focus(); return; }
      if (h === 'delok') remove(id);
    });
    // Tab stays in the box
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = [].filter.call(box.querySelectorAll('input,button:not([tabindex="-1"])'), function (x) { return !x.hidden && x.offsetParent !== null; });
      if (!f.length) return;
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    // saved or deleted somewhere else (the other window, another tab): the list follows
    window.addEventListener('askai:history', function () { if (isOpen() && !naming) load(); });
    return { toggle: function () { if (isOpen()) close(true); else open(); }, close: close, isOpen: isOpen, show: function (q) { open(q); } };
  }
  function shell(cls, label) {
    var d = document.createElement('div'); d.className = cls; d.hidden = true; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', label);
    d.innerHTML = '<div class="ask-bar"><button type="button" class="ask-ib" data-a="new" aria-label="New chat" title="New chat">' + I_NEW + '</button>' +
      '<button type="button" class="ask-ib" data-a="hist" aria-label="' + esc(t('Chat history')) + '" title="' + esc(t('Chat history')) + '" aria-pressed="false" hidden>' + I_HIST + '</button><i></i>' +
      (cls === 'ask-pop' ? '<button type="button" class="ask-ib" data-a="big" aria-label="Open as a page" title="Open as a page">' + I_BIG + '</button><button type="button" class="ask-ib" data-a="x" aria-label="Close" title="Close">' + I_X + '</button>' : '<button type="button" class="ask-ib" data-a="x" aria-label="Close" title="Close">' + I_X + '</button>') + '</div>' +
      '<div class="ask-qs" hidden><div class="ask-qb" role="dialog" aria-label="' + esc(t('Chat history')) + '"><div class="ask-qi">' + I_FIND + '<input type="search" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="' + cls + 'Hl" placeholder="' + esc(t('Search chats')) + '" aria-label="' + esc(t('Search chats')) + '" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div>' +
      '<div class="ask-qm"><div class="ask-hl" id="' + cls + 'Hl" role="listbox" aria-label="' + esc(t('Saved chats')) + '"></div>' + (cls === 'ask-pg' ? '<div class="ask-qp" aria-hidden="true"></div>' : '') + '</div>' +
      '<div class="ask-qf"><span><kbd>↑↓</kbd>' + esc(t('move')) + '</span><span><kbd>Enter</kbd>' + esc(t('open')) + '</span><span><kbd>Ctrl R</kbd>' + esc(t('rename')) + '</span><span><kbd>Ctrl Backspace</kbd>' + esc(t('delete')) + '</span><button type="button" class="ask-hb" data-h="all" hidden>' + esc(t('Delete all')) + '</button></div></div></div>' +
      '<div class="ask-log"><div class="ask-em"><span class="lg">' + LOGO + '</span><span>' + esc(t(cls === 'ask-pop' ? 'Ask anything' : 'Ask anything about your classes')) + '</span></div></div>' +
      '<form class="ask-f"><textarea class="ask-q" rows="1" placeholder="' + esc(t('Ask anything')) + '" aria-label="' + esc(t('Ask anything')) + '"></textarea><button type="submit" class="ask-s" aria-label="Send">' + I_SEND + '</button></form>' +
      '<p class="ask-note"><span>' + esc(t('Ask A.I. uses A.I. Check for mistakes.')) + '</span>' + USAGE + '</p>';
    return d;
  }

  // ---------- build ----------
  var pop, pg, popChat, pgChat, popHist, pgHist, btn, link, chip, built = false;
  // what Ask A.I. is doing, in the top bar while its page is open ("Thinking", "Running find_assignments"); "Ready" when idle
  function setChip(x) {
    if (!chip) return;
    var m = x && /^Running (\w+)$/.exec(x);
    chip.classList.toggle('busy', !!x);
    chip.querySelector('span').innerHTML = !x ? esc(t('Ready')) : m ? esc(t('Running')) + ' <code data-no-t>' + esc(m[1]) + '</code>' : esc(t(x)) + '…';
  }
  function popOpen() { if (!on()) return; showLeft(); loadLeft(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); popChat.focus(); }
  function popClose() { if (!pop || pop.hidden) return; pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (popHist) popHist.close(); popChat.reset(); }
  // the page sits over the content only: the top bar and the sidebar stay
  function place() { var sc = document.getElementById('scroller'), ap = pg.offsetParent || pg.parentNode; if (!sc || !ap) return; var a = sc.getBoundingClientRect(), b = ap.getBoundingClientRect(); pg.style.left = (a.left - b.left) + 'px'; pg.style.top = (a.top - b.top) + 'px'; pg.style.width = a.width + 'px'; pg.style.height = a.height + 'px'; }
  function pageOpen(q, fromPop) {
    if (!on() || !pg) return;
    showLeft(); loadLeft();
    var moved = fromPop && pop && !pop.hidden ? popChat.take() : null;
    if (pgHist) pgHist.close();
    popClose(); pg.hidden = false; if (moved) pgChat.adopt(moved); place(); document.body.classList.add('ask-on'); if (link) { link.classList.add('on'); }
    if (q) pgChat.ask(q); else pgChat.focus();
  }
  function pageClose() { if (pg.hidden) return; pg.hidden = true; document.body.classList.remove('ask-on'); if (link) link.classList.remove('on'); if (pgHist) pgHist.close(); pgChat.reset(); }
  /** A saved chat on the page (from search anything), at the message that matched when there is one. */
  function pageOpenChat(id, turn, inAnswer) {
    if (!on() || !pg || !labsOn()) return;
    H.get(id).then(function (c) {
      pageOpen();
      if (!c) { pgHist.show(''); return; }   // deleted meanwhile: the saved chats instead
      pgChat.open(c); pgChat.focus();
      if (turn >= 0) pgChat.jump(turn, inAnswer);
    }, function () { pageOpen(); });
  }
  /** The page's saved chats, searched for q. */
  function pageChats(q) { if (!on() || !pg || !labsOn()) return; pageOpen(); pgHist.show(q); }

  // ---------- saved chats in search anything ----------
  // A "Saved chats" group in search anything (Ctrl K, and Home's search box), when chat history is on: up to 3 chats
  // that match, found the way the switcher finds them. Picking one opens it on the page.
  var SA = null, SA_AT = 0, SA_BUSY = false, saT = 0;
  function saChats() {
    if ((!SA || Date.now() - SA_AT > 20000) && !SA_BUSY) {   // read again now and then: another tab may have saved one
      SA_BUSY = true;
      H.all().then(function (l) { SA = l.map(chatPrep); }, function () { SA = []; }).then(function () { SA_AT = Date.now(); SA_BUSY = false; saSoon(); });
    }
    return SA;
  }
  window.addEventListener('askai:history', function () { SA = null; });
  function saRow(r) {
    var c = r.it.c;
    return '<button type="button" class="mi av-chat-row" data-avchat="' + esc(c.id) + '" data-turn="' + r.turn + '" data-part="' + (r.part || '') + '"><span class="av-chat-ic">' + I_CHAT + '</span>' +
      '<span class="tx"><b data-no-t>' + chatMarked(c.title || t('Chat'), r.turn < 0 ? r.ws : []) + '</b><small data-no-t>' + (r.line ? chatMarked(r.line, r.ws) : esc(chatWhen(c) + ' · ' + chatNeurons(r.it.nr))) + '</small></span></button>';
  }
  function saInject() {
    if (!built || !labsOn()) return;
    var boxes = [], cm = document.querySelector('.cmdk .cmdk-res'), hp = document.querySelector('.pop.spop'), big = document.getElementById('bigInput');
    if (cm) boxes.push({ res: cm, input: document.querySelector('.cmdk input') });
    if (hp && big) boxes.push({ res: hp, input: big, home: true });
    boxes.forEach(function (b) {
      if (!b.input || b.res.querySelector('.av-chat-lbl')) return;
      var q = (b.input.value || '').trim(); if (q.length < 2) return;
      var tabs = b.res.querySelector(':scope > .s-tabs');
      if (tabs && !tabs.querySelector('.s-tab.on[data-arg="all"]')) return;   // Home: only under All
      var items = saChats(); if (!items) return;
      var hits = chatFind(items, q); if (!hits.length) return;
      var html = '<div class="lbl av-chat-lbl">' + esc(t('Saved chats')) + (b.home ? '<span class="ct">' + hits.length + '</span>' : '') + '</div>' + hits.slice(0, 3).map(saRow).join('') +
        (hits.length > 3 ? '<button type="button" class="mi more-res av-chat-row" data-avchats="' + esc(q.slice(0, 200)) + '">' + esc(t('See all') + ' ' + hits.length + ' ' + t('saved chats')) + '</button>' : '');
      var foot = b.res.querySelector(':scope > .pop-foot'), tmp = document.createElement('div'); tmp.innerHTML = html;
      while (tmp.firstChild) b.res.insertBefore(tmp.firstChild, foot || null);
      // nothing else matched: the "No results" line (and Home's tabs, all 0) give way to the chats
      var empty = b.res.querySelector(':scope > .cmdk-empty, :scope > .s-empty'); if (empty) empty.remove();
      if (tabs && ![].some.call(tabs.querySelectorAll('.ct'), function (x) { return +x.textContent > 0; })) tabs.remove();
      if (!b.res.querySelector('.mi.sel')) { var f = b.res.querySelector('.av-chat-row'); if (f) f.classList.add('sel'); }
    });
  }
  function saSoon() { if (!saT) saT = requestAnimationFrame(function () { saT = 0; saInject(); }); }

  function build() {
    if (built) return; built = true;
    var st = document.createElement('style'); st.id = 'askCss'; st.textContent = CSS; document.head.appendChild(st);
    var nt = document.getElementById('ntBtn'), scroller = document.getElementById('scroller'), nav = document.querySelector('#side .nav');
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ask-btn'; btn.id = 'askBtn'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Ask A.I.'); btn.title = t('Ask A.I.'); btn.innerHTML = LOGO; btn.hidden = true;
    if (nt && nt.parentNode) nt.parentNode.insertBefore(btn, nt); else { built = false; btn = null; return; }   // pages without the top bar (sign in) get nothing
    pop = shell('ask-pop', 'Ask A.I.'); document.body.appendChild(pop); popChat = Chat(pop); popHist = History(pop, popChat);
    var qbox = document.querySelector('.qbox');
    if (qbox) { chip = document.createElement('div'); chip.className = 'ask-stat'; chip.setAttribute('role', 'status'); chip.setAttribute('aria-live', 'polite'); chip.innerHTML = '<i></i><span></span>'; qbox.insertBefore(chip, qbox.firstChild); setChip(null); }
    if (scroller) { pg = shell('ask-pg', 'Ask A.I.'); (scroller.parentNode).appendChild(pg); pg.style.position = 'absolute'; pgChat = Chat(pg, setChip); pgHist = History(pg, pgChat); }
    if (nav) {
      link = document.createElement('a'); link.href = '#'; link.id = 'sideAsk'; link.hidden = true; link.title = t('Ask A.I.');
      link.innerHTML = '<span style="display:inline-flex;width:20px;flex:none">' + LOGO.replace('width="20" height="20"', 'width="20" height="20"') + '</span><span class="fade">' + esc(t('Ask A.I.')) + '</span>';
      nav.appendChild(link);
      link.addEventListener('click', function (e) { e.preventDefault(); pg && !pg.hidden ? pageClose() : pageOpen(); });
    }
    // With the page open, the page it covers is still there underneath: clicking that page's own link again (the
    // sidebar's current item, its class, or any link to this same address) closes Ask A.I. instead of reloading it.
    window.addEventListener('click', function (e) {
      if (!pg || pg.hidden || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest && e.target.closest('a'); if (!a || a === link || pg.contains(a) || (pop && pop.contains(a))) return;
      var here = a.getAttribute('aria-current') === 'page';
      if (!here) { var h = a.getAttribute('href') || ''; if (!h || h.charAt(0) === '#' || a.target === '_blank') return; try { var u = new URL(a.href, location.href); here = u.origin === location.origin && u.pathname === location.pathname && u.search === location.search; } catch (x) { return; } }
      if (!here) return;
      e.preventDefault(); e.stopImmediatePropagation(); pageClose();
    }, true);
    window.addEventListener('resize', function () { if (pg && !pg.hidden) place(); });
    if (window.MutationObserver) new MutationObserver(saSoon).observe(document.documentElement, { childList: true, subtree: true });
    if (scroller && window.ResizeObserver) new ResizeObserver(function () { if (pg && !pg.hidden) place(); }).observe(scroller);
    btn.addEventListener('click', function () { pop.hidden ? popOpen() : popClose(); });
    pop.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'new') { popHist.close(); popChat.reset(); popChat.focus(); } else if (a === 'hist') popHist.toggle(); else if (a === 'x') { popClose(); btn.focus(); } else if (a === 'big' && pg) pageOpen('', true);
    });
    if (pg) pg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'new') { pgHist.close(); pgChat.reset(); pgChat.focus(); } else if (a === 'hist') pgHist.toggle(); else pageClose();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !e.isTrusted) return;
      var mine = function (el) { return el && (el.contains(e.target) || e.target === document.body || e.target === document.documentElement); };
      // the saved chats list closes first, back to the chat
      if (pop && !pop.hidden && mine(pop)) { if (popHist.isOpen()) popHist.close(true); else { popClose(); btn.focus(); } }
      else if (pg && !pg.hidden && mine(pg)) { if (pgHist && pgHist.isOpen()) pgHist.close(true); else pageClose(); }
    });
    document.addEventListener('pointerdown', function (e) { if (pop && !pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) popClose(); }, true);
    // the "Ask A.I." row in search anything (averages-ai.js draws it)
    document.addEventListener('click', function (e) {
      var ch = e.target.closest && e.target.closest('.av-chat-row');
      if (ch) {
        e.preventDefault(); e.stopImmediatePropagation();
        var box = document.querySelector('.cmdk input') || document.getElementById('bigInput'), typed = box ? box.value.trim() : '';
        if (typed && window.FSX && window.FSX.recentAdd) window.FSX.recentAdd(typed);
        if (box) box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        if (ch.hasAttribute('data-avchats')) pageChats(ch.getAttribute('data-avchats'));
        else pageOpenChat(ch.getAttribute('data-avchat'), +ch.getAttribute('data-turn'), ch.getAttribute('data-part') === 'a');
        return;
      }
      var row = e.target.closest && e.target.closest('.av-ai-row[data-avask]'); if (!row) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var q = row.getAttribute('data-q') || '', inp = document.querySelector('.cmdk input') || document.getElementById('bigInput');
      if (inp) inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      pageOpen(q);
    }, true);
  }
  // to the student's other devices (Sync Across Devices, averages-fs-data.js): one push for Authorize's ticks and switch
  function synced() { try { if (window.FSX && typeof window.FSX.syncPush === 'function') window.FSX.syncPush(); } catch (e) { /* fine */ } saveChoice(); }
  // The API keeps the choice (on, and the boxes ticked) and gives each question a pass for only those (PUT/GET
  // /ai/perms): this device's copy is for showing Settings and the button. One save for a switch and its ticks together.
  function boxesNow() { return userOn() ? perms().concat(msgsOn() ? ['messages'] : []) : []; }
  var saving = 0;
  function saveChoice() {
    clearTimeout(saving);
    saving = setTimeout(function () {
      fetch(API + '/ai/perms', { method: 'PUT', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on: userOn(), boxes: boxesNow() }) }).catch(function () { /* the next save or question */ });
    }, 50);
  }
  /** The API's copy wins: this device takes it. One kept from before then is sent up once. */
  function loadChoice() {
    return fetch(API + '/ai/perms', { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
      if (!c) return;   // an API from before then: this device's copy is still sent with each question
      if (!c.saved) { if (userOn()) saveChoice(); return; }
      var b = c.boxes || [], ticks = PERM_IDS.map(function (id) { return b.indexOf(id) >= 0; }).concat([b.indexOf('messages') >= 0, b.indexOf('drafts') >= 0]);
      var was = LS.get('averages_ask_on') + '|' + LS.get('averages_ask_perms');
      LS.set('averages_ask_on', c.on ? '1' : '0');
      LS.set('averages_ask_perms', JSON.stringify(c.on ? ticks : []));
      if (was !== LS.get('averages_ask_on') + '|' + LS.get('averages_ask_perms')) { show(); window.dispatchEvent(new CustomEvent('askai:choice')); }
    }).catch(function () { /* offline: this device's copy */ });
  }
  function show() {
    if (!built || !btn) return;
    var o = on();
    btn.hidden = !o; if (link) link.hidden = !o;
    if (!o) { popClose(); if (pg) pageClose(); }
    // chat history: its button only while it's on (the setting, in the Averages app, with Ask A.I. on)
    var h = labsOn();
    [].forEach.call(document.querySelectorAll('.ask-ib[data-a="hist"]'), function (x) { x.hidden = !h; });
    if (!h) { if (popHist) popHist.close(); if (pgHist) pgHist.close(); }
    window.dispatchEvent(new CustomEvent('askai:state', { detail: { on: o } }));
  }

  window.AvAsk = {
    on: on, known: function () { return KNOWN; }, allowed: function () { return ALLOWED && !incog(); }, userOn: userOn,
    incognito: incog, featureOn: function () { return FEAT; }, forget: forget, today: usageToday,
    setOn: function (v) { LS.set('averages_ask_on', v ? '1' : '0'); if (!v) LS.set('averages_ask_perms', '[]'); show(); synced(); },
    hold: function (v) { v = !!v; if (v !== HELD) { HELD = v; show(); } },
    setPerms: function (list) { LS.set('averages_ask_perms', JSON.stringify((list || []).map(Boolean))); synced(); },
    open: pageOpen, popup: popOpen, ready: function () { return check(); },
    /** Plus just started or ended (Settings > Plan): ask again instead of using the kept answer. */
    recheck: function () { return check().then(function (ok) { ALLOWED = ok; KNOWN = true; show(); if (ok && !incog()) loadChoice(); return ok; }); },
    /** Chat history and on-device prep (Settings > A.I. Models > Ask A.I.): one setting, for the Averages app on a computer. */
    labs: {
      available: webApp, wanted: labsWanted, on: labsOn,
      /** Off deletes this student's saved chats on this computer (Settings asks first). */
      set: function (v) {
        LS.set(LABS_KEY, v ? '1' : '0');
        var done = v ? Promise.resolve() : H.clear().catch(function () { /* nothing saved, or storage off */ });
        return done.then(function () { if (!v) { if (popChat) popChat.reset(); if (pgChat) pgChat.reset(); } show(); window.dispatchEvent(new CustomEvent('askai:labs', { detail: { on: !!v } })); });
      },
      count: function () { return H.all().then(function (l) { return l.length; }, function () { return 0; }); },
      clear: function () { return H.clear().then(function () { if (popChat && popChat.id()) popChat.reset(); if (pgChat && pgChat.id()) pgChat.reset(); window.dispatchEvent(new CustomEvent('askai:history')); }); },
    },
  };
  // Incognito stores nothing on our servers: delete Ask A.I.'s choice there (once a device, until it's back in Classic) and here
  function forget() {
    LS.set('averages_ask_on', '0'); LS.set('averages_ask_perms', '[]');
    // Incognito keeps nothing: saved chats too
    LS.set(LABS_KEY, '0'); H.drop();
    try { sessionStorage.removeItem('averages_ask_ok'); } catch (e) { /* storage off */ }
    return fetch(API + '/ai/perms', { method: 'DELETE', credentials: 'include', headers: { 'content-type': 'application/json' } })
      .then(function (r) { if (r.ok) LS.set('averages_ask_gone', '1'); return r.ok; }).catch(function () { return false; });
  }
  // ?ask=1 (the "Ask A.I." shortcut on the installed app's icon): the page opens once the page is ready. Used once,
  // then off the address. Without Ask A.I. it's the page it was on.
  function askFromAddress() {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    if (q.get('ask') !== '1') return;
    try { q.delete('ask'); history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) { /* stays */ }
    var go = function () { if (on() && pg) pageOpen(); };
    if (document.querySelector('.fs-wait')) window.addEventListener('fs:ready', function () { setTimeout(go, 50); }, { once: true }); else go();
  }
  function start() {
    if (incog()) { if (LS.get('averages_ask_gone') !== '1') forget(); }
    else if (LS.get('averages_ask_gone')) { try { localStorage.removeItem('averages_ask_gone'); } catch (e) { /* storage off */ } }
    build();
    check().then(function (ok) { ALLOWED = ok; KNOWN = true; show(); if (ok && !incog()) loadChoice(); askFromAddress(); });
    window.addEventListener('fs:ready', show);
    // saved chats of another student who used this computer before (signed out elsewhere, so this one wasn't wiped)
    window.addEventListener('fs:ready', function () { if (LS.get('averages_ask_hist') === '1') H.purgeOthers().catch(function () { /* storage off */ }); });
    window.addEventListener('askai:synced', show);   // turned on or off on another device
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// "Your district turned off Averages Plus": a blue banner for a student who's paying, in the maintenance banner's place and
// size (averages-fs.js). It stays on every page until they close it. Loaded by averages-fs-data.js only when their
// school has Plus off (src/schoolRules.ts in the API), so nobody else waits for it.
(function () {
  'use strict';
  const CLOSED = 'averages_plus_school_off', KEPT = 'averages_plus_school_plan', HOUR = 36e5;
  const read = (s, k) => { try { return window[s].getItem(k) || ''; } catch (e) { return ''; } };
  const keep = (s, k, v) => { try { window[s].setItem(k, v); } catch (e) { /* storage off: it's back on the next page */ } };
  // Twemoji's school (CC-BY 4.0, THIRD-PARTY-NOTICES.md)
  const SCHOOL = '<svg class="ps-ic" viewBox="0 0 36 36" aria-hidden="true"><path fill="#FFCC4D" d="M36 34a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V15a2 2 0 0 1 2-2h32a2 2 0 0 1 2 2v19z"/><path fill="#6D6E71" d="M34 13H2a2 2 0 0 0-2 2h36a2 2 0 0 0-2-2z"/><path fill="#3B88C3" d="M2 24h32v4H2zm0-6h32v4H2zm0 12h32v4H2z"/><path fill="#FFCC4D" d="M28 17h2v18h-2z"/><path fill="#FFE8B6" d="M22 0H6a2 2 0 0 0-2 2v34h20V2a2 2 0 0 0-2-2z"/><path fill="#808285" d="M22 0H6a2 2 0 0 0-2 2h20a2 2 0 0 0-2-2z"/><path fill="#55ACEE" d="M6 18h16v4H6zm0 6h16v4H6zm0 6h16v4H6z"/><path fill="#FFE8B6" d="M10 7h2v29h-2zm6 0h2v29h-2z"/><path fill="#269" d="M12 30h4v6h-4z"/><circle cx="14" cy="9" r="6" fill="#A7A9AC"/><circle cx="14" cy="9" r="4" fill="#E6E7E8"/><path fill="#A0041E" d="M17 10h-3a1 1 0 0 1-1-1V4a1 1 0 0 1 2 0v4h2a1 1 0 0 1 0 2z"/></svg>';
  const CSS = `
#fsPlusOff{position:fixed;left:0;right:0;bottom:0;z-index:2147482999;display:flex;align-items:center;gap:18px;min-height:76px;padding:14px 20px 14px 112px;background:rgba(29,92,190,.94);color:#fff;font:600 15px/1.35 var(--font,system-ui),system-ui,sans-serif;box-shadow:0 -10px 30px rgba(0,0,0,.25);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
#fsPlusOff.in{animation:psIn .35s cubic-bezier(.2,.8,.2,1) both}
#fsPlusOff .ps-ic{position:absolute;left:24px;bottom:10px;width:66px;height:66px;filter:drop-shadow(0 4px 10px rgba(0,0,0,.25))}
#fsPlusOff .ps-tx{flex:1;min-width:0}#fsPlusOff .ps-tx b{display:block;font-weight:700}
#fsPlusOff button{flex:none;display:grid;place-items:center;padding:0;width:40px;height:40px;border:0;border-radius:10px;background:rgba(255,255,255,.14);color:#fff;cursor:pointer}#fsPlusOff button:hover{background:rgba(255,255,255,.24)}
#fsPlusOff button:focus-visible{outline:2px solid #fff;outline-offset:2px}
@keyframes psIn{from{transform:translateY(100%)}}
@media (max-width:640px){#fsPlusOff{padding-left:76px;font-size:14px}#fsPlusOff .ps-ic{width:46px;height:46px;left:15px;bottom:14px}}
body.potato-mode #fsPlusOff{animation:none;-webkit-backdrop-filter:none;backdrop-filter:none;background:rgb(29,92,190)}@media (prefers-reduced-motion:reduce){#fsPlusOff{animation:none}}`;

  function show(line, id, first) {
    if (document.getElementById('fsPlusOff')) return;
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    const el = document.createElement('div'); el.id = 'fsPlusOff'; el.setAttribute('role', 'status'); if (first) el.className = 'in';
    el.innerHTML = SCHOOL + '<div class="ps-tx"><b>Your district turned off Averages Plus</b><span></span></div>'
      + '<button type="button" aria-label="Hide this message"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="display:block"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg></button>';
    el.querySelector('span').textContent = line;
    // above the maintenance banner while that's there too, and back if the page draws its body again
    const place = () => { if (!el.isConnected) document.body.append(el); const m = document.getElementById('fsMaint'); el.style.bottom = (m ? m.offsetHeight : 0) + 'px'; };
    const mo = new MutationObserver(place);
    el.querySelector('button').onclick = () => { mo.disconnect(); removeEventListener('resize', place); keep('localStorage', CLOSED, id); el.remove(); style.remove(); };
    place(); mo.observe(document.body, { childList: true }); addEventListener('resize', place);
  }

  /** me: { uid, schoolOff }. getJSON: averages-fs-data.js's own. */
  window.AvSchoolPlus = function (me, getJSON) {
    const sync = me.schoolOff.includes('sync');
    const tell = (s, first) => {
      const id = [me.uid, s.ends, sync ? 'sync' : 'plus'].join(':');
      if (!s.plus || read('localStorage', CLOSED) === id) return;
      // Stripe is told a day after the school's change, in case it was a wrong click. A plan that renews before then
      // is charged once more, so nothing is promised yet
      if (!s.ending && s.ends < Date.now() + 26 * HOUR) return;
      const day = s.ends ? new Date(s.ends).toLocaleDateString(document.documentElement.lang || undefined, { month: 'long', day: 'numeric' }) : '';
      show(sync ? 'It needs Sync Across Devices, which is off too. You won\'t be charged again. For the days you have left, email help@averages.io.'
        : day ? 'Your subscription ends on ' + day + '. You won\'t be charged again.' : 'You won\'t be charged again.', id, first);
    };
    let had = null; try { had = JSON.parse(read('sessionStorage', KEPT)); } catch (e) { /* none yet */ }
    if (had && had.uid === me.uid && Date.now() - had.at < HOUR) { tell(had, false); return; }
    getJSON('/billing/status').then((s) => {
      const p = { uid: me.uid, at: Date.now(), plus: !!(s && s.plus), ending: !!(s && s.cancelAtPeriodEnd), ends: s && Number(s.renewsAt) || 0 };
      keep('sessionStorage', KEPT, JSON.stringify(p)); tell(p, true);
    }).catch(() => { /* asked again on the next page */ });
  };
})();

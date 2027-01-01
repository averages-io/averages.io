// "Move to a real tab?": Schoology opens Averages in a small window of its own, with no tabs and no address bar. The
// first page after signing in asks once whether to move to a normal tab. The student is signed in there too (same
// browser), and the small window closes behind them. Loaded by every signed-in page and the setup page.
(function () {
  'use strict';
  const ASKED = 'averages_tab_asked', STAYED = 'averages_tab_stayed', ENOUGH = 3;
  const read = (s, k) => { try { return window[s].getItem(k); } catch (e) { return null; } };
  const keep = (s, k, v) => { try { window[s].setItem(k, v); } catch (e) { /* storage off: it asks again on the next page */ } };

  /**
   * Whether this is the small window Schoology opened. The sign-in page marks a window that came from Schoology
   * (averages_from_schoology). Whether it's small is measured: browsers can say (window.toolbar), but Chrome stops
   * saying once the window has gone from one site to another, which this one always has. Without a row of tabs the
   * browser's part above the page is much shorter: around 35 to 65 pixels, against 80 or more.
   */
  function small() {
    try {
      if (window.top !== window || !read('sessionStorage', 'averages_from_schoology')) return false;
      if (['standalone', 'window-controls-overlay', 'minimal-ui', 'fullscreen'].some((m) => matchMedia('(display-mode: ' + m + ')').matches) || navigator.standalone === true) return false;
      if (window.toolbar && window.toolbar.visible === false) return true;
      if (!outerHeight || !outerWidth || innerHeight >= screen.height || matchMedia('(pointer: coarse) and (hover: none)').matches) return false;   // full screen, phones and tablets
      const zoom = outerWidth / innerWidth, top = outerHeight - innerHeight * (zoom > 1.08 || zoom < .92 ? zoom : 1);
      // Safari hides its tabs when there's only one, so there the window has to be smaller than the screen too
      const safari = /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(navigator.userAgent);
      return top < 72 && (!safari || outerWidth < screen.availWidth * .85);
    } catch (e) { return false; }
  }
  if (read('sessionStorage', ASKED) || (Number(read('localStorage', STAYED)) || 0) >= ENOUGH || !small()) return;

  const CSS = `
.avt{--f:#fff;--i:#17171f;--m:#5d5c6b;--p:#ececf0;--l:#c9c9d3;box-sizing:border-box;width:min(400px,calc(100vw - 32px));margin:auto;padding:28px 24px 24px;border:0;border-radius:24px;background:var(--f);color:var(--i);text-align:center;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;box-shadow:0 30px 80px -20px rgba(0,0,0,.55);visibility:visible}
html[data-theme="dark"] .avt{--f:#22212a;--i:#f5f3f1;--m:#b6b4bd;--p:#34333e;--l:#565464}
.avt::backdrop{background:rgba(10,10,16,.6)}
.avt svg{display:block;width:188px;height:112px;margin:0 auto 18px}
.avt h2{margin:0;font-size:24px;font-weight:900;font-style:italic;letter-spacing:-.02em;line-height:1.15}
.avt p{margin:8px 0 0;font-size:15.5px;font-weight:600;line-height:1.45;color:var(--m)}
.avt div{display:grid;gap:8px;margin-top:22px}
.avt a,.avt button{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;height:46px;margin:0;padding:0 18px;border:0;border-radius:13px;font:inherit;font-size:15.5px;font-weight:800;text-decoration:none;cursor:pointer}
.avt a{background:#b8322b;color:#fff}.avt a:hover{background:#a32a24}.avt button{background:var(--p);color:var(--i)}
.avt:focus{outline:0}.avt a:focus{outline:3px solid #ff8b61;outline-offset:2px}.avt :focus-visible{outline:3px solid #ff8b61;outline-offset:2px}
@media(prefers-reduced-motion:no-preference){body:not(.potato-mode) .avt[open]{animation:avtIn .28s cubic-bezier(.2,.8,.2,1)}@keyframes avtIn{from{opacity:0;transform:translateY(10px) scale(.97)}}}`;
  // the small window, and the tab it becomes
  const ART = '<svg viewBox="0 0 188 112" fill="none" aria-hidden="true"><rect x="16" y="34" width="54" height="54" rx="8" stroke="var(--l)" stroke-width="3" stroke-dasharray="6 6"/>'
    + '<path d="M82 61h24m-7-7 7 7-7 7" stroke="var(--m)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="118" y="34" width="54" height="54" rx="8" fill="#e85a3f"/><path d="M118 42V31a6 6 0 0 1 6-6h19a6 6 0 0 1 6 6v11z" fill="#e85a3f"/></svg>';

  function ask() {
    if (document.querySelector('.avt')) return;
    keep('sessionStorage', ASKED, '1');
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    const d = document.createElement('dialog'); d.className = 'avt'; d.setAttribute('aria-labelledby', 'avtT'); d.setAttribute('aria-describedby', 'avtP');
    d.innerHTML = ART + '<h2 id="avtT">Move to a real tab?</h2><p id="avtP">Schoology opened Averages in a small window. A tab gives you more room.</p><div><a target="_blank" rel="noopener">Move to a tab</a><button type="button">Stay here</button></div>';
    const go = d.querySelector('a');
    // a link, not window.open: a pop-up blocker never stops it. Where the student is now, whichever page that has become
    const aim = () => { go.href = location.pathname + location.search + location.hash; };
    aim(); go.addEventListener('pointerdown', aim); go.addEventListener('focus', aim);
    let moved = false;
    go.addEventListener('click', () => {
      moved = true;
      setTimeout(() => {
        window.close();
        // a browser that won't let a page close this window: say so, instead of asking again
        setTimeout(() => { d.querySelector('h2').textContent = 'Averages is in your new tab'; d.querySelector('p').textContent = 'You can close this window.'; go.remove(); d.querySelector('button').textContent = 'Stay here'; d.querySelector('button').focus(); }, 300);
      }, 400);
    });
    d.querySelector('button').addEventListener('click', () => d.close());
    // the page moved on by itself before an answer: the next one asks
    const left = () => { if (!moved) try { sessionStorage.removeItem(ASKED); } catch (e) { /* storage off */ } };
    addEventListener('pagehide', left);
    d.addEventListener('close', () => { removeEventListener('pagehide', left); if (!moved) keep('localStorage', STAYED, String((Number(read('localStorage', STAYED)) || 0) + 1)); d.remove(); });
    document.body.append(d); d.showModal(); go.focus({ preventScroll: true });   // on Move to a tab, so Enter moves
  }
  // setup sends a student who did it before on to Home; it sets this once it's staying
  const staying = () => !/^\/onboard\/?$/.test(location.pathname) || (window.__AVERAGES_MODE__ && !(window.__averagesSplash && window.__averagesSplash.on));
  const soon = () => setTimeout(() => (staying() ? ask() : soon()), 500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon, { once: true }); else soon();
})();

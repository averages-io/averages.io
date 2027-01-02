// Blueprints (blueprints.averages.app), the what-if grade site: the Blueprint buttons, the question the first time, and
// this side's half of the way there. The page folds up like a map into a small packet, the packet turns over, and the
// other site, which starts with the same packet in the same place, unfolds it. Coming back is the other way round.
// The other half is js/fold.js in averages.blueprints: foldsFor, packetOf and turnOver have to stay the same in both.
//
// What it hands over is a pass from the API (averages.api src/blueprints.ts): good once, for a minute, and only for
// reading grades. It's after the # of the address, so no server ever gets it. Nothing here sees the sign-in.
// Loaded first in <head> on Grades, the course pages and Settings, so a page someone comes back to is covered by the
// packet before it draws. On the other pages only for students who have it (build-fs.mjs, averages-fs.js), for the shortcuts
// in the top bar, on Home and in search (FSX.bp). Buttons are [data-blueprint] (its value: a class id, or nothing for all of them); they stay
// hidden until the "blueprints" switch says yes.
(function () {
  'use strict';
  if (window.AvBlueprints) return;
  const LIVE = location.hostname.endsWith('averages.io');
  const API = LIVE ? 'https://api.averages.io' : 'http://localhost:8787', SITE = LIVE ? 'https://blueprints.averages.app' : 'http://localhost:8790';
  const root = document.documentElement;
  const get = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };

  const CSS =
    ".avbp-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:38px;padding:0 16px;border:0;border-radius:12px;background:#0041ba;color:#fff;font:inherit;font-size:15px;line-height:1;font-weight:800;white-space:nowrap;cursor:pointer;outline:1.5px dashed #ffffff99;outline-offset:-2.5px}" +
    ".avbp-btn:hover{background:#1253cf}" +
    ".avbp-btn:focus-visible{outline:2px solid #668dd5;outline-offset:2px}" +
    ".avbp-btn.sm{height:34px;font-size:14.5px}" +
    ".avbp-map{width:21px;height:19px;flex:none;fill:none;stroke:#fff;stroke-width:1.8;stroke-linejoin:round;overflow:visible}" +
    ".avbp-map path{transition:transform .18s ease-out}" +
    ".avbp-btn:hover .avbp-map path:first-child{transform:skewY(-9deg) translate(0,1.5px)}" +
    ".avbp-btn:hover .avbp-map path:last-child{transform:skewY(9deg) translate(0,-3.5px)}" +
    ".potato-mode .avbp-map path{transition:none}" +
    ".avbp-app{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:#0041ba;outline:1px dashed #ffffff99;outline-offset:-2px}" +
    ".avbp-app .avbp-map{width:17px;height:15px}" +
    "html:not([data-blueprints]) [data-blueprint]{display:none!important}" +
    // the third button next to a page's title: the line of facts under the title makes room, so all of it stays on one row
    "@media(min-width:1100px){html[data-blueprints] .gr-h .hub-t{flex:1 1 0;min-width:480px}html[data-blueprints] .gr-h .hub-meta{gap:8px 14px}}" +
    "@media(max-width:680px){.hub-acts .avbp-btn{flex:1}html[data-blueprints] .gd-cht{flex-wrap:wrap}html[data-blueprints] .gd-cht b{flex:1 0 100%}html[data-blueprints] .gd-cht button{flex:1}}" +
    ".avbp-fold-page *{animation:none!important;transition:none!important}" +
    // coming back: the entrance (charts drawing, cards rising) would play behind the paper, where nobody sees it, and slow it down
    "html[data-avbp-in] #app *,html[data-avbp-in] #app ::before,html[data-avbp-in] #app ::after{animation-duration:0s!important;animation-delay:0s!important}" +
    ".avbp-fold .avbp-ask button{margin:0;border:0;background:none;cursor:pointer}" +
    ".avbp-fold .avbp-ask h2,.avbp-fold .avbp-ask p,.avbp-fold .avbp-ask li{font-family:inherit;font-style:normal;transform:none;color:inherit;text-transform:none}" +
    ".avbp-fold{position:fixed;inset:0;z-index:2147483000;font-family:Inter,system-ui,sans-serif;overflow:hidden;color-scheme:light;perspective:2600px;perspective-origin:50% 50%}" +
    ".avbp-fold-all,.avbp-fold-desk,.avbp-fold.desk::before{position:absolute;inset:0}" +
    ".avbp-fold-all{perspective:inherit;perspective-origin:inherit}" +
    ".avbp-fold-desk,.avbp-fold.desk::before{content:'';background:#ecece6 linear-gradient(#12121213 1px,transparent 1px) -1px -1px / 56px 56px;background-image:linear-gradient(#12121213 1px,transparent 1px),linear-gradient(90deg,#12121213 1px,transparent 1px)}" +
    ".avbp-fold-desk[style*='width']{inset:auto}" +
    ".avbp-fold-under{position:absolute}" +
    ".avbp-fold-sheet{position:absolute;inset:0;transform-origin:0 0;perspective:inherit;perspective-origin:inherit}" +
    ".avbp-fold-face{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden}" +
    ".avbp-fold-sheet,.avbp-fold-two{will-change:transform}" +
    ".avbp-fold-face,.avbp-fold-dim{will-change:opacity}" +
    ".avbp-fold-sheet>.avbp-fold-face{will-change:transform,opacity}" +
    ".avbp-fold .avbp-on-io .avbp-fold-page{background-color:#17171d}" +
    ".avbp-fold .avbp-on-app .avbp-fold-page{background-color:#ecece6}" +
    ".avbp-fold-paper{position:absolute;background-color:var(--back);background-repeat:no-repeat;box-shadow:inset 0 0 0 1px #ffffff3d}" +
    ".avbp-fold-paper.next-x{background-image:linear-gradient(#ffffff3d,#ffffff3d);background-position:50% 0;background-size:1px 100%}" +
    ".avbp-fold-paper.next-y{background-image:linear-gradient(#ffffff3d,#ffffff3d);background-position:0 50%;background-size:100% 1px}" +
    ".avbp-fold .avbp-on-io{--back:#dc4247}" +
    ".avbp-fold .avbp-on-app{--back:#0041ba}" +
    ".avbp-fold-dim{position:absolute;inset:0;background:#000;opacity:0}" +
    ".avbp-fold-logo{width:62%;overflow:visible}" +
    ".avbp-fold-sheet .avbp-fold-logo{width:auto;height:62%;aspect-ratio:468 / 470;max-width:62%}" +
    ".avbp-fold-logo .line{fill:none;stroke:#fff;stroke-width:8;stroke-linejoin:round;opacity:0}" +
    ".avbp-fold-packet{position:absolute;inset:0;margin:auto}" +
    ".avbp-fold-two{position:absolute;inset:0;transform-style:preserve-3d}" +
    ".avbp-fold-shadow{position:absolute;inset:16px 8px -10px;background:#12121247;filter:blur(12px)}" +
    ".avbp-fold .avbp-ask-sheet{position:absolute}" +
    ".avbp-fold .avbp-ask{position:absolute;inset:0;width:min(430px,calc(100% - 32px));height:fit-content;max-height:calc(100% - 24px);margin:auto;padding:30px 30px 26px;overflow:hidden;border-radius:18px;outline:none;color:#fff;font:500 15px/1.4 Inter,system-ui,sans-serif}" +
    ".avbp-fold .avbp-ask.still{overflow:auto;background:#002d82}" +
    ".avbp-fold .avbp-ask h2{margin:0;font-size:25px;font-weight:800;line-height:1.18;letter-spacing:-0.015em;text-wrap:pretty}" +
    ".avbp-fold .avbp-ask-logo{width:50px;height:50px;margin-bottom:18px}" +
    ".avbp-fold .avbp-ask-logo .avbp-fold-logo{display:block;width:50px;height:50px;transform-origin:0 0}" +
    ".avbp-fold .avbp-ask ul{margin:16px 0 0;padding:12px 0 0;border-top:1px solid #ffffff42;list-style:none}" +
    ".avbp-fold .avbp-ask li{display:flex;gap:12px;padding:6px 0;color:#e4ecf6;font-size:15px;font-weight:600;line-height:1.45}" +
    ".avbp-fold .avbp-ask li svg{width:18px;height:18px;margin-top:2px;flex:none;fill:none;stroke:#8ff0bd;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round}" +
    ".avbp-fold .avbp-ask li.no{color:#d6e2f7}" +
    ".avbp-fold .avbp-ask li.no svg{stroke:#ffb0a8}" +
    ".avbp-fold .avbp-ask-do{display:flex;justify-content:flex-end;gap:10px;margin-top:26px}" +
    ".avbp-fold .avbp-ask-do button{height:44px;padding:0 20px;border-radius:10px;color:#fff;font:600 16px/1 Inter,system-ui,sans-serif}" +
    ".avbp-fold .avbp-ask-do button:hover{background:#003aa7}" +
    ".avbp-fold .avbp-ask-do .yes{padding:0 28px;background:#fff;color:#002d82;font-weight:700}" +
    ".avbp-fold .avbp-ask-do .yes:hover{background:#dfe9f5}" +
    ".avbp-fold .avbp-ask :focus-visible{outline:2px solid #fff;outline-offset:3px}" +
    ".avbp-fold .avbp-ask p{margin:14px 0 0;color:#d6e2f7;font-size:14px;font-weight:600}" +
    "@media (max-width:760px){.avbp-fold .avbp-ask{padding:22px 20px 18px}}";
  const style = document.createElement('style');
  style.textContent = CSS;
  root.append(style);

  const MARK = { A: 'M-0.79 454C30.03 260.39 84.17 125.02 151.76 0L300.03 0C382.91 147.96 427.77 302.53 453.91 454L301.34 454C297.7 430.86 293.5 402.15 286.25 371L160.3 371C152.57 404.82 148.87 430.13 145.27 454Z', tri: 'M187.04 256C197.19 216.01 208.33 173.98 222.77 130.84C238.5 175.05 247.96 214.25 258.92 256Z', app: 'M108.6 322.5L108.7 320.8L108.9 319.4L109.1 318.3L109.5 317.3L110.1 316.2L110.7 315.5L111.7 314.5L112.5 313.9L113.5 313.4L114.0 313.2L115.2 312.7L116.6 312.4L118.1 312.1L119.8 311.9L121.7 311.9L123.0 311.9L124.8 312.1L125.9 312.3L126.9 312.6L127.8 313.0L129.1 313.6L129.8 314.1L130.8 315.0L131.4 315.6L132.1 316.7L132.5 317.5L133.0 318.8L133.3 319.7L133.6 321.2L133.7 322.2L133.7 323.8L133.7 325.0L133.5 326.8L133.2 328.3L132.8 329.3L132.2 330.7L131.7 331.5L130.8 332.6L130.1 333.3L129.4 333.9L128.5 334.5L127.2 335.1L126.2 335.5L124.5 336.0L123.3 336.2L121.4 336.4L120.1 336.4L118.4 336.3L116.9 336.2L116.2 336.0L115.0 335.7L113.8 335.3L112.9 334.7L112.4 334.4L111.6 333.8L111.0 333.1L110.4 332.3L110.0 331.5L109.6 330.6L109.3 329.7L109.0 328.2L108.8 327.3L108.7 325.8ZM140.3 310.0L140.5 312.5L140.9 314.9L141.3 317.2L141.6 318.3L142.3 320.5L143.2 322.5L144.1 324.4L144.7 325.3L145.9 327.0L147.2 328.6L148.7 330.1L149.5 330.7L151.2 332.0L152.1 332.5L154.0 333.6L155.0 334.0L157.1 334.8L158.3 335.1L160.6 335.6L163.1 336.0L165.8 336.2L169.8 336.2L173.6 336.1L176.8 335.8L178.9 335.4L180.3 335.1L180.8 335.4L181.0 335.5L181.6 335.6L198.3 335.6L198.9 335.5L199.1 335.4L199.6 335.2L200.0 334.8L200.2 334.5L200.4 334.0L200.5 333.4L200.5 281.6L200.4 281.0L200.3 280.7L200.0 280.2L199.6 279.8L199.4 279.7L198.9 279.4L198.3 279.4L181.6 279.4L181.0 279.4L180.8 279.5L180.2 279.9L177.8 279.4L175.3 279.0L174.0 278.9L171.4 278.8L168.5 278.8L167.0 278.8L164.2 279.1L162.9 279.3L160.3 279.7L159.1 280.0L156.7 280.8L155.6 281.2L153.5 282.1L152.5 282.6L150.6 283.8L148.9 285.1L147.3 286.6L146.6 287.4L145.3 289.0L144.1 290.9L143.1 292.8L142.6 293.9L141.8 296.0L141.2 298.3L140.7 300.8L140.6 302.0L140.3 304.7L140.2 307.5ZM161.6 307.2L161.7 305.4L161.8 303.8L162.0 302.5L162.3 301.3L162.7 300.1L163.3 298.9L164.0 297.9L164.6 297.3L165.3 296.8L165.7 296.6L166.5 296.2L167.5 295.9L168.0 295.8L169.1 295.6L170.4 295.6L171.4 295.8L172.2 296.1L172.7 296.3L173.7 296.9L174.4 297.6L174.9 298.1L175.6 299.0L176.0 299.8L176.3 300.6L176.6 301.6L176.9 302.7L177.0 303.9L177.1 305.2L177.1 308.5L177.0 311.4L176.8 313.2L176.6 314.7L176.2 316.0L175.8 317.0L175.4 317.6L174.7 318.3L174.2 318.6L173.6 318.9L172.9 319.1L172.2 319.3L170.4 319.5L168.3 319.5L166.8 319.3L165.6 318.9L164.9 318.6L164.3 318.2L163.5 317.4L162.9 316.5L162.5 315.5L162.1 314.4L161.9 313.3L161.7 311.6L161.6 309.9ZM230.9 335.6L233.4 336.0L236.1 336.2L239.1 336.2L241.9 336.2L244.9 336.0L247.0 335.8L249.1 335.4L251.3 334.9L253.5 334.3L254.6 333.9L256.7 333.0L257.7 332.5L258.7 331.9L259.7 331.2L260.6 330.5L261.5 329.8L262.4 328.9L263.3 328.0L264.1 327.0L264.8 325.9L265.5 324.8L266.2 323.6L266.8 322.2L267.3 320.8L267.8 319.4L268.2 317.8L268.6 316.1L268.9 314.3L269.1 312.4L269.2 310.4L269.2 308.3L269.2 306.8L269.0 303.7L268.9 302.3L268.5 299.6L267.9 297.0L267.1 294.6L266.2 292.4L265.7 291.4L264.6 289.4L263.3 287.7L262.6 286.9L261.1 285.4L259.4 284.0L258.6 283.4L256.7 282.3L255.7 281.8L253.7 280.9L252.6 280.5L250.4 279.9L248.0 279.4L245.5 279.0L243.0 278.8L240.3 278.8L237.3 278.8L234.5 279.1L231.8 279.5L229.4 280.0L229.2 279.8L228.7 279.5L228.4 279.4L227.8 279.4L211.2 279.4L210.6 279.4L210.3 279.5L209.8 279.8L209.4 280.2L209.3 280.5L209.1 281.0L209.0 281.6L209.0 351.0L209.1 351.6L209.3 352.1L209.4 352.4L209.8 352.8L210.3 353.0L210.6 353.1L211.2 353.2L227.8 353.2L228.4 353.1L228.7 353.0L229.2 352.8L229.6 352.4L229.9 351.9L230.0 351.3L230.0 351.0L230.0 335.5ZM231.9 307.2L231.9 305.4L232.0 303.8L232.2 302.5L232.5 301.3L232.9 300.1L233.5 298.9L234.3 297.9L234.9 297.3L235.5 296.8L235.9 296.6L236.8 296.2L237.7 295.9L238.2 295.8L239.4 295.6L240.6 295.6L241.7 295.8L242.4 296.1L242.9 296.3L243.9 296.9L244.7 297.6L245.2 298.1L245.8 299.0L246.2 299.8L246.6 300.6L246.9 301.6L247.1 302.7L247.3 303.9L247.4 305.2L247.3 308.5L247.2 311.4L247.1 313.2L246.8 314.7L246.5 316.0L246.0 317.0L245.7 317.6L245.0 318.3L244.4 318.6L243.8 318.9L243.2 319.1L242.4 319.3L240.6 319.5L238.5 319.5L237.1 319.3L235.8 318.9L235.1 318.6L234.5 318.2L233.8 317.4L233.2 316.5L232.7 315.5L232.4 314.4L232.1 313.3L232.0 311.6L231.9 309.9ZM299.6 335.6L302.1 336.0L304.8 336.2L307.8 336.2L310.6 336.2L313.6 336.0L315.7 335.8L317.9 335.4L320.1 334.9L322.2 334.3L323.3 333.9L325.4 333.0L326.4 332.5L327.4 331.9L328.4 331.2L329.4 330.5L330.3 329.8L331.2 328.9L332.0 328.0L332.8 327.0L333.6 325.9L334.3 324.8L334.9 323.6L335.5 322.2L336.1 320.8L336.6 319.4L337.0 317.8L337.3 316.1L337.6 314.3L337.8 312.4L337.9 310.4L338.0 308.3L337.9 306.8L337.8 303.7L337.6 302.3L337.2 299.6L336.6 297.0L335.9 294.6L334.9 292.4L334.4 291.4L333.3 289.4L332.0 287.7L331.3 286.9L329.8 285.4L328.2 284.0L327.3 283.4L325.4 282.3L324.5 281.8L322.4 280.9L321.4 280.5L319.1 279.9L316.8 279.4L314.3 279.0L311.7 278.8L309.0 278.8L306.0 278.8L303.2 279.1L300.5 279.5L298.1 280.0L297.9 279.8L297.4 279.5L297.2 279.4L296.6 279.4L279.9 279.4L279.4 279.4L279.1 279.5L278.6 279.8L278.2 280.2L278.0 280.5L277.8 281.0L277.7 281.6L277.7 351.0L277.8 351.6L278.0 352.1L278.2 352.4L278.6 352.8L279.1 353.0L279.4 353.1L279.9 353.2L296.6 353.2L297.2 353.1L297.7 352.9L297.9 352.8L298.3 352.4L298.5 352.1L298.7 351.6L298.8 351.0L298.8 335.5ZM300.6 307.2L300.7 305.4L300.8 303.8L301.0 302.5L301.3 301.3L301.7 300.1L302.3 298.9L303.0 297.9L303.6 297.3L304.3 296.8L304.7 296.6L305.5 296.2L306.5 295.9L307.0 295.8L308.1 295.6L309.4 295.6L310.4 295.8L311.1 296.1L311.6 296.3L312.7 296.9L313.4 297.6L313.9 298.1L314.6 299.0L315.0 299.8L315.3 300.6L315.6 301.6L315.8 302.7L316.0 303.9L316.1 305.2L316.1 308.5L316.0 311.4L315.8 313.2L315.6 314.7L315.2 316.0L314.8 317.0L314.4 317.6L313.7 318.3L313.2 318.6L312.6 318.9L311.9 319.1L311.1 319.3L309.4 319.5L307.2 319.5L305.8 319.3L304.6 318.9L303.9 318.6L303.3 318.2L302.5 317.4L301.9 316.5L301.4 315.5L301.1 314.4L300.9 313.3L300.7 311.6L300.6 309.9Z', io: 'M164.5 335.96C164.5 332.87 164.48 325.39 177.61 325.39C186.17 325.39 189.6 330.03 189.6 337.34C189.6 345.38 184.97 349.9 175.93 349.9C164.49 349.9 164.5 341.93 164.5 335.96ZM197.03 286.34C197.03 278.89 198.62 275 209.6 275C216.8 275 221.63 277.92 221.63 285C221.63 292.47 216.32 295.21 208.88 295.21C205.04 295.21 197.03 293.43 197.03 286.34ZM199.44 301.50H220.00V349.00H199.44ZM229.11 320.96C229.11 302.52 239.07 292.27 258.88 292.27C276.81 292.27 287.85 300.94 287.85 321.84C287.85 349.79 266.32 349.71 256.07 349.71C237.74 349.71 229.11 338 229.11 320.96ZM250.5 321.31C250.5 317.44 250.47 309.11 258.61 309.11C260.31 309.11 266 309.98 266 319.39C266 331.3 264.96 333 257.68 333C250.5 333 250.5 326.79 250.5 321.31Z' };
  const MAP = '<svg class="avbp-map" viewBox="0 0 22 20" aria-hidden="true"><path d="M1.5 4 8 1.5v14.5l-6.5 2.5z"/><path d="M8 1.5 14 4v14.5L8 16z"/><path d="M14 4l6.5-2.5V16L14 18.5z"/></svg>';
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12.500 5.500 5.500L20 7"/></svg>', CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const logo = (side) => `<svg class="avbp-fold-logo" viewBox="-8 -8 468 470" aria-hidden="true"><path class="all" fill="#fff" fill-rule="evenodd" d="${MARK.A}${MARK.tri}${MARK[side]}"/>${side === 'app' ? [MARK.A, MARK.tri, MARK.app].map((d) => `<path class="line" pathLength="1" d="${d}"/>`).join('') : ''}</svg>`;

  // ---------- the API ----------
  /** The answer, or { error }. */
  async function call(method, path, json) {
    try {
      const r = await fetch(`${API}/blueprints/${path}`, { method, credentials: 'include', cache: 'no-store', ...(json ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) } : {}) });
      const d = await r.json().catch(() => ({}));
      return r.ok ? d : { error: d.error || 'failed', status: r.status };
    } catch (e) { return { error: 'offline' }; }
  }
  let asking = null, access = null;   // { on, since }, asked once the switch is on. null: not known yet
  const known = () => (access ? Promise.resolve(access) : asking = asking || call('GET', 'access').then((a) => { asking = null; if (!a.error && !access) access = a; return access || a; }));
  const allow = () => call('PUT', 'access', {}).then((a) => { if (!a.error) access = a; return a; });
  const forget = () => call('DELETE', 'access').then((a) => { if (!a.error) access = a; return a; });
  const pass = () => { let points; try { points = window.AveragesGPA.points(); } catch (e) { /* the usual points */ } return call('POST', 'pass', points ? { points } : {}); };

  // ---------- the switch ----------
  let on = false;
  function incognito() { const m = window.FSD && window.FSD.me; if (m) return !!m.incognito || m.mode === 'demo'; try { return localStorage.getItem('averages_account_mode') === 'incognito'; } catch (e) { return false; } }
  function apply(yes) {
    on = !!yes && !incognito();
    root.toggleAttribute('data-blueprints', on);
    if (on) known();
    window.dispatchEvent(new CustomEvent('averages:blueprints', { detail: { on } }));
  }
  const feature = (window.avFeatures ? window.avFeatures() : fetch(`${API}/config/features`, { credentials: 'include' }).then((r) => (r.ok ? r.json() : null))).then((f) => !!(f && f.features && f.features.blueprints), () => false);
  // what the last page was told, so the button doesn't come in late
  try { const c = JSON.parse(get('averages_features') || 'null'); if (c && c.features && c.features.blueprints === true && !incognito()) { on = true; root.setAttribute('data-blueprints', ''); } } catch (e) { /* asked below */ }
  feature.then(apply);
  window.addEventListener('fs:ready', () => feature.then(apply));

  // ---------- folding ----------
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!(document.body && document.body.classList.contains('potato-mode'));
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  /** Too faint to see, but the browser paints it. */
  const FAINT = 0.0015;
  /** Waits until the browser keeps up again (so many quick frames in a row), but never longer than `most` ms. */
  async function quiet(frames, most) {
    const until = performance.now() + most;
    for (let last = performance.now(), n = 0; n < frames && last < until; ) {
      await frame();
      const now = performance.now();
      n = now - last < 26 ? n + 1 : 0;
      last = now;
    }
  }
  const stage = { box: null, moving: [], hurry: false, busy: false, asking: false };
  const make = (parent, cls, css = {}, html = '') => {
    const el = document.createElement('div');
    el.className = cls.split(' ').map((c) => (/^(fold|ask|on)\b/.test(c) ? 'avbp-' + c : c)).join(' ');
    el.innerHTML = html;
    for (const key in css) el.style[key] = typeof css[key] === 'number' ? `${css[key]}px` : css[key];
    parent.append(el);
    return el;
  };
  const $ = (sel, el) => el.querySelector(sel);
  /** Plays a list of moves: { el, frames, at, ms, ease }. backwards: the last one first.
      hold: shows the first picture until all of it is painted, then lets everything go at once. */
  async function play(moves, total, { speed = 1, backwards = false, hold = false, started } = {}) {
    if (stage.hurry) speed = 1e4;
    const list = moves.map(({ el, frames, at = 0, ms = total, ease = 'linear' }) =>
      el.animate(frames, { duration: ms / speed, delay: (backwards ? total - at - ms : at) / speed, easing: ease, direction: backwards ? 'reverse' : 'normal', fill: 'both' }),
    );
    stage.moving = list;
    if (hold) {
      for (const a of list) a.pause();
      // the sides that aren't up yet are painted now, too faint to see. Hidden, they'd be painted in the middle of a fold
      const faint = moves
        .filter(({ frames }) => frames[backwards ? frames.length - 1 : 0].opacity === 0)
        .map(({ el }) => el.animate([{ opacity: FAINT }, { opacity: FAINT }], { duration: 1e6, fill: 'both' }));
      await frame();
      await quiet(2, 300);
      for (const a of faint) a.cancel();
      started?.();
      for (const a of list) stage.hurry ? a.finish() : a.play();
    }
    await Promise.all(list.map(a => a.finished.catch(() => {})));
  }
  /** When a move with this easing is halfway, as a share of its time. */
  function halfway([x1, y1, x2, y2]) {
    const at = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    let lo = 0,
      hi = 1;
    for (let n = 0; n < 30; n++) at((lo + hi) / 2, y1, y2) < 0.5 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
    return at(lo, x1, x2);
  }

  /** The folds it takes to get a sheet down to something nearly square. Always the longer side. */
  function foldsFor(w, h) {
    const folds = [];
    while (folds.length < 3 && (folds.length < 2 || Math.max(w / h, h / w) > 1.35)) {
      const x = w >= h,
        cut = Math.round((x ? w : h) / 2);
      folds.push({ x, cut, w, h });
      if (x) w = cut;
      else h = cut;
    }
    return { folds, w, h };
  }
  /** A copy of a page exactly as it looks now: what's drawn on its graphs and how far it's scrolled too. */
  function copyOf(page, left, top, W, H) {
    const copy = page.cloneNode(true),
      from = [page, ...page.querySelectorAll('*')],
      to = [copy, ...copy.querySelectorAll('*')];
    copy.hidden = false;
    copy.inert = true;
    Object.assign(copy.style, { position: 'absolute', inset: 'auto', left: `${-left}px`, top: `${-top}px`, width: `${W}px`, height: `${H}px`, zIndex: 0 });
    from.forEach((el, n) => {
      if (el.tagName !== 'CANVAS' || !el.width) return;
      to[n].width = el.width;
      to[n].height = el.height;
      to[n].getContext('2d').drawImage(el, 0, 0);
    });
    const scrolled = from.map((el, n) => (el.scrollTop || el.scrollLeft ? [to[n], el.scrollLeft, el.scrollTop] : null)).filter(Boolean);
    return { copy, settle: () => scrolled.forEach(([el, x, y]) => el.scrollTo(x, y)) };
  }

  /** How long each fold takes. The first one swings half the window over, so it gets the most frames. */
  const EACH = [400, 330, 300];
  /** Lays out every fold of a page, with the moves that fold it up. side: what's printed on the back of it. */
  function layOut(page, side) {
    // the copy has the same ids as the page. It comes after it, so the app's own scripts always find the real one first
    if (document.body.lastElementChild !== stage.box) document.body.append(stage.box);
    const { box } = stage,
      W = box.clientWidth,
      H = box.clientHeight,
      { folds, w, h } = foldsFor(W, H),
      size = packetOf(W, H, w, h);
    const moves = [],
      total = EACH.slice(0, folds.length).reduce((sum, ms) => sum + ms, 170),
      layer = make(box, `fold-all on-${side}`),
      sheet = make(layer, 'fold-sheet');
    let settle = () => {};
    /** Only there from one moment to another. Two values for the very first moment would show the wrong one for a frame. */
    const between = (el, from, to) => {
      const a = from / total,
        b = to / total,
        before = a > 0 ? [{ opacity: 0 }, { opacity: 0, offset: a }] : [],
        after = b < 1 ? [{ opacity: 0, offset: b }, { opacity: 0 }] : [];
      moves.push({ el, frames: [...before, { opacity: 1, offset: a }, { opacity: 1, offset: b }, ...after] });
    };
    folds.forEach(({ x, cut, w: fw, h: fh }, n) => {
      const each = EACH[n],
        at = EACH.slice(0, n).reduce((sum, ms) => sum + ms, 0),
        end = at + each,
        last = n === folds.length - 1,
        until = last ? total : end;
      // it starts and stops gently, but keeps swinging from one fold into the next
      const curve = [...(n ? [0.35, 0.12] : [0.55, 0]), ...(last ? [0.4, 1] : [0.65, 0.88])],
        ease = `cubic-bezier(${curve})`,
        upright = at + each * halfway(curve); // the moment it stands on its edge: from then on you see the other side
      const stays = { left: 0, top: 0, width: x ? cut : fw, height: x ? fh : cut },
        goes = { left: x ? cut : 0, top: x ? 0 : cut, width: x ? fw - cut : fw, height: x ? fh : fh - cut };
      let under;
      if (n) {
        under = make(sheet, 'fold-paper', stays);
        between(under, at, until);
      } else {
        // the page itself is still there underneath. The half that folds over leaves the desk behind
        const desk = make(layer, 'fold-desk');
        layer.prepend(desk);
        between(desk, end, total);
        make(layer, 'fold-desk', { ...goes, backgroundPosition: `${-goes.left - 1}px ${-goes.top - 1}px` });
        layer.append(sheet);
        under = make(layer, 'fold-under', stays);
        layer.insertBefore(under, sheet);
        between(under, 0, end);
      }
      // the half that turns: its front and its back, each a sheet of its own that swings on the crease. (Both in one 3D box
      // would be simpler, but Firefox can't tell how big such a box is while it stands on its edge, and draws all of it again
      // for every frame.) What comes later is on top, so nothing needs sorting by depth
      const hinge = { ...goes, transformOrigin: x ? '0 50%' : '50% 0' },
        front = make(sheet, n ? 'fold-face fold-paper' : 'fold-face fold-page', hinge),
        back = make(sheet, `fold-face fold-paper${last ? '' : folds[n + 1].x ? ' next-x' : ' next-y'}`, hinge, last ? logo(side) : '');
      if (!n) {
        const c = copyOf(page, goes.left, goes.top, W, H);
        front.append(c.copy);
        settle = c.settle;
      }
      between(front, at, upright);
      between(back, upright, until);
      const turn = deg => (x ? `rotateY(${-deg}deg)` : `rotateX(${deg}deg)`),
        over = x ? ` translateX(${goes.width}px) rotateY(180deg)` : ` translateY(${goes.height}px) rotateX(180deg)`;
      moves.push({ el: front, at, ms: each, ease, frames: [{ transform: turn(0) }, { transform: turn(180) }] });
      moves.push({ el: back, at, ms: each, ease, frames: [{ transform: turn(0) + over }, { transform: turn(180) + over }] });
      // light: the flap gets darker as it stands up and lighter as it lies down, and it throws a shadow on what it lands on
      const dim = (el, frames) => moves.push({ el: make(el, 'fold-dim'), at, ms: each, ease, frames });
      dim(front, [{ opacity: 0 }, { opacity: 0.5, offset: 0.5 }, { opacity: 0.5 }]);
      dim(back, [{ opacity: 0.42 }, { opacity: 0.42, offset: 0.5 }, { opacity: 0 }]);
      dim(under, [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 0.3, offset: 0.86 }, { opacity: 0 }]);
    });
    // on its way to the middle while the last fold is still closing
    const x = (W - size.w) / 2,
      y = (H - size.h) / 2,
      from = total - 170 - EACH[folds.length - 1] * 0.75;
    moves.push({ el: sheet, at: from, ms: total - from, ease: 'cubic-bezier(.45, 0, .2, 1)', frames: [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${size.w / w}, ${size.h / h})` }] });
    return { layer, moves, total, settle, ...size };
  }
  /** The packet's size: small, the shape of a folded page, and on whole pixels, so it sits in exactly the same place on both sites. */
  function packetOf(W, H, w, h) {
    const scale = Math.min(190, Math.round(W * 0.42)) / Math.max(w, h),
      whole = (n, room) => 2 * Math.round((n * scale) / 2) + (room % 2);
    return { w: whole(w, W), h: whole(h, H) };
  }

  /** The packet, with both sides on it. Only the one that's up is drawn. */
  function packet(w, h, side) {
    const face = (which, turned) => `<div class="avbp-fold-face avbp-fold-paper avbp-on-${which}" style="opacity:${+(which === side)}${turned}">${logo(which)}</div>`;
    const el = make(stage.box, 'fold-packet', { width: w, height: h }, `<div class="avbp-fold-shadow"></div><div class="avbp-fold-two">${face('io', '')}${face('app', ';transform:rotateY(180deg)')}</div>`);
    $('.avbp-fold-two', el).style.transform = `rotateY(${side === 'io' ? 0 : 180}deg)`;
    return el;
  }
  function openStage() {
    stage.box = make(document.body || root, 'fold');
    stage.box.addEventListener('click', (e) => stage.asking || e.target.closest('.avbp-ask') || hurry());
    stage.busy = true;
    stage.hurry = false;
  }
  function closeStage() {
    stage.box?.remove();
    stage.box = null;
    if (root.hasAttribute('data-avbp-in')) {
      root.removeAttribute('data-avbp-in');
      // it's all been in place for a while: nothing starts over now
      for (const a of page().getAnimations({ subtree: true })) if (Number.isFinite(a.effect && a.effect.getComputedTiming().endTime)) a.finish();
    }
    stage.busy = stage.hurry = false;
    stage.moving = [];
  }
  /** Any click while it plays goes straight to the end of it. */
  function hurry() {
    stage.hurry = true;
    for (const a of stage.moving) a.finish();
  }

  /** Folds a page up. What's left is the packet, with that page's side up. */
  async function foldUp(page, side, speed) {
    const f = layOut(page, side),
      p = packet(f.w, f.h, side); // painted along with the rest, so it can turn over the moment the last fold is down
    p.style.opacity = FAINT;
    const folding = play(f.moves, f.total, { speed, hold: true });
    f.settle();
    await folding;
    p.style.opacity = '';
    f.layer.remove();
    return p;
  }
  /** Turns the packet over. first: the logo is drawn while it does. */
  async function turnOver(p, to, speed, first) {
    const a = to === 'app' ? 0 : 180,
      two = $('.avbp-fold-two', p),
      lines = [...p.querySelectorAll('.line')],
      all = $('.avbp-on-app .all', p),
      up = $(`.avbp-on-${to}`, p),
      down = $(`.avbp-on-${to === 'app' ? 'io' : 'app'}`, p),
      turn = { ms: 400, ease: 'cubic-bezier(.5, 0, .3, 1)' },
      moves = [
        { el: two, ...turn, frames: [{ transform: `rotateY(${a}deg) scale(1)` }, { transform: `rotateY(${a + 90}deg) scale(1.08)`, offset: 0.5 }, { transform: `rotateY(${a + 180}deg) scale(1)` }] },
        { el: $('.avbp-fold-shadow', p), ...turn, frames: [{ transform: 'none' }, { transform: 'scaleX(.12)', offset: 0.5 }, { transform: 'none' }] },
        { el: down, ...turn, frames: [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }] },
        { el: up, ...turn, frames: [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }] },
      ];
    if (first) {
      // the first time the logo is drawn while it "loads"
      lines.forEach((el, n) =>
        moves.push({
          el,
          at: 230 + n * 110,
          ms: 560,
          ease: 'cubic-bezier(.5, 0, .2, 1)',
          frames: [
            { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 1 },
            { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1 },
          ],
        }),
      );
      moves.push({ el: all, ms: 1180, frames: [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }] });
    }
    await play(moves, first ? 1180 : 400, { speed });
    two.style.transform = `rotateY(${a + 180}deg)`;
    up.style.opacity = 1;
    down.style.opacity = 0;
    for (const m of stage.moving) m.cancel();
  }
  /** Opens the packet out into a page. */
  async function unfold(p, page, side, speed) {
    const f = layOut(page, side),
      opening = play(f.moves, f.total, { speed, backwards: true, hold: true, started: () => p.remove() });
    f.settle();
    await opening;
  }
  const page = () => document.getElementById('app');

  /** The packet on its desk, before the page is even there: coming back, or on the way through without a click. */
  function cover(side) {
    openStage();
    stage.box.classList.add('desk');
    const W = stage.box.clientWidth, H = stage.box.clientHeight, f = foldsFor(W, H), size = packetOf(W, H, f.w, f.h);
    return packet(size.w, size.h, side);
  }
  const say = (text) => { const t = document.getElementById('toast'); if (!t) return; t.textContent = text; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3200); };
  const WHY = { offline: "You're offline, so Blueprints can't open.", feature_off: "Blueprints isn't turned on for your school yet.", incognito_mode: 'Blueprints needs Classic mode.', rate_limited: 'Too many tries. Wait a minute.' };
  const why = (error) => WHY[error] || "Blueprints couldn't open. Try again in a moment.";

  // While the question is up, the address is /auth/blueprints. That's a page too (public/auth/blueprints.html): a refresh
  // there, or a link to it, comes back to the page it was asked on and asks again.
  const AUTH = '/auth/blueprints', FROM = 'averages_blueprints_from';
  let was = '';   // the page's own address, while it says /auth/blueprints
  function address(cls) {
    if (was) return;
    was = location.pathname + location.search + location.hash;
    try { sessionStorage.setItem(FROM, JSON.stringify({ to: was, cls: cls || '' })); } catch (e) { /* a refresh asks on Grades */ }
    history.replaceState(history.state, '', AUTH);
  }
  function addressBack() {
    if (!was) return;
    history.replaceState(history.state, '', was);
    was = '';
    try { sessionStorage.removeItem(FROM); } catch (e) { /* off */ }
  }

  /** To the other site. The pass goes after the #, with the class to open and the way back. */
  function go(token, cls) {
    addressBack();   // first, so the browser's Back button finds the page and not the question
    const q = new URLSearchParams({ pass: token, back: location.pathname === '/' ? '/home' : location.pathname + location.search + location.hash });
    if (cls) q.set('class', cls);
    const L = window.AvI18n;   // the other site speaks the same language
    if (L) { q.set('lang', L.lang); q.set('names', !L.trOn() ? 'off' : L.serverOn() ? 'api' : 'here'); }
    location.assign(`${SITE}/#${q}`);
  }
  /** cls: the class it opens on. covered: the packet that's already up, when the page came here by itself. */
  async function open(cls, covered) {
    if (stage.box && document.body) document.body.append(stage.box);   // where the page's own words get translated
    if (stage.busy && !covered) return;
    const from = document.activeElement;
    const moves = !calm();
    if (!stage.box) openStage();
    if (!moves) stage.box.classList.add('desk');
    // asked for while the page folds, so there's nothing to wait for at the end of it
    let ready = known().then((a) => (a.error ? a : a.on ? pass() : null));
    let p = covered || null;
    if (moves && !covered) {
      const been = !!(access && access.on), speed = been ? 1.4 : 1.1;   // faster once they've seen it
      p = await foldUp(page(), 'io', speed);
      stage.box.classList.add('desk');
      await turnOver(p, 'app', speed, !been);
    }
    let got = await ready;
    if (!got || got.error === 'not_allowed') {
      stage.hurry = false;
      access = { on: false, since: null };
      address(cls);
      if (!(await ask(p))) return backOut(p, from);
      ready = allow().then((a) => (a.error ? a : pass()));
      got = await ready;
    }
    if (got.error) {
      if (got.status === 401) return void location.replace('/');   // signed out meanwhile
      say(why(got.error));
      return backOut(p, from);
    }
    go(got.pass, cls);
  }
  /** Cancelled, or it couldn't open: the page unfolds again. */
  async function backOut(p, from) {
    addressBack();
    if (p) {
      await turnOver(p, 'io', 1.4);
      stage.box.classList.remove('desk');
      await unfold(p, page(), 'io', 1.4);
    }
    closeStage();
    if (from && from.isConnected && from.focus) from.focus({ preventScroll: true });
  }

  /** The first time only: whether that site may see the grades. The packet opens into the question. */
  /** "Signed in as Sam R." Only the first letter of the last name, in case someone's looking over a shoulder. */
  function signedInAs() {
    const name = String((window.FSD && window.FSD.me && window.FSD.me.name) || '').trim().split(/\s+/).filter(Boolean);
    if (!name.length) return '';
    const el = document.createElement('i');
    el.textContent = name.length > 1 ? `${name[0]} ${name[name.length - 1][0]}.` : name[0];
    return `<span>Signed in as</span> <span data-no-t>${el.innerHTML}</span>${name.length > 1 ? '' : '.'} `;
  }
  function ask(p) {
    stage.asking = true;
    const card = make(
      stage.box,
      'ask',
      {},
      `<div class="avbp-ask-logo"></div><h2 id="avbpAsk">Let Blueprints use your Averages.io grades?</h2>
      <ul><li>${TICK}<span>Sees your classes, scores and how they're weighted</span></li><li class="no">${CROSS}<span>Can't see your messages or files</span></li><li class="no">${CROSS}<span>Can't change a real grade</span></li></ul>
      <div class="avbp-ask-do"><button type="button" data-no>Cancel</button><button type="button" class="yes" data-yes>Allow</button></div><p>${signedInAs()}<span>You can turn this off in Settings.</span></p>`,
    );
    card.tabIndex = -1;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'avbpAsk');
    const spot = $('.avbp-ask-logo', card);
    spot.innerHTML = logo('app');
    const inside = [...card.children].filter(el => el !== spot);
    // the blue of the packet stretches into the card while the logo moves to its corner
    const sheet = p && make(stage.box, 'ask-sheet');
    if (p) {
      sheet.setAttribute('data-anim-size', '');   // averages-fs-data.js takes sizes out of every animation that doesn't say this
      card.before(sheet);
    }
    const box = el => {
      const a = el.getBoundingClientRect(),
        b = stage.box.getBoundingClientRect();
      return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height };
    };
    const css = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, `${v}px`]));
    let small, large, start;
    if (p) {
      small = box(p);
      large = box(card);
      const a = box($('.avbp-fold-logo', p)),
        b = box($('.avbp-fold-logo', card));
      start = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
    }
    const grow = backwards => {
      const moves = [
        {
          el: sheet,
          ms: 440,
          ease: 'cubic-bezier(.6, 0, .12, 1)',
          frames: [
            { ...css(small), background: '#0041ba', borderRadius: '0px' },
            { ...css(large), background: '#002d82', borderRadius: '18px' },
          ],
        },
        { el: $('.avbp-fold-logo', card), ms: 440, ease: 'cubic-bezier(.6, 0, .12, 1)', frames: [{ transform: start }, { transform: 'none' }] },
        ...inside.map((el, n) => ({
          el,
          at: 240 + n * 45,
          ms: 240,
          ease: 'ease-out',
          frames: [
            { opacity: 0, transform: 'translateY(8px)' },
            { opacity: 1, transform: 'none' },
          ],
        })),
      ];
      return play(moves, 620, { backwards, speed: backwards ? 1.7 : 1.1 });
    };
    const settled = () => {
      // it's where it belongs: let go of the moves, so the browser draws the words sharp again
      for (const a of stage.moving) a.cancel();
      sheet.hidden = true;
      card.classList.add('still');
    };
    if (p) {
      p.style.visibility = 'hidden';
      grow(false).then(() => stage.asking && settled());
    } else card.classList.add('still');
    card.focus({ preventScroll: true });
    return new Promise(done => {
      const answer = async yes => {
        if (!stage.asking) return;
        stage.asking = false;
        removeEventListener('keydown', keys, true);
        if (p) {
          for (const a of stage.moving) a.cancel();
          sheet.hidden = false;
          card.classList.remove('still');
          await grow(true);
          p.style.visibility = '';
          sheet.remove();
        }
        card.remove();
        done(yes);
      };
      const keys = e => {
        if (e.key === 'Escape') answer(false);
        if (e.key !== 'Tab') return;
        const list = [...card.querySelectorAll('button')],
          at = list.indexOf(document.activeElement);
        e.preventDefault();
        list[(at + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
      };
      addEventListener('keydown', keys, true);
      $('[data-yes]', card).addEventListener('click', () => answer(true));
      $('[data-no]', card).addEventListener('click', () => answer(false));
    });
  }

  // ---------- coming back, and passing through ----------
  /**
   * The page says it's ready with gray bars still on it, and fills in part by part. Each part makes Firefox draw all of it
   * again, paper too. So it unfolds once the bars you'd see are gone, or after `most` ms when something takes long.
   */
  async function filledIn(most) {
    const until = performance.now() + most;
    const bars = () => [...page().querySelectorAll('.skel-bar')].some((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight && r.bottom > 0; });
    while (performance.now() < until && bars()) await new Promise((done) => setTimeout(done, 40));
    await quiet(3, 400);
  }
  /** Runs `then` once the page is drawn (or after a while, if it never says so). */
  function drawn(then) {
    let done = false;
    const run = () => { if (done) return; done = true; requestAnimationFrame(() => requestAnimationFrame(then)); };
    if (window.FSD && window.FSD.CLASSES) run();
    window.addEventListener('fs:ready', run, { once: true });
    setTimeout(run, 7000);
  }
  (function arriving() {
    const u = new URL(location.href), back = /#unfold$/.test(u.hash), through = u.searchParams.has('blueprints');
    if (!back && !through) return;
    const cls = /^\d{1,20}$/.test(u.searchParams.get('class') || '') ? u.searchParams.get('class') : '';
    if (through) { u.searchParams.delete('blueprints'); u.searchParams.delete('class'); }
    history.replaceState(history.state, '', u.pathname + u.search + u.hash.replace(/#unfold$/, ''));
    if (calm()) { if (through) drawn(() => feature.then((yes) => (yes ? open(cls) : say(why('feature_off'))))); return; }
    root.setAttribute('data-avbp-in', '');
    const p = cover(back ? 'io' : 'app');
    if (back) return drawn(async () => { await filledIn(1500); stage.box.classList.remove('desk'); await unfold(p, page(), 'io', 1.4); closeStage(); });
    // sent here by Blueprints for a pass: straight back, or the question first
    drawn(() => feature.then((yes) => {
      if (yes && !incognito()) return open(cls, p);
      say(why(yes ? 'incognito_mode' : 'feature_off'));
      return backOut(p);
    }));
  })();
  // the browser's own Back shows the page exactly as it was left: folded up
  window.addEventListener('pageshow', (e) => { if (e.persisted) closeStage(); });

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-blueprint]');
    if (!b || !on) return;
    e.preventDefault(); e.stopPropagation();
    open(b.dataset.blueprint || '');
  }, true);

  window.AvBlueprints = { on: () => on, known, forget, open: (cls) => open(cls || ''), MAP };
})();

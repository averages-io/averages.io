/*
 * Ask A.I.'s answers, laid out to fit the question: a week for what's due, the pages themselves for files, a chart for
 * how a class is going, a slider for what it takes, a score with its points for one assignment. And the questions
 * suggested under an answer.
 *
 * The API says which lookup an answer came from (res.view, averages.api src/ask.ts AskView) and which items it found
 * (res.refs). What's drawn here comes from those items and what this page already has (FSD), so nothing is asked of
 * the model again. make() gives null when an answer doesn't fit a layout, or when this page's numbers don't match the
 * ones in the answer: averages-ask.js then shows the plain list.
 */
(function () {
  'use strict';
  if (window.AvAskView) return;

  const D = () => window.FSD || {};
  const X = () => window.FSX || {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const t = (s) => (window.AvI18n ? window.AvI18n.t(s) : s);
  const tx = (s, x) => t(s).replace('{x}', () => x);   // "How am I doing in {x}?" in the app's language, with the name as it is
  const num = (n) => String(Math.round(n * 100) / 100);
  const locale = () => (window.AvI18n && window.AvI18n.locale) || 'en-US';
  const pf = (v) => (X().pf ? X().pf(v) : (+v).toFixed(1));
  const LETTERS = [[97, 'A+'], [93, 'A'], [90, 'A-'], [87, 'B+'], [83, 'B'], [80, 'B-'], [77, 'C+'], [73, 'C'], [70, 'C-'], [67, 'D+'], [63, 'D'], [60, 'D-'], [-1e9, 'F']];
  const letter = (p) => LETTERS.find(([m]) => p >= m)[1];
  const nice = (l) => esc(String(l).replace('-', '−'));   // a real minus sign, as wide as the plus
  const tone = (l) => 'v-g' + String(l).charAt(0).toLowerCase();
  const DAY = 864e5;
  let uid = 0;

  // ---------- styles ----------
  const CSS = [
    // sizes follow the answer's own column: the small window, the page, and wide pages
    '.ask-pg,.ask-pop{container:asklog/inline-size}',
    '.askv{display:grid;gap:12px;min-width:0;--gap:12px}.askv *{box-sizing:border-box}',
    '.askv a{color:inherit;text-decoration:none}.askv small{display:block;font-size:12.5px;line-height:1.4;font-weight:700;color:var(--muted)}',
    '.askv :is(a,button,input):focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
    '.askv>*{animation:askvUp .42s cubic-bezier(.2,.8,.2,1) backwards}.askv>:nth-child(2){animation-delay:.07s}.askv>:nth-child(3){animation-delay:.14s}',
    '@keyframes askvUp{from{opacity:0;transform:translateY(10px)}}@keyframes askvGrow{from{transform:scaleX(0)}}',
    '.askv-p{background:var(--panel);border-radius:18px;padding:16px 18px;min-width:0}',
    // cards: a step up from what's behind them, in the window and on the page, light and dark
    '.askv{--base:var(--sheet)}html:not([data-theme="dark"]) .ask-pg .askv{--panel:var(--sheet)}html[data-theme="dark"] .askv{--base:var(--panel)}',
    '.askv-more{margin:0;font-size:13px;font-weight:700;color:var(--muted)}',
    '.askv .ask-ic{width:34px;height:34px;padding:0;margin:0;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none;line-height:0;background:var(--inner);color:var(--ink-2)}',
    '.askv .ask-ic svg{width:18px;height:18px;display:block}.askv .ask-ic.ask-em1{background:color-mix(in srgb,var(--c,#9ca3af) 20%,#fff)}.askv .ask-ic.ask-em1 svg{width:21px;height:21px}',
    '.askv .ask-ic.ask-fi{background:none}.askv .ask-ic.ask-fi svg{width:30px;height:30px}',
    '.askv-b{display:inline-flex;align-items:center;justify-content:center;flex:none;height:34px;padding:0 13px;border-radius:11px;background:var(--ink);color:var(--field)!important;font-size:13px;font-weight:800;white-space:nowrap;position:relative;z-index:1}.askv-b:hover{opacity:.86}',
    '.askv-b.v-q{background:var(--field);color:var(--ink)!important}.askv-b.v-q:hover{background:var(--inner);opacity:1}',

    // what's due: days down the side, or side by side where there's room
    '.askv-w{display:grid;gap:14px}',
    '.askv-d{display:grid;grid-template-columns:46px minmax(0,1fr);gap:4px 12px;align-items:start}.askv-d.v-no{display:none}',
    '.askv-dh{display:grid;justify-items:center;gap:1px;padding-top:6px;font-size:12.5px;font-weight:800;color:var(--muted);line-height:1.2;text-align:center}',
    '.askv-dh b{font-size:21px;font-weight:900;color:var(--ink);line-height:1.2;font-variant-numeric:tabular-nums}.askv-dh.v-now b{background:var(--accent);color:#fff;border-radius:10px;padding:1px 8px}html[data-theme="dark"] .askv-dh.v-now b{color:#1c0a08}',
    '.askv-dl{display:grid;gap:8px;min-width:0}',
    '.askv-e{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 12px;align-items:center;padding:12px 14px;border-radius:16px;overflow:hidden;background:color-mix(in srgb,var(--c,var(--muted)) 15%,var(--base));transition:background .15s}',
    '.askv-e:hover{background:color-mix(in srgb,var(--c,var(--muted)) 24%,var(--base))}',
    '.askv-e .v-tx{min-width:0}.askv-e .v-tx b{display:block;font-size:14.5px;font-weight:800;line-height:1.3;overflow-wrap:anywhere}.askv-e small{color:var(--ink-2)}',
    '.askv-e>a.v-go::after,.askv-e .v-tx a::after{content:"";position:absolute;inset:0}.askv-e .v-tx a:hover{text-decoration:underline;text-underline-offset:3px}',
    '.askv-e .v-en{position:relative;display:flex;align-items:center;gap:10px;pointer-events:none}.askv-e .v-en>*{pointer-events:auto}.askv-e .v-en:empty{display:none}',
    '.askv-fs{grid-column:1/-1;display:flex;gap:10px;margin-top:10px;min-width:0}.askv-fs:empty{display:none}.askv-fs .askv-f{width:86px;flex:0 1 86px}.askv-fs .askv-f.v-land{width:132px;flex-basis:132px}',
    '.askv.v-bz .askv-fs{display:none}',
    '@container asklog (min-width:940px){',
    '.askv-w.v-cols{width:min(1080px,calc(100cqw - 40px));margin-left:calc((100% - min(1080px,100cqw - 40px))/2);grid-template-columns:var(--cols);gap:10px;align-items:stretch}',
    '.askv-w.v-cols .askv-d{display:flex;flex-direction:column;align-items:stretch;gap:8px}.askv-w.v-cols .askv-dh{display:flex;align-items:center;gap:7px;min-height:34px;padding:0 2px;font-size:14px}',
    '.askv-w.v-cols .askv-dl{flex:1;display:flex;flex-direction:column}.askv-w.v-cols .askv-d.v-no .askv-dl{border-radius:16px;min-height:60px;background:repeating-linear-gradient(135deg,var(--panel) 0 7px,transparent 7px 14px)}',
    '.askv-w.v-cols .askv-e{flex:none;min-height:124px;grid-template-columns:auto minmax(0,1fr);align-content:start;padding:14px}.askv-w.v-cols .askv-e .v-tx{grid-column:1/-1;margin-top:8px}.askv-w.v-cols .askv-e .v-en{grid-row:1;grid-column:2;justify-self:end}',
    '.askv-w.v-cols .askv-fs{position:relative;display:block;height:142px;margin:6px 0 -14px}.askv-w.v-cols .askv-fs:empty{display:none}.askv-w.v-cols .askv-fs .askv-f{position:absolute;bottom:var(--b);left:var(--x);width:var(--w)!important;transform:rotate(var(--r));transition:transform .28s cubic-bezier(.2,.8,.2,1)}',
    '.askv-w.v-cols .askv-fs .askv-f:is(:hover,:focus-visible){transform:rotate(var(--r)) translateY(-20px);z-index:3}}',

    // a file: the page itself, over a drawing of one until it's here
    '.askv-f{display:block;border:0;padding:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;position:relative;z-index:1;flex:none;min-width:0}',
    '.askv-th{display:block;position:relative;overflow:hidden;border-radius:7px;background:#fff;box-shadow:0 0 0 1px rgba(20,21,31,.1),0 5px 14px rgba(20,21,31,.18);transition:transform .25s cubic-bezier(.2,.8,.2,1);aspect-ratio:80/104}',
    '.askv-th.v-slides,.askv-th.v-sheet,.askv-th.v-image{aspect-ratio:4/3}.askv-th.v-slides{aspect-ratio:16/9.5}',
    '.askv-th>svg{position:absolute;inset:0;width:100%;height:100%;display:block}.askv-pt,.askv-th img{position:absolute;inset:0;width:100%;height:100%}.askv-th img{object-fit:cover;object-position:top}.askv-pt canvas{display:block;width:100%!important;height:100%!important;object-fit:cover;object-position:top;background:#fff;animation:askvIn .3s ease}@keyframes askvIn{from{opacity:0}}',
    // a file with no picture to show (a typed answer, a zip, a draft in another app, one that couldn't be drawn): a small card with its icon and name, never a made-up page
    '.askv-gl .askv-f:is(.v-flat,:has([data-pthumb-skip])){padding:12px;border-radius:14px;background:var(--panel);align-self:end}.askv-gl .askv-f:is(.v-flat,:has([data-pthumb-skip])):hover{background:var(--inner)}.askv-gl .askv-f:is(.v-flat,:has([data-pthumb-skip])) .askv-nm{min-height:0;align-items:center}.askv-f:has([data-pthumb-skip]) .askv-th,.askv-fs .askv-f:has([data-pthumb-skip]),.askv-t .askv-f:has([data-pthumb-skip]){display:none}',
    '.askv-g{display:grid;gap:18px}.askv-gr{display:grid;gap:10px;min-width:0;align-content:end}.askv-gr h4{margin:0;font-size:13px;font-weight:800;color:var(--muted)}',
    '.askv-gl{display:grid;grid-template-columns:repeat(auto-fill,minmax(134px,1fr));gap:18px 16px;align-items:end}',
    '.askv-gl .askv-f{display:grid;gap:10px}.askv-gl .askv-f:hover .askv-th{transform:translateY(-6px)}',
    '.askv-nm{display:flex;gap:9px;align-items:center;min-width:0}.askv-gl .askv-nm{align-items:flex-start;min-height:54px}.askv-nm>span:last-child{min-width:0}.askv-nm b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13.5px;font-weight:800;line-height:1.3;overflow-wrap:anywhere}.askv-nm small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '@container asklog (min-width:940px){.askv-g.v-wide{width:min(1000px,calc(100cqw - 40px));margin-left:calc((100% - min(1000px,100cqw - 40px))/2)}.askv-g.v-wide .askv-gl{grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:22px 20px}}',
    // a handful of files: every one in the same row, each group over its own
    '@container asklog (min-width:640px){.askv-g.v-few{display:flex;gap:28px}.askv-g.v-few .askv-gr{flex:var(--k) 1 calc((var(--k) - 1)*16px);max-width:calc(var(--k)*200px)}.askv-g.v-few .askv-gl{grid-template-columns:repeat(var(--k),minmax(0,1fr));gap:16px}}',

    // how a class is going
    '.askv-h{display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap}.askv-h>div{display:grid;gap:6px}.askv-h .v-ar{font-size:30px;font-weight:700;color:var(--muted)}',
    '.askv-n{font-family:var(--display,inherit);font-size:68px;line-height:.9;font-weight:900;font-style:italic;letter-spacing:-.045em;font-variant-numeric:tabular-nums;color:var(--ink)}.askv-n.v-pj{color:var(--muted)}',
    '.askv-cht{display:flex;align-items:center;gap:10px;margin-bottom:10px}.askv-cht b{flex:1;font-size:14px;font-weight:800;color:var(--ink-2)}',
    '.askv-ch{position:relative;height:190px}.askv-ch svg{display:block;width:100%;height:190px;overflow:visible}',
    '.askv-ch .v-bd{stroke:var(--inner);stroke-width:1.5;stroke-dasharray:2 5}.askv-ch text{font-size:11px;font-weight:800;fill:var(--muted)}.askv-ch .v-ln{fill:none;stroke:var(--c);stroke-width:3;stroke-linejoin:round;stroke-linecap:round}.askv-ch .v-fl{fill:var(--c);opacity:.1}',
    '.askv-ch .v-dt{fill:var(--panel);stroke:var(--c);stroke-width:2.5}.askv-ch :is(.v-dt.v-on,.v-dt.v-end){fill:var(--c);stroke:var(--panel)}.askv-ch .v-pl{stroke:var(--c);stroke-width:3;stroke-dasharray:4 5}.askv-ch .v-pd{fill:var(--panel);stroke:var(--c);stroke-width:2.5;stroke-dasharray:3 2.4}.askv-ch .v-pt{fill:var(--ink);font-size:12px;font-weight:900}',
    '.askv-tip{position:absolute;z-index:2;pointer-events:none;max-width:220px;padding:7px 10px;border-radius:10px;background:var(--ink);color:var(--field);font-size:12.5px;font-weight:800;line-height:1.35;transform:translate(-50%,calc(-100% - 12px));opacity:0;transition:opacity .12s}.askv-tip.v-on{opacity:1}.askv-tip small{color:inherit;opacity:.75;font-size:12px}',
    'html[data-theme="dark"] .askv-ch,html[data-theme="dark"] .askv-rb{--c:color-mix(in srgb,var(--cc) 70%,#fff)}',
    '.askv-r{display:grid;gap:2px}.askv-r>a,.askv-r>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) 58px;gap:4px 16px;align-items:center;padding:9px 10px;margin:0 -10px;border-radius:12px}.askv-r>a:hover{background:var(--inner)}',
    '.askv-r b{display:block;font-size:14px;font-weight:800;line-height:1.3;overflow-wrap:anywhere}.askv-r em{font-style:normal;font-size:14px;font-weight:900;text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)}.askv-r em.v-up{color:var(--good)}.askv-r em.v-dn{color:var(--bad)}',
    '.askv-hd{margin:0 0 6px;font-size:14px;font-weight:800;color:var(--ink-2)}',

    // points: what was earned, then what was missed (red) or what went past full marks (green)
    '.askv-pb{display:flex;gap:3px;height:30px;min-width:0}.askv-pb u,.askv-pb s{text-decoration:none;border-radius:4px;transform-origin:0 0;animation:askvGrow .6s cubic-bezier(.2,.8,.2,1) .15s backwards}',
    '.askv-pb u{flex:var(--g) 1 0;min-width:0;display:flex;align-items:center;padding-left:11px;border-radius:9px 4px 4px 9px;background:color-mix(in srgb,var(--ink) 24%,var(--panel));color:var(--ink);font-size:13.5px;font-weight:900;font-variant-numeric:tabular-nums;overflow:hidden}.askv-pb u:only-child{border-radius:9px}',
    '.askv-pb s{flex:var(--n) 1 0;min-width:8px;border-radius:4px 9px 9px 4px;background:var(--miss)}.askv-pb s:only-child{border-radius:9px}.askv-pb.v-x s{background:var(--over);margin:-5px 0;min-width:16px;animation-delay:.6s}',
    '.askv{--miss:#e5484d;--over:#23804f}html[data-theme="dark"] .askv{--miss:#ff6b6b;--over:#5fd08f}',

    // one assignment's score
    '.askv-s{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:20px;padding:22px 20px 18px;background:color-mix(in srgb,var(--c,var(--muted)) 15%,var(--base))}.askv-s:hover{background:color-mix(in srgb,var(--c,var(--muted)) 24%,var(--base))}',
    '.askv-s .fst{zoom:1.35}.askv-s .v-tx{flex:1 1 170px;min-width:0}.askv-s .v-tx b{display:block;font-size:17px;font-weight:900;line-height:1.3;overflow-wrap:anywhere}.askv-s .v-tx a::after{content:"";position:absolute;inset:0;border-radius:18px}.askv-s small{color:var(--ink-2)}',
    '.askv-s .v-bb{flex:1 0 100%;display:grid;gap:9px}.askv-s .askv-pb{height:36px}.askv-s .v-bb p{display:flex;justify-content:space-between;gap:12px;margin:0;font-size:13px;font-weight:800}.askv-s .v-bb .v-m{color:var(--bad)}.askv-s .v-bb .v-o{color:var(--good)}',
    '.askv-q{display:flex;gap:12px}.askv-q .v-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.askv-q .v-av{position:relative;overflow:hidden;flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;color:#fff;font-size:13px;font-weight:900;background:var(--c,var(--muted))}.askv-q p{margin:3px 0 0;font-size:14.5px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-line}',
    '.askv-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.askv-2 strong{display:block;margin-top:4px;font-size:21px;font-weight:900;letter-spacing:-.02em;line-height:1.25;font-variant-numeric:tabular-nums}.askv-2 .v-up{color:var(--good)}.askv-2 .v-dn{color:var(--bad)}',
    '.askv-t{display:flex;align-items:center;gap:14px}.askv-t .askv-f{width:64px}.askv-t .askv-f.v-land{width:92px}.askv-tl{display:grid;gap:10px}',

    // missing work
    '.askv-e.v-ms{--c:#e5484d}',
    // classes and everything else, a line each
    '.askv-l{display:grid;gap:6px}.askv-l .askv-e{background:var(--panel);padding:10px 14px}.askv-l .askv-e:hover{background:var(--inner)}.askv-l .askv-e small{color:var(--muted)}',

    // what it takes
    '.askv-nd{display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px 26px;align-items:center;padding:18px}.askv-nd .v-nw{display:grid;gap:8px;min-width:112px}.askv-nd .v-nw .askv-n{min-width:1.6em}',
    '.askv-sl{position:relative;padding:34px 0 28px}.askv-zs{display:flex;gap:3px;height:56px;border-radius:14px;overflow:hidden}.askv-zs span{display:flex;align-items:center;justify-content:center;min-width:0;overflow:hidden;font-size:14px;font-weight:900;color:var(--ink-2);background:color-mix(in srgb,var(--z) 34%,var(--panel));transition:background .15s}.askv-zs span.v-on{color:#fff;background:var(--z)}',
    '.v-ga{--z:var(--good)}.v-gb{--z:#1f6f8f}.v-gc{--z:var(--warn)}.v-gd,.v-gf{--z:var(--bad)}html[data-theme="dark"] .v-gb{--z:#4aa3c7}html[data-theme="dark"] .askv-zs span.v-on{color:#0d1117}',
    '.askv-sl input{position:absolute;left:0;right:0;top:34px;width:100%;height:56px;margin:0;opacity:0;cursor:grab;touch-action:pan-y}.askv-sl input:active{cursor:grabbing}',
    '.askv-kn{position:absolute;top:27px;height:70px;width:6px;margin-left:-3px;border-radius:3px;background:var(--ink);box-shadow:0 0 0 3px var(--panel);pointer-events:none}.askv-kn b{position:absolute;bottom:calc(100% + 4px);left:50%;transform:translateX(calc(-50% + var(--sh,0px)));white-space:nowrap;font-size:14.5px;font-weight:900;font-variant-numeric:tabular-nums}.askv-sl input:focus-visible~.askv-kn{outline:2px solid var(--accent);outline-offset:4px}',
    '.askv-mk{position:absolute;bottom:0;font-size:12.5px;font-weight:800;color:var(--muted);white-space:nowrap;transform:translateX(var(--tx,-50%))}.askv-mk::before{content:"";position:absolute;bottom:calc(100% + 1px);left:var(--tk,50%);width:2px;height:6px;margin-left:-1px;border-radius:1px;background:var(--muted)}',
    '.askv-cs{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.askv-cs button{border:0;height:30px;padding:0 12px;border-radius:10px;background:var(--field);color:var(--ink-2);font:inherit;font-size:13px;font-weight:800;cursor:pointer}.askv-cs button:hover{background:var(--inner)}.askv-cs button[aria-pressed=true]{background:var(--ink);color:var(--field)}',

    // the small window
    '@container asklog (max-width:560px){.askv{gap:10px}.askv-p{padding:14px;border-radius:16px}.askv-n{font-size:54px}.askv-h .v-ar{font-size:24px}.askv-nd{grid-template-columns:minmax(0,1fr);gap:12px;padding:14px}.askv-nd .v-nw{grid-template-columns:auto minmax(0,1fr);align-items:center;gap:14px}.askv-zs span{font-size:12.5px}',
    '.askv-r>a,.askv-r>div{grid-template-columns:minmax(0,1fr) auto}.askv-r .askv-pb{grid-column:1/-1;grid-row:2;height:24px}.askv-s{padding:16px;gap:12px 16px}.askv-s .fst{zoom:1.15}.askv-2 strong{font-size:18px}.askv-2{gap:10px}',
    '.askv-e:has(.askv-b){grid-template-columns:auto minmax(0,1fr)}.askv-e:has(.askv-b) .v-en{grid-column:2;justify-content:space-between;margin-top:8px}.askv-gl{grid-template-columns:repeat(2,minmax(0,1fr))}.askv-ch,.askv-ch svg{height:160px}}',

    // questions to ask next
    '.ask-nx{display:flex;flex-wrap:wrap;gap:8px}.ask-nx button{min-height:36px;padding:6px 14px;border:0;border-radius:13px;background:none;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 17%,transparent);color:var(--ink);font:inherit;font-size:13.5px;font-weight:700;line-height:1.35;text-align:left;cursor:pointer;transition:background .15s}.ask-nx button:hover{background:color-mix(in srgb,var(--ink) 7%,transparent)}.ask-nx button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
    'body.potato-mode .askv,body.potato-mode .askv *{animation:none!important;transition:none!important}@media (prefers-reduced-motion:reduce){.askv,.askv *{animation:none!important;transition:none!important}}',
  ].join('\n');
  (function () { const st = document.createElement('style'); st.id = 'askvStyle'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); })();

  // ---------- the student's own data, for an item in the answer ----------
  /** The class and assignment an item's address names. */
  function ids(ref) {
    const h = String((ref && ref.href) || ''), c = /[?&]course=([^&#]+)/.exec(h), a = /[?&]a=([^&#]+)/.exec(h);
    try { return { c: c ? decodeURIComponent(c[1]) : '', a: a ? decodeURIComponent(a[1]) : '' }; } catch (e) { return { c: '', a: '' }; }
  }
  const cls = (id) => (D().C && D().C[id]) || null;
  const color = (c) => (c && /^#[0-9a-f]{3,8}$|^rgb|^hsl/i.test(String(c.color || '')) ? String(c.color) : '');
  const tint = (c) => (color(c) ? ` style="--c:${esc(color(c))};--cc:${esc(color(c))}"` : '');
  const cats = (cid) => arr(((D().gradebook || {})[cid] || {}).categories);
  const isGraded = (a) => a.graded && typeof a.score === 'number' && !a.missing;
  /** What this page knows about an item: its due date, points, status and score. null: nothing. */
  function work(ref) {
    const k = ids(ref); if (!k.c || !k.a || !cls(k.c)) return null;
    const w = arr(D().ASG).find((x) => x.c === k.c && x.id === k.a);
    let g = null, cat = '';
    arr(((D().gradebookAll || {})[k.c] || {}).categories).some((x) => { const a = arr(x.assignments).find((y) => String(y.id) === k.a); if (a) { g = a; cat = x.name || ''; } return !!a; });
    if (!w && !g) return null;
    const graded = g && isGraded(g);
    return { id: k.a, c: k.c, raw: w || null, title: ref.title, cat, due: w ? w.dueAt : g.due || null, pts: (w && w.pts) || (g && g.points > 0 ? g.points : null),
      st: w ? w.st : graded ? 'graded' : g.missing ? 'missing' : 'due', got: graded ? g.score : null, note: (g && g.comment) || '', at: graded ? g.gradedAt || 0 : 0,
      turned: w ? w.turned : null, late: !!(w && w.turnedLate), test: !!(w && w.kind === 'test') };
  }
  /** The app's sticker for a piece of work, '' when there's nothing to say. */
  function sticker(w, size) {
    if (!w || !X().st) return '';
    const o = { id: w.id, size: size || 'sm' };
    if (w.st === 'graded' && w.got != null) return w.pts ? X().st('graded', Object.assign(o, { letter: letter((w.got / w.pts) * 100), got: num(w.got), pts: num(w.pts) })) : '';
    if (w.st === 'missing') return X().st('missing', o);
    if (w.st === 'turned') return X().st(w.late ? 'turnedlate' : 'turned', o);
    return '';
  }
  const clock = (ms) => { const f = D().fmt; return f && f.timeOf ? f.timeOf(ms) : ''; };
  const dayOf = (ms) => D().fmt.startOfDay(ms);
  const fmtDay = (ms, o) => { try { return new Date(ms).toLocaleDateString(locale(), o); } catch (e) { return ''; } };

  // ---------- grades, worked out the way the API and the Grades tab do ----------
  const counts = (a) => a.graded && typeof a.score === 'number' && a.points > 0;   // a missing mark's 0 counts too, as on Schoology
  function sums(list, skip) {
    const S = list.map((c) => { const s = { name: c.name || '', w: c.weight > 0 ? c.weight : 0, e: 0, p: 0 }; arr(c.assignments).forEach((a) => { if (counts(a) && String(a.id) !== skip) { s.e += a.score; s.p += a.points; } }); return s; });
    return S.some((s) => s.w) ? S.filter((s) => s.w) : [S.reduce((x, s) => ({ name: '', w: 100, e: x.e + s.e, p: x.p + s.p }), { name: '', w: 100, e: 0, p: 0 })];
  }
  function gradeOf(S, at, e, p) {
    let W = 0, V = 0;
    S.forEach((s, i) => { const E = s.e + (i === at ? e : 0), P = s.p + (i === at ? p : 0); if (P > 0) { W += s.w; V += s.w * (E / P); } });
    return W ? (V / W) * 100 : null;
  }
  /** How much each graded assignment moves the class grade now: the grade with it, less the grade without it. */
  function movers(cid) {
    const list = cats(cid), now = gradeOf(sums(list)); if (now == null) return [];
    const out = [];
    list.forEach((c) => arr(c.assignments).forEach((a) => {
      if (!counts(a)) return;
      const without = gradeOf(sums(list, String(a.id)));
      if (without != null) out.push({ a, cat: c.name || '', d: now - without });
    }));
    return out.filter((x) => Math.abs(x.d) >= 0.05).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  }
  const pointsBar = (g, of) => `<span class="askv-pb${g > of ? ' v-x' : ''}" aria-hidden="true">${g > 0 ? `<u style="--g:${Math.min(g, of)}">${num(g)}</u>` : ''}${g === of ? '' : `<s style="--n:${Math.abs(of - Math.max(0, g))}"></s>`}</span>`;
  const signed = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}%`;

  // ---------- files ----------
  const LISTS = [];   // each group of files drawn here, so opening one can go on to the next
  let filesP = null;
  /** The class files: with the page, or asked for once when an answer needs them (this page may not load them itself). */
  function files() {
    const have = D().raw && D().raw.files; if (have && Array.isArray(have.files)) return Promise.resolve(have.files);
    if (filesP) return filesP;
    try { const c = JSON.parse(sessionStorage.getItem('averages_extras_fs_files') || 'null'); if (c && c.who === D().me.uid && Date.now() - c.at < 3e5 && c.data && Array.isArray(c.data.files)) return Promise.resolve(c.data.files); } catch (e) { /* storage off */ }
    filesP = X().api('/data/files').then((r) => arr(r && r.files), () => { filesP = null; return []; });
    return filesP;
  }
  const opt = (k) => { try { return (JSON.parse(localStorage.getItem('averages_settings_options') || '{}') || {})[k] !== false; } catch (e) { return true; } };
  const extOf = (n) => (/\.([a-z0-9]{1,6})$/i.exec(String(n || '')) || ['', ''])[1].toLowerCase();
  const kindOf = (n) => { const x = extOf(n); return /^(pptx?|key|odp|gslides?)$/.test(x) ? 'slides' : /^(xlsx?|csv|numbers|ods|gsheet)$/.test(x) ? 'sheet' : /^(png|jpe?g|gif|webp|heic|svg)$/.test(x) ? 'image' : 'doc'; };
  const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  /** The Files page's drawing of a document, slides, a sheet or a picture, cropped to the page. */
  function drawn(kind, name, c) {
    const h = hash(name), w = (i) => 34 + ((h >>> (i * 3)) % 5) * 7, ln = (x, y, l, o) => `<rect x="${x}" y="${y}" width="${l}" height="4" rx="2" fill="#1f2230" opacity="${o || 0.14}"/>`, at = (b, s) => `<svg viewBox="${b}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><rect x="0" y="0" width="160" height="140" fill="#fff"/>${s}</svg>`;
    c = esc(c || '#5a5c70');
    if (kind === 'slides') return at('16 22 128 76', `<rect x="16" y="22" width="44" height="76" fill="${c}" opacity=".9"/><circle cx="38" cy="60" r="${10 + (h % 6)}" fill="#fff" opacity=".35"/><rect x="70" y="34" width="${46 + (h % 20)}" height="7" rx="3.5" fill="#1f2230" opacity=".8"/>${[0, 1, 2].map((i) => `<circle cx="73" cy="${56 + i * 12}" r="2.5" fill="${c}"/>${ln(80, 54 + i * 12, w(i))}`).join('')}`);
    if (kind === 'sheet') return at('18 16 124 93', `<rect x="18" y="16" width="124" height="14" fill="#1e8e4e"/><g stroke="#1f2230" stroke-opacity=".1">${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M18 ${42 + i * 12}h124"/>`).join('')}${[1, 2, 3].map((i) => `<path d="M${18 + i * 31} 30v86"/>`).join('')}</g>${[0, 1, 2, 3, 4].map((i) => ln(24 + (i % 2) * 62, 34 + i * 12, 14 + ((h >>> i) % 12), 0.22) + ln(55 + (i % 3) * 31, 34 + i * 12, 10 + ((h >>> (i + 2)) % 10))).join('')}`);
    if (kind === 'image') return at('0 0 160 120', `<rect width="160" height="120" fill="${['#cfe3f5', '#f6dcc8', '#e2dcf2'][h % 3]}"/><circle cx="${110 + (h % 20)}" cy="34" r="12" fill="#fff" opacity=".8"/><path d="M0 92Q40 ${60 + (h % 14)} 80 86T160 ${78 + (h % 10)}V120H0Z" fill="${c}" opacity=".55"/><path d="M0 104Q50 86 100 102T160 98V120H0Z" fill="${c}" opacity=".85"/>`);
    return at('40 14 80 104', `<rect x="50" y="26" width="${30 + (h % 18)}" height="6" rx="3" fill="${c}" opacity=".85"/>${[0, 1, 2, 3].map((i) => ln(50, 40 + i * 9, w(i))).join('')}${h % 3 === 0 ? `<rect x="50" y="78" width="60" height="26" rx="3" fill="${c}" opacity=".16"/>` : [4, 5, 6, 7].map((i) => ln(50, 80 + (i - 4) * 9, w(i))).join('')}`);
  }
  /**
   * One file, ready to draw: { name, sub, kind, color, view (its address in the app's viewer), pdf (that's a PDF), key,
   * raw, href (where it goes when the viewer can't show it) }.
   */
  // what Schoology makes a page of: a typed answer (.html) also comes with a "preview", but it's an empty page
  const OFFICE = /\.(docx?|dotx?|pptx?|ppsx?|xlsx?|odt|odp|ods|rtf)$/i;
  function classFile(f) {
    const url = X().fileUrl(f, true), isPdf = /\.pdf$/i.test(f.name), copy = !isPdf && f.preview === true && OFFICE.test(f.name) && opt('officePdfPreviews');
    return { name: f.name, sub: f.parentTitle || '', kind: kindOf(f.name), color: color(cls(f.course)), raw: f, pdf: isPdf || copy, view: copy ? url.replace(/&view=1$/, '') + '&as=pdf' : url, dl: X().fileUrl(f, false),
      show: isPdf || copy || !!X().prev.kind(f.name), href: `/course-hub?course=${encodeURIComponent(f.course)}#materials/x${encodeURIComponent(f.id)}` };
  }
  function sentFile(f) {
    const url = `${X().apiBase}/data/submission-file?section=${encodeURIComponent(f.course)}&assignment=${encodeURIComponent(f.assignment)}&revision=${encodeURIComponent(f.revision)}&file=${encodeURIComponent(f.id)}`, isPdf = /\.pdf$/i.test(f.name), copy = !isPdf && f.preview === true && OFFICE.test(f.name) && opt('officePdfPreviews');
    return { name: f.name, sub: '', kind: kindOf(f.name), color: color(cls(f.course)), raw: f, pdf: isPdf || copy, view: copy ? `${url}&as=pdf` : `${url}&view=1`, dl: url, key: `sub-${f.revision}-${f.id}${isPdf ? '' : '-pdf'}`,
      show: isPdf || copy || !!X().prev.kind(f.name), href: `/course-hub?course=${encodeURIComponent(f.course)}&a=${encodeURIComponent(f.assignment)}` };
  }
  /** Whether there's a real picture of the file to show. */
  const pictured = (f) => !!(f.raw && X().prev && X().prev.on() && (f.pdf || X().prev.kind(f.name) === 'image'));
  /** A file's picture: a drawing of a page while it loads, then the page. '' when there's none to show. */
  function thumb(f) {
    if (!pictured(f)) return '';
    const over = f.pdf ? `<span class="askv-pt" ${X().prev.attrs(f.raw, f.view, f.key || '')}></span>` : `<img src="${esc(f.view)}" alt="" loading="lazy" onerror="this.setAttribute('data-pthumb-skip','fail')">`;
    return `<span class="askv-th v-${f.kind}">${drawn(f.kind, f.name, f.color)}${over}</span>`;
  }
  /** Whether a drawn page is all one color: an empty page says nothing, so it isn't shown. */
  function empty(c) {
    try {
      const s = document.createElement('canvas'); s.width = s.height = 48; const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 48, 48);
      const d = x.getImageData(0, 0, 48, 48).data; for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 6) return false;
      return true;
    } catch (e) { return false; }
  }
  if (window.MutationObserver) new MutationObserver((ms) => ms.forEach((m) => { const el = m.target; if (el.classList && el.classList.contains('askv-pt') && el.classList.contains('has-pthumb') && !el.dataset.pthumbSkip) { const c = el.querySelector('canvas'); if (c && empty(c)) el.dataset.pthumbSkip = 'empty'; } })).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });
  /** Files as buttons. named: with the name under each. */
  function fileBtns(list, named, place) {
    const g = LISTS.push(list) - 1;
    return list.map((f, i) => {
      const land = f.kind !== 'doc', at = place ? ` style="${place(i, land)}"` : '';
      const label = named && window.AveragesFileIcons ? `<span class="askv-nm">${window.AveragesFileIcons.html(f.type || f.name, { size: 30 })}<span><b data-no-t>${esc(f.name)}</b>${f.sub ? `<small data-no-t>${esc(f.sub)}</small>` : ''}</span></span>` : '';
      return `<button type="button" class="askv-f avfi-host${land ? ' v-land' : ''}${pictured(f) ? '' : ' v-flat'}" data-fg="${g}" data-fi="${i}" aria-label="${esc(tx('Open {x}', f.name))}"${named ? '' : ` title="${esc(f.name)}"`}${at}>${thumb(f)}${label}</button>`;
    }).join('');
  }
  function openFile(g, i) {
    const list = LISTS[g] || [], f = list[i], P = window.AveragesPreview; if (!f) return;
    if (!P || !f.show) { window.location.href = f.href; return; }
    const can = list.filter((x) => x.show);
    P.open(can.map((x) => Object.assign({ name: x.name, url: x.view, download: x.dl, sub: x.sub }, x.pdf ? { kind: 'pdf' } : {})), can.indexOf(f));
  }

  // ---------- the layouts ----------
  const bare = (s) => String(s || '').replace(/ \((?:today|tomorrow|yesterday|now|in [^)]*|[^)]* ago)\)/g, '');
  /** One line: its picture, its name (the whole line opens it), a line under it, and what goes at the end. */
  function line(U, r, small, end, more) {
    const c = cls(ids(r).c), plain = !(r.href && U.ok(r.href));
    return `<div class="askv-e${more && more.cls ? ' ' + more.cls : ''}"${more && more.cls === 'v-ms' ? '' : tint(c)}>${U.tile(r)}<span class="v-tx">${plain ? `<b data-no-t>${esc(r.title)}</b>` : `<a href="${esc(r.href)}"><b data-no-t>${esc(r.title)}</b></a>`}${small ? `<small>${small}</small>` : ''}</span><span class="v-en">${end || ''}</span>${(more && more.under) || ''}</div>`;
  }
  const dots = (a) => a.filter(Boolean).join(' · ');
  const ptsText = (n) => (n ? `${num(n)} ${esc(t(n === 1 ? 'point' : 'points'))}` : '');

  // where each file sits in a fanned-out handful: left %, turn, how far it's tucked under the edge
  const FAN = { 1: [[14, -3, -46]], 2: [[4, -4, -40], [42, 4, -34]], 3: [[2, -5, -42], [27, 2, -46], [50, 5, -20]], 4: [[0, -6, -46], [20, -2, -42], [42, 3, -38], [62, 6, -30]] };
  const fan = (n) => (i, land) => { const p = FAN[Math.min(4, n)][i]; return `--x:${p[0]}%;--r:${p[1]}deg;--b:${p[2]}px;--w:${n === 1 ? (land ? 78 : 62) : land ? 48 : 37}%`; };

  function week(U, res) {
    const xs = res.refs.map((r) => ({ r, w: work(r) }));
    if (!xs.length || xs.some((x) => !x.w || !x.w.due || x.r.kind !== 'assignment')) return null;
    const by = new Map(); xs.forEach((x) => { const d = dayOf(x.w.due); by.set(d, (by.get(d) || []).concat(x)); });
    const days = [...by.keys()].sort((a, b) => a - b), today = dayOf(Date.now()), first = days[0], last = days[days.length - 1];
    // side by side only for days that make up a week, and not too many things in any one of them
    const cols = days.length > 1 && first >= today && last - first < 7 * DAY && Math.max(...[...by.values()].map((v) => v.length)) <= 4;
    const busy = xs.length > 7, shown = [];
    if (cols) for (let d = new Date(first); d.getTime() <= last; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) { const wk = d.getDay() % 6; if (by.has(d.getTime()) || wk) shown.push(d.getTime()); }
    else shown.push(...days);
    const html = shown.map((d) => {
      const list = by.get(d) || [], near = d === today;
      return `<div class="askv-d${list.length ? '' : ' v-no'}"><div class="askv-dh${near ? ' v-now' : ''}"><span>${esc(near && !cols ? t('Today') : fmtDay(d, { weekday: 'short' }))}</span><b>${esc(cols || new Date(d).getMonth() === new Date(today).getMonth() ? new Date(d).getDate() : fmtDay(d, { month: 'numeric', day: 'numeric' }))}</b></div><div class="askv-dl">${list.map(({ r, w }) => line(U, r, dots([`<span data-no-t>${esc((cls(w.c) || {}).name || '')}</span>`, ptsText(w.pts), esc(clock(w.due))]), sticker(w), { under: busy ? '' : `<span class="askv-fs" data-asg="${esc(w.c)}:${esc(w.id)}"></span>` })).join('')}</div></div>`;
    }).join('');
    const tracks = shown.map((d) => (by.has(d) ? 'minmax(0,1fr)' : 'minmax(56px,.36fr)')).join(' ');
    return { kind: 'week', html: `<div class="askv-w${cols ? ' v-cols' : ''}" style="--cols:${tracks}">${html}</div>`, busy, first: xs[0] };
  }

  /** The files on each assignment in the answer, once they're known: small pages under it. */
  function fillFiles(root, U) {
    const boxes = [...root.querySelectorAll('.askv-fs[data-asg]')]; if (!boxes.length || !U.may('files')) return;
    files().then((all) => {
      boxes.forEach((b) => {
        const [c, a] = b.dataset.asg.split(':'), list = all.filter((f) => f.kind === 'assignment' && String(f.course) === c && String(f.parent) === a).map(classFile).filter(pictured).slice(0, 4);
        b.removeAttribute('data-asg'); if (list.length) b.innerHTML = fileBtns(list, false, fan(list.length));
      });
    }, () => { /* the assignments show without them */ });
  }

  function fileWall(U, res) {
    const xs = res.refs.filter((r) => r.kind === 'file'); if (!xs.length || xs.length !== res.refs.length || xs.length > 12) return null;
    const group = (r) => (/(?:^| · )Class file(?: · |$)/.test(r.sub) ? 0 : /(?:^|\b)(Canva design|Google (?:Doc|Slides|Sheet|Drive file))\b/.test(r.sub) ? 1 : 2);
    const names = [t('From your teachers'), t('Drafts'), t('Turned in')];
    const draw = (all) => {
      const g = [[], [], []];
      xs.forEach((r) => {
        const x = /#materials\/x([^&#]+)$/.exec(r.href), id = x ? decodeURIComponent(x[1]) : '', f = id && all ? all.find((y) => String(y.id) === id) : null, k = group(r), c = cls(ids(r).c);
        const parts = String(r.sub || '').split(' · '), on = parts.find((p) => /^on /.test(p));
        g[k].push(f ? classFile(f) : { name: r.title, type: r.type, sub: on ? on.slice(3) : k === 1 ? parts[0] : (c && c.name) || '', kind: r.type === 'canva' ? 'image' : kindOf(extOf(r.title) ? r.title : `x.${r.type || ''}`), color: color(c), href: r.href, show: false });
      });
      const used = g.map((l, i) => [names[i], l]).filter(([, l]) => l.length);
      return used.map(([n, l]) => `<div class="askv-gr" style="--k:${l.length}">${used.length > 1 ? `<h4>${esc(n)}</h4>` : ''}<div class="askv-gl">${fileBtns(l, true)}</div></div>`).join('');
    };
    const have = D().raw && D().raw.files && arr(D().raw.files.files);
    return { kind: 'files', html: `<div class="askv-g${xs.length > 5 ? ' v-wide' : ' v-few'}">${draw(have)}</div>`, first: { r: xs[0] },
      after: have ? null : (root) => files().then((all) => { const b = root.querySelector('.askv-g'); if (b && all.length) b.innerHTML = draw(all); }) };
  }

  const CHARTS = {};
  function chartSvg(o, w) {
    const H = w < 420 ? 160 : 190, L = 32, R = 12, T = 12, B = 26, v = o.steps.map((s) => s.v), last = v.length - 1, P = o.proj, all = P == null ? v : v.concat(P), n = P == null ? Math.max(1, last) : last + 1;
    const mn = Math.min(...all), mx = Math.max(...all), mid = (mn + mx) / 2, span = Math.max(10, mx - mn + 3), lo = Math.floor(mid - span / 2), hi = Math.max(Math.ceil(mid + span / 2), Math.ceil(mx + span * 0.16));
    const x = (i) => L + (i / n) * (w - L - R), y = (g) => T + (1 - (g - lo) / (hi - lo)) * (H - T - B), pts = v.map((g, i) => `${x(i).toFixed(1)},${y(g).toFixed(1)}`).join('L');
    let ly = -99; const bands = LETTERS.map(([m]) => m).filter((m) => m > lo && m < hi).map((m) => { const yy = y(m), lab = Math.abs(yy - ly) >= 16; if (lab) ly = yy; return `<line class="v-bd" x1="${L}" x2="${w - R}" y1="${yy}" y2="${yy}"/>${lab ? `<text x="0" y="${yy + 4}">${nice(letter(m))}</text>` : ''}`; }).join('');
    const every = Math.max(1, Math.ceil(n / (w < 480 ? 3 : 5))), date = (i) => (o.steps[i].at && D().fmt ? D().fmt.shortDate(o.steps[i].at) : '');
    const labels = v.map((g, i) => (date(i) && (i < every || date(i) !== date(i - every)) && ((i % every === 0 && last - i >= every) || (i === last && w >= 480)) ? `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === last && P == null ? 'end' : 'middle'}">${esc(date(i))}</text>` : '')).join('');
    const id = `askvS${++uid}`, zx = x(last), py = P == null ? 0 : y(P);
    o.at = v.map((g, i) => [x(i), y(g)]).concat(P == null ? [] : [[x(n), py]]);
    return `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(o.label)}">${P == null ? '' : `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--c)" stroke-opacity=".28" stroke-width="2"/></pattern></defs><rect x="${zx}" y="${T}" width="${x(n) - zx}" height="${H - T - B}" fill="url(#${id})"/>`}${bands}${labels}
      <path class="v-fl" d="M${pts}L${zx},${H - B}L${x(0)},${H - B}Z"/><path class="v-ln" d="M${pts}"/>${P == null ? '' : `<line class="v-pl" x1="${zx}" y1="${y(v[last])}" x2="${x(n)}" y2="${py}"/>`}
      ${v.map((g, i) => `<circle class="v-dt${i === last ? ' v-end' : ''}" cx="${x(i)}" cy="${y(g)}" r="${i === last ? 5 : 3.5}"/>`).join('')}
      ${P == null ? '' : `<circle class="v-pd" cx="${x(n)}" cy="${py}" r="5"/><text class="v-pt" x="${x(n) - 9}" y="${py + (P < v[last] ? 19 : -10)}" text-anchor="end">${nice(letter(P))} ${esc(pf(P))}%</text><text x="${x(n)}" y="${H - 6}" text-anchor="end">${esc(t('Proj.'))}</text>`}</svg>`;
  }
  function chart(c, proj) {
    const steps = arr(c.steps); if (steps.length < 2) return '';
    const id = `c${++uid}`; CHARTS[id] = { steps, proj, label: `${c.name}: ${pf(steps[0].v)}% → ${pf(steps[steps.length - 1].v)}%${proj == null ? '' : `, ${t('Projected')} ${pf(proj)}%`}` };
    return `<div class="askv-p"${tint(c)}><div class="askv-cht"><b>${esc(t('Your grade, after each assignment'))}</b><a class="askv-b v-q" href="/course-hub?course=${encodeURIComponent(c.id)}#grades" data-whatif="${esc(c.id)}">${esc(t('What-if'))}</a></div><div class="askv-ch fsx-g" data-ch="${id}"><div class="askv-tip"></div></div></div>`;
  }
  function drawCharts(root) {
    root.querySelectorAll('[data-ch]').forEach((b) => {
      const o = CHARTS[b.dataset.ch]; let w0 = 0; if (!o) return;
      const fit = () => { const w = Math.round(b.clientWidth); if (w < 80 || Math.abs(w - w0) < 2) return; w0 = w; const s = b.querySelector('svg'); if (s) s.remove(); b.insertAdjacentHTML('afterbegin', chartSvg(o, w)); };
      fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(b);
    });
  }
  function chartHover(e) {
    const b = e.target.closest && e.target.closest('.askv-ch[data-ch]'), o = b && CHARTS[b.dataset.ch];
    document.querySelectorAll('.askv-tip.v-on').forEach((x) => { if (!b || !b.contains(x)) { x.classList.remove('v-on'); x.parentNode.querySelectorAll('.v-dt.v-on').forEach((d) => d.classList.remove('v-on')); } });
    if (!o || !o.at) return;
    const px = e.clientX - b.getBoundingClientRect().left; let i = 0; o.at.forEach((p, k) => { if (Math.abs(p[0] - px) < Math.abs(o.at[i][0] - px)) i = k; });
    const tip = b.querySelector('.askv-tip'), s = o.steps[i], w = b.clientWidth;
    tip.innerHTML = s ? `<span class="fsx-n">${nice(letter(s.v))} · ${esc(pf(s.v))}%</span><small data-no-t>${esc(s.t)}${s.of ? ` · ${num(s.got)}/${num(s.of)}` : ''}</small>` : `${nice(letter(o.proj))} · ${esc(pf(o.proj))}%<small>${esc(t('If your recent scores hold'))}</small>`;
    tip.style.left = `${Math.max(90, Math.min(w - 90, o.at[i][0]))}px`; tip.style.top = `${o.at[i][1]}px`; tip.classList.add('v-on');
    b.querySelectorAll('.v-dt').forEach((d, k) => d.classList.toggle('v-on', k === i));
  }

  /** The number an answer gives for a class is the one this page has (another grading period's, or a newer one, isn't). */
  const saysPct = (text, pct) => (String(text || '').match(/\d+(?:\.\d+)?(?=\s?%)/g) || []).some((x) => Math.abs(Number(x) - pct) < 0.06);

  function klass(U, res, breakdown) {
    const c = cls(ids(res.refs[0]).c); if (!c || c.none || !U.may('grades') || res.view.args.term) return null;
    if (!saysPct(breakdown ? U.lead : res.refs[0].sub, c.pct)) return null;
    const L = c.grade || letter(c.pct), P = U.may('gpa') && c.predicted && /^[A-F]/.test(c.predicted) && typeof c.predictedPct === 'number' ? c.predictedPct : null;
    const head = `<div class="askv-h"><div><span class="askv-n fsx-g">${nice(L)}</span><small><span class="fsx-g">${esc(pf(c.pct))}%</span> ${esc(t('now'))}</small></div>${P == null ? '' : `<span class="v-ar" aria-hidden="true">→</span><div title="${esc(t('If your recent scores hold'))}"><span class="askv-n v-pj fsx-g">${nice(c.predicted)}</span><small><span class="fsx-g">${esc(pf(P))}%</span> ${esc(t('projected'))}</small></div>`}</div>`;
    let rows = '';
    if (breakdown) {
      const list = arr((D().CATS || {})[c.id]);
      rows = list.length > 1 ? `<div class="askv-p"><p class="askv-hd">${esc(t('What it\'s made of'))}</p><div class="askv-r">${list.map(([n, w, p]) => `<div><span><b data-no-t>${esc(n)}</b><small>${num(w)}% ${esc(t('of your grade'))}</small></span><span class="fsx-g">${p == null ? `<small>${esc(t('Nothing graded yet'))}</small>` : pointsBar(Math.round(p * 10) / 10, 100)}</span><em class="fsx-g">${p == null ? '' : `${esc(pf(p))}%`}</em></div>`).join('')}</div></div>` : '';
    } else {
      const m = movers(c.id).slice(0, 4).sort((a, b) => a.d - b.d);
      rows = m.length > 1 ? `<div class="askv-p"><p class="askv-hd">${esc(t('What moves it most'))}</p><div class="askv-r">${m.map((x) => `<a href="/course-hub?course=${encodeURIComponent(c.id)}&a=${encodeURIComponent(x.a.id)}"><span><b data-no-t>${esc(x.a.title)}</b><small>${dots([`<span data-no-t>${esc(x.cat)}</span>`, `${num(x.a.score)}/${num(x.a.points)}`])}</small></span>${pointsBar(x.a.score, x.a.points)}<em class="fsx-g ${x.d < 0 ? 'v-dn' : 'v-up'}">${signed(x.d)}</em></a>`).join('')}</div></div>` : '';
    }
    // what's due next comes with a class's summary: kept, under the grade
    const next = breakdown ? [] : res.refs.slice(1).filter((r) => r.kind === 'assignment');
    const due = next.length ? `<div class="askv-l">${next.map((r) => { const w = work(r); return line(U, r, dots([esc(bare(String(r.sub).replace(/^Next up · /, ''))), w ? ptsText(w.pts) : '']), sticker(w)); }).join('')}</div>` : '';
    return { kind: 'class', html: head + chart(c, P) + rows + due, cid: c.id };
  }

  function result(U, res) {
    const r = res.refs[0], w = work(r); if (!w || w.st !== 'graded' || w.got == null || !w.pts || !U.may('grades')) return null;
    const c = cls(w.c), pct = (w.got / w.pts) * 100, d = w.got - w.pts, steps = arr(c.steps), at = steps.findIndex((s) => s.id === w.id);
    const from = at > 0 ? steps[at - 1].v : null, to = at >= 0 ? steps[at].v : null;
    const move = from == null ? '' : `<div class="askv-p"><small>${esc(t('What it did to your grade'))}</small><strong class="fsx-g">${esc(pf(from))}% → ${esc(pf(to))}%</strong><small class="fsx-g ${to > from ? 'v-up' : to < from ? 'v-dn' : ''}">${letter(from) === letter(to) ? `${nice(letter(to))} · ${signed(to - from)}` : `${nice(letter(from))} → ${nice(letter(to))}`}</small></div>`;
    const mates = []; cats(w.c).forEach((k) => { if ((k.name || '') === w.cat) arr(k.assignments).forEach((a) => { if (isGraded(a) && a.points > 0 && String(a.id) !== w.id) mates.push(a); }); });
    const E = mates.reduce((s, a) => s + a.score, 0), Pp = mates.reduce((s, a) => s + a.points, 0);
    const rest = mates.length && w.cat ? `<div class="askv-p"><small>${esc(t('The rest of'))} <span data-no-t>${esc(w.cat)}</span></small><strong class="fsx-g">${esc(pf((E / Pp) * 100))}%</strong><small>${mates.length} ${esc(t(mates.length === 1 ? 'other graded' : 'others graded'))}</small></div>` : '';
    const only = arr(c.teachers).length === 1 ? c.teachers[0].name : '', who = c.teacher || only || t('Your teacher'), ini = D().fmt.initials(who), pic = X().teacherPhoto ? X().teacherPhoto({ c: w.c, name: who }) : '';   // over the initials, which stay when it won't load
    const note = w.note ? `<div class="askv-p askv-q fsx-g"${tint(c)}><span class="v-av" aria-hidden="true">${esc(ini)}${pic ? `<img src="${esc(pic)}" alt="" onerror="this.remove()">` : ''}</span><div><small><span data-no-t>${esc(who)}</span> ${esc(t('left a comment'))}</small><p data-no-t>${esc(w.note)}</p></div></div>` : '';
    const score = `<div class="askv-p askv-s"${tint(c)}>${sticker(w, 'lg')}<span class="v-tx"><a href="${esc(r.href)}"><b data-no-t>${esc(r.title)}</b></a><small>${dots([`<span class="fsx-g">${num(Math.round(pct * 10) / 10)}%</span>`, `<span data-no-t>${esc(c.name)}</span>`, w.cat ? `<span data-no-t>${esc(w.cat)}</span>` : ''])}</small></span><span class="v-bb fsx-g">${pointsBar(w.got, w.pts)}<p><span>${ptsText(w.pts)}</span>${d < 0 ? `<span class="v-m">${num(-d)} ${esc(t('missed'))}</span>` : d > 0 ? `<span class="v-o">${num(d)} ${esc(t('extra credit'))}</span>` : `<span class="v-o">${esc(t('Full marks'))}</span>`}</p></span></div>`;
    const can = U.may('turnins') && !(w.raw && (w.raw.outside || w.raw.disc || w.raw.noDrop));
    return { kind: 'result', html: `${score}${note}${move || rest ? `<div class="askv-2">${move}${rest}</div>` : ''}`, cid: w.c, w,
      // what was turned in, asked for once (one Schoology request): it comes in under the rest, so nothing moves
      after: !can ? null : (root) => X().api(`/data/submissions?for=${encodeURIComponent(`${w.c}:${w.id}`)}`).then((s) => {
        const mine = arr(s && s.files).filter((f) => String(f.assignment) === w.id), newest = Math.max(0, ...mine.map((f) => +f.at || 0)), list = mine.filter((f) => (+f.at || 0) === newest).slice(0, 4).map(sentFile);
        if (!list.length || !root.isConnected) return;
        const when = newest ? dots([esc(t('You turned this in')), esc(D().fmt.dayLabel(newest, Date.now()))]) : esc(t('You turned this in'));
        const btns = fileBtns(list, false), each = btns.split('</button>').filter(Boolean).map((b) => `${b}</button>`);
        root.insertAdjacentHTML('beforeend', `<div class="askv-p askv-tl">${list.map((f, i) => `<div class="askv-t">${pictured(f) ? each[i] : ''}<${pictured(f) ? 'span' : `a href="${esc(f.href)}"`} class="askv-nm">${window.AveragesFileIcons ? window.AveragesFileIcons.html(/\.html?$/i.test(f.name) ? 'txt' : f.name, { size: 30 }) : ''}<span>${/^written answer\.html?$/i.test(f.name) ? `<b>${esc(t('Written answer'))}</b>` : `<b data-no-t>${esc(f.name)}</b>`}<small>${when}</small></span></${pictured(f) ? 'span' : 'a'}></div>`).join('')}</div>`);
      }) };
  }

  /** One assignment that isn't graded: when it's due, whether it's in, and the files on it. */
  function single(U, res) {
    const r = res.refs[0], w = work(r); if (!w) return null;
    const small = dots([`<span data-no-t>${esc((cls(w.c) || {}).name || '')}</span>`, w.due ? `${esc(t('Due'))} ${esc(D().fmt.dayLabel(w.due, Date.now()))}` : '', w.due ? esc(clock(w.due)) : '', ptsText(w.pts)]);
    return { kind: 'one', html: `<div class="askv-w"><div class="askv-dl">${line(U, r, small, sticker(w), { under: `<span class="askv-fs" data-asg="${esc(w.c)}:${esc(w.id)}"></span>` })}</div></div>`, cid: w.c, w };
  }

  function missing(U, res) {
    if (res.refs.some((r) => r.kind !== 'assignment')) return null;
    return { kind: 'missing', html: `<div class="askv-dl">${res.refs.map((r) => {
      const w = work(r), c = cls(ids(r).c), miss = !w || w.st === 'missing', can = miss && w && w.raw && !w.raw.locked && D().canTurnIn && D().canTurnIn(w.raw);
      const small = dots([`<span data-no-t>${esc((c && c.name) || '')}</span>`, w ? ptsText(w.pts) : '', w && w.due ? `${esc(t('was due'))} ${esc(D().fmt.shortDate(w.due))}` : '']);
      const turnin = can ? `<a class="askv-b" href="${esc(r.href)}&turnin=1" aria-label="${esc(tx('Turn in {x}', r.title))}">${esc(t('Turn in'))}</a>` : '';
      return line(U, r, small, `<span>${sticker(w)}</span>${turnin}`, { cls: miss && w ? 'v-ms' : '' });
    }).join('')}</div>`, first: { r: res.refs[0], w: work(res.refs[0]) } };
  }

  function classes(U, res) {
    if (res.refs.some((r) => r.kind !== 'class')) return null;
    return { kind: 'classes', html: `<div class="askv-l">${res.refs.map((r) => {
      const c = cls(ids(r).c), m = /grade ([A-F][+-]?) \(([\d.]+)%\)/.exec(r.sub || ''), now = !!m, title = c ? Object.assign({}, r, { title: c.name }) : r;
      const st = m ? X().st('graded', { id: ids(r).c, size: 'sm', letter: m[1], text: `${pf(+m[2])}%` }) : '';
      return line(U, title, now ? (c && c.teacher ? `<span data-no-t>${esc(c.teacher)}</span>` : '') : esc(r.sub === 'Class' && c && c.teacher ? c.teacher : r.sub), st);
    }).join('')}</div>` };
  }

  // ---------- what it takes: drag a score, see the grade ----------
  const NEEDS = {};
  function targetPct(v) { const s = String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ''), L = LETTERS.find(([, l]) => l === s); if (L) return s === 'F' ? 0 : L[0]; const n = parseFloat(s); return isFinite(n) && n > 0 && n <= 120 ? n : null; }
  const after = (o, score) => Math.max(0, gradeOf(o.S, o.at, score, o.pts) + o.off);
  function needScore(o) { for (let i = 0; i <= o.max; i += 1) if (after(o, i) >= o.target - 1e-9) return i; return null; }
  function zones(o) {
    const z = []; for (let i = 0; i <= o.max; i++) { const l = letter(after(o, i)); if (!z.length || z[z.length - 1].l !== l) z.push({ l, from: i }); }
    return z.map((x, i) => { const end = i + 1 < z.length ? z[i + 1].from : o.max, w = ((end - x.from) / o.max) * 100; return w <= 0 && z.length > 1 ? '' : `<span class="${tone(x.l)}" data-from="${x.from}" data-to="${i + 1 < z.length ? end - 1 : o.max}" style="flex:${Math.max(0.5, w)} 0 0">${w >= 7 ? nice(x.l) : ''}</span>`; }).join('');
  }
  function needBody(o) {
    const need = needScore(o), goal = o.goal;
    const x = need == null ? 0 : (need / o.max) * 100, tx0 = x < 14 ? '0%' : x > 86 ? '-100%' : '-50%', tk = x < 14 ? '1px' : x > 86 ? 'calc(100% - 1px)' : '50%';
    const mark = goal == null || need == null || need === 0 ? '' : `<span class="askv-mk" style="left:${x}%;--tx:${tx0};--tk:${tk}">${num(need)} ${esc(t('gets you'))} ${nice(goal)}</span>`;
    return `<div class="v-nw"><span class="askv-n fsx-g" data-n></span><small data-p></small></div><div class="askv-sl"><div class="askv-zs" aria-hidden="true">${zones(o)}</div><input type="range" min="0" max="${o.max}" step="1" value="${o.v}" aria-label="${esc(t('Your score'))}"><span class="askv-kn" aria-hidden="true"><b></b></span>${mark}</div>${o.S.length > 1 ? `<div class="askv-cs" role="group" aria-label="${esc(t('Category'))}">${o.S.map((s, i) => `<button type="button" data-cat="${i}" aria-pressed="${i === o.at}" data-no-t>${esc(s.name)}</button>`).join('')}</div>` : ''}`;
  }
  function needSet(b) {
    const o = NEEDS[b.dataset.nd]; if (!o) return;
    const g = after(o, o.v), l = letter(g), x = (o.v / o.max) * 100, i = b.querySelector('input'), kn = b.querySelector('.askv-kn');
    b.querySelector('[data-n]').innerHTML = nice(l);
    b.querySelector('[data-p]').innerHTML = `<span class="fsx-g">${esc(pf(g))}%</span> ${esc(t('in the class with'))} ${num(o.v)}/${num(o.pts)}`;
    kn.style.left = `${x}%`; kn.style.setProperty('--sh', x < 6 ? '12px' : x > 94 ? '-12px' : '0px'); kn.firstChild.textContent = o.pts === 100 ? num(o.v) : `${num(o.v)}/${num(o.pts)}`;
    i.value = o.v; i.setAttribute('aria-valuetext', `${num(o.v)}/${num(o.pts)}, ${l}, ${pf(g)}%`);
    b.querySelectorAll('.askv-zs span').forEach((s) => s.classList.toggle('v-on', o.v >= +s.dataset.from && o.v <= +s.dataset.to));
  }
  function need(U, res) {
    const a = res.view.args, c = cls(ids(res.refs[0]).c); if (!c || c.none || !U.may('grades')) return null;
    const S = sums(cats(c.id)), mine = gradeOf(S); if (mine == null) return null;
    const frac = /^\s*([\d.]+)\s*\/\s*([\d.]+)\s*$/.exec(String(a.score || '')), pts = frac ? +frac[2] : Number(a.points) > 0 ? Number(a.points) : 100;
    if (!(pts >= 5 && pts <= 1000)) return null;
    const want = String(a.category || '').toLowerCase(), hit = want ? S.findIndex((s) => s.name.toLowerCase().includes(want) || want.includes(s.name.toLowerCase().replace(/s$/, ''))) : -1;
    const at = hit >= 0 ? hit : S.reduce((b, s, i) => (s.w > S[b].w ? i : b), 0), target = targetPct(a.target);
    const o = { cid: c.id, S, at, pts, max: Math.round(pts), off: c.pct - mine, target: target == null ? c.pct : target, goal: target == null ? null : /^[A-F]/i.test(String(a.target).trim()) ? String(a.target).trim().toUpperCase() : `${num(target)}%`, v: 0 };
    const sc = frac ? +frac[1] : parseFloat(a.score) * (pts / 100), n = needScore(o);
    o.v = Math.max(0, Math.min(o.max, Math.round(res.view.tool === 'what_if' && isFinite(sc) ? sc : n == null ? o.max : n)));
    const id = `n${++uid}`; NEEDS[id] = o;
    return { kind: 'need', html: `<div class="askv-p askv-nd" data-nd="${id}">${needBody(o)}</div>`, cid: c.id, after: (root) => { const b = root.querySelector(`[data-nd="${id}"]`); if (b) needSet(b); } };
  }

  /** Anything else: a line each, with the app's sticker where there's a status or a score to show. */
  function lines(U, res) {
    const said = (s) => String(s).split(' · ').filter((p) => !/^[\d.]+\/[\d.]+(?: \([\d.]+%\))?$/.test(p)).join(' · ');
    return { kind: 'list', html: `<div class="askv-l">${res.refs.map((r) => {
      const w = r.kind === 'assignment' ? work(r) : null, st = w && (w.st !== 'graded' || U.may('grades')) ? sticker(w) : '';
      const q = res.view.tool === 'teacher_comments' && w && w.note ? w.note : '', sub = st && w.st === 'graded' ? said(r.sub || '') : r.sub || '';
      return line(U, r, q ? `<span data-no-t>${esc((cls(w.c) || {}).name || '')}</span>` : esc(sub), st, q ? { under: `<p class="fsx-g" style="grid-column:1/-1;margin:6px 0 2px;font-size:14px;line-height:1.5" data-no-t>${esc(q)}</p>` } : null);
    }).join('')}</div>` };
  }

  const DUE = ['find_assignments', 'next_due', 'upcoming_tests'];
  function pick(U, res) {
    const v = res.view.tool, a = res.view.args || {}, one = res.refs.filter((r) => r.kind === 'assignment').length === 1 && res.refs[0].kind === 'assignment';
    if (v === 'open_item' || (one && ['find_assignments', 'recent_grades', 'check_turnin', 'teacher_comments', 'next_due', 'upcoming_tests'].includes(v))) { if (one) return result(U, res) || single(U, res); return null; }
    if (v === 'class_summary' || (v === 'list_classes' && res.refs.length === 1)) return klass(U, res);
    if (v === 'grade_breakdown') return klass(U, res, true);
    if (v === 'what_it_takes' || v === 'what_if') return need(U, res);
    if (v === 'missing_work' || (v === 'find_assignments' && a.status === 'past_due')) return missing(U, res);
    if (v === 'find_files' || v === 'find_drafts') return fileWall(U, res);
    if (v === 'list_classes' || v === 'predicted_grades' || v === 'grade_trend') return classes(U, res);
    if (DUE.includes(v) && (v !== 'find_assignments' || /^(today|tomorrow|this_week|next_week|upcoming)$/.test(String(a.due)))) return week(U, res);
    return null;
  }

  /**
   * The layout for an answer: { html, kind, lead (how many of its parts are the words above the list), more ("and 4
   * more"), after(root) } or null for the plain look. U: { tile, ok, may } from averages-ask.js.
   */
  function make(res, U) {
    if (!res || !res.view || !res.view.tool || !D().C || !X().st || !arr(res.refs).length) return null;
    const parts = arr(res.parts), i = parts.findIndex((p) => p.item); if (i < 0) return null;
    const lead = i > 0 && /:$/.test(parts[i - 1].text || '') && !arr(parts[i - 1].sources).length ? i - 1 : i;
    if (lead < 1) return null;   // a list with nothing said above it: shown as it is
    U.lead = parts.slice(0, lead).map((p) => p.text).join(' ');
    const more = parts.slice(i).find((p) => /^and \d+ more$/.test(p.text || ''));
    let v = null; try { v = pick(U, res) || lines(U, res); } catch (e) { if (window.console) console.warn('[ask] layout', e); return null; }
    return { kind: v.kind, lead, v, html: `<div class="askv${v.busy ? ' v-bz' : ''}">${v.html}${more && !['result', 'one', 'class', 'need'].includes(v.kind) ? `<p class="askv-more">${esc(t(more.text))}</p>` : ''}</div>`,
      after: (root) => { try { drawCharts(root); fillFiles(root, U); if (v.after) Promise.resolve(v.after(root)).catch(() => { /* the answer stands without it */ }); } catch (e) { /* the answer stands without it */ } } };
  }

  // ---------- what to ask next ----------
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // a title a question can name and have found: a number or a kind of work in it, and no word that means several things
  // ("last", "all")
  const LOOSE = /\b(last|latest|recent|newest|next|first|all|every|each|any|these|those|this|that|it|them|everything|week|month|today|yesterday|semester|quarter|class|course|average)\b/i;
  const nameable = (s) => !LOOSE.test(s) && (/\d/.test(s) || /\b(labs?|reports?|essays?|tests?|quiz|exams?|projects?|worksheets?|papers?|presentations?)\s*$/i.test(s)) && String(s).length <= 60;
  /** What's on this account right now, for questions about it: only things that are here are ever suggested. */
  function mine() {
    const F = D(), now = Date.now(), asg = arr(F.ASG).filter((a) => cls(a.c)), due = asg.filter((a) => a.st === 'due' && a.dueAt >= now).sort((a, b) => a.dueAt - b.dueAt), week = due.filter((a) => a.dueAt < now + 7 * DAY), graded = arr(F.WORK).filter((w) => cls(w.c) && !w.missing && w.at && typeof w.got === 'number' && w.of > 0);
    const classes = arr(F.CLASSES).filter((c) => !c.none);
    return { due, week, graded, classes,
      missing: asg.filter((a) => a.st === 'missing'), days: new Set(due.filter((a) => a.dueAt < now + 14 * DAY).map((a) => dayOf(a.dueAt))).size,
      tests: due.filter((a) => a.dueAt < now + 30 * DAY && (a.kind === 'test' || /\b(tests?|quiz(?:zes)?|exams?|midterm|final)\b/i.test(a.t))), turned: asg.filter((a) => a.turnedAt && now - a.turnedAt < 7 * DAY), notes: graded.filter((w) => w.note),
      // two with the same title ("Homework 1" in two classes) could open the wrong one
      named: graded.filter((w) => nameable(w.n) && graded.filter((x) => norm(x.n) === norm(w.n)).length === 1), low: classes.slice().sort((a, b) => a.pct - b.pct)[0] || null };
  }
  /**
   * Up to three questions that follow from this answer: { text, pick }. Each is about something on this account (a class,
   * an assignment, work that's due), and isn't one already asked in this chat. pick is the lookup that answers it (the
   * API's PICKS), so a suggested question always runs the right one, whatever its words or its language.
   */
  function next(res, view, U, asked) {
    const M = mine(), out = [], v = (view && view.v) || {}, seen = asked.map(norm), real = (c) => c.origName || c.name, c = v.cid ? cls(v.cid) : null;
    const add = (when, text, tool, args, ...needs) => { if (when && text && !needs.some((n) => !U.may(n)) && !seen.includes(norm(text)) && !out.some((x) => x.text === text)) out.push({ text, pick: { tool, args } }); };
    const en = ((window.AvI18n && window.AvI18n.lang) || 'en') === 'en', not = (w) => !(v.w && String(w.id) === String(v.w.id)), inC = (w) => !!c && w.c === c.id;
    // ones that name something of theirs
    const howQ = (k) => add(k && !k.none, k && tx('How am I doing in {x}?', real(k)), 'class_summary', { class: k && real(k), about: 'grade' }, 'courses', 'grades');
    const onQ = (w) => add(w, w && tx('How did I do on {x}?', w.n), 'open_item', { kind: 'assignment', name: w && w.n, class: w && real(cls(w.c)), about: 'score' }, 'courses', 'grades', 'assignments');
    const dueInQ = (k) => add(k && M.due.some((a) => a.c === k.id), k && tx('What\'s due in {x}?', real(k)), 'find_assignments', { class: k && real(k), due: 'upcoming', sort: 'soonest' }, 'courses', 'assignments');
    const madeQ = (k) => add(k && !k.none, k && tx('How is my grade in {x} calculated?', real(k)), 'grade_breakdown', { class: k && real(k) }, 'courses', 'grades');
    const takesQ = (k) => { if (!k || k.none || !en) return; const up = LETTERS.slice().reverse().find(([m]) => m > k.pct && m >= 80 && letter(m) !== 'A+'); if (up) add(true, `What do I need to get ${/^A/.test(up[1]) ? 'an' : 'a'} ${up[1]} in ${real(k)}?`, 'what_it_takes', { class: real(k), target: up[1] }, 'courses', 'grades'); };
    const filesQ = () => { const all = arr(D().raw && D().raw.files && D().raw.files.files), r = arr(res.refs).find((x) => nameable(x.title) && ids(x).a && all.some((f) => f.kind === 'assignment' && String(f.parent) === ids(x).a)); add(r, r && tx('What files do I have for {x}?', r.title), 'find_files', { name: r && r.title, class: r && real(cls(ids(r).c)) }, 'files', 'courses'); };
    // ones with nothing to name: only when there's something to answer with
    const missQ = () => add(M.missing.length, t('What am I missing?'), 'missing_work', {}, 'assignments', 'grades');
    const dueQ = () => add(M.week.length, t('What\'s due this week?'), 'find_assignments', { due: 'this_week', sort: 'soonest' }, 'assignments');
    const busyQ = () => add(M.days > 1 && M.due.length > 2, t('What\'s my busiest day coming up?'), 'workload', {}, 'assignments');
    const planQ = () => add(M.week.length > 1, t('Make me a study plan for this week'), 'study_plan', {}, 'assignments');
    const notesQ = () => add(M.notes.some(not), t('What comments did my teachers leave?'), 'teacher_comments', {}, 'grades', 'assignments');
    const testsQ = () => add(M.tests.length, t('Any tests coming up?'), 'upcoming_tests', {}, 'assignments');
    const sentQ = () => add(M.turned.length, t('What did I turn in this week?'), 'find_turnins', { when: 'past_week' }, 'turnins');
    const gpaQ = () => add(M.classes.length > 1, t('What\'s my GPA?'), 'get_gpa', {}, 'gpa');
    const newest = M.named.find(not), newestIn = M.named.find((w) => inC(w) && not(w)), first = v.first ? v.first.w : v.w, firstC = first && cls(first.c);
    if (v.kind === 'week' || v.kind === 'one') { filesQ(); missQ(); busyQ(); howQ(firstC); }
    else if (v.kind === 'missing') { howQ(firstC); dueQ(); planQ(); }
    else if (v.kind === 'class') { takesQ(c); onQ(newestIn); dueInQ(c); madeQ(c); }
    else if (v.kind === 'result') { howQ(c); onQ(newestIn); notesQ(); }
    else if (v.kind === 'need') { howQ(c); dueInQ(c); onQ(newestIn); }
    else if (v.kind === 'files') { dueQ(); sentQ(); }
    else if (v.kind === 'classes') { howQ(M.low); takesQ(M.low); gpaQ(); }
    // then whatever this account has most use for now
    missQ(); dueQ(); testsQ(); onQ(newest); howQ(M.low); dueInQ(M.due[0] && cls(M.due[0].c)); gpaQ();
    return out.slice(0, 3);
  }

  /**
   * "What Ask A.I. can do" comes with example questions written ahead of time. The ones that name a class or an
   * assignment get one of this student's, or lose the name when there's none that fits.
   */
  function examples(res) {
    if (!arr(res && res.parts).some((p) => arr(p.sources).some((x) => x.kind === 'example'))) return res;
    const M = mine(), real = (c) => c.origName || c.name, any = M.classes[0], other = M.classes[1] || any, open = M.due.find((a) => nameable(a.t)) || M.missing.find((a) => nameable(a.t));
    const taught = arr(D().CLASSES).find((c) => c.teacher) || null;
    const NEW = {
      'what\'s my grade in Spanish?': any ? `what's my grade in ${real(any)}?` : 'what are my grades?',
      'how is my grade in Algebra calculated?': other ? `how is my grade in ${real(other)} calculated?` : '',
      'what do I need on the final to get an A?': any ? `what do I need to get an A in ${real(M.low)}?` : '',
      'did I turn in the lab report?': open ? `did I turn in ${open.t}?` : 'what did I turn in?',
      'what\'s my English teacher\'s email?': taught ? `who teaches ${real(taught)}?` : 'who are my teachers?',
      'what are the instructions for the Unit 3 essay?': open ? `what are the instructions for ${open.t}?` : '',
    };
    const swap = (s) => String(s || '').replace(/Try:\s*"([^"]+)"/, (all, q) => (q in NEW ? (NEW[q] ? `Try: "${NEW[q].replace(/"/g, '')}"` : 'Ask about any of yours') : all));
    const ref = (r) => (r && r.kind === 'example' ? Object.assign({}, r, { sub: swap(r.sub) }) : r);
    return Object.assign({}, res, { parts: res.parts.map((p) => Object.assign({}, p, { text: p.item ? swap(p.text) : p.text, sources: arr(p.sources).map(ref) })), refs: arr(res.refs).map(ref) });
  }

  // ---------- one set of listeners for every answer (they move from the window to the page) ----------
  document.addEventListener('click', (e) => {
    if (!e.target.closest) return;
    const f = e.target.closest('.askv-f[data-fg]'); if (f) { e.preventDefault(); openFile(+f.dataset.fg, +f.dataset.fi); return; }
    const k = e.target.closest('.askv-cs button[data-cat]'); if (!k) return;
    const b = k.closest('[data-nd]'), o = b && NEEDS[b.dataset.nd]; if (!o) return;
    o.at = +k.dataset.cat; const n = needScore(o); o.v = n == null ? o.max : n; b.innerHTML = needBody(o); needSet(b);
    const again = b.querySelector(`[data-cat="${o.at}"]`); if (again) again.focus();
  });
  document.addEventListener('input', (e) => { const b = e.target.closest && e.target.closest('[data-nd]'), o = b && NEEDS[b.dataset.nd]; if (o && e.target.type === 'range') { o.v = +e.target.value; needSet(b); } });
  document.addEventListener('pointermove', chartHover, { passive: true });
  document.addEventListener('pointerdown', chartHover, { passive: true });

  window.AvAskView = {
    make,
    examples: (res) => { try { return examples(res); } catch (e) { return res; } },
    /** next(), or none if something goes wrong: the answer itself always shows. */
    next: (...a) => { try { return next(...a); } catch (e) { if (window.console) console.warn('[ask] suggestions', e); return []; } },
  };
})();

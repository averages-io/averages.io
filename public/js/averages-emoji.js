// Emoji for writing a message: the picker (the one you're on up top on a tilted tile, then every Twemoji by kind, starting
// with ones that fit who you're writing to, and a search) and the list that comes up while you
// type ":smi". Loaded the first time either is used. The emoji themselves are text, drawn by the Twemoji font
// (/vendor/twemoji-17/), so what's picked is an ordinary emoji. The names are the ones Discord uses.
(function () {
  'use strict';
  if (window.AveragesEmoji) return;
  // /vendor/* is kept by browsers for a year: a changed file needs a new folder name
  var DIR = '/vendor/twemoji-17/';
  // the kinds, in the order of emoji.json: [what's on its tile, its name, its color]
  var GROUPS = [['😀', 'Smileys', '#ffc53d'], ['👋', 'People', '#ff6fa8'], ['🐻', 'Nature', '#2fbf8f'], ['🍔', 'Food', '#f0653c'], ['✈️', 'Travel', '#3e8ef7'], ['⚽', 'Activities', '#8b5cf6'], ['💡', 'Objects', '#e0a020'], ['💯', 'Symbols', '#e5484d'], ['🏁', 'Flags', '#5b7c99']];
  var YOURS = ['🕒', 'For you', '#5b7c99'];
  // what goes with a class, by the emoji it has everywhere in the app. Two rows of nine (the first 14 on a phone)
  var FITS = {
    '🧪': '🧪 ⚗️ 🔬 🥽 🧬 ⚛️ 🌡️ 💥 🫧 🔥 💧 🧤 🧫 🧊 ⚠️ 📋 🤯 ❓', '🏃': '🏃 ⏱️ 💪 🏋️ 🥇 🏀 ⚽ 🏐 🏈 👟 💦 🥵 🎽 🧘 🏅 🩹 🎾 🚴', '🩺': '🩺 ❤️ 🧠 🫁 🦷 🦴 🩹 💊 🍎 🥦 💧 😴 🧘 🤧 🌡️ 🏥 💪 ❓',
    '⚛️': '⚛️ 🧲 ⚡ 🚀 🍎 🌊 💡 🔋 🎢 ⚖️ 🌡️ 📐 🧮 ⏱️ 🔭 🤯 📋 ❓', '🔭': '🔭 🌌 🪐 🌙 ⭐ ☀️ 🌍 🚀 🛰️ ☄️ 👨‍🚀 🌠 🌑 🌕 🛸 🤩 📋 ❓', '🌍': '🌍 🌱 🌳 🌋 🌊 ⛰️ 🌧️ 🌪️ 🪨 💎 ♻️ 🐝 🦋 🌡️ ☀️ 💧 📋 ❓',
    '🤖': '🤖 🔧 ⚙️ 🔩 🔋 💡 🔌 🛠️ 💻 🦾 📐 🏁 🏆 🧠 💥 🤯 📋 ❓', '💻': '💻 ⌨️ 🖱️ 🐛 🔁 💾 🧠 ⚙️ 🤖 📱 🔒 💡 ☕ 🚀 🧩 🤯 🎉 ❓', '⚙️': '⚙️ 🔧 🔩 📐 📏 🛠️ 🏗️ 🌉 ✏️ 💡 🔋 🧲 🧱 💥 🧠 🏆 📋 ❓',
    '🏛️': '🏛️ ⚖️ 🗳️ 📜 🇺🇸 🗽 🏴 🤝 📰 🎤 💬 ✍️ 📢 🧑‍⚖️ 📚 🧐 📋 ❓', '📈': '📈 📉 💵 💰 🏦 🪙 📊 🛒 🏭 🚢 ⚖️ 🧾 💳 🌍 🤝 🧐 📋 ❓', '🧠': '🧠 💭 😴 👀 👂 😀 😢 😡 😱 🐕 🔔 🧪 🗣️ 👶 🪞 🧐 📋 ❓',
    '🗺️': '🗺️ 🌍 🌎 🌏 🧭 🏔️ 🏜️ 🏝️ 🌊 🏙️ 🌾 🚢 ✈️ 👥 🏛️ 📍 📋 ❓', '📜': '📜 🏛️ ⚔️ 👑 🗺️ 🏰 🗽 🚢 ⚖️ 🏺 🕯️ 🪖 📰 🧐 📚 ✍️ ⏳ ❓', '📊': '📊 📈 📉 🎲 🎯 🔢 🃏 🪙 📋 🧮 💯 🧠 ✏️ 💡 🤓 🤯 🔍 ❓',
    '📐': '📐 📏 🔺 🔵 🟦 ⭐ 🧊 ✏️ 💯 🧠 💡 🎯 📈 🤓 🤯 📝 🥧 ❓', '🧮': '🧮 📐 📏 📈 📊 🔢 ♾️ 💯 🧠 ✏️ 💡 🎯 🤓 🤯 📝 🥧 🎲 ❓', '📖': '📖 ✍️ 📝 📚 🖋️ 💬 🎭 🕯️ 🔖 🪶 💭 🔍 🧐 📜 🎙️ 🤓 ☕ ❓',
    '🗣️': '🗣️ 👋 💬 📖 ✍️ 🎧 🌍 🎬 🎵 🍽️ 💃 👂 📝 🫶 🤔 🎉 🙌 ❓', '🎭': '🎭 🎬 🎤 🩰 💡 👗 🎟️ 👏 🌟 😂 😭 📜 🎵 💃 🥀 🤩 🎉 ❓', '🎵': '🎵 🎶 🎼 🎹 🎸 🎻 🥁 🎺 🎷 🎤 🎧 👏 🔊 🤫 🌟 🤩 🎉 ❓',
    '📷': '📷 📸 🎞️ 💡 🌅 🌆 🖼️ 🎨 👀 🔍 🌈 🌸 🐦 💻 ✨ 🤩 🎉 ❓', '🍳': '🍳 🔪 🧂 🥕 🧅 🧄 🍞 🧁 🍝 🥘 🔥 ⏲️ 🍽️ 😋 👩‍🍳 🧽 🎉 ❓', '🎨': '🎨 🖌️ 🖍️ ✏️ 🖼️ 🏺 ✂️ 🧵 📷 🌈 👀 💡 ✨ 🌸 🗿 🤩 🎉 ❓',
    '💼': '💼 📈 💵 🤝 📊 📣 💡 🏦 🧾 💳 📧 📅 🏆 🚀 🧐 ☕ 📋 ❓', '📰': '📰 📸 ✍️ 🎤 🗞️ 📅 💻 🖊️ 🔍 💬 📣 🎓 ⏰ 👀 ✨ 🧐 🎉 ❓', '🔬': '🔬 🧪 🧫 🧬 🌱 🌍 🌡️ ⚛️ 🧲 💡 💧 🔥 🐛 🔭 📋 🧠 🤯 ❓',
    '📚': '📚 ✏️ 📝 🧠 ☕ 😴 ⏰ 💻 🤝 🎒 🧃 🎧 📎 🆘 😮‍💨 🫡 🍕 🙏'
  };
  // a language class starts with its flag
  var SPOKEN = [[/spanish/, '🇪🇸 🇲🇽'], [/french/, '🇫🇷 🥐'], [/german/, '🇩🇪 🥨'], [/chinese|mandarin/, '🇨🇳 🥟'], [/japanese/, '🇯🇵 🍣'], [/korean/, '🇰🇷 🍜'], [/italian/, '🇮🇹 🍝'], [/latin/, '🏛️ 📜'], [/\basl\b|sign language/, '🤟 👐']];
  var FIRST = '😂 ❤️ 👍 😭 🙏 🔥 💯 ✅ 🎉 😊 🤔 💀 👀 🙌 ✨ 😅 🥲 👏'.split(' ');
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var get = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var set = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } };
  var plain = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };

  // ---------- the list: { e: emoji, l: label, n: names, w: other words, t: its five skin tones (typed as :wave_tone3:), g: kind } ----------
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

  // The emoji sit in the middle of their tiles whatever font the computer has: the Twemoji font alone decides their height
  // (without a list of letters it's for, it counts as the first font). Browsers round that to whole pixels, so the sizes
  // here are ones that come out in the middle: 17 in a tile of 28, 14 in 24, 39 in 68, 25 in 44.
  var CSS = '@font-face{font-family:"Averages Twemoji Tiles";src:url(' + DIR + 'averages-twemoji.woff2) format("woff2");font-display:block}'
    + '.em-e{display:block;font-family:"Averages Twemoji Tiles",sans-serif;font-style:normal;font-weight:400;letter-spacing:0;line-height:1;white-space:nowrap}'
    + '.em-pop{--em-c:44px;padding:0!important;width:min(440px,calc(100% - 24px));display:flex;flex-direction:column;overflow:hidden;border-radius:24px!important;color:var(--ink)}'
    + 'html[data-theme="dark"] .em-pop{box-shadow:var(--pop-shadow),0 0 0 1px rgba(255,255,255,.05)}'
    // the one you're on: a tilted tile and a slanted name, like the top of every page
    + '.em-hero{flex:none;display:flex;align-items:center;gap:18px;padding:18px 20px 14px}'
    + '.em-tile{flex:none;width:68px;height:68px;border-radius:20px;display:grid;place-items:center;font-size:39px;transform:rotate(-4deg);background:color-mix(in srgb,var(--k,#ffc53d) 24%,var(--panel));box-shadow:0 0 0 4px var(--panel);transition:background-color .25s ease}'
    + '.em-name{flex:1;min-width:0}.em-name b{display:block;padding-right:4px;font-size:23px;line-height:1.2;font-weight:900;font-style:italic;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.em-name b::first-letter{text-transform:uppercase}'
    + '.em-name small{display:block;margin-top:3px;font-size:13px;line-height:18px;font-weight:700;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.em-q{flex:none;display:flex;align-items:center;gap:8px;height:42px;margin:0 16px 12px;padding:0 12px;border-radius:13px;background:var(--panel);box-shadow:inset 0 0 0 2px transparent;transition:box-shadow .15s ease}'
    + '.em-q:focus-within{box-shadow:inset 0 0 0 2px var(--focus)}.em-q svg{width:18px;height:18px;flex:none;color:var(--muted)}'
    + '.em-q input{flex:1;min-width:0;border:0;outline:none;background:none;font:inherit;font-size:15px;font-weight:600;color:var(--ink);padding:0}.em-q input::placeholder{color:var(--muted)}'
    // the kinds: little colored tiles, like the classes in the sidebar. The one you're in tips over and says its name
    + '.em-kinds{flex:none;display:flex;align-items:center;padding:0 12px 10px;border-bottom:2px solid var(--panel)}'
    + '.em-kinds:not(:has([aria-selected=true])){justify-content:center}.em-kinds button{flex:0 0 32px;min-width:0;display:flex;align-items:center;height:36px;padding:0 2px;border-radius:12px;font-size:14px;color:var(--ink);white-space:nowrap;overflow:hidden;transition:flex-grow .32s cubic-bezier(.4,.2,0,1),background-color .15s ease}'
    + '.em-kinds button:hover .em-k{transform:translateY(-2px)}.em-kinds [aria-selected=true]{flex-grow:1;padding:0 4px;background:var(--panel)}.em-kinds [aria-selected=true] .em-k{transform:rotate(-8deg)!important}'
    + '.em-k{flex:none;width:28px;height:28px;border-radius:9px;display:grid;place-items:center;font-size:17px;background:color-mix(in srgb,var(--k) 24%,var(--panel));transition:transform .3s cubic-bezier(.34,1.56,.64,1)}'
    + '.em-kinds [aria-selected=true] .em-k{background:color-mix(in srgb,var(--k) 30%,var(--field))}'
    + '.em-kinds b{min-width:0;margin-left:9px;padding-right:3px;overflow:hidden;text-overflow:ellipsis;font-weight:900;font-style:italic;line-height:20px;opacity:0;transition:opacity .2s ease}.em-kinds [aria-selected=true] b{opacity:1}'
    + '.em-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 12px 12px;position:relative;scrollbar-width:thin}'
    + '.em-h{display:flex;align-items:center;gap:9px;margin:0;padding:16px 8px 4px;font-size:15px;line-height:24px;font-weight:900;font-style:italic}.em-h .em-k{width:24px;height:24px;border-radius:8px;font-size:14px;transform:rotate(-4deg)}.em-h>span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:3px}'
    + '.em-g{display:grid;grid-template-columns:repeat(auto-fill,var(--em-c));justify-content:space-between;content-visibility:auto}'
    + '.em-g button{width:var(--em-c);height:var(--em-c);padding:0;border-radius:14px;font-size:25px;display:grid;place-items:center}.em-g .em-e{transition:transform .28s cubic-bezier(.34,1.56,.64,1)}'
    + '.em-g button.on{background:color-mix(in srgb,var(--k) 22%,var(--panel))}.em-g button.on .em-e{transform:rotate(-8deg) scale(1.14)}.em-g button:active .em-e{transform:scale(.88);transition-duration:.08s}'
    + '.em-wait{display:grid;grid-template-columns:repeat(auto-fill,var(--em-c));justify-content:space-between;padding-top:48px}.em-wait i{width:30px;height:30px;margin:7px;border-radius:10px;background:var(--panel)}'
    + '.em-none{padding:44px 16px;text-align:center;color:var(--muted);font-weight:700;font-size:14px}.em-none b{display:block;margin-bottom:2px;font-size:19px;font-weight:900;font-style:italic;color:var(--ink)}'
    + '.em-sug{position:absolute;left:12px;bottom:calc(100% - 4px);z-index:7;width:min(340px,calc(100% - 24px));max-height:var(--em-max,320px);overflow-y:auto;padding:8px;border-radius:16px;background:var(--field);box-shadow:var(--pop-shadow);scrollbar-width:thin}'
    + '.em-sug div{display:flex;align-items:center;gap:12px;height:36px;padding:0 10px;border-radius:10px;cursor:pointer;font-size:14px;font-weight:700;color:var(--ink)}.em-sug div span{font-size:20px;line-height:1;flex:none}.em-sug div b{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.em-sug div[aria-selected=true]{background:#2f62d9;color:#fff}'
    + '@media (max-width:560px){.em-kinds{padding:0 9px 8px}.em-kinds button,.em-kinds [aria-selected=true]{padding:0 2px;justify-content:center}.em-kinds b{display:none}.em-hero{padding:14px 18px 12px;gap:16px}.em-tile{width:58px;height:58px;border-radius:17px;font-size:32px}.em-name b{font-size:20px}}'
    + '@media (max-width:365px){.em-kinds{padding:0 6px 8px}.em-kinds button,.em-kinds [aria-selected=true]{flex-basis:28px;padding:0 1px}.em-kinds .em-k{width:26px;height:26px;border-radius:8px}.em-pop{--em-c:40px}}'
    + '@media (prefers-reduced-motion:reduce){.em-pop *{transition:none!important}}.potato-mode .em-pop *{transition:none!important}';
  function style() { if (document.getElementById('emCss')) return; var s = document.createElement('style'); s.id = 'emCss'; s.textContent = CSS; document.head.appendChild(s); }
  var LENS = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  var calm = function () { return document.body.classList.contains('potato-mode') || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate; };
  var pic = function (e) { return '<span class="em-e" data-no-t aria-hidden="true">' + e + '</span>'; }, tile = function (e, k) { return '<span class="em-k" style="--k:' + k + '">' + pic(e) + '</span>'; };
  /** The emoji in a list written out ("🧪 ⚗️"), those that exist, each once. */
  function these(text, n) { var l = []; text.split(' ').forEach(function (e) { var o = byE[e] || byE[e.replace(/\ufe0f/g, '')] || byE[e + '\ufe0f']; if (o && l.indexOf(o) < 0) l.push(o); }); return l.slice(0, n); }
  /** The first row: { name, emoji, color } of the class it's about, or what: 'mates' (classmates) or 'school'. */
  function fits(a, n) {
    if (!a || a.what || !a.emoji) return { icon: '📚', name: a && a.what === 'mates' ? 'Studying together' : 'For school', color: '#3e64b0', l: these(FITS['📚'], n) };
    var say = SPOKEN.filter(function (x) { return x[0].test(String(a.name).toLowerCase()); })[0];
    return { icon: a.emoji, name: esc(a.name), own: true, color: /^#[0-9a-f]{3,8}$/i.test(a.color) ? a.color : '#3e64b0', l: these((say ? say[1] + ' ' : '') + (FITS[a.emoji] || FITS[a.like] || FITS['📚']), n) };
  }

  /** Fills `el` with the picker. pick(emoji) is called for each one chosen. about: who it's for (fits). */
  function picker(el, pick, about) {
    style(); el.classList.add('em-pop');
    var small = window.innerWidth <= 560;
    el.innerHTML = '<div class="em-hero" aria-hidden="true"><span class="em-tile"><span class="em-e" data-no-t></span></span><div class="em-name" data-no-t><b></b><small></small></div></div>'
      + '<label class="em-q">' + LENS + '<input type="text" placeholder="Find an emoji" aria-label="Find an emoji" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"></label>'
      + '<div class="em-kinds" role="tablist"></div><div class="em-list"><div class="em-wait">' + new Array(28).join('<i></i>') + '</div></div>';
    var q = el.querySelector('input'), list = el.querySelector('.em-list'), kinds = el.querySelector('.em-kinds'), big = el.querySelector('.em-tile'), face = big.firstChild, name = el.querySelector('.em-name'), cur = null, raf = 0, going = 0;
    kinds.innerHTML = [YOURS].concat(GROUPS).map(function (g, i) { return '<button type="button" role="tab" tabindex="-1" aria-selected="' + !i + '" data-emgo="' + (i - 1) + '" aria-label="' + g[1] + '" title="' + g[1] + '">' + tile(g[0], g[2]) + '<b>' + g[1] + '</b></button>'; }).join('');
    var cell = function (o) { return '<button type="button" tabindex="-1" data-em="' + esc(o.e) + '" aria-label="' + esc(o.l) + '" data-no-t>' + pic(o.e) + '</button>'; };
    var grid = function (l, k) { return '<div class="em-g" style="--k:' + k + ';contain-intrinsic-height:auto ' + Math.ceil(l.length / (small ? 7 : 9)) * 44 + 'px">' + l.map(cell).join('') + '</div>'; };
    var sec = function (icon, title, k, l, own) { return '<h3 class="em-h">' + tile(icon, k) + '<span' + (own ? ' data-no-t' : '') + '>' + title + '</span></h3>' + grid(l, k); };
    var show = function (b, scroll) {
      if (cur) cur.classList.remove('on'); cur = b || null; if (!b) return;
      b.classList.add('on'); var o = byE[b.dataset.em];
      if (face.textContent !== o.e) {
        big.style.setProperty('--k', GROUPS[o.g][2]); face.textContent = o.e; name.firstChild.textContent = o.l; name.lastChild.textContent = ':' + o.n[0] + ':';
        if (!calm()) { face.getAnimations().forEach(function (a) { a.cancel(); }); face.animate([{ transform: 'scale(.74) rotate(-10deg)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }
      }
      if (scroll) { var top = b.offsetTop; if (top - 48 < list.scrollTop) list.scrollTop = Math.max(0, top - 48); else if (top + 52 > list.scrollTop + list.clientHeight) list.scrollTop = top + 52 - list.clientHeight; }
    };
    var mark = function (on) { kinds.querySelectorAll('button').forEach(function (b) { var is = b.dataset.emgo === String(on); if ((b.getAttribute('aria-selected') === 'true') !== is) b.setAttribute('aria-selected', is); }); };
    var draw = function () {
      var s = q.value.trim(), n = small ? 14 : 18;
      if (s) { var hits = find(s, 180); list.innerHTML = hits.length ? '<div style="padding-top:12px">' + grid(hits, 'var(--accent)') + '</div>' : '<div class="em-none"><b>No emoji found</b><span>Try another word</span></div>'; }
      else { var f = fits(about, n); list.innerHTML = '<section data-emsec="-1">' + sec(f.icon, f.name, f.color, f.l, f.own) + sec('🕒', 'Used often', '#5b7c99', often(n)) + '</section>' + GROUPS.map(function (g, i) { return '<section data-emsec="' + i + '">' + sec(g[0], g[1], g[2], all.filter(function (o) { return o.g === i; })) + '</section>'; }).join(''); }
      list.scrollTop = 0; mark(s ? '' : -1); show(list.querySelector('[data-em]'));
    };
    var take = function (b) { var o = byE[b.dataset.em]; used(o.e); pick(o.e); if (!calm()) b.firstChild.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.36) rotate(-8deg)' }, { transform: 'rotate(-8deg) scale(1.14)' }], { duration: 340, easing: 'cubic-bezier(.34,1.56,.64,1)' }); };
    if (!calm()) el.animate([{ opacity: 0, transform: 'translateY(12px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1.05)' });
    load().then(function () { if (el.isConnected) draw(); }, function () { if (el.isConnected) list.innerHTML = '<div class="em-none">Emoji couldn\'t load. Check your connection and try again.</div>'; });
    q.addEventListener('input', function () { if (all) draw(); });
    var cells = function () { return [].slice.call(list.querySelectorAll('[data-em]')); };
    // up and down go to the nearest emoji in the next row, whichever kind it's in
    var row = function (dir) {
      var l = cells(), i = l.indexOf(cur); if (i < 0) return l[0];
      var y = cur.offsetTop, x = cur.offsetLeft, at = null, best = null;
      for (var k = i + dir; k >= 0 && k < l.length; k += dir) { var t = l[k].offsetTop; if (t === y) continue; if (at === null) at = t; if (t !== at) break; if (!best || Math.abs(l[k].offsetLeft - x) < Math.abs(best.offsetLeft - x)) best = l[k]; }
      return best;
    };
    q.addEventListener('keydown', function (e) {
      if (e.isComposing || !all) return;
      var b, side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') b = row(e.key === 'ArrowDown' ? 1 : -1);
      else if (side && (!q.value || (q.selectionStart === q.value.length && (side > 0 || (cur && cur.previousElementSibling))))) { var l = cells(); b = l[l.indexOf(cur) + side]; }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (cur) take(cur); return; }
      else return;
      e.preventDefault(); e.stopPropagation(); if (b) show(b, true);
    });
    el.addEventListener('mouseover', function (e) { var b = e.target.closest('[data-em]'); if (b && b !== cur) show(b); });
    el.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });   // the search keeps the cursor
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-em]'); if (b) { if (b !== cur) show(b); take(b); return; }
      var g = e.target.closest('[data-emgo]'); if (!g || !all) return;
      if (q.value) { q.value = ''; draw(); }
      var to = list.querySelector('[data-emsec="' + g.dataset.emgo + '"]'); if (!to) return;
      going = Date.now(); list.scrollTop = to.offsetTop; list.scrollTop = to.offsetTop; mark(g.dataset.emgo); show(to.querySelector('[data-em]'));   // twice: what's further up gets its real height on the way
    });
    list.addEventListener('scroll', function () { if (raf) return; raf = requestAnimationFrame(function () {
      raf = 0; if (q.value || Date.now() - going < 150) return; var on = '-1'; list.querySelectorAll('[data-emsec]').forEach(function (s) { if (s.offsetTop <= list.scrollTop + 12) on = s.dataset.emsec; }); mark(on);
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
  function choose(o) { var s = sug; shut(); used(o.e); put(s.ta, s.from, s.ta.selectionStart, o.e); }
  function mark(i) { sug.i = (i + sug.l.length) % sug.l.length; [].forEach.call(sug.el.children, function (d, k) { d.setAttribute('aria-selected', k === sug.i); }); sug.ta.setAttribute('aria-activedescendant', 'emS' + sug.i); sug.el.children[sug.i].scrollIntoView({ block: 'nearest' }); }
  function check(ta, box, typed) {
    if (ta.selectionStart !== ta.selectionEnd) return shut();
    var at = ta.selectionStart, before = ta.value.slice(0, at), whole = typed && /:([a-z0-9_+-]{2,60}):$/i.exec(before);
    // the whole name typed out, second colon and all: it becomes the emoji
    if (whole && !/https?:\/\/\S*$/i.test(before)) { load().then(function () { var n = whole[1].toLowerCase(), t = /^(.+)_tone([1-5])$/.exec(n), o = byN[n] || (t && byN[t[1]]); if (o && !/^\d+$/.test(n) && ta.value.slice(0, at) === before) { shut(); used(o.e); put(ta, at - whole[0].length, at, t && o.t ? o.t[t[2] - 1] : o.e); } }, function () {}); return; }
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
      sug.el.innerHTML = l.map(function (o, i) { var n = o.n.filter(function (x) { return x.indexOf(s) === 0; })[0] || o.n.filter(function (x) { return x.indexOf(s) >= 0; })[0] || o.n[0]; return '<div role="option" id="emS' + i + '" data-i="' + i + '"><span>' + o.e + '</span><b>:' + esc(n) + ':</b></div>'; }).join(''); mark(0);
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

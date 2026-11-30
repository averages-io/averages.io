// The user's saved dark-mode / accent / background, applied before the browser paints anything at all.
// The old names (schoolagy_*) move to averages_* first, once, so saved settings carry over.
export const STORAGE_RENAME_JS = `(function(){try{[localStorage,sessionStorage].forEach(function(st){var ks=[];for(var i=0;i<st.length;i++){var k=st.key(i);if(k&&k.indexOf('schoolagy_')===0)ks.push(k)}ks.forEach(function(k){var n='averages_'+k.slice(10);if(st.getItem(n)===null)st.setItem(n,st.getItem(k));st.removeItem(k)})})}catch(e){}})();`;
export const THEME_BOOT_JS = STORAGE_RENAME_JS + `(function () {
  function darken(hex, amount) {
    var n = parseInt(hex.slice(1), 16);
    var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      return Math.round(Math.max(0, v * (1 - amount))).toString(16).padStart(2, "0");
    });
    return "#" + c.join("");
  }

  // Windowed themes (the windowed-themes switch): one of these in place of the background and accent.
  // The switch's last answer is kept in averages_wtheme_on, so a new tab paints the theme before the API answers.
  var THEMES = ["glass", "compact", "bubbly", "aero", "desktop"];
  function themeOn() {
    try {
      // not on sign-in, setup or sign-out: those keep their own look
      if (/^\\/(onboard|signout|scan)?\\/?$/.test(location.pathname)) return false;
      var o = JSON.parse(localStorage.getItem("averages_settings_options") || "{}") || {};
      if (o.windowType === "fullscreen") return false;
      var c = JSON.parse(sessionStorage.getItem("averages_features") || "null");
      if (c && c.features && typeof c.features["windowed-themes"] === "boolean") {
        localStorage.setItem("averages_wtheme_on", c.features["windowed-themes"] ? "1" : "0");
        return c.features["windowed-themes"];
      }
      return localStorage.getItem("averages_wtheme_on") === "1";
    } catch (e) { return false; }
  }
  function savedTheme(saved) { return saved && THEMES.indexOf(saved.theme) >= 0 ? saved.theme : "glass"; }
  var TOKEN_KEYS = ["--panel-bg", "--panel-inner", "--text-dark", "--text-muted", "--text-faint", "--border", "--toggle-track-bg", "--accent", "--accent-dark"];
  function clearInline(html, body) {
    TOKEN_KEYS.forEach(function (k) { html.style.removeProperty(k); });
    html.style.backgroundColor = "";
    if (body) { body.style.backgroundImage = ""; body.style.backgroundColor = ""; body.style.backgroundSize = ""; body.style.backgroundPosition = ""; body.style.backgroundRepeat = ""; }
  }
  // Desktop: the window's title bar shows the page's name, and the taskbar a clock
  function desktopBits(html) {
    var t = (document.title || "Averages").replace(/^Averages\\s*[—-]\\s*/, "");
    html.style.setProperty("--wt-title", JSON.stringify(t === "Averages" ? t : t + " - Averages"));
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    html.style.setProperty("--wt-clock", JSON.stringify(((h + 11) % 12 + 1) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " AM" : " PM")));
  }

  function apply() {
    var html = document.documentElement;
    var root = html.style;
    var body = document.body;

    var saved0 = null;
    try { saved0 = JSON.parse(localStorage.getItem("averages_appearance") || "null"); } catch (e) {}
    if (themeOn()) {
      var theme = savedTheme(saved0);
      var dark = false;
      try {
        var dv = localStorage.getItem("averages_dark_mode");
        dark = dv === "dark" ? true : dv === "light" ? false : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      } catch (e) {}
      clearInline(html, body);
      html.setAttribute("data-wtheme", theme);
      html.style.colorScheme = dark ? "dark" : "light";
      // Bubbly can have one of the ready-made backgrounds (public/wbg/), saved by its name
      var bg = theme === "bubbly" && saved0 && typeof saved0.bubblyBg === "string" && /^s_r[1-3]c[1-8]$/.test(saved0.bubblyBg) ? saved0.bubblyBg : "";
      if (bg) { html.setAttribute("data-wbg", ""); root.setProperty("--wt-bg", 'url("/wbg/' + bg + '.png")'); }
      else { html.removeAttribute("data-wbg"); root.removeProperty("--wt-bg"); }
      if (theme === "desktop") desktopBits(html);
      if (body) body.classList.toggle("dark-mode", dark);
      return;
    }
    if (html.hasAttribute("data-wtheme")) { html.removeAttribute("data-wtheme"); html.removeAttribute("data-wbg"); root.removeProperty("--wt-bg"); }

    var isDark = false;
    try {
      var v = localStorage.getItem("averages_dark_mode");
      if (v === "dark") isDark = true;
      else if (v === "light") isDark = false;
      else isDark = !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    } catch (e) {
      isDark = false;
    }

    var tokens = isDark
      ? {
          "--panel-bg": "#1c1d26",
          "--panel-inner": "#15161e",
          "--text-dark": "#f0f0f5",
          "--text-muted": "#a3a5bd",
          "--text-faint": "#6f7086",
          "--border": "#33344a",
          "--toggle-track-bg": "#3a3c4d"
        }
      : {
          "--panel-bg": "#eaeaec",
          "--panel-inner": "#dcdce0",
          "--text-dark": "#14151f",
          "--text-muted": "#4b4d63",
          "--text-faint": "#83849a",
          "--border": "#cfcfd6",
          "--toggle-track-bg": "#c7c7cd"
        };
    for (var k in tokens) root.setProperty(k, tokens[k]);
    if (body) body.classList.toggle("dark-mode", isDark);

    if (!document.getElementById("avBgFit")) {
      var fit = document.createElement("style");
      fit.id = "avBgFit";
      fit.textContent = "body{background-size:cover;background-position:center;background-repeat:no-repeat}";
      (document.head || html).appendChild(fit);
    }

    function background(image, color, scheme) {
      html.style.colorScheme = scheme;
      if (color !== null) html.style.backgroundColor = color;
      if (!body) return;
      if (image !== null) {
        body.style.backgroundImage = image;
        if (image !== "none") { body.style.backgroundSize = "cover"; body.style.backgroundPosition = "center"; body.style.backgroundRepeat = "no-repeat"; }
      }
      if (color !== null) body.style.backgroundColor = color;
    }

    try {
      var raw = localStorage.getItem("averages_appearance");
      var saved = raw ? JSON.parse(raw) : null;
      if (saved && saved.accent) {
        root.setProperty("--accent", saved.accent);
        root.setProperty("--accent-dark", saved.accentDark || darken(saved.accent, 0.22));
      }
      if (saved && saved.background === "white") background("none", "#f4f4f6", "light");
      else if (saved && saved.background === "black") background("none", "#0c0c0e", "dark");
      else if (saved && saved.background) {
        // A wallpaper image. Its average brightness is unknown, so the browser
        // UI follows the dark-mode preference rather than guessing.
        background('url("' + saved.background + '")', null, isDark ? "dark" : "light");
      } else {
        // Nothing saved: the page's own CSS default (the near-black #0c0c0e)
        // is what's showing, so tell the browser that's what it's theming
        // against.
        background(null, null, "dark");
      }
    } catch (e) {
      // Malformed JSON or private browsing — the page's own default look
      // stands, which is exactly what every page shipped with.
    }
  }

  var POTATO_CSS = "body.potato-mode,body.potato-mode *,body.potato-mode *::before,body.potato-mode *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;filter:none!important;text-shadow:none!important}html:has(body.potato-mode){scroll-behavior:auto!important}body.potato-mode,body.potato-mode *{font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif!important}body.potato-mode h1.title{font-style:normal!important;transform:none!important}body.potato-mode .trend.has-popup:focus-visible{outline:2px solid currentColor;outline-offset:2px}";
  function potatoOn() { return !!(document.body && document.body.classList.contains("potato-mode")); }
  function applyPotato() {
    var on = false;
    try { on = (JSON.parse(localStorage.getItem("averages_settings_options") || "{}") || {}).potatoMode === true; } catch (e) {}
    if (document.body) document.body.classList.toggle("potato-mode", on);
    if (!document.getElementById("potatoStyle")) {
      var st = document.createElement("style");
      st.id = "potatoStyle";
      st.textContent = POTATO_CSS;
      (document.head || document.documentElement).appendChild(st);
    }
    var EP = window.Element && Element.prototype;
    if (EP && !EP.__potatoPatched) {
      EP.__potatoPatched = true;
      var anim = EP.animate;
      if (anim) EP.animate = function (frames, opts) {
        if (potatoOn()) opts = (typeof opts === "number" || opts == null) ? { duration: 0 } : Object.assign({}, opts, { duration: 0, delay: 0, endDelay: 0, iterations: 1 });
        return anim.call(this, frames, opts);
      };
      var siv = EP.scrollIntoView;
      if (siv) EP.scrollIntoView = function (arg) {
        if (potatoOn() && arg && typeof arg === "object") arg = Object.assign({}, arg, { behavior: "auto" });
        return siv.call(this, arg);
      };
      ["scrollTo", "scrollBy"].forEach(function (name) {
        [EP, window].forEach(function (target) {
          var fn = target[name];
          if (!fn) return;
          target[name] = function (a, b) {
            if (potatoOn() && a && typeof a === "object") a = Object.assign({}, a, { behavior: "auto" });
            return b === undefined ? fn.call(this, a) : fn.call(this, a, b);
          };
        });
      });
    }
  }

  window.__averagesApplyTheme = function () { apply(); applyPotato(); };
  apply();
  applyPotato();
  if (!window.__averagesThemeWired) {
    window.__averagesThemeWired = true;
    // the switch's answer: keep it for the next new tab, and repaint if it changed
    window.addEventListener("averages:features", function (e) {
      try {
        var on = !!(e && e.detail && e.detail.on && e.detail.on("windowed-themes"));
        localStorage.setItem("averages_wtheme_on", on ? "1" : "0");
      } catch (err) {}
      apply();
    });
    // Desktop's title bar follows the page's name as the app moves between pages
    try {
      new MutationObserver(function () { if (document.documentElement.getAttribute("data-wtheme") === "desktop") desktopBits(document.documentElement); })
        .observe(document.head, { childList: true, subtree: true, characterData: true });
    } catch (err) {}
    // Desktop's clock, once a minute
    setInterval(function () { if (document.documentElement.getAttribute("data-wtheme") === "desktop") desktopBits(document.documentElement); }, 30000);
    // A scrolling box with more below it fades out at the bottom (data-wt-more; the look is in averages-themes.css).
    // A window (.page > .card) keeps its border: it gets a fade strip that sticks to its bottom edge instead.
    var MORE = ".page > .card, .page:not(:has(> .card)), .settings-detail-wrap, .settings-sidebar, .msgs-thread-list, .msgs-bubbles, .msgs-search-results, .editor-body";
    function moreCheck() {
      if (!document.documentElement.hasAttribute("data-wtheme")) return;
      var els = document.querySelectorAll(MORE);
      for (var i = 0; i < els.length; i++) {
        var el = els[i], more = el.scrollHeight - el.scrollTop - el.clientHeight > 4;
        if (more !== el.hasAttribute("data-wt-more")) { if (more) el.setAttribute("data-wt-more", ""); else el.removeAttribute("data-wt-more"); }
        if (more && el.classList.contains("card") && getComputedStyle(el).display === "block" && !(el.lastElementChild && el.lastElementChild.classList.contains("wt-fade"))) {
          var old = el.querySelector(":scope > .wt-fade"); if (old) old.remove();
          var f = document.createElement("div"); f.className = "wt-fade"; f.setAttribute("aria-hidden", "true"); el.appendChild(f);
        }
      }
    }
    var moreT = 0;
    var moreSoon = function () { if (!moreT) moreT = window.requestAnimationFrame(function () { moreT = 0; moreCheck(); }); };
    document.addEventListener("scroll", moreSoon, { capture: true, passive: true });
    window.addEventListener("resize", moreSoon);
    setInterval(moreCheck, 800);
    // Compact: 1 to 9 open the tabs in the tab bar
    document.addEventListener("keydown", function (e) {
      if (document.documentElement.getAttribute("data-wtheme") !== "compact" || e.metaKey || e.ctrlKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      var links = Array.prototype.filter.call(document.querySelectorAll(".app-nav-inner .nav-link"), function (l) { return !l.hidden && l.offsetParent !== null; });
      var l = links[+e.key - 1];
      if (l) { e.preventDefault(); l.click(); }
    });
  }
})();`;

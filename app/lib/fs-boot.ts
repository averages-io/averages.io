// Fullscreen redirect: before anything paints, sends a student who picked Fullscreen from a Windowed page (/wn/...) to
// Fullscreen's own (the top-level addresses).
export const FS_BOOT_JS = `(function () {
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    if (!go() && window.__averagesSplash && window.__averagesSplash.hide) window.__averagesSplash.hide();
  });
  // The first page app.averages.io opens to (the app worker reads this cookie at "/"), so a new visit goes straight
  // there instead of through /home and a second redirect: Fullscreen or Windowed, and Settings > Open to.
  function saveStart() {
    try { document.cookie = "averages_start=" + avStart() + "; Path=/; Max-Age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); } catch (e) { /* cookies off */ }
  }
  saveStart();
  // Open to or the look can change while a page is open (synced from another device): saved again when the page is left or hidden
  window.addEventListener("pagehide", saveStart);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") saveStart(); });
  if (openTo()) return;
  go();
  function avStart() {
    try {
      var o = JSON.parse(localStorage.getItem("averages_settings_options") || "{}") || {};
      var pages = ["courses", "calendar", "grades", "messages", "assignments", "files", "contacts"];
      var to = pages.indexOf(o.openTo) >= 0 ? o.openTo : "home";
      var fs = o.windowType === "fullscreen" && sessionStorage.getItem("averages_fs_off") !== "1";
      var c = JSON.parse(sessionStorage.getItem("averages_features") || "null");
      if (c && c.features && c.features.fullscreen === false) fs = false;
      return (fs ? "/" : "/wn/") + to;
    } catch (e) { return "/home"; }
  }
  // Settings > Account > Open to: the first page of a new visit (a new tab or window) is the one picked, not Home.
  function openTo() {
    try {
      var p = location.pathname.replace(/\\/+$/, "") || "/";
      if (p === "/" || p === "/onboard" || p === "/signout" || p === "/scan") return false;
      if (sessionStorage.getItem("averages_opened") === "1") return false;
      sessionStorage.setItem("averages_opened", "1");
      if (p !== "/wn/home" || location.search || location.hash) return false;
      var to = (JSON.parse(localStorage.getItem("averages_settings_options") || "{}") || {}).openTo;
      if (!/^(courses|calendar|grades|messages|assignments|files|contacts)$/.test(to || "")) return false;
      location.replace("/wn/" + to);
      return true;
    } catch (e) { return false; }
  }
  function go() {
  try {
    var o = JSON.parse(localStorage.getItem("averages_settings_options") || "{}") || {};
    if (o.windowType !== "fullscreen") return;
    if (sessionStorage.getItem("averages_fs_off") === "1") return;
    var c = JSON.parse(sessionStorage.getItem("averages_features") || "null");
    if (c && c.features && c.features.fullscreen === false) return;
    var p = location.pathname.replace(/\\/+$/, "") || "/";
    if (p === "/" || p === "/onboard" || p === "/signout" || p === "/scan") return;
    var M = {
      "/wn/home": "home", "/wn/courses": "courses", "/wn/grades": "grades", "/wn/assignments": "assignments",
      "/wn/files": "files", "/wn/calendar": "calendar", "/wn/messages": "messages", "/wn/contacts": "contacts",
      "/wn/settings": "settings", "/wn/course-home": "course-hub", "/wn/course-materials": "course-hub#materials",
      "/wn/gradebook": "course-hub#grades", "/wn/assignment": "course-hub#assignments"
    };
    var t = M[p];
    // the Windowed "not found" page (any address nothing is at): Fullscreen's instead
    if (!t) { location.replace("/not-found?from=" + encodeURIComponent(p + location.search)); return true; }
    var h = t.split("#");
    location.replace("/" + h[0] + location.search + (h[1] ? "#" + h[1] : location.hash));
    return true;
  } catch (e) { /* storage off: the Windowed page */ }
  return false;
  }
})();`;

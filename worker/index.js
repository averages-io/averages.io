// app.averages.io's front door, and every district's own address (lincoln.averages.io: the same app, the district's look).

// "Someone's signed in on this browser" (the API sets it next to its session cookie, which is a
// __Host- cookie on api.averages.io only, so this site never sees it). Only a hint: it holds no token.
const SIGNED_IN_COOKIE = "averages_signed_in";
const BOUNCE_COOKIE = "averages_bounced";
const BOUNCE_SECONDS = 15;
/** Where "/" sends a signed-in student: set by the app's pages from the look and Open to they picked. */
const START_COOKIE = "averages_start";
const START_RE = /^\/(IS\/)?(home|courses|calendar|grades|messages|assignments|files|contacts)$/;

/**
 * A district's own address (lincoln.averages.io), made in the Admin Panel (admin.averages.io). The API sets this cookie
 * to the district's name at Schoology sign-in and from GET /branding/mine; like SIGNED_IN_COOKIE it's only a hint.
 */
const HOME_COOKIE = "averages_home";
const APP_HOST = "app.averages.io";
const API_ORIGIN = "https://api.averages.io";
/** averages.io names that are never a district's (the Admin Panel's rules reserve them). */
const NOT_DISTRICTS = ["app", "www", "api", "admin", "teach"];
const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;

/** The district on this host ("lincoln" for lincoln.averages.io), or "". @param {string} hostname */
export function districtOf(hostname) {
  const m = /^([^.]+)\.averages\.io$/.exec(hostname.toLowerCase());
  return m && NAME_RE.test(m[1]) && !NOT_DISTRICTS.includes(m[1]) ? m[1] : "";
}

/** A page being opened (not an image, script or fetch). @param {Request} request */
function isNavigation(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const mode = request.headers.get("Sec-Fetch-Mode");
  if (mode) return mode === "navigate";
  return (request.headers.get("Accept") || "").includes("text/html");
}

/** Whether a district's address is claimed right now: the API's public answer, kept a minute. */
const claimedSeen = new Map();
/** @param {string} name @param {(url: string, init?: any) => Promise<Response>} [get] */
export async function isClaimed(name, get = fetch) {
  const hit = claimedSeen.get(name), now = Date.now();
  if (hit && now - hit.at < 60_000) return hit.ok;
  let ok;
  try {
    const r = await get(`${API_ORIGIN}/branding/site/${name}`, { cf: { cacheTtl: 60, cacheEverything: true } });
    if (r.status !== 200 && r.status !== 404) return hit ? hit.ok : true; // the API is having trouble: don't lock anyone out
    ok = r.status === 200;
  } catch {
    return hit ? hit.ok : true;
  }
  if (claimedSeen.size > 5000) claimedSeen.clear();
  claimedSeen.set(name, { ok, at: now });
  return ok;
}

/** @param {string} to @param {string[]} [cookies] */
function goTo(to, cookies = []) {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}
const HOME_GONE = `${HOME_COOKIE}=; Domain=.averages.io; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly; SameSite=Lax`;

/**
 * The right address for this student, before anything loads:
 *   app.averages.io, signed in, district has its own address  → there (same page)
 *   a district's address, signed out / signing out / signing in → app.averages.io (sign-in and Schoology's return live there)
 *   a district's address that isn't theirs                      → theirs, or app.averages.io
 *   their district's address, no longer claimed                 → app.averages.io, hint gone
 * Returns the redirect, or null to go on as usual.
 * @param {Request} request @param {{ claimed?: (name: string) => Promise<boolean> }} [deps]
 */
export async function siteRedirect(request, deps = {}) {
  if (!isNavigation(request)) return null;
  const url = new URL(request.url);
  const district = districtOf(url.hostname);
  const cookies = request.headers.get("Cookie");
  const raw = cookieValue(cookies, HOME_COOKIE);
  const home = NAME_RE.test(raw) && !NOT_DISTRICTS.includes(raw) ? raw : "";
  const signedIn = hasCookie(cookies, SIGNED_IN_COOKIE);
  const rest = url.pathname + url.search;
  // Schoology's sign-in comes back to app.averages.io only (that's the address it's given). Other /auth/ pages stay
  // where they are: OneDrive's popup answers its opener on a BroadcastChannel, which only works on the same address.
  const leaving = url.pathname.startsWith("/auth/schoology/") || url.searchParams.has("signedout") || url.searchParams.has("SAMLResponse");
  if (!district) {
    if (url.hostname !== APP_HOST || !signedIn || !home || leaving || url.pathname.startsWith("/auth/")) return null;
    return goTo(`https://${home}.averages.io${rest}`);
  }
  if (leaving || !signedIn) return goTo(`https://${APP_HOST}${rest}`);
  if (home !== district) return goTo(home ? `https://${home}.averages.io${rest}` : `https://${APP_HOST}${rest}`);
  if (!(await (deps.claimed || isClaimed)(district))) return goTo(`https://${APP_HOST}${rest}`, [HOME_GONE]);
  return null;
}

/** @param {string | null} header @param {string} name */
export function cookieValue(header, name) {
  if (!header) return "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return "";
}

/** Sign-in page addresses that carry something to show (a Google outcome, the hidden key form): never skipped. */
const KEEP_PARAMS = ["google", "keys", "demo", "signedout", "launch"];

/** @param {string | null} header @param {string} name */
export function hasCookie(header, name) {
  if (!header) return false;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name && part.slice(eq + 1).trim() !== "") return true;
  }
  return false;
}

/**
 * Where a request for "/" should go: the start page ("/home", "/IS/home", ...), or null for the sign-in page.
 * @param {Request} request
 */
export function frontDoor(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname !== "/") return null;
  if (KEEP_PARAMS.some((p) => url.searchParams.has(p))) return null;
  const cookies = request.headers.get("Cookie");
  if (!hasCookie(cookies, SIGNED_IN_COOKIE) || hasCookie(cookies, BOUNCE_COOKIE)) return null;
  // Straight to the page they open to (Fullscreen's own address when that's their look), skipping /home's redirect
  let start = "";
  try { start = decodeURIComponent(cookieValue(cookies, START_COOKIE)); } catch { start = ""; }
  return START_RE.test(start) ? start : "/home";
}

/**
 * Opened from inside Schoology.
 * Schoology opens the App URL with a SAML packet (form field SAMLResponse, base64) that names the student (uid) and
 * their school's Schoology address (domain); it used to get "405 Method Not Allowed". Its signature isn't checked
 * here on purpose: the packet is only a hint for which school to send them to. Who they are is still proven by
 * Schoology's own sign-in (OAuth), so a made-up packet can't sign anyone in. Answers where to go, or null.
 * @param {string} body the form body
 */
export function schoologyLaunch(body) {
  let saml = "";
  try { saml = new URLSearchParams(body).get("SAMLResponse") || ""; } catch { return null; }
  if (!saml || saml.length > 200000) return null;
  let xml = "";
  try { xml = atob(saml.replace(/\s+/g, "")); } catch { return null; }
  const attr = (name) => {
    const m = new RegExp(`<(?:[\\w-]+:)?Attribute\\b[^>]*\\bName="${name}"[^>]*>\\s*<(?:[\\w-]+:)?AttributeValue\\b[^>]*>([^<]{1,255})<`, "i").exec(xml);
    return m ? m[1].trim() : "";
  };
  // a plain host name only (schoolname.schoology.com, app.schoology.com, or a school's own lms.school.org)
  const domain = attr("domain").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)) return null;
  const uid = attr("uid");
  const q = new URLSearchParams({ launch: domain });
  if (/^[0-9]{1,20}$/.test(uid)) q.set("as", uid);
  return "/?" + q.toString();
}

/**
 * Who Schoology says opened the app is only believed when Schoology sent them. Any site
 * could post a made-up packet here, or link to "/?launch=…&as=…", and the sign-in page signs out whoever is signed in
 * when that uid isn't theirs: a way to sign anyone out from another site. So the uid now rides in a short cookie, set
 * only when the request came from a Schoology page (Origin, or Referer when there's no Origin), and the address
 * carries just the school (picking it is harmless). Answers the redirect.
 * @param {Request} request @param {string | null} go schoologyLaunch's answer
 */
export function launchRedirect(request, go) {
  const headers = { Location: "/", "Cache-Control": "no-store" };
  if (!go) return new Response(null, { status: 303, headers });
  const to = new URL(go, "https://app.averages.io");
  const as = to.searchParams.get("as") || "", domain = to.searchParams.get("launch") || "";
  to.searchParams.delete("as");
  headers.Location = to.pathname + to.search;
  const res = new Response(null, { status: 303, headers });
  if (as && launchFromSchoology(request, domain)) res.headers.append("Set-Cookie", `${LAUNCH_AS}=${as}; Path=/; Max-Age=120; Secure; SameSite=Lax`);
  return res;
}
const LAUNCH_AS = "averages_launch_as";
/** @param {Request} request @param {string} domain */
function launchFromSchoology(request, domain) {
  const origin = request.headers.get("Origin"), referer = request.headers.get("Referer");
  let host = "";
  try { host = origin && origin !== "null" ? new URL(origin).hostname : referer ? new URL(referer).hostname : ""; } catch { host = ""; }
  host = host.toLowerCase();
  return !!host && (host === domain || host === "schoology.com" || host.endsWith(".schoology.com"));
}

/**
 * The sign-in page, shown at "/" (fs-src/signin.html, built to /IS/signin). The address stays "/", so nothing
 * flashes and links to "/" keep working.
 * @param {Request} request @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env
 */
function signinPage(request, env) {
  const url = new URL(request.url);
  return env.ASSETS.fetch(new Request(new URL("/IS/signin", url).toString(), { method: request.method, headers: request.headers }));
}

/**
 * A.I. search's files (public/js/averages-ai.js): the model and the ONNX Runtime .wasm are too big for
 * static assets (25 MiB a file), so they live in R2 (bucket "averages-ai", binding AI_FILES) and come through here,
 * on the app's own site: no other site, no CORS. Only GET/HEAD of a fixed set of paths under /ai/. Each version
 * has its own folder name, so they never change in place and browsers can keep them for a year.
 */
const AI_PATH = /^\/ai\/((?:models\/averages-search-(?:q4|q8)-r[0-9]+\/(?:onnx\/)?|runtime\/ort-[0-9a-z.\-]+\/)[A-Za-z0-9_.\-]+)$/;
const AI_TYPES = { json: "application/json", onnx: "application/octet-stream", onnx_data: "application/octet-stream", wasm: "application/wasm", txt: "text/plain; charset=utf-8" };
/** @param {Request} request @param {any} env */
export async function aiFile(request, env) {
  const url = new URL(request.url);
  const m = AI_PATH.exec(url.pathname);
  if (!m || m[1].includes("..")) return new Response("Not found", { status: 404 });
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  if (!env.AI_FILES) return new Response("A.I. files aren't set up", { status: 503, headers: { "Cache-Control": "no-store" } });
  const obj = request.method === "HEAD" ? await env.AI_FILES.head(m[1]) : await env.AI_FILES.get(m[1]);
  if (!obj) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const ext = (m[1].match(/\.([a-z_]+)$/) || [, ""])[1];
  const headers = new Headers({
    "Content-Type": AI_TYPES[ext] || "application/octet-stream",
    "Content-Length": String(obj.size),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  if (obj.httpEtag) headers.set("ETag", obj.httpEtag);
  return new Response(request.method === "HEAD" ? null : obj.body, { status: 200, headers });
}

/** Expire Cloudflare's bot-check cookie on sign-out (see the /?signedout page). */
const CF_CLEARANCE_GONE = [
  "cf_clearance=; Domain=averages.io; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly; SameSite=None; Partitioned",
  "cf_clearance=; Domain=averages.io; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly; SameSite=None",
];

export default {
  /** @param {Request} request @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> }, AI_FILES?: any }} env */
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/ai/")) return aiFile(request, env);
    // a district's own address: students land on theirs before anything else loads
    const site = await siteRedirect(request);
    if (site) return site;
    if (request.method === "GET" && url.pathname === "/" && url.searchParams.has("signedout")) {
      const page = await signinPage(new Request(new URL("/", url).toString(), { headers: request.headers }), env);
      const res = new Response(page.body, page);
      // Cookies only: the page itself wipes storage first thing (fs-src/signin.html), keeping the A.I.
      // search and photo-check models, which "storage" deleted on every sign-out .
      res.headers.set("Clear-Site-Data", '"cookies"');
      // Firefox leaves partitioned cookies behind on Clear-Site-Data, and Cloudflare's bot check
      // (cf_clearance, Domain=averages.io; Partitioned) is one: expire it by name too, both ways.
      for (const c of CF_CLEARANCE_GONE) res.headers.append("Set-Cookie", c);
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
    // opened from inside Schoology: on to the sign-in page, with their school picked (see schoologyLaunch)
    if (request.method === "GET" && url.pathname === "/" && url.searchParams.has("SAMLResponse")) {
      // the same packet in the address (the docs don't say how it comes, so both are taken)
      const go = schoologyLaunch(new URLSearchParams({ SAMLResponse: url.searchParams.get("SAMLResponse") || "" }).toString());
      return launchRedirect(request, go);
    }
    if (request.method === "POST" && url.pathname === "/") {
      let body = "";
      try { body = (request.headers.get("Content-Type") || "").includes("form") ? await request.text() : ""; } catch { body = ""; }
      const go = schoologyLaunch(body);
      return launchRedirect(request, go);
    }
    const to = frontDoor(request);
    if (to) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: to,
          "Set-Cookie": `${BOUNCE_COOKIE}=1; Path=/; Max-Age=${BOUNCE_SECONDS}; Secure; SameSite=Lax`,
          "Cache-Control": "no-store",
        },
      });
    }
    // The sign-in page as usual. Its asset headers already make the browser
    // check back every time (max-age=0, must-revalidate), and that check comes
    // through here too, so a cached sign-in page never skips the redirect.
    return url.pathname === "/" ? signinPage(request, env) : env.ASSETS.fetch(request);
  },
};

// app.averages.io's front door.

// "Someone's signed in on this browser" (the API sets it next to its session cookie, which is a
// __Host- cookie on api.averages.io only, so this site never sees it). Only a hint: it holds no token.
const SIGNED_IN_COOKIE = "averages_signed_in";
const BOUNCE_COOKIE = "averages_bounced";
const BOUNCE_SECONDS = 15;
/** Where "/" sends a signed-in student: set by the app's pages from the Open to they picked. */
const START_COOKIE = "averages_start";
// "/wn/..." and "/IS/..." are how it was saved until 2026-12, when the app had two looks: the same pages, without that part
const START_RE = /^\/(wn\/|IS\/)?(home|courses|calendar|grades|messages|assignments|files|contacts)$/;
/** Home: shown at "/" itself. */
const HOME = "/home";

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
 * Where a request for "/" should go: the start page ("/home" for Home, which "/" shows itself; "/grades", ...), or null for the sign-in page.
 * @param {Request} request
 */
export function frontDoor(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname !== "/") return null;
  if (KEEP_PARAMS.some((p) => url.searchParams.has(p))) return null;
  const cookies = request.headers.get("Cookie");
  if (!hasCookie(cookies, SIGNED_IN_COOKIE) || hasCookie(cookies, BOUNCE_COOKIE)) return null;
  // The page they open to: Home (shown right here), or another one they picked
  let start = "";
  try { start = decodeURIComponent(cookieValue(cookies, START_COOKIE)); } catch { start = ""; }
  return START_RE.test(start) ? start.replace(/^\/(IS|wn)\//, "/") : HOME;
}

/**
 * Opened from inside Schoology: it posts a signed note (SAMLResponse) about who and which school to the App URL, "/".
 * The API is what checks it (averages.api src/schoologyLaunch.ts), so the browser is sent on to it with the same form
 * (307), then comes back to the sign-in page. Nothing in the note is read or believed here.
 * @param {URL} url @param {string} [query] the note, when it came in the address
 */
export function launchRedirect(url, query) {
  const api = /(^|\.)averages\.io$/.test(url.hostname) ? "https://api.averages.io" : "http://localhost:8787";
  return new Response(null, {
    status: query === undefined ? 307 : 302,
    headers: { Location: `${api}/auth/schoology/launch${query === undefined ? "" : "?SAMLResponse=" + encodeURIComponent(query)}`, "Cache-Control": "no-store" },
  });
}
/**
 * Where someone goes who opens Blueprints and isn't signed in: the page about it on the landing site. While that page
 * is off (BLUEPRINTS in averages.landing's wrangler.jsonc), the landing site sends them on to its front page.
 */
const ABOUT_BLUEPRINTS = "https://averages.io/blueprints";
/** Whether a form body holds a note. @param {string} body */
export const hasNote = (body) => { try { return body.length < 200000 && !!new URLSearchParams(body).get("SAMLResponse"); } catch { return false; } };

/**
 * The sign-in page, shown at "/" (fs-src/signin.html, built to /signin). The address stays "/", so nothing
 * flashes and links to "/" keep working.
 * @param {Request} request @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env
 */
function signinPage(request, env) {
  const url = new URL(request.url);
  return env.ASSETS.fetch(new Request(new URL("/signin", url).toString(), { method: request.method, headers: request.headers }));
}

/**
 * Home, shown at "/" for a signed-in student (the address stays "/"). Marked as bounced like a redirect
 * from "/" is: if the session turns out to be gone, the page sends them back to "/" and gets the sign-in page, not a loop.
 * @param {Request} request @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env
 */
async function homePage(request, env) {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(new URL(HOME, url).toString(), { method: request.method, headers: request.headers }));
  const res = new Response(page.body, page);
  res.headers.append("Set-Cookie", `${BOUNCE_COOKIE}=1; Path=/; Max-Age=${BOUNCE_SECONDS}; Secure; SameSite=Lax`);
  // which page "/" is depends on the cookies: never kept as one or the other
  res.headers.set("Cache-Control", "no-cache");
  res.headers.append("Vary", "Cookie");
  return res;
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
    if (request.method === "GET" && url.pathname === "/" && url.searchParams.has("SAMLResponse")) {
      // the same packet in the address (the docs don't say how it comes, so both are taken)
      return launchRedirect(url, url.searchParams.get("SAMLResponse") || "");
    }
    // Blueprints (blueprints.averages.app) sends people here who came without a pass. Only this site can tell whether
    // they're signed in. If not: ABOUT_BLUEPRINTS. If so: the page that goes on and asks (public/auth/blueprints.html)
    if (url.pathname === "/auth/blueprints" && /(^|\.)averages\.io$/.test(url.hostname) && !hasCookie(request.headers.get("Cookie"), SIGNED_IN_COOKIE)) {
      return new Response(null, { status: 302, headers: { Location: ABOUT_BLUEPRINTS, "Cache-Control": "no-store" } });
    }
    // Share to Averages reaching here means the app's service worker (public/sw.js), which takes the files, wasn't
    // running: Turn in opens without them instead of an error page
    if (request.method === "POST" && url.pathname === "/share-target") {
      return new Response(null, { status: 303, headers: { Location: "/assignments?turnin=1", "Cache-Control": "no-store" } });
    }
    if (request.method === "POST" && url.pathname === "/") {
      let body = "";
      try { body = (request.headers.get("Content-Type") || "").includes("form") ? await request.text() : ""; } catch { body = ""; }
      return hasNote(body) ? launchRedirect(url) : new Response(null, { status: 303, headers: { Location: "/", "Cache-Control": "no-store" } });
    }
    const to = frontDoor(request);
    if (to === HOME) return homePage(request, env);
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

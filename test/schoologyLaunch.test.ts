// Opened from inside Schoology: the note's signature (src/schoologyLaunch.ts), then the whole way in through the real Worker.
// test/launchNotes.json: notes signed with a made-up key, by two other programs (Schoology's own PHP signing library and
// Python's signxml), so this isn't our code checking itself.
// Run: node --experimental-strip-types --import ./test/cf-loader.mjs test/schoologyLaunch.test.ts
import { readFileSync } from "node:fs";
import worker from "../src/index.ts";
import { resetRateLimits, ruleFor } from "../src/rateLimit.ts";
import { LAUNCH_COOKIE, LaunchError, SCHOOLOGY_CERT, canonical, keyOfCert, launchCerts, parseXml, readLaunch } from "../src/schoologyLaunch.ts";
import { OAUTH_COOKIE } from "../src/schoologySignin.ts";
import { SESSION_COOKIE, openSession, readCookie } from "../src/session.ts";
import { sessionAllowed, websiteSchool } from "../src/signinSchools.ts";

let passed = 0, failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { passed++; console.log(`  PASS  ${name}`); } else { failed++; console.log(`  FAIL  ${name}\n        expected: ${e}\n        actual:   ${a}`); }
}
const N: Record<string, string> = JSON.parse(readFileSync(new URL("./launchNotes.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-12-24T18:02:00Z"), KEY = "KEY40", certs = [SCHOOLOGY_CERT, N.cert];
const xmlOf = (k: string) => Buffer.from(N[k], "base64").toString("utf8"), b64 = (x: string) => Buffer.from(x, "utf8").toString("base64");
async function read(note: unknown, o: Record<string, unknown> = {}): Promise<unknown> {
  try { return await readLaunch(note, { consumerKey: KEY, certs, now: NOW, ...o }); } catch (e) { return e instanceof LaunchError ? e.code : `CRASH ${e}`; }
}
const SAM = { uid: "4001", domain: "lincolnusd.schoology.com" };

console.log("the signature");
check("signed by Schoology's own library", await read(N.schoologyLib), SAM);
check("signed by another library: both parts, only the whole, only the assertion, SHA-256", [await read(N.both), await read(N.response), await read(N.assertion), await read(N.sha256)], [SAM, SAM, SAM, SAM]);
check("a school's own address; www means the shared one", [await read(N.custom), await read(N.sandbox)], [{ uid: "4001", domain: "lms.lincoln.org" }, { uid: "9", domain: "app.schoology.com" }]);
check("someone else's key: refused", await read(N.otherKey), "launch_invalid");
check("not signed at all: refused", await read(N.unsigned), "launch_invalid");
check("the test key counts for nothing with only Schoology's certificate", await read(N.both, { certs: launchCerts({}) }), "launch_invalid");
check("Schoology's certificate reads as an RSA key", ((await crypto.subtle.importKey("spki", keyOfCert(Uint8Array.from(atob(SCHOOLOGY_CERT), (c) => c.charCodeAt(0))), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-1" }, true, ["verify"])).algorithm as any).modulusLength, 1024);
check("another certificate can be added in SCHOOLOGY_SAML_CERT", launchCerts({ SCHOOLOGY_SAML_CERT: `-----BEGIN CERTIFICATE-----\n${N.cert}\n-----END CERTIFICATE-----\n` }), certs);

console.log("\nchanged after signing");
for (const k of ["schoologyLib", "response", "assertion"]) {
  const x = xmlOf(k);
  check(`${k}: another student, school or time`, [await read(b64(x.replace(">4001<", ">4002<"))), await read(b64(x.replace(">lincolnusd.", ">otherusd."))), await read(b64(x.replace(/NotOnOrAfter="2026/g, 'NotOnOrAfter="2027')))], ["launch_invalid", "launch_invalid", "launch_invalid"]);
}
{
  const x = xmlOf("assertion"), a = /<saml:Assertion[\s\S]*<\/saml:Assertion>/.exec(x)![0];
  const forged = a.replace(/<ds:Signature[\s\S]*?<\/ds:Signature>/, "").replace(">4001<", ">4002<").replace('ID="pfxA"', 'ID="evil"');
  check("a second, made-up assertion before or after the signed one", [await read(b64(x.replace(a, forged + a))), await read(b64(x.replace(a, a + forged)))], ["launch_invalid", "launch_invalid"]);
  check("the signed one tucked inside something else", await read(b64(x.replace(a, forged + `<samlp:Extensions>${a}</samlp:Extensions>`))), "launch_invalid");
  check("the same id twice", await read(b64(x.replace("<samlp:Status>", '<samlp:Status ID="pfxA">'))), "launch_invalid");
  check("a comment splitting the student's id", await read(b64(x.replace(">4001<", ">4001<!-- -->2<"))), "launch_invalid");
  check("a DOCTYPE, CDATA or a processing instruction", [await read(b64('<!DOCTYPE x [<!ENTITY a "b">]>' + x)), await read(b64(x.replace(">4001<", "><![CDATA[4001]]><"))), await read(b64(x.replace("<samlp:Status>", "<?php ?><samlp:Status>")))], ["launch_invalid", "launch_invalid", "launch_invalid"]);
  check("a weaker way of signing named in it", await read(b64(x.replace("xmldsig#rsa-sha1", "xmldsig#hmac-sha1"))), "launch_invalid");
}
check("the student's id given twice, even signed", await read(N.twoUids), "launch_invalid");
check("junk: empty, not base64, not XML, huge, not text", [await read(""), await read("%%%"), await read(b64("hello")), await read("A".repeat(70_000)), await read(null), await read(b64("<a><b></a></b>")), await read(b64("<a>" + "<b>".repeat(100)))], Array(7).fill("launch_invalid"));

console.log("\nwho and when");
check("made for another app: refused, even though Schoology signed it", await read(N.otherApp), "launch_other_app");
check("no key of our own set: refused", await read(N.both, { consumerKey: "" }), "launch_other_app");
check("too old, or not yet", [await read(N.both, { now: NOW + 10 * 60_000 }), await read(N.both, { now: NOW - 10 * 60_000 })], ["launch_expired", "launch_expired"]);
check("two minutes either way for clocks", [await read(N.both, { now: Date.parse("2026-12-24T18:06:30Z") }), await read(N.both, { now: Date.parse("2026-12-24T17:58:30Z") })], [SAM, SAM]);
check("canonical form: names in order, empty tags opened, text escaped", canonical(parseXml(`<?xml version="1.0"?><a:x xmlns:a="u:a" xmlns:z="u:z" b='2' a:c="&quot;1&#10;"><y/>&lt;&gt;&amp;'</a:x>`)), `<a:x xmlns:a="u:a" b="2" a:c="&quot;1&#xA;"><y></y>&lt;&gt;&amp;'</a:x>`);

/* ── The whole way in ──────────────────────────────────────────────────── */
console.log("\nfrom Schoology to signed in");
const realNow = Date.now; Date.now = () => NOW;
let me: Record<string, unknown> = { uid: 4001, name_display: "Sam Rivera", school_id: 555, building_id: 556 };
let asked: string[] = [], refuse = "";
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
  asked.push(url.pathname);
  if (refuse && url.pathname.endsWith(refuse)) return new Response("Access denied. The application is not published.", { status: 401 });
  if (url.pathname === "/v1/oauth/request_token") return new Response("oauth_token=REQ1&oauth_token_secret=S1");
  if (url.pathname === "/v1/oauth/access_token") return new Response("oauth_token=ACC1&oauth_token_secret=S2");
  if (url.pathname === "/v1/users/me") return Response.json(me);
  return new Response("{}", { status: 404 });
}) as typeof fetch;
const SECRET = "launch-test-session-secret", API = "https://api.averages.io", APP = "https://app.averages.io";
const BASE: any = { SESSION_SECRET: SECRET, SCHOOLOGY_CONSUMER_KEY: KEY, SCHOOLOGY_CONSUMER_SECRET: "s", SIGNIN_SCHOOLS: "powerschool.schoology.com", UNLIMITED_ASK_SCHOOLS: "777", SCHOOLOGY_SAML_CERT: `-----BEGIN CERTIFICATE-----\n${N.cert}\n-----END CERTIFICATE-----` };
const CTX: any = { waitUntil() {}, passThroughOnException() {} };
const go = (path: string, o: { cookie?: string; env?: any; method?: string; body?: string; headers?: Record<string, string> } = {}) => {
  resetRateLimits();
  return worker.fetch(new Request(API + path, { method: o.method ?? "GET", redirect: "manual", ...(o.body !== undefined ? { body: o.body } : {}), headers: { ...(o.cookie ? { Cookie: o.cookie } : {}), ...(o.headers ?? {}) } }), o.env ?? BASE, CTX);
};
const cookies = (r: Response): string[] => (r.headers as any).getSetCookie();
const got = (r: Response, name: string): string => { for (const c of cookies(r)) { const v = readCookie(c.split(";")[0], name); if (v) return v; } return ""; };
const at = (r: Response) => r.headers.get("Location");
const open = (note: string, env?: any) => go("/auth/schoology/launch", { method: "POST", body: new URLSearchParams({ SAMLResponse: note }).toString(), headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: "https://lincolnusd.schoology.com" }, env });
for (const [label, env] of [["switch off", BASE], ["gated-signin on", { ...BASE, FEATURES_ON: "gated-signin" }]] as const) {
  me = { uid: 4001, name_display: "Sam Rivera", school_id: 555, building_id: 556 };
  let r = await open(N.schoologyLib, env);
  const kept = got(r, LAUNCH_COOKIE), raw = cookies(r).find((c) => c.startsWith(LAUNCH_COOKIE)) ?? "";
  check(`${label}: opened from Schoology goes to the sign-in page, nobody signed in yet`, [r.status, at(r), got(r, SESSION_COOKIE)], [303, `${APP}/?launch=1`, ""]);
  check("…kept sealed, HttpOnly, ten minutes", [kept.length > 40 && !kept.includes("4001"), /HttpOnly; Secure; SameSite=Lax; Max-Age=600/.test(raw)], [true, true]);
  const cookie = `${LAUNCH_COOKIE}=${kept}`;
  check("…the page can ask who it was", await (await go("/auth/schoology/launched", { cookie, env })).json(), { launch: SAM });
  r = await go("/auth/schoology/continue?under13=0", { cookie, env });
  check("…Continue: Schoology's Approve page at their own school, not on any list", at(r)?.split("?")[0], "https://lincolnusd.schoology.com/oauth/authorize");
  const pending = `${OAUTH_COOKIE}=${got(r, OAUTH_COOKIE)}`;
  r = await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: pending, env });
  const session = got(r, SESSION_COOKIE), s = await openSession(session, SECRET);
  check("…signed in, marked as opened from Schoology", [at(r), s?.uid, s?.sd, s?.la, s?.inc ?? null], [`${APP}/?signin=schoology#schoology`, "4001", SAM.domain, true, null]);
  check("…and the note can't be used again from this browser", cookies(r).some((c) => c.startsWith(`${LAUNCH_COOKIE}=;`) && /Max-Age=0/.test(c)), true);
  const tab = await go("/auth/me", { cookie: `${SESSION_COOKIE}=${session}`, headers: { Origin: APP }, env });
  check("…another tab, opened straight at the website, is signed in too", [tab.status, (await tab.json() as any).uid], [200, "4001"]);
  // someone else approves at Schoology than the note named
  me = { ...me, uid: 4002 };
  r = await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: pending, env });
  check("…a different student at Schoology's sign-in: refused", [at(r), got(r, SESSION_COOKIE)], [`${APP}/?signin_error=launch_other_account#schoology`, ""]);
}
me = { uid: 4001, name_display: "Sam Rivera", school_id: 555 };
{
  const c13 = `${LAUNCH_COOKIE}=${got(await open(N.schoologyLib), LAUNCH_COOKIE)}`;
  const p = `${OAUTH_COOKIE}=${got(await go("/auth/schoology/continue?under13=1", { cookie: c13 }), OAUTH_COOKIE)}`;
  check("under 13: Incognito", (await openSession(got(await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: p }), SESSION_COOKIE), SECRET))?.inc, true);
}
{
  const days = async (query: string) => {
    const c = `${LAUNCH_COOKIE}=${got(await open(N.schoologyLib), LAUNCH_COOKIE)}`;
    const p = `${OAUTH_COOKIE}=${got(await go("/auth/schoology/continue?" + query, { cookie: c }), OAUTH_COOKIE)}`;
    const r = await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: p });
    const s = await openSession(got(r, SESSION_COOKIE), SECRET);
    const kept = [SESSION_COOKIE, "averages_signed_in"].map((n) => Number(/Max-Age=(\d+)/.exec(cookies(r).find((x) => x.startsWith(n + "=") && !x.startsWith(n + "=;")) ?? "")?.[1]) / 86400);
    return [Math.round((s!.exp - NOW / 1000) / 86400), ...kept, s?.inc ?? null];
  };
  check("Stay signed in for 30 days: the session and both cookies", await days("under13=0&stay=30"), [30, 30, 30, null]);
  check("not ticked: 15", await days("under13=0"), [15, 15, 15, null]);
  check("any other number: 15", [await days("under13=0&stay=365"), await days("under13=0&stay=")], [[15, 15, 15, null], [15, 15, 15, null]]);
  check("under 13 never gets 30", await days("under13=1&stay=30"), [15, 15, 15, true]);
}
{
  const c1 = `${LAUNCH_COOKIE}=${got(await open(N.schoologyLib), LAUNCH_COOKIE)}`, back: (string | null)[] = [];
  for (const [step, cookie] of [["users/me", c1], ["access_token", c1]]) {
    const p = `${OAUTH_COOKIE}=${got(await go("/auth/schoology/continue", { cookie }), OAUTH_COOKIE)}`;
    refuse = step; back.push(at(await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: p }))); refuse = "";
  }
  check("Schoology opened it but refuses the account or the approval: its own message, not the school's fault", back, [`${APP}/?signin_error=launch_refused_profile#schoology`, `${APP}/?signin_error=launch_refused_token#schoology`]);
  const w = `${OAUTH_COOKIE}=${got(await go("/auth/schoology/start?domain=powerschool.schoology.com"), OAUTH_COOKIE)}`;
  refuse = "users/me"; const r = at(await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: w })); refuse = "";
  check("the same on the website keeps its code", r, `${APP}/?signin_error=schoology_refused_profile#schoology`);
}
{
  asked = [];
  let r = await open(N.otherKey);
  check("a made-up note: back to sign-in with why, nothing kept, Schoology not asked", [at(r), got(r, LAUNCH_COOKIE), asked], [`${APP}/?launch=0&signin_error=launch_invalid#schoology`, "", []]);
  check("a note for another app", at(await open(N.otherApp)), `${APP}/?launch=0&signin_error=launch_other_app#schoology`);
  check("without the added certificate, only Schoology's counts", at(await open(N.schoologyLib, { ...BASE, SCHOOLOGY_SAML_CERT: undefined })), `${APP}/?launch=0&signin_error=launch_invalid#schoology`);
  r = await go("/auth/schoology/launch?SAMLResponse=" + encodeURIComponent(N.schoologyLib));
  check("in the address instead of a form: the same", at(r), `${APP}/?launch=1`);
  check("Continue with nothing kept, or changed", [at(await go("/auth/schoology/continue")), at(await go("/auth/schoology/continue", { cookie: `${LAUNCH_COOKIE}=abc.def` }))], Array(2).fill(`${APP}/?signin_error=launch_expired#schoology`));
  check("nobody opened it: null", await (await go("/auth/schoology/launched")).json(), { launch: null });
  check("Sign in with Schoology turned off: the same way in is off", at(await open(N.schoologyLib, { ...BASE, FEATURES_OFF: "schoology-oauth" })), `${APP}/?signin_error=feature_off#schoology`);
}

console.log("\nLog in on the website");
const start = async (domain: string, env: any = BASE) => at(await go(`/auth/schoology/start?domain=${domain}`, { env }))?.split("?")[0];
const GATED = { ...BASE, FEATURES_ON: "gated-signin" };
check("switch off: the Averages.io school's address and the reviewers go to Approve", [await start("app.schoology.com"), await start("powerschool.schoology.com")], ["https://app.schoology.com/oauth/authorize", "https://powerschool.schoology.com/oauth/authorize"]);
check("switch off: any other school goes to its own Schoology home", await start("lincolnusd.schoology.com"), "https://lincolnusd.schoology.com/home");
check("gated-signin on: everyone goes to their Schoology home", [await start("app.schoology.com", GATED), await start("powerschool.schoology.com", GATED), await start("lincolnusd.schoology.com", GATED)], ["https://app.schoology.com/home", "https://powerschool.schoology.com/home", "https://lincolnusd.schoology.com/home"]);
check("never to an address that isn't Schoology's", at(await go("/auth/schoology/start?domain=evil.example")), `${APP}/?signin_error=unknown_school#schoology`);
const status = async (q: string, env: any = BASE) => (await go("/auth/schoology/status" + q, { env })).json();
check("the page can ask first", [await status(""), await status("?domain=lincolnusd.schoology.com"), await status("?domain=app.schoology.com"), await status("?domain=app.schoology.com", GATED)],
  [{ on: true, gated: false }, { on: true, gated: false, here: false }, { on: true, gated: false, here: true }, { on: true, gated: true, here: false }]);
const website = async (domain: string, who: Record<string, unknown>, env: any = BASE) => {
  me = who;
  const p = `${OAUTH_COOKIE}=${got(await go(`/auth/schoology/start?domain=${domain}`, { env }), OAUTH_COOKIE)}`, r = await go("/auth/schoology/callback?oauth_token=REQ1", { cookie: p, env });
  return [at(r), !!got(r, SESSION_COOKIE)];
};
const IN = [`${APP}/?signin=schoology#schoology`, true], HOME = ["https://app.schoology.com/home", false];
check("app.schoology.com is shared by many schools: only the Averages.io school's students get in", [await website("app.schoology.com", { uid: 1, school_id: 777 }), await website("app.schoology.com", { uid: 1, school_id: 5, building_id: 777 }), await website("app.schoology.com", { uid: 1, school_id: 5 }), await website("app.schoology.com", { uid: 1 })], [IN, IN, HOME, HOME]);
check("…and nobody there when its id isn't set", await website("app.schoology.com", { uid: 1, school_id: 777 }, { ...BASE, UNLIMITED_ASK_SCHOOLS: "" }), HOME);
check("the reviewers' site doesn't need the id", await website("powerschool.schoology.com", { uid: 1, school_id: 5 }), IN);
check("websiteSchool: an unlisted school never, whatever its ids", websiteSchool("lincolnusd.schoology.com", ["777"], ["777"], {}), false);
check("sessions: opened from Schoology stays in at any school; the same without the mark doesn't", [sessionAllowed({ uid: "1", token: "t", sd: "lincolnusd.schoology.com", la: true }, {}), sessionAllowed({ uid: "1", token: "t", sd: "lincolnusd.schoology.com" }, {}), sessionAllowed({ uid: "1", token: "t", sd: "x.schoology.com", la: "true" } as any, {}), sessionAllowed({ uid: "1", la: true } as any, {})], [true, false, false, false]);
check("rate limits: a whole class can open it at once", [ruleFor("POST", "/auth/schoology/launch")?.limit, ruleFor("GET", "/auth/schoology/continue")?.limit, ruleFor("GET", "/auth/schoology/callback")?.limit, ruleFor("GET", "/auth/schoology/start")?.limit], [600, 600, 600, 30]);

Date.now = realNow;
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);

// Stateless encrypted sessions.

import { REVIEW_UID, SANDBOX_KEY, SANDBOX_SECRET } from "./reviewSandbox.ts";
import type { Credentials } from "./oauth.ts";
import { photoAddress, realPhoto } from "./photos.ts";

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 15; // 15 days
/** "Stay signed in for 30 days", ticked on the sign-in page. */
export const LONG_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
/** Sessions sealed while sign-ins lasted 30 days carry no `v`. */
const OLD_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
/** Stamped on every session sealed since the change to 15 days. */
const SESSION_VERSION = 2;

export interface SessionData extends Credentials {
  /** Schoology user id resolved at login, so /users/{id}/... calls need no extra round trip. */
  uid: string;
  /** Unix seconds. Checked on every request. */
  exp: number;
  /** 2 = sealed with the 15-day lifetime. Missing on older (30-day) sessions. */
  v?: number;
  inc?: true;
  /** Signed in for 30 days rather than 15. */
  lg?: true;
  /** The school's Schoology address signed in through (Sign in with Schoology only). */
  sd?: string;
  /**
   * The student's Schoology school and building ids (users/me school_id, building_id), kept at sign-in: who the
   * Averages.io school is (index.ts fullscreenTester). Missing on sessions from before it was kept.
   */
  si?: string[];
  /** Opened from inside Schoology, checked by its signature (src/schoologyLaunch.ts): their school has installed Averages.io. */
  la?: true;
  p?: SessionProfile;
  /**
   * Worked out for each request and never sealed (index.ts underSchool): what's off for this student because of their
   * school (src/schoolRules.ts), and whether that's why they're in Incognito.
   */
  off?: string[];
  schoolInc?: true;
}

/** n: display name, f: first name, em: email, pic: photo link. */
export interface SessionProfile {
  n: string;
  f: string;
  em?: string;
  pic?: string;
  /** The school's own ID for the student (Schoology's school_uid, usually the student number), for the report card. */
  sid?: string;
}

/** Caps so a strange profile can never push the cookie past what browsers keep (~4 KB). */
const PROFILE_TEXT_MAX = 200;
const PROFILE_PIC_MAX = 600;

/** The profile to seal, from Schoology's /users/me. */
export function profileFrom(me: {
  name_display?: string;
  name_first?: string;
  primary_email?: string;
  picture_url?: string;
  school_uid?: string | number;
}): SessionProfile {
  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, PROFILE_TEXT_MAX) : "");
  const p: SessionProfile = { n: text(me.name_display) || text(me.name_first) || "Student", f: text(me.name_first) };
  const em = text(me.primary_email);
  if (em) p.em = em;
  const pic = photoAddress(me.picture_url);   // a real upload only; built-in avatars are checked at sign-in (src/photos.ts)
  if (pic && pic.length <= PROFILE_PIC_MAX) p.pic = pic;
  const sid = studentIdFrom(me.school_uid);
  if (sid) p.sid = sid;
  return p;
}

/** profileFrom, with the picture checked against Schoology's built-in avatars too (one small read, cached). */
export async function profileChecked(me: Parameters<typeof profileFrom>[0]): Promise<SessionProfile> {
  const p = profileFrom(me);
  if (p.pic) {
    const pic = await realPhoto(p.pic);
    if (pic) p.pic = pic;
    else delete p.pic;
  }
  return p;
}

/** Schoology's school_uid as a short, plain ID (letters, digits and - _ . only), or "" when there isn't a usable one. */
export function studentIdFrom(v: unknown): string {
  const t = typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : "";
  return t && t.length <= STUDENT_ID_MAX && /^[A-Za-z0-9._-]+$/.test(t) ? t : "";
}
const STUDENT_ID_MAX = 40;

export function validProfile(p: unknown): p is SessionProfile {
  if (!p || typeof p !== "object") return false;
  const v = p as Record<string, unknown>;
  const str = (x: unknown, max: number) => typeof x === "string" && x.length <= max;
  return (
    str(v.n, PROFILE_TEXT_MAX) && (v.n as string).length > 0 &&
    str(v.f, PROFILE_TEXT_MAX) &&
    (v.em === undefined || str(v.em, PROFILE_TEXT_MAX)) &&
    (v.pic === undefined || str(v.pic, PROFILE_PIC_MAX)) &&
    (v.sid === undefined || str(v.sid, STUDENT_ID_MAX))
  );
}

/**
 * The uid that marks a sample-data demo session rather than a real Schoology
 * login.
 *
 * It lives here, next to sealing and opening, because those two are the only
 * places that decide what a valid session looks like — and a demo session is
 * valid in a different shape from a real one (see `openSession`). Keeping the
 * constant in the route file instead meant this file couldn't recognise a demo
 * session at all, which is exactly how it came to reject every one of them.
 */
export const DEMO_UID = "__demo__";

export function isDemoSession(session: { uid: string }): boolean {
  return session.uid === DEMO_UID;
}

/** True for a session signed in as under 13 (Incognito only). */
export function isIncognitoSession(session: { inc?: unknown }): boolean {
  return session.inc === true;
}

function b64urlEncode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function b64urlDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** Derives a stable AES key from the Worker secret. */
async function aesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(secret)
  );
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export const sessionTtl = (session: { lg?: unknown }): number => (session.lg === true ? LONG_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS);

export async function sealSession(
  data: Omit<SessionData, "exp">,
  secret: string
): Promise<string> {
  return seal({ ...data, exp: Math.floor(Date.now() / 1000) + sessionTtl(data), v: SESSION_VERSION } as SessionData, secret);
}

async function seal(payload: SessionData, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(secret);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(payload))
  );
  return `${b64urlEncode(iv)}.${b64urlEncode(new Uint8Array(ciphertext))}`;
}

async function purposeKey(secret: string, purpose: string): Promise<CryptoKey> {
  return aesKey(`${purpose}\u0000${secret}`);
}

/** When this session was signed in (unix seconds): its end, less how long it lasts. */
export function sessionIssuedAt(session: { exp: number; lg?: unknown }): number {
  return session.exp - sessionTtl(session);
}

/**
 * The session sealed again, with the same end, under `secret` (moving it to a new SESSION_SECRET).
 * Stamped as a 15-day session: openSession has already moved an older one's end to 15 days.
 */
export async function resealSession(session: SessionData, secret: string): Promise<string> {
  return seal({ ...session, v: SESSION_VERSION } as SessionData, secret);
}

export async function sealValue(value: unknown, secret: string, purpose: string, ttlSeconds: number): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await purposeKey(secret, purpose);
  const payload = JSON.stringify({ v: value, x: Math.floor(Date.now() / 1000) + ttlSeconds });
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(payload));
  return `${b64urlEncode(iv)}.${b64urlEncode(new Uint8Array(ciphertext))}`;
}

/** The value sealed by sealValue for this purpose, or null (wrong purpose, tampered, expired, malformed). */
export async function openValue(token: string, secret: string, purpose: string): Promise<unknown> {
  try {
    const [ivPart, dataPart] = token.split(".");
    if (!ivPart || !dataPart) return null;
    const key = await purposeKey(secret, purpose);
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64urlDecode(ivPart) }, key, b64urlDecode(dataPart));
    const data = JSON.parse(new TextDecoder().decode(plaintext));
    if (!data || typeof data.x !== "number" || data.x < Math.floor(Date.now() / 1000)) return null;
    return data.v ?? null;
  } catch {
    return null;
  }
}

/** Returns null for anything malformed, tampered with, or expired. */
export async function openSession(
  token: string,
  secret: string
): Promise<SessionData | null> {
  try {
    const [ivPart, dataPart] = token.split(".");
    if (!ivPart || !dataPart) return null;
    const key = await aesKey(secret);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64urlDecode(ivPart) },
      key,
      b64urlDecode(dataPart)
    );
    const data = JSON.parse(new TextDecoder().decode(plaintext)) as SessionData;
    // A session from before sign-ins were cut to 15 days was sealed for 30:
    // it ends 15 days after its sign-in too, like every new one.
    if (data && data.v !== SESSION_VERSION && typeof data.exp === "number") data.exp -= OLD_SESSION_TTL_SECONDS - SESSION_TTL_SECONDS;
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (!data.uid) return null;

    /**
     * Demo sessions are valid in a different shape: they carry NO Schoology
     * credentials, because there is no Schoology account behind them.
     *
     * This branch is the fix for a real bug. The credential check below
     * predates demo mode and required a non-empty key and secret on every
     * session — so the empty strings a demo session is deliberately sealed
     * with made it fall at the last line of validation. `/auth/me` then 401'd,
     * the app concluded nobody was signed in, and demo/demo produced a login
     * -> onboarding -> login redirect loop with nothing in the logs to show
     * why.
     *
     * Blanking the credentials on the way out (rather than just skipping the
     * check) makes the safety property structural instead of conventional: a
     * demo session cannot carry credentials, so it cannot produce a signed
     * Schoology request even if some future code path forgets to ask whether
     * it's a demo.
     */
    if (isDemoSession(data)) {
      const { g: _ignored, ...rest } = data as SessionData & { g?: unknown };
      return { ...rest, key: "", secret: "" };
    }

    // Google Classroom sign-ins ("g:" uids carrying Google tokens) are no longer made, and never open.
    if ((data as { g?: unknown }).g !== undefined || String(data.uid).startsWith("g:")) return null;

    // A profile that isn't the right shape is dropped, not fatal: /auth/me just asks Schoology.
    if (data.p !== undefined && !validProfile(data.p)) delete data.p;

    // The reviewer account (reviewSandbox.ts): its uid only ever with the sandbox's own credentials.
    if (String(data.uid).startsWith("r:") && !(data.key === SANDBOX_KEY && data.secret === SANDBOX_SECRET && data.uid === REVIEW_UID)) return null;
    if (!data.key || !data.secret) return null;
    return data;
  } catch {
    // Any failure here (bad base64, failed auth tag, bad JSON) means the token
    // isn't one we issued. Treat all of them identically as "not signed in".
    return null;
  }
}

/**
 * The session cookie. `__Host-`: the browser only accepts it from api.averages.io itself,
 * over https, for the whole site, and never sends it to any other averages.io address (it used to go to every
 * *.averages.io site, the landing page included). Everyone signs in again once for the change: the old names are
 * never read again, only cleared.
 */
export const SESSION_COOKIE = "__Host-averages_session";
/** The names it had before (Domain=.averages.io): cleared wherever a session is set or ends. */
export const OLD_SESSION_COOKIES = ["averages_session", "schoolagy_session"] as const;
/**
 * "Someone's signed in on this browser", for app.averages.io's front door (worker/index.js frontDoor: "/" goes
 * straight to Home). Only a hint: it holds no token, and a wrong hint just means the sign-in page once.
 */
export const SIGNED_IN_COOKIE = "averages_signed_in";

/** The session token from a Cookie header (only the current name: the old ones were signed out). */
export function sessionToken(header: string | null): string | null {
  return readCookie(header, SESSION_COOKIE);
}

/** The Set-Cookie headers for a new session: the token (this host only) and the signed-in hint (all averages.io). */
export function sessionCookies(token: string, domain: string, ttl: number = SESSION_TTL_SECONDS): string[] {
  return [
    sessionCookie(token, ttl),
    [`${SIGNED_IN_COOKIE}=1`, "Path=/", `Domain=${domain}`, "HttpOnly", "Secure", "SameSite=Lax", `Max-Age=${ttl}`].join("; "),
    ...OLD_SESSION_COOKIES.map((name) => clearSessionCookie(domain, name)),
  ];
}

export function sessionCookie(token: string, ttl: number = SESSION_TTL_SECONDS): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    // Lax works because app.averages.io and api.averages.io share the
    // averages.io registrable domain, so this is same-site, not cross-site.
    "SameSite=Lax",
    `Max-Age=${ttl}`,
  ].join("; ");
}

/** Every Set-Cookie header that ends a session: the token, the hint and the old names. */
export function clearSessionCookies(domain: string): string[] {
  return [clearSessionCookie(domain), clearSessionCookie(domain, SIGNED_IN_COOKIE), ...OLD_SESSION_COOKIES.map((name) => clearSessionCookie(domain, name))];
}

/** One cookie gone. The session cookie itself has no Domain (a __Host- cookie can't); the others were set with one. */
export function clearSessionCookie(domain: string, name: string = SESSION_COOKIE): string {
  return [
    `${name}=`,
    "Path=/",
    ...(name === SESSION_COOKIE ? [] : [`Domain=${domain}`]),
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Max-Age=0",
  ].join("; ");
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

export const PROFILE_COOKIE = "averages_profile";
export const PROFILE_PURPOSE = "session-profile";

export function profileForSession(value: unknown, session: SessionData): SessionProfile | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.uid !== session.uid || v.exp !== session.exp || !validProfile(v.p)) return null;
  return v.p;
}

export function profileCookie(value: string, maxAge: number, secure: boolean): string {
  return [`${PROFILE_COOKIE}=${value}`, "Path=/", "HttpOnly", ...(secure ? ["Secure"] : []), "SameSite=Lax", `Max-Age=${Math.max(0, Math.floor(maxAge))}`].join("; ");
}

export function clearProfileCookie(secure: boolean): string {
  return [`${PROFILE_COOKIE}=`, "Path=/", "HttpOnly", ...(secure ? ["Secure"] : []), "SameSite=Lax", "Max-Age=0"].join("; ");
}

/** Constant-time string comparison, for keys and secrets. */
export function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

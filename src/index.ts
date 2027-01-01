// api.averages.io — Averages.io's Schoology proxy.

import { aliasWork, loadTerms, periodIdsOf, periodInfo, periodNames, periodNumber, periodSummary, periodTitleIn, type Term } from "./terms.ts";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  clearSessionCookie,
  DEMO_UID,
  isDemoSession as isDemo,
  isIncognitoSession as isIncognito,
  openSession,
  openValue,
  clearProfileCookie,
  profileCookie,
  profileForSession,
  profileFrom,
  PROFILE_COOKIE,
  PROFILE_PURPOSE,
  readCookie,
  sameString,
  sealSession,
  sealValue,
  sessionCookie,
  sessionToken,
  SESSION_COOKIE,
  OLD_SESSION_COOKIES,
  resealSession,
  sessionTtl,
  sessionCookies,
  clearSessionCookies,
  profileChecked,
  type SessionData,
} from "./session.ts";
import { photoAddress } from "./photos.ts";
import {
  freshReads,
  downloadAttachment,
  getAssignment,
  getAssignmentsWithAttachments,
  getDocument,
  getDocuments,
  openAttachment,
  getAssignments,
  type TraceEntry,
  getDiscussion,
  getDiscussions,
  postedInDiscussion,
  getGrades,
  getMe, isFacultyAccount,
  getMessages,
  getSections,
  schoologyGet,
  SchoologyError,
  gatedCreds,
} from "./schoology.ts";
import {
  adaptAssignmentDetail,
  gradedExtra, adaptAssignments,
  discussionsAsWork,
  freshenUpdated,
  assignmentTypesSeen,
  adaptCourseFiles,
  previewSources,
  PREVIEW_MAX_BYTES,
  adaptCourses,
  adaptMessages,
  adaptRecentGrades,
  adaptSchoologyGradebook,
  addHistoryTitles,
  assignmentScore,
  computeProjectedGPA,
  findAttachment,
} from "./adapt.ts";
import {
  canvaConfigured,
  EXPORT_SCOPE,
  FOLDER_READ_SCOPE,
  FOLDER_WRITE_SCOPE,
  editUrlWithCorrelation,
  findDesignByTitle,
  getDesign,
  importFile,
  uploadAsset,
  isCanvaAsset,
  ASSET_WRITE_SCOPE,
  importTitle,
  listDesigns,
  MAX_IMPORT_BYTES,
  mimeForName,
  safeAppPath,
  statusForCode,
  verifyReturnJwt,
  withQuery,
  type DesignInfo,
  type Draft,
} from "./canva.ts";
import {
  deleteSyncRecord,
  mergeSeen,
  pruneSeen,
  seenDays,
  loadSyncRecord,
  updateSyncRecord,
  kvFromSyncStore,
  type KVLike,
  type SyncRecord,
} from "./sync.ts";
import { cloudConfig } from "./cloud.ts";
import { CLOUD_APPS, cloudConfigured, isCloudApp, statusForCloudCode, type CloudApp } from "./cloudConnect.ts";
import { schoolsFor } from "./schools.ts";
import {
  OAUTH_PURPOSE,
  OAUTH_TTL_SECONDS,
  OAuthError,
  accessToken,
  authorizeUrl,
  clearPendingCookie,
  consumerFrom,
  isSandboxConsumer,
  pendingCookie,
  requestToken,
  sameToken,
  schoolDomain,
  schoologyHome,
  validPending,
  OAUTH_COOKIE,
  type Consumer,
  type PendingSignIn,
} from "./schoologySignin.ts";
import type { Credentials } from "./oauth.ts";
import { billingConfigured } from "./billing.ts";
import { handleRetryBatch, type RetryHandlers, type RetryMessage } from "./retryQueue.ts";
import { withFlags, featureOn, featureForRoute, earlyKey, FEATURE_KEYS, FLAG_WAIT_MS, SCHOOL_WHEN_OFF, type FeatureKey, type Features } from "./flags.ts";
import { newTiming, runTimed, withServerTiming } from "./timing.ts";
import { REVIEW_UID, SANDBOX_KEY, SANDBOX_SECRET } from "./reviewSandbox.ts";
import { sessionAllowed, signinAllowed, websiteSchool } from "./signinSchools.ts";
import { adminRoutes } from "./adminRoutes.ts";
import { ADMIN_PURPOSE, ADMIN_TTL_S, TAB_HEADER, adminCookie, isTabHash, type AdminSession } from "./adminSession.ts";
import { FLAGS_OF, KEEP_MS, LOOK_MS, SWITCHES, offFor, offSince, panelOn, schoolOff, schoolRules, schoolRulesStore, type Switch } from "./schoolRules.ts";
import { LAUNCH_COOKIE, LAUNCH_MAX_BYTES, LAUNCH_PURPOSE, LAUNCH_TTL_SECONDS, LaunchError, launchCerts, launchCookie, readLaunch, validLaunch, type Launch } from "./schoologyLaunch.ts";
import { nowSeconds, safeTimeZone, wallClock } from "./timeZone.ts";
import { schoologyZone } from "./sourceZone.ts";
import { ALL_TOOLS, allowedTools, cleanSchoolDates, deniedOut, reader as toolReader, refused, runTool, SCHOOLOGY_BUDGET, TOOL_PERM, toolSpecs, toolText, traceLines, TOOL_TITLE, type DraftRow, type ToolContext, type ToolName } from "./askTools.ts";
import { ACCESS_DENIED, cmd, parseLine, toolCmd } from "./shellCmd.ts";
import { countCommand, endPass, allowedBoxes, deleteAskChoice, loadAskChoice, saveAskChoice, BOX_NAMES, makePass, makeToolToken, mayRead, mayUse, noteRead, noteUse, openPass, openToolToken, outputData, outputRows, OVERVIEW_TOOL, PASS_TTL, keepSchoolDates, schoolDatesOf, type Box } from "./aiPass.ts";
import { findMessageFile, getRecipients, getThread, namesFrom } from "./messages.ts";
import { getFolder, getSectionGrades, parseFolder, schoologyCourses } from "./extras.ts";
import { dataExtrasRoutes, messagesRoutes } from "./extrasRoutes.ts";
import { endAllSessions, sessionEnded, type GuardLike } from "./sessionGuard.ts";
import { emailList } from "./emailList.ts";
import { addressIn, decodeWords, dkimPasses, firstHeader, latin1, LIST_ADDRESS, MAX_RAW_BYTES, readEmail, replyToSender, sendersFrom, splitMessage, testSubject, type KeyLookup } from "./broadcast.ts";
import { addressProblem, cleanEmail, codeHash, codeMessage, DEFAULT_EMAIL_FROM, EMAIL_CODE_PURPOSE, EMAIL_CODE_TTL, newCode, sameHash, sendFailure, type SendEmailBinding } from "./emailCode.ts";
import { getLinkImage, getLinkPreview, parseTarget } from "./linkPreview.ts";
import { rateLimit } from "./rateLimit.ts";
import { checkTranslateBody, translateAll, type AiBinding } from "./translate.ts";
import { ask, checkAskBody, DAILY_NEURONS, memoryCounter, unlimitedCounter, type AskCounter, PERMS, type AskReply, piecesFrom, questionAllowed, rankTools, EMBED_MODEL, type AskStep, type AskToolbox, type Perm, type Say } from "./ask.ts";
import type { SyncStore } from "./syncStore.ts";
import type { CanvaStore } from "./canvaStore.ts";
import type { CloudStore } from "./cloudStore.ts";
import { cleanDriveDraft, type DriveDraft } from "./cloudConnect.ts";
import type { BillingStore } from "./billingStore.ts";
import { calendarRoutes, forgetCalendar } from "./calendar.ts";
import { withoutPdfTitle } from "./pdfTitle.ts";
import { forgetPlus, hasPlusNow, notePlus, plusRequired } from "./plus.ts";
import { checkTurnstile, turnstileHosts, turnstileOn } from "./turnstile.ts";
import { liveCourses, liveEvery } from "./liveGrades.ts";
import { billingRoutes, stripeWebhookRoutes, type BillingRouteEnv, type BillingStoreApi } from "./billingRoutes.ts";
import type { PushStore } from "./pushStore.ts";
import { pushConfigured } from "./pushStore.ts";
import { forgetPush, pushRoutes } from "./push.ts";
import { submitRoutes } from "./submitRoutes.ts";
import { commentsRoutes } from "./comments.ts";
import { addSharedPhotos, deleteAllMedia, legacyKey, mediaRoutes, setShare, syncShareSections, type MediaBucket } from "./media.ts";
import {
  adaptHistory,
  findSubmittedFile,
  getHistory,
  MAX_SUBMISSION_ASSIGNMENTS,
  newestSubmittedFiles,
  SUBMISSION_CALL_BUDGET,
  submittedFiles,
  turnInAssignments,
  type SubmittedFile,
} from "./submit.ts";
import { canvaExportRoutes, contentDisposition } from "./canvaExport.ts";
import { aiSearchCheck, downNow, healthMessage, healthStore, HEALTH_SERVICES, nextRecord, readHealth, runChecks, type HealthAnswer } from "./health.ts";
import { capStream, DRIVE_FILE_ID_RE, DriveExportError, isDriveExportType, openDriveExport } from "./driveExport.ts";
import { appFolder, canvaFolderRoutes, moveItem, CONTINUATION_RE } from "./canvaFolders.ts";
import { answerUnlessSame, FP_HEADER } from "./fingerprint.ts";
import { cleanStreak, deleteStreak, loadStreak, saveStreak, type StreakStoreLike } from "./streak.ts";
import { parseSaveFile } from "./canvaSave.ts";

// The Durable Object classes have to be exported from the Worker's main module
// for Cloudflare to find them (see wrangler.jsonc's durable_objects).
export { SyncStore } from "./syncStore.ts";
export { CanvaStore } from "./canvaStore.ts";
export { CloudStore } from "./cloudStore.ts";
export { BillingStore } from "./billingStore.ts";
export { PushStore } from "./pushStore.ts";
export { CalendarStore } from "./calendar.ts";
export { HealthStore } from "./healthStore.ts";
export { SessionGuard } from "./sessionGuard.ts";
export { EmailList } from "./emailList.ts";
export { AskUsage } from "./askUsage.ts";
export { InactivityStore } from "./inactivity.ts";
export { LeaderboardStore } from "./leaderboardStore.ts";
export { SchoolRulesStore } from "./schoolRules.ts";
import { leaderboardRoutes, leaveAll, myBoards, type BoardStore, type ClassesStore } from "./leaderboardRoutes.ts";
import { INACTIVE_MS, forgetNoted, noteActivity, setInactivityActions, validUid, type ActivityRecord, type ActivityStoreLike } from "./inactivity.ts";
import { storeCounter, type UsageStub } from "./askUsage.ts";
import { isLocalRequest } from "./util.ts";
import {
  allowAccess, BLUEPRINTS_DEV_ORIGIN, BLUEPRINTS_ORIGIN, CALLED_BY_BLUEPRINTS, cleanPoints, endKeys, forgetAccess, loadAccess, makeKey,
  makePass as makeBlueprintsPass, openKey, openPass as openBlueprintsPass, readGrades, stillAllowed, studentMark, usePass, type AccessStore, type Grant,
} from "./blueprints.ts";

type Bindings = {
  /** Random high-entropy string. Set with: npx wrangler secret put SESSION_SECRET */
  SESSION_SECRET: string;
  /**
   * The secret before the last change: sessions sealed with it still open, and are sealed again with
   * SESSION_SECRET on their next request, so changing the secret doesn't sign everyone out. Canva / Google Drive /
   * OneDrive sign-ins stored with it still open too. Remove it once 30 days have passed.
   *   npx wrangler secret put SESSION_SECRET_PREVIOUS   (the old value)   then   npx wrangler secret put SESSION_SECRET
   */
  SESSION_SECRET_PREVIOUS?: string;
  /** "Sign out everywhere" (src/sessionGuard.ts): one tiny store per student. */
  SESSIONS?: DurableObjectNamespace;
  /** Deleting stored data after 6 months without use (src/inactivity.ts): one tiny store per student. */
  INACTIVITY?: DurableObjectNamespace;
  /** Class leaderboards (src/leaderboardStore.ts): one tiny store per class, and one per student who joined any. */
  LEADERBOARD?: DurableObjectNamespace;
  /** What each district's admin turned off (src/schoolRules.ts): one tiny store per district. */
  SCHOOL_RULES?: DurableObjectNamespace;
  /** The one-time start for students from before that (POST /admin/inactivity/*, scripts/inactivity-backfill.mjs). A secret. */
  INACTIVITY_ADMIN_KEY?: string;
  /** The sign-in page's invisible Turnstile widget (src/turnstile.ts): public site key (a var) and its secret. Both or neither. */
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_HOSTNAMES?: string;
  SYNC: DurableObjectNamespace<SyncStore>;
  MEDIA?: R2Bucket;
  /** A.I. search's files (bucket averages-ai): only checked to be there (src/health.ts). */
  AI_FILES?: R2Bucket;
  EMAIL?: SendEmailBinding;
  EMAIL_FROM?: string;
  CANVA: DurableObjectNamespace<CanvaStore>;
  /** Canva Connect app credentials (dashboard secrets) and the callback URL (wrangler.jsonc var). */
  CANVA_CLIENT_ID?: string;
  CANVA_CLIENT_SECRET?: string;
  CANVA_REDIRECT_URI?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_DRIVE_CLIENT_ID?: string;
  GOOGLE_PICKER_API_KEY?: string;
  GOOGLE_PROJECT_NUMBER?: string;
  MS_CLIENT_ID?: string;
  CLOUD: DurableObjectNamespace<CloudStore>;
  BILLING?: DurableObjectNamespace<BillingStore>;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_LOOKUP_KEY?: string;
  MS_CLIENT_SECRET?: string;
  GOOGLE_DRIVE_CLIENT_SECRET?: string;
  PUSH: DurableObjectNamespace<PushStore>;
  RETRY?: Queue<RetryMessage>;
  FEATURES?: Features;
  FEATURES_OFF?: string;
  FEATURES_ON?: string;
  FEATURES_EARLY?: string;
  EARLY?: FeatureKey[];
  CALENDAR?: DurableObjectNamespace;
  MAINTENANCE_MESSAGE?: string;
  /** The automatic outage check's one record (src/health.ts, src/healthStore.ts). */
  HEALTH?: DurableObjectNamespace;
  /** Verified Averages emails (src/emailList.ts): one store for the whole app, US jurisdiction. */
  EMAIL_LIST?: DurableObjectNamespace;
  ASK_USAGE?: DurableObjectNamespace;
  /** Unlocks GET /owner/emails (32+ characters, set with `wrangler secret put EMAIL_LIST_KEY`). Unset: the route is off. */
  EMAIL_LIST_KEY?: string;
  /** Who can email students@averages.io (comma-separated); each needs a DKIM signature from their own domain. */
  STUDENTS_LIST_SENDERS?: string;
  /** "1": Fullscreen for everyone (while its switch is on). "0": only testers (fullscreenTester). Unset counts as "1". */
  FULLSCREEN_PUBLIC?: string;
  /** More school addresses (comma-separated) that see Fullscreen while FULLSCREEN_PUBLIC is "0". */
  FULLSCREEN_SCHOOLS?: string;
  /** The beta school's Schoology school id: who sees Blueprints while its switch is off (betaStudent). Unset: nobody. */
  BETA_SCHOOL?: string;
  /** Schoology addresses (comma-separated) whose students may sign in, besides the sandbox (src/signinSchools.ts). */
  SIGNIN_SCHOOLS?: string;
  /** Another certificate of Schoology's (PEM), if they change theirs (src/schoologyLaunch.ts). */
  SCHOOLOGY_SAML_CERT?: string;
  REVIEW_KEY?: string;
  FLAGS?: { getBooleanValue(key: string, defaultValue: boolean, context?: Record<string, unknown>): Promise<boolean> };
  REVIEW_SECRET?: string;
  SCHOOLOGY_CONSUMER_KEY?: string;
  SCHOOLOGY_CONSUMER_SECRET?: string;
  PUSH_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
  /**
   * Optional Workers Rate Limiting bindings (see src/rateLimit.ts). Not
   * bound yet; the in-memory limits apply without them.
   */
  RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Workers AI, for Advanced translation's server fallback (src/translate.ts). */
  AI?: AiBinding;
};

function syncKV(env: Bindings, uid: string, requestUrl: string): KVLike {
  return kvFromSyncStore(() => {
    const ns = isLocalRequest(requestUrl) ? env.SYNC : env.SYNC.jurisdiction("us" as DurableObjectJurisdiction);
    return ns.get(ns.idFromName(uid));
  });
}

/** This student's sync store itself, for the on-time streak's one key (streak.ts). Same local-dev exception. */
function streakStore(env: Bindings, uid: string, requestUrl: string): StreakStoreLike {
  const ns = isLocalRequest(requestUrl) ? env.SYNC : env.SYNC.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid)) as unknown as StreakStoreLike;
}

/** A leaderboard store by name ("s:<class>", "u:<student>"), in the US (same local-dev exception). */
function leaderboardStore(env: Bindings, name: string, requestUrl: string): (BoardStore & ClassesStore) | null {
  if (!env.LEADERBOARD) return null;
  const ns = isLocalRequest(requestUrl) ? env.LEADERBOARD : env.LEADERBOARD.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(name)) as unknown as BoardStore & ClassesStore;
}
/** This student's own leaderboard store, and the class ones by class id (the reviewer's pretend school has its own). */
function leaderboardsOf(env: Bindings, uid: string, requestUrl: string): [ClassesStore, (section: string) => BoardStore, string] | null {
  const own = leaderboardStore(env, `u:${uid}`, requestUrl);
  return own ? [own, (section) => leaderboardStore(env, (uid.startsWith("r:") ? "r:" : "s:") + section, requestUrl)!, uid] : null;
}

/** This student's CanvaStore, in the US (same local-dev exception as syncKV above). */
function canvaStore(env: Bindings, uid: string, requestUrl: string) {
  const ns = isLocalRequest(requestUrl) ? env.CANVA : env.CANVA.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid));
}

function billingStore(env: BillingRouteEnv, uid: string, requestUrl: string): BillingStoreApi {
  const billing = env.BILLING!;
  const ns = isLocalRequest(requestUrl) ? billing : billing.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid)) as unknown as BillingStoreApi;
}

function cloudStore(env: Bindings, uid: string, requestUrl: string) {
  const ns = isLocalRequest(requestUrl) ? env.CLOUD : env.CLOUD.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid));
}

type Variables = {
  session: SessionData;
};

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

/**
 * `DEMO_UID` / `isDemo` are imported from ./session.ts rather than defined
 * here. They used to live in this file, which meant session.ts — the module
 * that decides whether a token is valid at all — had no idea demo sessions
 * existed, and rejected every one of them.
 */

const ALLOWED_ORIGINS = ["https://app.averages.io", "https://averages.io"];

/** Only honoured when this Worker is itself being reached on localhost — see allowedOrigins(). */
const DEV_ORIGIN = "http://localhost:3000";

const COOKIE_DOMAIN = ".averages.io";

/** Ceiling on one user's synced settings blob — see PUT /sync/settings. */
const MAX_SETTINGS_BYTES = 2 * 1024 * 1024;

/**
 * The CORS allow-list for THIS request.
 *
 * `http://localhost:3000` used to sit in the list unconditionally, including
 * in production. That's a real hole, if a narrow one: with `credentials: true`,
 * any page served from port 3000 on a student's own machine could call this
 * API with their session cookie attached and read the response — their whole
 * Schoology account — because the browser considers that origin allowed. It
 * was only ever there for local development, and local development doesn't
 * need it from production: the app's own API_BASE (see the app's
 * lib/averages.ts) points a localhost app at a localhost Worker, not at
 * api.averages.io. So allow it only when the Worker answering is itself
 * local, which is exactly the `wrangler dev` case and never the deployed one.
 */
function allowedOrigins(requestUrl: string): string[] {
  // An unparseable URL counts as production (see isLocalRequest), which is the
  // safe default: never widen the allow-list on an error path.
  return isLocalRequest(requestUrl) ? [...ALLOWED_ORIGINS, DEV_ORIGIN] : ALLOWED_ORIGINS;
}

app.use("*", async (c, next) => {
  // Blueprints may call two routes, with its own key and never with the session cookie (no `credentials`)
  if (CALLED_BY_BLUEPRINTS.test(c.req.path)) {
    const from = blueprintsOrigin(c.req.url);
    return cors({ origin: from, allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["Content-Type", "Authorization"], exposeHeaders: ["Retry-After"], maxAge: 600 })(c, next);
  }
  const allowed = allowedOrigins(c.req.url);
  return cors({
    // Returning a non-matching origin for anything not on the list is the deny
    // path: the browser compares Access-Control-Allow-Origin against its own
    // origin and blocks the response when they differ.
    origin: (origin) => (allowed.includes(origin) ? origin : allowed[0]),
    // Required for the httpOnly session cookie to travel at all.
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", TAB_HEADER],
    exposeHeaders: ["Retry-After", "Content-Disposition", "X-Media-Version", FP_HEADER],
  })(c, next);
});

/** Blueprints' own address (the local one only while this API is local too). */
function blueprintsOrigin(requestUrl: string): string {
  return isLocalRequest(requestUrl) ? BLUEPRINTS_DEV_ORIGIN : BLUEPRINTS_ORIGIN;
}

const openedSessions = new WeakMap<Request, Promise<SessionData | null>>();
/** Sessions this request opened with SESSION_SECRET_PREVIOUS: sealed again with the current secret on the way out. */
const reseal = new WeakMap<Request, SessionData>();
function openedSession(c: any): Promise<SessionData | null> {
  const raw: Request = c.req.raw;
  // the routes Blueprints calls never look at the cookie, whatever a browser sends
  if (CALLED_BY_BLUEPRINTS.test(c.req.path)) return Promise.resolve(null);
  let opened = openedSessions.get(raw);
  if (!opened) {
    const token = sessionToken(c.req.header("Cookie") ?? null);
    opened = token && c.env.SESSION_SECRET ? openGuarded(c, token, raw) : Promise.resolve(null);
    openedSessions.set(raw, opened);
  }
  return opened;
}
/** This student's InactivityStore (src/inactivity.ts), in the US (same local-dev exception as syncKV). */
interface InactivityStub extends ActivityStoreLike {
  arm(uid: string, since: number): Promise<boolean>;
  state(): Promise<(ActivityRecord & { alarm: number | null }) | null>;
  forgetMe(): Promise<void>;
}
function inactivityStore(env: Bindings, uid: string, requestUrl: string): InactivityStub {
  const ns = isLocalRequest(requestUrl) ? env.INACTIVITY! : env.INACTIVITY!.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid)) as unknown as InactivityStub;
}
/**
 * Requests that store something on our servers, all Classic-only: the 6-month clock starts with the first one. Reads
 * (and everything Incognito asks for) never start it; they only move a clock that's already there.
 */
const STORES_DATA = /^\/(sync\/(settings|seen)|streak|ai\/perms|canva\/(edit|save|designs\/[^/]+\/open)|cloud\/[a-z]+\/(token|drafts)|email\/verify|push\/subscribe|calendar(\/touch)?\/?|media\/.+|leaderboard\/\d+(\/join)?|blueprints\/access)$/;
const READS = new Set(["GET", "HEAD", "OPTIONS"]);
/** The student is using Averages.io (src/inactivity.ts). Never in the demo, Incognito or the reviewer's sandbox. */
function noteActive(c: any, session: SessionData, create: boolean): void {
  if (!c.env.INACTIVITY || isDemo(session) || isIncognito(session) || !validUid(session.uid)) return;
  // their school, only where schools' switches count: for deleting what was stored 30 days after one is turned off
  const si = String(session.si?.[0] ?? ""), school = panelOn(c.env, si, averagesSchoolIds(c.env)) ? si : "";
  const told = noteActivity(session.uid, () => inactivityStore(c.env, session.uid, c.req.url), Date.now(), create, school);
  try {
    c.executionCtx.waitUntil(told);
  } catch {
    /* no execution context (the tests): it finishes on its own, and never throws */
  }
}
function guardFor(env: Bindings, uid: string, requestUrl: string): GuardLike {
  const ns = isLocalRequest(requestUrl) ? env.SESSIONS! : env.SESSIONS!.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid)) as unknown as GuardLike;
}
async function openGuarded(c: any, token: string, raw: Request): Promise<SessionData | null> {
  let session = await openSession(token, c.env.SESSION_SECRET);
  const previous = c.env.SESSION_SECRET_PREVIOUS;
  if (!session && previous && previous !== c.env.SESSION_SECRET) {
    session = await openSession(token, previous);
    if (session) reseal.set(raw, session);
  }
  return session ? stillGood(c, session) : null;
}
/** A session (from the cookie, or sealed in a Blueprints key) that still counts, with what its school turned off; else null. */
async function stillGood(c: any, session: SessionData): Promise<SessionData | null> {
  if (!sessionAllowed(session, c.env)) return null;
  // Every page waits for this, so both are asked at the same time.
  const open = session, [ended, ruled] = await Promise.all([
    // signed out everywhere since this sign-in (demo and the reviewer are shared, so never)
    c.env.SESSIONS && !isDemo(open) && !String(open.uid).startsWith("r:") ? sessionEnded(open, () => guardFor(c.env, open.uid, c.req.url)) : false,
    underSchool(c, open),
  ]);
  return ended ? null : ruled;
}

/** The student's district (Schoology's school id), or "" when there's none to ask about. Throws when Schoology can't say. */
async function schoolIdOf(env: any, session: SessionData): Promise<string> {
  if (isDemo(session) || String(session.uid).startsWith("r:")) return "";
  if (Array.isArray(session.si)) return String(session.si[0] ?? "");
  // signed in before the ids were kept (they run out within 15 days): asked once an hour per Worker copy
  if (!featureOn(env, "admin-panel")) return "";
  const hit = SCHOOL_OF.get(session.uid);
  if (hit && Date.now() - hit.at < SCHOOL_KEEP_MS) return hit.ids[0] ?? "";
  const me = await getMe(session);
  if (String((me as any)?.uid ?? (me as any)?.id ?? "") !== String(session.uid)) throw new Error("school_of_someone_else");
  if (SCHOOL_OF.size >= 5000) SCHOOL_OF.clear();
  SCHOOL_OF.set(session.uid, { ids: schoolIdsOf(me), at: Date.now() });
  return schoolIdsOf(me)[0] ?? "";
}

/**
 * The session with what the student's school turned off (src/schoolRules.ts). Every route opens sessions through here,
 * so this is where a school's switches take hold. With Sync across devices off, the student is in Incognito for this
 * request, exactly like someone under 13, so everything that refuses Incognito refuses them.
 * When the school's choices can't be read, every switch counts as off (never on); the rest of the app keeps working.
 */
async function underSchool(c: any, session: SessionData): Promise<SessionData> {
  let off: Switch[];
  try {
    const school = await schoolIdOf(c.env, session);
    if (!school || !panelOn(c.env, school, averagesSchoolIds(c.env))) return session;
    const rules = await schoolRules(c.env, school, c.req.url, (work) => { try { c.executionCtx.waitUntil(work); } catch { /* no execution context (tests): it finishes on its own */ } });
    if (!Object.keys(rules.off).length) return session;
    // Plus off: someone still in a month they paid for keeps its features until it ends
    let paid = false;
    if (rules.off.plus && !rules.off.sync && c.env.BILLING && billingConfigured(c.env as any)) {
      try { paid = await hasPlusNow(c.env as any, session.uid, c.req.url); } catch { paid = false; }
    }
    off = offFor(rules, paid);
  } catch {
    off = SWITCHES.filter((k) => k !== "sync");
  }
  return { ...session, off, ...(off.includes("sync") && !isIncognito(session) ? { inc: true as const, schoolInc: true as const } : {}) };
}

app.use("*", async (c, next) => {
  await next();
  if (isLocalRequest(c.req.url)) return;
  try { c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains"); } catch { /* headers fixed: skip */ }
});

/**
 * Every answer from this API is data, never a page: if a browser is ever made to open one
 * as a page (a download it shows anyway, an error page, a file someone links to), nothing in it can run, be framed or
 * leak the address it came from. Answers that set their own policy keep it: files shown inline (viewResponse) need
 * the browser's PDF and media viewers, which a sandbox would break.
 */
const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox";
app.use("*", async (c, next) => {
  await next();
  try {
    const h = c.res.headers;
    if (!h.has("Content-Security-Policy")) h.set("Content-Security-Policy", API_CSP);
    if (!h.has("X-Frame-Options")) h.set("X-Frame-Options", "DENY");
    if (!h.has("Referrer-Policy")) h.set("Referrer-Policy", "no-referrer");
    if (!h.has("X-Content-Type-Options")) h.set("X-Content-Type-Options", "nosniff");
  } catch {
    /* headers fixed (passed straight through): skip */
  }
});

app.use("*", rateLimit({ studentOf: async (c) => (c.req.path === "/blueprints/grades" ? await blueprintsStudent(c) : (await openedSession(c))?.uid ?? null) }));

app.use("*", async (c, next) => {
  await next();
  // Opened with the previous secret: the same session (same end), sealed with the current one.
  const moved = reseal.get(c.req.raw);
  if (moved && !(c.res.headers.get("Set-Cookie") ?? "").includes(`${SESSION_COOKIE}=`)) {
    try { c.res.headers.append("Set-Cookie", sessionCookie(await resealSession(moved, c.env.SESSION_SECRET), sessionTtl(moved))); } catch { /* next request */ }
  }
});

app.use("*", async (c, next) => {
  await next();
  // A session cookie under an old name (before the __Host- cookie): never read, just cleared, so it stops
  // being sent. Everyone signs in again once.
  const header = c.req.header("Cookie") ?? null;
  if (!OLD_SESSION_COOKIES.some((name) => readCookie(header, name) !== null)) return;
  if ((c.res.headers.get("Set-Cookie") ?? "").includes(`${SESSION_COOKIE}=`)) return;
  try {
    for (const name of OLD_SESSION_COOKIES) c.res.headers.append("Set-Cookie", clearSessionCookie(COOKIE_DOMAIN, name));
  } catch {
    // a response whose headers can't change (passed straight through): cleared on the next request
  }
});

/** This request's switches, with what the student's school turned off taken out of them (openedSession has it). */
app.use("*", async (c, next) => {
  if (c.req.method === "OPTIONS") return next();
  const off = (await openedSession(c))?.off as Switch[] | undefined;
  if (off?.length) {
    const flags = new Set(off.flatMap((k) => FLAGS_OF[k])), env = c.env as any;
    env.SCHOOL_OFF = off;
    env.FEATURES = Object.fromEntries(FEATURE_KEYS.map((k) => [k, featureOn(env, k) && !flags.has(k)]));
    if (Array.isArray(env.EARLY)) env.EARLY = env.EARLY.filter((k: FeatureKey) => !flags.has(k));
    // photos for classmates has no switch of its own. Turning it off, or deleting a photo, always works.
    if (off.includes("photo") && c.req.method === "GET" && /^\/media\/(photo\/share|peer\/)/.test(c.req.path) || off.includes("photo") && c.req.method === "POST" && c.req.path === "/media/photo/share" && (await c.req.raw.clone().json().catch(() => null) as { on?: unknown } | null)?.on !== false) {
      c.header("Cache-Control", "private, no-store");
      return c.json({ error: "feature_off", feature: "photo", school: true }, 503);
    }
  }
  return next();
});

const NAVIGATED = /^\/(canva\/(connect|callback|return)|cloud\/[^/]+\/(connect|callback))$/;
app.use("*", async (c, next) => {
  if (c.req.method === "OPTIONS") return next();
  const path = new URL(c.req.url).pathname;
  const schoolOffs: string[] = Array.isArray((c.env as any).SCHOOL_OFF) ? (c.env as any).SCHOOL_OFF.flatMap((k: Switch) => FLAGS_OF[k]) : [];
  // disconnecting or deleting your own things works whatever the school turned off
  const offs = featureForRoute(c.req.method, path).filter((k) => !featureOn(c.env, k) && !(c.req.method === "DELETE" && schoolOffs.includes(k)));
  let off = offs[0];
  if (off && offs.every((k) => earlyKey(c.env, k))) {
    const session = await openedSession(c);
    let plus = !plusRequired(c.env as any);
    if (!plus && session && !isDemo(session)) {
      try { plus = await hasPlusNow(c.env as any, session.uid, c.req.url); } catch { plus = false; }
    }
    if (plus) off = undefined as unknown as FeatureKey;
  }
  if (!off) return next();
  c.header("Cache-Control", "no-store");
  if (c.req.method === "GET" && NAVIGATED.test(path)) {
    return c.redirect(`${appOrigin(c.req.url)}/settings?feature_off=${off}`);
  }
  return c.json({ error: "feature_off", feature: off, ...(schoolOffs.includes(off) ? { school: true } : {}) }, 503);
});

/** A new session on this browser: the __Host- token, the front door's hint, and any old-name cookie gone. */
function setSession(c: any, token: string, ttl?: number): void {
  for (const h of sessionCookies(token, COOKIE_DOMAIN, ttl)) c.header("Set-Cookie", h, { append: true });
}
/** The session ended here: every cookie that could carry it, and the hint. */
function endSession(c: any): void {
  for (const h of clearSessionCookies(COOKIE_DOMAIN)) c.header("Set-Cookie", h, { append: true });
}

/** Resolves the session cookie, or 401s. */
async function requireSession(c: any, next: any) {
  const token = sessionToken(c.req.header("Cookie") ?? null);
  if (!token) {
    return c.json({ error: "not_authenticated" }, 401);
  }
  const session = await openedSession(c);
  if (!session) {
    // Expired or tampered — clear it so the browser stops sending a dead cookie.
    endSession(c);
    return c.json({ error: "session_expired" }, 401);
  }
  c.set("session", session);
  if (c.req.method === "GET" && c.req.query("fresh") === "1") freshReads(session);
  noteActive(c, session, !READS.has(c.req.method) && STORES_DATA.test(c.req.path));
  await next();
}

app.get("/", (c) => {
  const secret = c.env.SESSION_SECRET ?? "";
  return c.json({
    service: "averages-api",
    status: "ok",
    configured: secret.length > 0,
    hint:
      secret.length > 0
        ? "Ready. SESSION_SECRET is set as a runtime secret."
        : "SESSION_SECRET is NOT reaching the Worker at runtime. Set it under the Worker's Settings -> Variables and Secrets (type: Secret), or run: npx wrangler secret put SESSION_SECRET. A value entered in Build settings does not count.",
    docs: "https://github.com/averages-io/averages.api",
  });
});

/**
 * api.averages.io/status: everything the public routes say, on one page, in the same flat
 * shape as "/". Whether each part of Averages.io is on and set up, with the maintenance message when there is one.
 * Booleans only: no client ids, keys or anyone's data.
 */
app.get("/status", async (c) => {
  const env = c.env as any;
  const on = (k: FeatureKey) => featureOn(c.env, k);
  const cloud = cloudConfig(c.env);
  const consumer = consumerFrom(c.env);
  const maintenance = on("maintenance-banner");
  const msg = typeof c.env.MAINTENANCE_MESSAGE === "string" ? c.env.MAINTENANCE_MESSAGE.trim().slice(0, 300) : "";
  // the automatic check every 15 minutes (src/health.ts): each part's last answer
  const now = Date.now();
  const rec = await readHealth(env, isLocalRequest(c.req.url));
  const down = downNow(rec, now);
  const fresh = down.length > 0 || (!!rec && now - rec.checked <= 45 * 60_000);
  const health: Record<string, string> = {};
  for (const s of HEALTH_SERVICES) health[s] = fresh && rec ? (rec.services?.[s] ?? "unknown") : "unknown";
  const downSince: Record<string, string> = {};
  for (const s of down) if (rec?.since?.[s]) downSince[s] = new Date(rec.since[s]!).toISOString();
  c.header("Cache-Control", "public, max-age=30");
  return c.json({
    service: "averages-api",
    status: maintenance || down.length ? "degraded" : "ok",
    message: maintenance ? msg || "Averages.io is experiencing degraded performance right now. Some things may be slow or not work." : down.length ? healthMessage(down) : "Everything is working normally.",
    checked: new Date().toISOString(),
    lastHealthCheck: rec && fresh ? new Date(rec.checked).toISOString() : null,
    health,
    ...(Object.keys(downSince).length ? { downSince } : {}),
    configured: (c.env.SESSION_SECRET ?? "").length > 0,
    signIn: {
      schoology: !!consumer && on("schoology-oauth") && (!isSandboxConsumer(consumer) || on("test-signin")),
      schoologyApiKey: on("schoology-signin"),
    },
    connections: {
      canva: canvaConfigured(c.env) && on("canva-integration"),
      googleDrive: !!cloud.google && on("drive-integration"),
      oneDrive: !!cloud.microsoft && on("onedrive-integration"),
    },
    features: {
      fullscreen: fullscreenPublic(c.env) && on("fullscreen"),
      liveGrades: on("live-grades"),
      turnIn: on("turnin-feature"),
      messages: on("messaging-features"),
      notifications: on("notifications-features") && pushConfigured(env),
      calendarSync: on("calendar-sync"),
      averagesPlus: on("billing"),
      // on for everyone; while off, only the Averages.io school has it
      aiSearch: on("ai-search"),
    },
    links: {
      app: "https://app.averages.io",
      website: "https://averages.io",
      support: "https://averages.io/support",
      docs: "https://github.com/averages-io/averages.api",
    },
  });
});

/**
 * Sign in with a personal Schoology API key + secret.
 *
 * Verifies the credentials by actually calling Schoology as that user before
 * accepting them — so a typo fails here, at the login screen, rather than
 * silently producing an app full of empty pages.
 */
/**
 * Every connected app this student has on our servers, disconnected: Canva
 * (tokens and drafts) and Google Drive / OneDrive (sign-ins, Google's revoked
 * too). Each one on its own, so one failing doesn't keep the others. Never
 * throws: it runs after sign-out has already answered.
 */
async function forgetConnections(env: Bindings, uid: string, requestUrl: string, strict = false): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  if (env.CANVA) jobs.push(Promise.resolve().then(() => canvaStore(env, uid, requestUrl).disconnect(uid)));
  if (env.CLOUD) for (const app of CLOUD_APPS) jobs.push(Promise.resolve().then(() => cloudStore(env, uid, requestUrl).disconnect(uid, app, { revokeShared: true })));
  const results = await Promise.allSettled(jobs);
  for (const r of results) if (r.status === "rejected") console.error("signout_forget_failed", r.reason);
  // Delete account: the app must hear that something is still there
  if (strict && results.some((r) => r.status === "rejected")) throw new Error("connections_not_deleted");
}

/** Constant-time match against the reviewer secrets; off unless both are set and at least 16 characters. */
function reviewSecretsMatch(env: Bindings, key: string, secret: string): boolean {
  const k = env.REVIEW_KEY ?? "";
  const s = env.REVIEW_SECRET ?? "";
  if (k.length < 16 || s.length < 16) return false;
  const same = (a: string, b: string) => {
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return diff === 0;
  };
  // Both compared every time, so the answer takes as long either way.
  const a = same(key, k);
  const b = same(secret, s);
  return a && b;
}

app.post("/auth/session", async (c) => {
  const blocked = notFromOurApp(c);
  if (blocked) return blocked;
  let body: { key?: string; secret?: string; under13?: unknown; turnstile?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }

  const key = (body.key ?? "").trim();
  const secret = (body.secret ?? "").trim();
  if (!key || !secret) {
    return c.json({ error: "missing_credentials" }, 400);
  }

  if (!c.env.SESSION_SECRET) {
    // Fail loudly rather than silently issuing sessions sealed with "undefined".
    return c.json({ error: "server_misconfigured" }, 500);
  }

  const human = await humanCheck(c, (body as { turnstile?: unknown }).turnstile);
  if (human) return c.json({ error: human }, 400);

  if (key === SANDBOX_KEY || secret === SANDBOX_SECRET) return c.json({ error: "invalid_credentials" }, 401);
  const reviewer = reviewSecretsMatch(c.env, key, secret);
  // Sign-in switches (src/flags.ts): the reviewer account and Schoology keys each have their own.
  const signin: FeatureKey = reviewer ? "test-signin" : "schoology-signin";
  if (!featureOn(c.env, signin)) return c.json({ error: "feature_off", feature: signin }, 503);
  if (reviewer) {
    const me = await getMe({ key: SANDBOX_KEY, secret: SANDBOX_SECRET });
    const token = await sealSession({ key: SANDBOX_KEY, secret: SANDBOX_SECRET, uid: REVIEW_UID, p: profileFrom(me) }, c.env.SESSION_SECRET);
    setSession(c, token);
    return c.json({
      ok: true,
      user: { uid: REVIEW_UID, name: me.name_display ?? "Reviewer", firstName: me.name_first ?? "", email: me.primary_email ?? "", pictureUrl: "" },
    });
  }

  // A student's own Schoology API key would skip their district's install of Averages.io, so it isn't
  // accepted: students sign in with Schoology, from a school that has installed the app.
  return c.json({ error: "key_signin_closed" }, 403);
});

/** Cloudflare's bot-check cookie (cf_clearance, Domain=averages.io, Partitioned, set by its
 * JavaScript detections). Firefox keeps partitioned cookies through Clear-Site-Data, so on
 * sign-out and account deletion it's also expired by name, partitioned and not. */
function clearCfClearance(c: any) {
  if (isLocalRequest(c.req.url)) return;
  for (const part of ["; Partitioned", ""]) {
    c.header("Set-Cookie", `cf_clearance=; Domain=averages.io; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly; SameSite=None${part}`, { append: true });
  }
}

app.delete("/auth/session", async (c) => {
  const session = await sessionFrom(c);
  const forget = c.req.query("forget") === "1";
  if (forget) {
    const foreign = notFromOurApp(c);
    if (foreign) return foreign;
  }
  if (session && !isDemo(session)) c.executionCtx.waitUntil(forgetPush(c.env, session.uid, c.req.url));
  if (session && !isDemo(session)) c.executionCtx.waitUntil(forgetCalendar(c.env as any, session.uid, c.req.url));
  if (forget && session && !isDemo(session)) c.executionCtx.waitUntil(forgetConnections(c.env, session.uid, c.req.url));
  if (session) c.executionCtx.waitUntil(endBlueprintsKeys(c, session));
  endSession(c);
  // An older Schoology session's name (see /auth/me).
  c.header("Set-Cookie", clearProfileCookie(!isLocalRequest(c.req.url)), { append: true });
  clearCfClearance(c);
  return c.json({ ok: true });
});

/**
 * Sign out everywhere: every sign-in of this student up to now ends, on every device, this one included
 * (within a minute everywhere; at once here). For a copied cookie, a lost phone, a school computer left signed in.
 */
app.post("/auth/signout-everywhere", requireSession, async (c) => {
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "no-store");
  const session = c.get("session");
  if (isDemo(session) || String(session.uid).startsWith("r:")) return c.json({ error: "not_available_in_demo" }, 403);
  if (!c.env.SESSIONS) return c.json({ error: "not_configured" }, 503);
  try {
    await endAllSessions(session.uid, guardFor(c.env, session.uid, c.req.url));
  } catch (err) {
    console.error("signout_everywhere_failed", err);
    return c.json({ error: "unavailable" }, 503);
  }
  // what keeps working without a sign-in stops too, as signing out does: notifications on every device, and the
  // calendar link (it holds a copy of the sign-in)
  c.executionCtx.waitUntil(forgetPush(c.env, session.uid, c.req.url));
  c.executionCtx.waitUntil(forgetCalendar(c.env as any, session.uid, c.req.url));
  c.executionCtx.waitUntil(endBlueprintsKeys(c, session));
  endSession(c);
  return c.json({ ok: true });
});

/**
 * Where browsers send what the app's Content-Security-Policy-Report-Only header would have blocked (
 * public/_headers in averages.io). Logged as one short line each (wrangler tail / Workers Logs), so the policy can be
 * made to enforce once nothing real shows up. Only the address's site and path are kept: never its query, never a
 * script sample, never anything else the report carries. No cookies, no session; always 204.
 */
app.post("/csp-report", async (c) => {
  c.header("Cache-Control", "no-store");
  if (Number(c.req.header("Content-Length") ?? "0") > 16384) return c.body(null, 204);
  let text = "";
  try { text = (await c.req.text()).slice(0, 16384); } catch { return c.body(null, 204); }
  let items: any[] = [];
  try {
    const j = JSON.parse(text);
    // report-uri: { "csp-report": {...} }; report-to (Reporting API): [{ type, body: {...} }]
    items = Array.isArray(j) ? j.filter((r) => r && r.type === "csp-violation").map((r) => r.body) : j && typeof j["csp-report"] === "object" ? [j["csp-report"]] : [];
  } catch { /* not JSON */ }
  const where = (u: unknown) => {
    const t = String(u ?? "");
    try {
      const x = new URL(t);
      return /^https?:$/.test(x.protocol) ? x.origin + x.pathname.slice(0, 80) : x.protocol;
    } catch {
      return /^[a-z-]{1,20}$/.test(t) ? t : "";   // "inline", "eval", "self", "data", "blob"
    }
  };
  for (const r of items.slice(0, 10)) {
    if (!r || typeof r !== "object") continue;
    const directive = String(r.effectiveDirective ?? r["effective-directive"] ?? r.violatedDirective ?? r["violated-directive"] ?? "").split(" ")[0].slice(0, 40);
    console.log(JSON.stringify({ event: "csp_report", directive, blocked: where(r.blockedURL ?? r["blocked-uri"]), page: where(r.documentURL ?? r["document-uri"]) }));
  }
  return c.body(null, 204);
});

/** RFC 9116: where to report a security problem. The same file is on app.averages.io and averages.io. */
app.get("/.well-known/security.txt", (c) => {
  c.header("Content-Type", "text/plain; charset=utf-8");
  c.header("Cache-Control", "public, max-age=86400");
  return c.body(SECURITY_TXT("https://api.averages.io"));
});
export const SECURITY_TXT = (origin: string) => `Contact: mailto:help@averages.io
Expires: 2027-11-23T00:00:00.000Z
Preferred-Languages: en
Canonical: ${origin}/.well-known/security.txt
Policy: https://averages.io/privacy-policy
`;

/** Is Sign in with Schoology ready? The sign-in page asks before showing it. */
app.get("/auth/schoology/status", (c) => {
  const consumer = consumerFrom(c.env);
  const sandbox = isSandboxConsumer(consumer);
  const on = !!consumer && featureOn(c.env, "schoology-oauth") && (!sandbox || featureOn(c.env, "test-signin"));
  c.header("Cache-Control", "no-store");
  // the sign-in page's invisible Turnstile check (src/turnstile.ts): its public site key, when it's on
  // ?domain=: whether that school signs in here. If not, Log in opens their Schoology.
  const domain = schoolDomain(c.req.query("domain"));
  return c.json({ on, gated: featureOn(c.env, "gated-signin"), ...(domain ? { here: sandbox || websiteSignin(c.env, domain) } : {}), ...(turnstileOn(c.env as any) ? { turnstile: (c.env as any).TURNSTILE_SITE_KEY } : {}) });
});

/** The sign-in page's Turnstile token (src/turnstile.ts): null when it's fine (or Turnstile is off), else the error code. */
async function humanCheck(c: any, token: unknown): Promise<string | null> {
  if (!turnstileOn(c.env)) return null;
  const r = await checkTurnstile(token, c.env.TURNSTILE_SECRET, { ip: c.req.header("CF-Connecting-IP") ?? null, hosts: turnstileHosts(c.env, isLocalRequest(c.req.url)) });
  if (r === "unavailable") console.error("turnstile_unavailable");
  return r === "ok" ? null : r === "unavailable" ? "verify_unavailable" : "verify_failed";
}

function signinBack(c: any, code: string, detail?: unknown) {
  const status = detail instanceof SchoologyError || detail instanceof OAuthError ? detail.status : undefined;
  const body = detail instanceof SchoologyError ? String(detail.body ?? "").replace(/oauth_[a-z_]+=[^&\s"]+/gi, "oauth_…").slice(0, 160) : undefined;
  console.log(JSON.stringify({ event: "schoology_signin_back", code, ...(status ? { status } : {}), ...(body ? { body } : {}) }));
  return c.redirect(`${appOrigin(c.req.url)}/?signin_error=${encodeURIComponent(code)}#schoology`, 302);
}

/** The sandbox's stand-in for Schoology's token calls (testing without real keys). */
async function sandboxTokens(url: string): Promise<Response> {
  const rand = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const kind = url.endsWith("/request_token") ? "req" : "acc";
  return new Response(`oauth_token=sbx-${kind}-${rand()}&oauth_token_secret=sbx-${kind}-secret-${rand()}`, { status: 200, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
}

/** On to Schoology's Approve page, with what the way back needs sealed in a cookie. */
async function toSchoology(c: any, consumer: Consumer, domain: string, launchedAs?: string, admin?: NonNullable<PendingSignIn["a"]>) {
  const sandbox = isSandboxConsumer(consumer);
  try {
    const req = await requestToken(consumer, sandbox ? (url) => sandboxTokens(url) : undefined);
    const secure = !isLocalRequest(c.req.url);
    const u13 = c.req.query("under13") === "1";
    const sealed = await sealValue({ t: req.token, s: req.secret, d: domain, u13, ...(!u13 && c.req.query("stay") === "30" ? { lg: true } : {}), ...(launchedAs ? { l: launchedAs } : {}), ...(admin ? { a: admin } : {}) }, c.env.SESSION_SECRET, OAUTH_PURPOSE, OAUTH_TTL_SECONDS);
    c.header("Set-Cookie", pendingCookie(sealed, secure));
    c.header("Cache-Control", "no-store");
    const callback = sandbox ? `${new URL(c.req.url).origin}/auth/schoology/callback` : `${appOrigin(c.req.url)}/auth/schoology/callback`;
    // The sandbox approves on a page of our own (no real Schoology to go to).
    const to = sandbox ? `${new URL(c.req.url).origin}/auth/schoology/sandbox-authorize?oauth_token=${encodeURIComponent(req.token)}&oauth_callback=${encodeURIComponent(callback)}` : authorizeUrl(domain, req.token, callback);
    return c.redirect(to, 302);
  } catch (error) {
    const code = error instanceof OAuthError ? error.code : "schoology_error";
    if (!(error instanceof OAuthError)) console.error("schoology_signin_start_failed", error);
    return admin ? adminBack(c, "schoology", error) : signinBack(c, code);
  }
}

app.get("/auth/schoology/start", async (c) => {
  const consumer = consumerFrom(c.env);
  if (!consumer) return signinBack(c, "not_configured");
  const sandbox = isSandboxConsumer(consumer);
  if (!featureOn(c.env, "schoology-oauth") || (sandbox && !featureOn(c.env, "test-signin"))) return signinBack(c, "feature_off");
  if (!c.env.SESSION_SECRET) return signinBack(c, "server_misconfigured");
  const domain = schoolDomain(c.req.query("domain"));
  if (!domain) return signinBack(c, "unknown_school");
  // not a school that signs in here (or nobody does: gated-signin): their own Schoology, where they open Averages.io
  if (!sandbox && !websiteSignin(c.env, domain)) return c.redirect(schoologyHome(domain), 302);
  const human = await humanCheck(c, c.req.query("ts"));
  if (human) return signinBack(c, human);
  return toSchoology(c, consumer, domain);
});

/** Whether Log in on the website goes to Schoology's Approve page for this school, rather than to its home page. */
function websiteSignin(env: any, domain: string): boolean {
  return !featureOn(env, "gated-signin") && signinAllowed(domain, env);
}

/**
 * Opened from inside Schoology: the app's worker sends Schoology's note (SAMLResponse) straight here. When it's really
 * Schoology's and for us, who and which school are kept in a sealed cookie for ten minutes and the sign-in page carries
 * on. Nobody is signed in by this: Schoology's own sign-in still has to say it's the same student.
 */
app.on(["GET", "POST"], "/auth/schoology/launch", async (c) => {
  c.header("Cache-Control", "no-store");
  const secure = !isLocalRequest(c.req.url), consumer = consumerFrom(c.env);
  if (!consumer) return signinBack(c, "not_configured");
  if (!featureOn(c.env, "schoology-oauth")) return signinBack(c, "feature_off");
  if (!c.env.SESSION_SECRET) return signinBack(c, "server_misconfigured");
  try {
    let note: unknown = c.req.query("SAMLResponse");
    if (c.req.method === "POST") {
      if (Number(c.req.header("Content-Length") ?? 0) > LAUNCH_MAX_BYTES * 2) throw new LaunchError("launch_invalid", "size");
      const raw = await c.req.text();
      note = raw.length > LAUNCH_MAX_BYTES * 2 ? null : new URLSearchParams(raw).get("SAMLResponse");
    }
    const who = await readLaunch(note, { consumerKey: consumer.key, certs: launchCerts(c.env as any) });
    c.header("Set-Cookie", launchCookie(await sealValue(who, c.env.SESSION_SECRET, LAUNCH_PURPOSE, LAUNCH_TTL_SECONDS), secure));
    console.log(JSON.stringify({ event: "schoology_launch_ok" }));
    // an admin goes to the panel (only once it's on for their school: until then, the same as before)
    if (who.a && panelOn(c.env, who.a.n, averagesSchoolIds(c.env as any))) return c.redirect(`${appOrigin(c.req.url)}/admin?launch=1`, 303);
    return c.redirect(`${appOrigin(c.req.url)}/?launch=1`, 303);
  } catch (error) {
    if (!(error instanceof LaunchError)) console.error("schoology_launch_failed", error);
    const code = error instanceof LaunchError ? error.code : "launch_invalid";
    // what didn't fit, never who it was about
    console.log(JSON.stringify({ event: "schoology_launch_refused", code, why: error instanceof LaunchError ? error.why : "error" }));
    c.header("Set-Cookie", launchCookie("", secure));
    return c.redirect(`${appOrigin(c.req.url)}/?launch=0&signin_error=${code}#schoology`, 303);
  }
});

async function launchedBy(c: any): Promise<Launch | null> {
  const sealed = c.env.SESSION_SECRET ? readCookie(c.req.header("Cookie") ?? null, LAUNCH_COOKIE) : null;
  const who = sealed ? await openValue(sealed, c.env.SESSION_SECRET, LAUNCH_PURPOSE) : null;
  return validLaunch(who) ? who : null;
}

/** For the sign-in page: who Schoology just opened it as, or null. */
app.get("/auth/schoology/launched", async (c) => {
  c.header("Cache-Control", "private, no-store");
  const who = await launchedBy(c);
  // admin: for the admin page, the district's name and what's in the way, if anything
  return c.json({ launch: who && { uid: who.uid, domain: who.domain }, ...(who?.a ? { admin: { school: who.a.t, problem: adminProblem(c.env, who) } } : {}) });
});

/** Continue, after opening it from Schoology. */
app.get("/auth/schoology/continue", async (c) => {
  const consumer = consumerFrom(c.env);
  if (!consumer) return signinBack(c, "not_configured");
  if (!featureOn(c.env, "schoology-oauth")) return signinBack(c, "feature_off");
  if (!c.env.SESSION_SECRET) return signinBack(c, "server_misconfigured");
  const who = await launchedBy(c);
  return who ? toSchoology(c, consumer, who.domain, who.uid) : signinBack(c, "launch_expired");
});

/** What stops this admin from using the panel, as the code its page shows, or "" when nothing does. */
function adminProblem(env: Bindings, who: Launch | null): string {
  if (!who) return "expired";
  if (!who.a) return "not_admin";
  if (who.a.no) return who.a.no;
  return panelOn(env, who.a.n, averagesSchoolIds(env as any)) && env.SCHOOL_RULES ? "" : "not_open";
}
function adminBack(c: any, code: string, detail?: unknown) {
  const status = detail instanceof SchoologyError || detail instanceof OAuthError ? detail.status : undefined;
  console.log(JSON.stringify({ event: "admin_signin_back", code, ...(status ? { status } : {}) }));
  return c.redirect(`${appOrigin(c.req.url)}/admin?error=${encodeURIComponent(code)}`, 302);
}
/**
 * Continue, on the admin page. The note said they're an admin; Schoology's own sign-in now has to say it's the same
 * person, in the same district, with the same role. `k` is the fingerprint of a key only that tab has.
 */
app.get("/auth/schoology/admin", async (c) => {
  c.header("Cache-Control", "no-store");
  const consumer = consumerFrom(c.env), who = c.env.SESSION_SECRET ? await launchedBy(c) : null;
  if (!consumer || !c.env.SESSION_SECRET) return adminBack(c, "not_configured");
  if (!featureOn(c.env, "schoology-oauth")) return adminBack(c, "not_open");
  const no = adminProblem(c.env, who), k = c.req.query("k");
  if (no) return adminBack(c, no);
  if (!isTabHash(k)) return adminBack(c, "expired");
  return toSchoology(c, consumer, who!.domain, who!.uid, { n: who!.a!.n, t: who!.a!.t, r: who!.a!.r, k });
});

/** Testing only: "approves" straight away, like a student clicking Approve on Schoology. */
app.get("/auth/schoology/sandbox-authorize", (c) => {
  if (!isSandboxConsumer(consumerFrom(c.env)) || !featureOn(c.env, "test-signin")) return c.json({ error: "not_found" }, 404);
  const token = c.req.query("oauth_token") ?? "";
  const back = new URL(c.req.url);
  return c.redirect(`${back.origin}/auth/schoology/callback?oauth_token=${encodeURIComponent(token)}`, 302);
});

app.get("/auth/schoology/callback", async (c) => {
  const secure = !isLocalRequest(c.req.url);
  c.header("Set-Cookie", clearPendingCookie(secure), { append: true });
  c.header("Cache-Control", "no-store");
  const consumer = consumerFrom(c.env);
  if (!consumer) return signinBack(c, "not_configured");
  if (!c.env.SESSION_SECRET) return signinBack(c, "server_misconfigured");
  const sandbox = isSandboxConsumer(consumer);
  if (!featureOn(c.env, "schoology-oauth") || (sandbox && !featureOn(c.env, "test-signin"))) return signinBack(c, "feature_off");
  const sealed = readCookie(c.req.header("Cookie") ?? null, OAUTH_COOKIE);
  const pending = sealed ? await openValue(sealed, c.env.SESSION_SECRET, OAUTH_PURPOSE) : null;
  if (!validPending(pending)) return signinBack(c, "expired");
  if (!sandbox && !pending.l && !signinAllowed(pending.d, c.env)) return c.redirect(schoologyHome(pending.d), 302);
  const token = c.req.query("oauth_token") ?? "";
  // No token back means they said no (or closed it); a different one isn't this browser's sign-in.
  if (!token) return pending.a ? adminBack(c, "denied") : signinBack(c, "denied");
  if (!sameToken(token, pending.t)) return pending.a ? adminBack(c, "expired") : signinBack(c, "expired");
  try {
    const acc = await accessToken(consumer, { token: pending.t, secret: pending.s }, sandbox ? (url) => sandboxTokens(url) : undefined);
    const creds = sandbox
      ? { key: SANDBOX_KEY, secret: SANDBOX_SECRET, token: acc.token, tokenSecret: acc.secret }
      : { key: consumer.key, secret: consumer.secret, token: acc.token, tokenSecret: acc.secret };
    const me = await getMe(creds);
    const uid = sandbox ? REVIEW_UID : String(me.uid ?? me.id ?? "");
    if (!uid) return signinBack(c, "no_user_id");
    // the admin panel: never a student session, whatever happens next
    if (pending.a) return await adminSignedIn(c, pending, me, uid, creds, sandbox);
    if (!sandbox && pending.l && pending.l !== uid) return signinBack(c, "launch_other_account");
    if (!sandbox && (await isFacultyAccount(me, creds))) return signinBack(c, "teacher_account");
    const p = await profileChecked(me);
    // The access token rides in the sealed session cookie, like a personal key does: never stored on our servers.
    const si = schoolIdsOf(me);
    // on the website, only the Averages.io school and the reviewers: anyone else opens it from their own Schoology
    if (!sandbox && !pending.l && !websiteSchool(pending.d, si, averagesSchoolIds(c.env as any), c.env)) return c.redirect(schoologyHome(pending.d), 302);
    const long = pending.lg === true && !pending.u13 ? { lg: true as const } : {};
    const session = await sealSession({ ...creds, uid, p, sd: pending.d, ...long, ...(si.length ? { si } : {}), ...(pending.l ? { la: true as const } : {}), ...(pending.u13 ? { inc: true as const } : {}) }, c.env.SESSION_SECRET);
    setSession(c, session, sessionTtl(long));
    if (pending.l) c.header("Set-Cookie", launchCookie("", secure), { append: true });
    console.log(JSON.stringify({ event: "schoology_signin_ok", ...(pending.l ? { launch: true } : {}) }));
    return c.redirect(`${appOrigin(c.req.url)}/?signin=schoology#schoology`, 302);
  } catch (error) {
    if (pending.a) return adminBack(c, "schoology", error);
    // opened from inside Schoology, their school clearly has it: its own message, not "your district hasn't added it"
    const refused = pending.l ? "launch_refused" : "schoology_refused";
    if (error instanceof OAuthError) return signinBack(c, error.code === "schoology_refused" ? `${refused}_token` : error.code, error);
    if (error instanceof SchoologyError) return signinBack(c, error.status === 401 || error.status === 403 ? `${refused}_profile` : "schoology_error", error);
    console.error("schoology_signin_callback_failed", error);
    return signinBack(c, "schoology_error");
  }
});

/**
 * The end of an admin's sign-in. Everything has to agree with the signed note: the same person, the same district, the
 * same role, and that role is staff. Anything Schoology doesn't clearly say is a no. The access token isn't kept: the
 * panel never reads Schoology.
 */
async function adminSignedIn(c: any, pending: PendingSignIn, me: any, uid: string, creds: Credentials, sandbox: boolean) {
  const a = pending.a!, secure = !isLocalRequest(c.req.url);
  c.header("Set-Cookie", launchCookie("", secure), { append: true });
  if (sandbox || !pending.l || pending.l !== uid) return adminBack(c, "other_account");
  if (String(me?.school_id ?? "") !== a.n || String(me?.role_id ?? "") !== a.r) return adminBack(c, "not_admin");
  if (!(await isFacultyAccount(me, creds))) return adminBack(c, "not_admin");
  if (!panelOn(c.env, a.n, averagesSchoolIds(c.env))) return adminBack(c, "not_open");
  const session: AdminSession = { n: a.n, t: a.t, k: a.k, at: nowSeconds() };
  c.header("Set-Cookie", adminCookie(await sealValue(session, c.env.SESSION_SECRET, ADMIN_PURPOSE, ADMIN_TTL_S)), { append: true });
  console.log(JSON.stringify({ event: "admin_signin_ok" }));
  return c.redirect(`${appOrigin(c.req.url)}/admin`, 302);
}

/** Schoology refused the student's own sign-in (401): the session ends. */
function schoologySignedOut(c: any) {
  endSession(c);
  return c.json({ error: "session_expired" }, 401);
}

/** The student's time zone: the app's, else Cloudflare's guess, else UTC. */
function studentTimeZone(c: any): string {
  return safeTimeZone(c.req.query("tz"), (c.req.raw as any)?.cf?.timezone);
}

app.get("/auth/me", requireSession, async (c) => {
  const session = c.get("session");

  if (isDemo(session)) {
    return c.json({
      uid: DEMO_UID,
      demo: true,
      name: "Demo Student",
      firstName: "Demo",
      email: "",
      pictureUrl: "",
    });
  }

  const started = Date.now();
  const answer = (p: NonNullable<SessionData["p"]>, how: string) => {
    c.header("Server-Timing", `auth;desc="${how}";dur=${Date.now() - started}`);
    const origin = c.req.header("Origin");
    if (origin && allowedOrigins(c.req.url).includes(origin)) c.header("Timing-Allow-Origin", origin);
    return c.json({
      uid: session.uid,
      name: p.n,
      firstName: p.f,
      email: p.em ?? "",
      pictureUrl: photoAddress(p.pic),   // a session sealed before src/photos.ts can still carry a default
      // The school's ID for the student, for the report card PDF. "" when the school has none,
      // and for a session sealed before this field existed (it fills in at the next sign-in).
      studentId: p.sid ?? "",
      incognito: isIncognito(session),
      // their school's admin turned these off (src/schoolRules.ts); schoolIncognito: that's why they're in Incognito
      ...(session.off?.length ? { schoolOff: session.off, schoolIncognito: session.schoolInc === true } : {}),
      provider: "schoology",
    });
  };
  if (session.p) return answer(session.p, "cookie");
  const sealed = readCookie(c.req.header("Cookie") ?? null, PROFILE_COOKIE);
  const kept = sealed ? profileForSession(await openValue(sealed, c.env.SESSION_SECRET, PROFILE_PURPOSE), session) : null;
  if (kept) return answer(kept, "cookie");

  let me;
  try {
    me = await getMe(session);
  } catch {
    return c.json({ error: "schoology_unreachable" }, 502);
  }
  const p = await profileChecked(me);
  const left = session.exp - nowSeconds();
  if (left > 0) {
    const value = await sealValue({ uid: session.uid, exp: session.exp, p }, c.env.SESSION_SECRET, PROFILE_PURPOSE, left);
    c.header("Set-Cookie", profileCookie(value, left, !isLocalRequest(c.req.url)));
  }
  return answer(p, "schoology");
});

/**
 * Sync Across Devices — read/write the signed-in user's synced settings blob.
 *
 * Refused for demo sessions (403 `not_available_in_demo`), same pattern as
 * `/schoology/*` below: a demo session has no real Schoology uid, so there's
 * no stable key to store anything under, and nothing on a demo account is
 * meant to persist between visits in the first place.
 *
 * The API doesn't validate or interpret the settings blob's shape — it's
 * whatever the client's Settings page decides to merge together from its own
 * localStorage keys (see sync.ts's file comment). This endpoint's only job is
 * "keep this JSON, keyed to this user, hand it back."
 */
app.get("/sync/settings", requireSession, async (c) => {
  const session = c.get("session");
  if (isDemo(session)) {
    return c.json({ error: "not_available_in_demo" }, 403);
  }
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  const record = await loadSyncRecord(syncKV(c.env, session.uid, c.req.url), session.uid);
  return c.json(record);
});

app.put("/sync/settings", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  if (isDemo(session)) {
    return c.json({ error: "not_available_in_demo" }, 403);
  }
  // Incognito stores nothing on our servers. (DELETE stays allowed: deleting is always fine.)
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);

  let body: { settings?: unknown; base?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }
  if (body.settings === undefined) {
    return c.json({ error: "missing_settings" }, 400);
  }
  // The copy this device last had (its settingsUpdatedAt). When another device saved since, nothing is written:
  // 409 with the account's copy, and the device puts its own changes on top of that one and sends again. A device
  // with an old copy can't write over newer settings that way. Without base (older pages), it's saved as before.
  const base = typeof body.base === "string" ? body.base.slice(0, 64) : null;

  /**
   * Bound what one account can park in KV.
   *
   * This blob is whatever the Settings page decides to merge together, stored
   * verbatim and never inspected — which until now meant no ceiling at all
   * beyond Cloudflare's own 25MB-per-value limit. It legitimately carries a
   * cropped wallpaper as a data: URL (a 1600px JPEG, so a few hundred KB is
   * normal and expected), so the cap has to sit well clear of that; 2MB is
   * roughly triple the realistic worst case and still a hard stop on using a
   * student account as free storage. Rejecting loudly with 413 rather than
   * truncating: a silently half-saved settings record is worse than one that
   * didn't save.
   */
  let serialized: string;
  try {
    serialized = JSON.stringify(body.settings);
  } catch {
    // Circular structure, or something else JSON can't represent.
    return c.json({ error: "invalid_settings" }, 400);
  }
  if (serialized.length > MAX_SETTINGS_BYTES) {
    return c.json({ error: "settings_too_large", maxBytes: MAX_SETTINGS_BYTES }, 413);
  }

  const now = new Date().toISOString();
  // The seen notifications live beside the settings (sync.ts): a settings save keeps them as they are.
  const kv = syncKV(c.env, session.uid, c.req.url);
  const incoming = body.settings as any;
  let stale: SyncRecord | null = null;
  const record = await updateSyncRecord(kv, session.uid, (before) => {
    stale = null;
    if (base !== null && before.settings != null && before.settingsUpdatedAt && before.settingsUpdatedAt !== base) {
      stale = before;
      return before;
    }
    // The school calendar dates the student added: a device that has never had them (a new one, or a
    // page that doesn't handle them) sends settings without the field, and that keeps the account's list as it is.
    // A device that has them sends the field, an empty list included, and that's the list.
    let settings = incoming;
    const keptDates = (before.settings as any)?.calendarDates;
    if (settings && typeof settings === "object" && !Array.isArray(settings) && !("calendarDates" in settings) && keptDates !== undefined) {
      settings = { ...settings, calendarDates: keptDates };
    }
    // Ask A.I.'s Authorize choices (on, and the boxes ticked): the same rule. A page that doesn't handle them
    // (Windowed Settings) leaves them as they are; the Fullscreen pages send them whenever this device has some.
    const keptAsk = (before.settings as any)?.askAi;
    if (settings && typeof settings === "object" && !Array.isArray(settings) && !("askAi" in settings) && keptAsk !== undefined) {
      settings = { ...settings, askAi: keptAsk };
    }
    // The pages' own choices (Home layout, shortcuts, "Open in", folders, pins: AvPrefs in averages-install.js): one
    // entry per choice. Each entry the save leaves out keeps the account's (a page or device that doesn't have it),
    // and a save without the field keeps them all.
    const keptPrefs = (before.settings as any)?.prefs;
    if (settings && typeof settings === "object" && !Array.isArray(settings) && keptPrefs && typeof keptPrefs === "object" && !Array.isArray(keptPrefs)) {
      const mine = (settings as any).prefs;
      settings = { ...settings, prefs: mine && typeof mine === "object" && !Array.isArray(mine) ? { ...keptPrefs, ...mine } : keptPrefs };
    }
    return {
      settings,
      seen: before.seen,
      seenAt: before.seenAt,
      updatedAt: now,
      // See SyncRecord's own comment in sync.ts for why settings.html's pull
      // logic compares this rather than updatedAt.
      settingsUpdatedAt: now,
    };
  });
  if (stale) {
    const s = stale as SyncRecord;
    return c.json({ error: "stale", settings: s.settings, settingsUpdatedAt: s.settingsUpdatedAt }, 409);
  }
  // Windowed's old uploaded background (removed: its themes replaced it): the copy no longer points to it
  // (sync.ts withoutOldBackground), and the picture goes with the student's next save. R2 deletes cost nothing.
  const media = (c.env as { MEDIA?: MediaBucket }).MEDIA;
  if (media) c.executionCtx.waitUntil(media.delete(legacyKey(session.uid, "background")).catch(() => {}));
  return c.json(record);
});

app.get("/sync/seen", requireSession, async (c) => {
  const session = c.get("session");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  c.header("Cache-Control", "private, no-store");
  const record = await loadSyncRecord(syncKV(c.env, session.uid, c.req.url), session.uid);
  return c.json({ seen: record.seen ?? {}, seenAt: record.seenAt ?? {} });
});
// Advanced translation's server fallback (src/translate.ts): Plus only, and only used when
// the student's browser can't translate on its own and they turned this on. Nothing is kept or logged.
app.post("/translate", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  c.header("Cache-Control", "private, no-store");
  // Switch off: only the Averages.io school; on: everyone.
  if (!serverTranslateFor(c.env, session)) return c.json({ error: "feature_off", feature: "server-translate" }, 503);
  let plus = !plusRequired(c.env as any);
  if (!plus) {
    try { plus = await hasPlusNow(c.env as any, session.uid, c.req.url); } catch { plus = false; }
  }
  if (!plus) return c.json({ error: "plus_required" }, 403);
  if (!c.env.AI) return c.json({ error: "translation_unavailable" }, 503);
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: "invalid_body" }, 400); }
  const req = checkTranslateBody(body);
  if ("error" in req) return c.json({ error: req.error }, 400);
  return c.json({ texts: await translateAll(c.env.AI, req.to, req.texts, req.from) });
});

/** How much of one reply from the API a step carries: the whole of nearly every one (a long assignment list can be more). */
const REPLY_MAX = 64_000;
// Ask A.I. (src/ask.ts): Plus only. Reads only what the student allowed (`perms`), for this one request; keeps nothing.
// Today's allowance per student is kept in one shared store each (src/askUsage.ts), so it holds across every Worker copy;
// this copy's own count is only the fallback when there's no store (local tests) or it can't answer.
const askMemory = memoryCounter();
function askCounterFor(env: Bindings, requestUrl: string): AskCounter {
  const store = env.ASK_USAGE;
  if (!store) return askMemory;
  const ns = isLocalRequest(requestUrl) ? store : store.jurisdiction("us" as DurableObjectJurisdiction);
  return storeCounter((uid) => ns.get(ns.idFromName(uid)) as unknown as UsageStub, askMemory);
}
/**
 * Ask A.I. with no daily limit: only for students Schoology itself places in the Averages.io school, by the school or
 * building id on their own Schoology account (GET /users/me), listed in the UNLIMITED_ASK_SCHOOLS var (comma
 * separated ids; empty = nobody). Not the address they signed in through, which many schools share. Never the demo,
 * Incognito or the reviewer's sandbox. When Schoology can't say, the answer is no (the normal limit). Each Worker copy
 * keeps the answer an hour.
 */
const SCHOOL_OF = new Map<string, { ids: string[]; at: number }>();
const SCHOOL_KEEP_MS = 60 * 60 * 1000;
export function unlimitedSchools(env: { UNLIMITED_ASK_SCHOOLS?: string }): string[] {
  return String(env.UNLIMITED_ASK_SCHOOLS ?? "").split(",").map((x) => x.trim()).filter((x) => /^\d{1,20}$/.test(x));
}
export async function unlimitedAsk(env: any, session: SessionData, me: (s: SessionData) => Promise<any> = getMe, now = Date.now()): Promise<boolean> {
  const list = unlimitedSchools(env);
  if (!list.length || isDemo(session) || isIncognito(session) || !/^\d{1,20}$/.test(String(session.uid))) return false;
  if (Array.isArray(session.si)) return session.si.some((id) => list.includes(String(id)));
  let hit = SCHOOL_OF.get(session.uid);
  if (!hit || now - hit.at >= SCHOOL_KEEP_MS) {
    try {
      const u = await me(session);
      // the account Schoology answered for must be this student's own
      if (![u?.uid, u?.id].map((x) => String(x ?? "")).includes(String(session.uid))) return false;
      hit = { ids: [u?.school_id, u?.building_id].map((x) => String(x ?? "")).filter((x) => /^\d{1,20}$/.test(x)), at: now };
    } catch {
      return false;
    }
    if (SCHOOL_OF.size >= 5000) SCHOOL_OF.delete(SCHOOL_OF.keys().next().value as string);
    SCHOOL_OF.set(session.uid, hit);
  }
  return hit.ids.some((id) => list.includes(id));
}
/**
 * Live testing on a developer's own machine (scripts/ask-live.mjs against `wrangler dev`): ASK_TEST_UNLIMITED=1 in
 * .dev.vars lifts the daily limit. Only for requests to localhost, so it can never apply to the deployed API.
 */
function askTestUnlimited(c: any): boolean {
  return isLocalRequest(c.req.url) && String(c.env.ASK_TEST_UNLIMITED ?? "") === "1";
}
/** Tests: forget what this copy has looked up. */
export function forgetSchools(): void {
  SCHOOL_OF.clear();
}
app.post("/ai/ask", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "not_available_under_13" }, 403);
  c.header("Cache-Control", "private, no-store");
  if (!schoolFeature(c.env, "ai-ask", session)) return c.json({ error: "feature_off", feature: "ai-ask" }, 503);
  let plus = !plusRequired(c.env as any);
  if (!plus) {
    try { plus = await hasPlusNow(c.env as any, session.uid, c.req.url); } catch { plus = false; }
  }
  if (!plus) return c.json({ error: "plus_required" }, 403);
  if (!c.env.AI) return c.json({ error: "ask_not_configured" }, 503);
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: "invalid_body" }, 400); }
  const req = checkAskBody(body);
  if ("error" in req) return c.json({ error: req.error }, 400);
  // the question is checked before anything is read or sent on
  if (!questionAllowed(req.question)) return c.json({ error: "question_not_allowed" }, 403);
  // What the student allowed is kept by the API (Settings saves it: PUT /ai/perms), and that's what this question gets.
  // An app from before then sends it with the question instead: the first time, that becomes the kept choice.
  if (c.env.SYNC) {
    const kv = syncKV(c.env, session.uid, c.req.url);
    let choice = await loadAskChoice(kv, session.uid).catch(() => null);
    if (!choice && (body as { perms?: unknown })?.perms !== undefined && (req.perms.length || req.useMessages)) {
      choice = await saveAskChoice(kv, session.uid, true, [...req.perms, ...(req.useMessages ? ["messages"] : [])]).catch(() => null);
    }
    const boxes = allowedBoxes(choice);
    req.perms = PERMS.filter((x) => boxes.includes(x));
    req.useMessages = boxes.includes("messages");
  }
  // The runner holds no Schoology sign-in. The API gives this question a pass for the ticked boxes (`grant`), each
  // lookup gets its own token with it (`use …`), and each read is a command sent with that token (`dir /schoology/…`):
  // every command a step shows is the one sent to POST /ai/sh, and the API refuses anything outside the pass (403).
  let ec: any;
  try { ec = c.executionCtx; } catch { /* no execution context (tests) */ }
  // every command sent and the API's whole reply, in the order sent, for the steps (each step shows the replies to its own)
  const wire: (AskReply & { used?: boolean })[] = [];
  // the student's time zone (?tz= from the app, else where Cloudflare places them): "today" is their today
  const askZone = studentTimeZone(c);
  const sh = async (line: string, bearer?: string): Promise<Response> => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    headers["x-student-tz"] = askZone;
    if (bearer) headers.authorization = `Bearer ${bearer}`;
    else { headers.cookie = c.req.header("cookie") ?? ""; const o = c.req.header("origin"); if (o) headers.origin = o; }
    const w: AskReply & { used?: boolean } = { cmd: `$ ${line}`, status: 0, body: "" };
    wire.push(w);
    const r = await app.request(new URL("/ai/sh", c.req.url).href, { method: "POST", headers, body: JSON.stringify({ cmd: line }) }, c.env, ec);
    const text = (await r.clone().text().catch(() => "")).replace(/"(pass|token)":"[^"]*"/g, '"$1":"(sealed; kept by the API)"');
    w.status = r.status;
    w.body = text.slice(0, REPLY_MAX);
    if (text.length > REPLY_MAX) w.cut = text.length - REPLY_MAX;
    return r;
  };
  /**
   * A step with the API's replies to its commands, matched in the order they were sent. A lookup's token request
   * (`use find_assignments …`) that was granted isn't shown, nor its reply: only the reads made with it. A refused one
   * stays, with its 403.
   */
  const withReplies = (step: AskStep): AskStep => {
    if (step.res || !step.run) return step;
    const res: AskReply[] = [], lines: string[] = [];
    for (const l of step.run.split("\n")) {
      if (!l.startsWith("$ ") || l.startsWith("$ sleep ")) { lines.push(l); continue; }
      const w = wire.find((x) => !x.used && x.cmd === l);
      if (w) w.used = true;
      if (w && w.status === 200 && l.startsWith("$ use ")) continue;
      lines.push(l);
      if (w) res.push({ cmd: w.cmd, status: w.status, body: w.body, ...(w.cut ? { cut: w.cut } : {}) });
    }
    step.run = lines.join("\n");
    if (res.length) step.res = res;
    return step;
  };
  const shJson = async (line: string, bearer?: string) => { const r = await sh(line, bearer); return { status: r.status, body: (await r.json().catch(() => null)) as any }; };
  const grantLine = cmd("grant", { boxes: [...req.perms, ...(req.useMessages ? ["messages"] : [])].join(","), ttl: PASS_TTL }).slice(2);
  const granted = await shJson(grantLine);
  if (granted.status !== 200 || typeof granted.body?.pass !== "string") return c.json({ error: granted.status === 401 ? "session_expired" : "ask_unavailable" }, granted.status === 401 ? 401 : 503);
  const pass: string = granted.body.pass;
  // the school calendar dates the student imported (on their device; an app from before then sends none, so the synced
  // copy, when Sync Across Devices is on), kept with this pass for search_calendar's `dir /calendar/school`
  if (req.perms.includes("calendar")) {
    let dates = req.calendarDates;
    if (!dates && c.env.SYNC) {
      const st = (await loadSyncRecord(syncKV(c.env, session.uid, c.req.url), session.uid).catch(() => null))?.settings as { calendarDates?: unknown } | null | undefined;
      if (st && Array.isArray(st.calendarDates)) dates = st.calendarDates;
    }
    const opened = dates ? await openPass(pass, c.env.SESSION_SECRET).catch(() => null) : null;
    if (opened && dates) keepSchoolDates(opened.id, cleanSchoolDates(dates) ?? []);
  }

  // what was sent, for the steps (shown to this student only): every read of the question, in order
  const trace: TraceEntry[] = [];
  // a wait for Schoology is said as it starts, when the answer is streamed
  let onWait: (() => void) | null = null;
  const has = (x: Perm) => req.perms.includes(x);
  const errOf = (e: unknown) => { const st = (e as { status?: number })?.status; return st ? `${st} ${st === 429 ? "Too Many Requests" : st === 401 ? "Unauthorized" : st === 403 ? "Forbidden" : st === 404 ? "Not Found" : "error"}` : "no answer"; };
  const readStep = (title: string, from: number, extra: string[] = [], lead?: string): AskStep => {
    const t = traceLines(trace.slice(from));
    return { title, run: [...(lead ? [lead] : []), ...t.run].join("\n"), out: [...t.out, ...extra] };
  };
  const now = wallClock(Date.now(), askZone);
  /** One lookup's own credentials and reader: its token, and the way to send commands with it. No sign-in. */
  const seen = new Map<string, Promise<unknown>>();
  const lookup = (token: string) => {
    const creds = gatedCreds(trace, (line) => sh(line, token), () => onWait?.(), seen);
    const lctx: ToolContext = {
      creds, uid: session.uid, perms: req.perms, messages: req.useMessages, now, zone: askZone,
      // the reads wait out Schoology's "slow down" themselves (one `$ sleep` each), so nothing waits twice
      patient: (f) => f(),
      // the Drafts list, from our own storage, through the API like everything else
      drafts: async () => {
        const e: TraceEntry = { method: "GET", path: "/drive/drafts", status: 0, ms: 0, line: "$ dir /drive/drafts" };
        trace.push(e);
        const t0 = Date.now(), r = await shJson("dir /drive/drafts", token);
        e.status = r.status; e.ms = Date.now() - t0;
        if (r.status === 403) e.denied = true;
        if (r.status !== 200) throw new SchoologyError(`Drafts returned ${r.status}`, r.status);
        return Array.isArray(r.body?.drafts) ? r.body.drafts : [];
      },
      // the school calendar dates the app sent, through the API like everything else
      schoolDates: async () => {
        const e: TraceEntry = { method: "GET", path: "/calendar/school", status: 0, ms: 0, line: "$ dir /calendar/school" };
        trace.push(e);
        const t0 = Date.now(), r = await shJson("dir /calendar/school", token);
        e.status = r.status; e.ms = Date.now() - t0;
        if (r.status === 403) e.denied = true;
        if (r.status !== 200) throw new SchoologyError(`School calendar returned ${r.status}`, r.status);
        return cleanSchoolDates(r.body?.dates) ?? [];
      },
    };
    return { creds, ctx: lctx, rd: toolReader(lctx) };
  };

  // the general read, only when no lookup fits the question: classes, grades and assignments, as allowed
  const readAll = async (): Promise<{ pieces: ReturnType<typeof piecesFrom>; steps: AskStep[] }> => {
    const steps: AskStep[] = [];
    if (!req.perms.length) return { pieces: [], steps };
    const needCourses = has("courses") || has("assignments");
    const needGrades = has("grades") && needCourses;
    if (!needCourses) return { pieces: [], steps };
    const use = `$ use ${OVERVIEW_TOOL}`;
    const g = await shJson(use.slice(2), pass);
    if (g.status !== 200) { steps.push({ title: "Read your classes", run: use, out: [g.status === 403 ? ACCESS_DENIED : errOf(g)] }); return { pieces: [], steps }; }
    const { creds } = lookup(g.body.token);
    let gradesOk = true, gradesErr = "";
    const t0 = trace.length;
    const [sections, grades] = await Promise.all([
      getSections(session.uid, creds),
      needGrades ? getGrades(session.uid, creds).catch((e) => { gradesOk = false; gradesErr = errOf(e); return []; }) : Promise.resolve([]),
    ]);
    const { COURSES } = adaptCourses(sections, grades);
    steps.push(readStep(needGrades ? "Read your classes and grades" : "Read your classes", t0, [
      ...(has("courses") ? [`→ ${COURSES.map((x) => `${x.name}${needGrades && gradesOk ? `: ${x.grade && x.grade !== "—" ? `${x.grade}${typeof x.pct === "number" ? ` (${Math.round(x.pct * 100) / 100}%)` : ""}` : "no grade yet"}` : ""}`).join(", ")}`] : ["→ (class names aren't shared with Ask A.I.)"]),
      ...(!gradesOk ? [`grades left out of this answer (${gradesErr})`] : []),
    ], use));
    const bySection: Record<string, any[]> = {};
    const ids = sectionIds(sections).slice(0, 12);
    if (has("assignments")) {
      const t1 = trace.length;
      await Promise.all(ids.map(async (id) => { bySection[id] = await getAssignments(id, creds).catch(() => []); }));
      steps.push(readStep("Read your assignments", t1));
    }
    // grades that couldn't be read are left out, not shown as "not graded yet"
    const perms = gradesOk ? req.perms : req.perms.filter((x) => x !== "grades");
    return { pieces: piecesFrom(COURSES, bySection, perms, grades as any[], assignmentScore), steps };
  };

  // every lookup is offered (so a question about something not allowed gets "that's off", not a wrong lookup); one that
  // wasn't allowed is refused by the API and reads nothing. Each allowed one reads only what it needs. Schoology accounts only.
  const names = ALL_TOOLS;
  const allowed = allowedTools(req.perms, req.useMessages);
  const box: AskToolbox = {
    names, specs: toolSpecs(names),
    docs: Object.fromEntries(names.map((n) => [n, toolText(n)])),
    left: () => SCHOOLOGY_BUDGET - trace.length,
    sh: (line) => shJson(line, pass),
    async context() {
      // the class list for the prompt is a lookup like any other: "Read your courses" off, and the API refuses it
      const line = toolCmd("list_classes").slice(2);
      const g = await shJson(line, pass);
      if (g.status !== 200) return { text: "", classes: [], step: { title: "Setting up the connection", run: `$ ${line}`, out: [g.status === 403 ? deniedOut(g.body?.off ?? ["courses"]) : errOf(g)] } };
      const { rd } = lookup(g.body.token);
      const t0 = trace.length;
      const cs = await rd.classes(false);
      return { text: `The student's classes: ${cs.map((x) => x.name).join(", ")}.`, classes: cs.map((x) => x.name), step: readStep("Setting up the connection", t0, [], `$ ${line}`) };
    },
    async run(name, args) {
      const t0 = trace.length;
      // `ls /ai/…` is the API's own listing, so a folder lookup there is asked for by name
      const line = name === "ls" && /^\/ai(\/|$)/.test(String(args.path ?? "")) ? cmd("use", args, "ls").slice(2) : toolCmd(name, args).slice(2);
      const call = `$ ${line}`, title = TOOL_TITLE[name as ToolName] ?? name;
      try {
        const g = await shJson(line, pass);
        if (g.status === 403) {
          // refused by the API: a box it needs is off, and nothing was read
          const off = (Array.isArray(g.body?.off) && g.body.off.length ? g.body.off : TOOL_PERM[name as ToolName] ?? []) as Box[];
          const r = refused(name as ToolName, args, off as any);
          return { ...r, step: { title, run: call, out: [deniedOut(off as any)] } };
        }
        if (g.status !== 200) throw Object.assign(new Error(`/ai/sh answered ${g.status}`), { status: g.status });
        if (g.body?.result) {
          // answered by the API itself (the date, math, the boxes, what Ask A.I. can do): nothing else is sent
          const r = g.body.result;
          const res = { name, args, head: String(r.head ?? ""), items: Array.isArray(r.items) ? r.items : [], more: Number(r.more) || 0, facts: Array.isArray(r.facts) ? r.facts.map(String) : [] };
          return { ...res, step: { title, run: call, out: [`→ ${res.head}${res.more ? `, ${res.items.length} listed` : ""}`, ...res.facts] } };
        }
        const { ctx: lctx, rd } = lookup(String(g.body?.token ?? ""));
        const r = await runTool(name as ToolName, args, lctx, rd);
        const t = traceLines(r.reads);
        return { ...r, step: { title, run: [call, ...t.run].join("\n"), out: [...t.out, `→ ${r.head}${r.more ? `, ${r.items.length} listed` : ""}`, ...r.facts] } };
      } catch (e) {
        console.error(`[ask] ${name} failed: ` + String((e as Error)?.message ?? e).slice(0, 200));
        const t = traceLines(trace.slice(t0));
        const busy = (e as { status?: number })?.status === 429;
        const head = busy ? "Schoology is busy right now, so this couldn't be read. Try again in a minute." : "This couldn't be read from Schoology just now.";
        return { head, items: [], more: 0, facts: [], step: { title, run: [call, ...t.run].join("\n"), out: [...t.out, `→ ${errOf(e)}`] } };
      }
    },
  };

  const first: AskStep = {
    title: "Got your question",
    run: "",   // shown as Thinking: no command
    out: ["Signed in · Averages Plus · ai-ask on", req.perms.length || req.useMessages ? `Allowed to read: ${[...req.perms, ...(req.useMessages ? ["messages"] : [])].join(", ")}` : "Allowed to read nothing (only this page's rows)",
      allowed.length ? `Lookups allowed: ${allowed.join(", ")}` : "No lookups allowed"],
  };
  // the question is answered: its pass is ended at once, so nothing it noted is kept until the pass would expire
  const answer = async (say?: Say): Promise<{ status: 200 | 403 | 429 | 503; body: Record<string, unknown> }> => {
    try { return await answerOnce(say); } finally { const id = (await openPass(pass, c.env.SESSION_SECRET).catch(() => null))?.id; if (id) endPass(id); }
  };
  const answerOnce = async (say?: Say): Promise<{ status: 200 | 403 | 429 | 503; body: Record<string, unknown> }> => {
    let r: Awaited<ReturnType<typeof ask>>;
    try {
      r = await ask({ ai: c.env.AI as any, counter: (await unlimitedAsk(c.env, session)) || askTestUnlimited(c) ? unlimitedCounter() : askCounterFor(c.env, c.req.url), now, say: say && ((e) => say("step" in e ? { step: withReplies(e.step) } : e)) }, session.uid, req, readAll, [], box);
    } catch (e) {
      // reading the student's classes from Schoology failed (not the model): its own code, so the two can be told apart
      console.error("[ask] reading data failed: " + String((e as Error)?.message ?? e).slice(0, 200));
      return { status: 503, body: { error: (e as { status?: number })?.status === 429 ? "schoology_busy" : "ask_data_unavailable" } };
    }
    if ("error" in r) return { status: r.error === "cooling_down" ? 429 : r.error === "question_not_allowed" ? 403 : 503, body: { error: r.error } };
    const head: AskStep[] = [first];
    return { status: 200, body: { ...r, steps: [...head, ...r.steps].map(withReplies) } };
  };
  if (!(c.req.header("Accept") ?? "").includes("application/x-ndjson")) {
    const o = await answer();
    return c.json(o.body, o.status);
  }
  // The app asks for the answer as it happens: one JSON line per event ({status} what it's doing now, {step} a step
  // it finished), then {done: answer} or {error}. The same answer as the JSON reply, only sooner to show progress.
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const w = writable.getWriter(), te = new TextEncoder();
  const send = (o: unknown) => { w.write(te.encode(JSON.stringify(o) + "\n")).catch(() => {}); };
  onWait = () => send({ status: "Waiting for Schoology" });
  send({ step: first });
  const work = answer(send)
    .then((o) => send(o.status === 200 ? { done: o.body } : { error: o.body.error, status: o.status }))
    .catch(() => send({ error: "ask_unavailable", status: 503 }))
    .finally(() => w.close().catch(() => {}));
  try { c.executionCtx.waitUntil(work); } catch { /* no execution context (tests): the stream keeps it going */ }
  return new Response(readable, { status: 200, headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});

/** The student's Drafts list as Ask A.I. sees it (Canva's and Google Drive's, from our own storage): names and when. */
async function draftRows(c: any, uid: string): Promise<DraftRow[]> {
  const [canva, drive] = await Promise.all([
    c.env.CANVA ? canvaStore(c.env, uid, c.req.url).allDrafts().catch(() => []) : [],
    c.env.CLOUD ? cloudStore(c.env, uid, c.req.url).driveDrafts().catch(() => []) : [],
  ]);
  return [
    ...canva.map((d: any): DraftRow => ({ app: "canva", name: d.title || d.sourceName || "Canva design", from: d.sourceName, section: d.section, assignment: d.assignment, ext: "", createdAt: d.createdAt, editedAt: d.updatedAt })),
    ...drive.map((d: any): DraftRow => ({ app: "gdrive", name: d.name, from: "", section: d.section, assignment: d.assignment, ext: d.ext, createdAt: d.createdAt, editedAt: d.modifiedTime })),
  ];
}

// What the student allows Ask A.I. to read (Settings > A.I. Models): on, and the boxes ticked. Kept by the API, so a
// question's pass is only ever for these, whatever the request says. Read when Settings opens; saved on Authorize.
app.get("/ai/perms", requireSession, async (c) => {
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (!c.env.SYNC) return c.json({ error: "not_configured" }, 503);
  const choice = await loadAskChoice(syncKV(c.env, session.uid, c.req.url), session.uid);
  return c.json(choice ? { saved: true, on: choice.on, boxes: choice.boxes, at: choice.at } : { saved: false, on: false, boxes: [] });
});
app.put("/ai/perms", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "not_available_under_13" }, 403);
  if (!c.env.SYNC) return c.json({ error: "not_configured" }, 503);
  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: "invalid_body" }, 400); }
  if (!body || typeof body.on !== "boolean" || (body.boxes !== undefined && (!Array.isArray(body.boxes) || body.boxes.length > BOX_NAMES.length || !body.boxes.every((b: unknown) => (BOX_NAMES as readonly unknown[]).includes(b))))) return c.json({ error: "invalid_body" }, 400);
  const choice = await saveAskChoice(syncKV(c.env, session.uid, c.req.url), session.uid, body.on, body.boxes ?? []);
  return c.json({ saved: true, on: choice.on, boxes: choice.boxes, at: choice.at });
});
// Today's Ask A.I. allowance, in neurons: what's left, so the chat can show it before the first question. A number only.
app.get("/ai/usage", requireSession, async (c) => {
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "not_available_under_13" }, 403);
  if (await unlimitedAsk(c.env, session)) return c.json({ unlimited: true, left: DAILY_NEURONS, limit: DAILY_NEURONS, pct: 0 });
  const left = Math.max(0, await askCounterFor(c.env, c.req.url).take(session.uid, Date.now()));
  return c.json({ left: Math.floor(left), limit: DAILY_NEURONS, pct: Math.min(100, Math.round(((DAILY_NEURONS - left) / DAILY_NEURONS) * 1000) / 10) });
});
// Forget the choice: switching to Incognito (which stores nothing on our servers) deletes it. Allowed in Incognito, since
// deleting is always fine.
app.delete("/ai/perms", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (c.env.SYNC) await deleteAskChoice(syncKV(c.env, session.uid, c.req.url), session.uid);
  return c.json({ ok: true });
});

// The on-time streak after turning in work (streak.ts): one number, nothing about what was turned in. Classic mode only:
// the app saves it after a turn-in and deletes it when the student switches to Incognito. DELETE is allowed in Incognito.
app.get("/streak", requireSession, async (c) => {
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  if (!c.env.SYNC) return c.json({ error: "not_configured" }, 503);
  return c.json({ streak: await loadStreak(streakStore(c.env, session.uid, c.req.url), session.uid) });
});
app.put("/streak", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  if (!c.env.SYNC) return c.json({ error: "not_configured" }, 503);
  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: "invalid_body" }, 400); }
  // exactly one field, a whole number: nothing else is kept, whatever a request carries
  const streak = body && typeof body === "object" && Object.keys(body).length === 1 ? cleanStreak(body.streak) : null;
  if (streak === null) return c.json({ error: "invalid_body" }, 400);
  await saveStreak(streakStore(c.env, session.uid, c.req.url), session.uid, streak);
  return c.json({ streak });
});
app.delete("/streak", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (c.env.SYNC) await deleteStreak(streakStore(c.env, session.uid, c.req.url), session.uid);
  return c.json({ ok: true });
});

// Ask A.I.'s commands (aiPass.ts): one command line a request, `{"cmd": "use find_assignments class=\"Spanish 2A\""}`,
// exactly what its step shows. `grant` takes the session cookie (from our own app only) and gives a pass for the boxes
// asked for, for 3 minutes; everything else takes the pass, or a lookup's token for its reads, as a Bearer token. The
// runner in /ai/ask holds only those: the Schoology sign-in is sealed inside them, and only this route opens it.
// Anything outside the pass is 403 Access denied (`X-Access: denied`), before anything is read.
app.post("/ai/sh", async (c) => {
  c.header("Cache-Control", "private, no-store");
  // JSON from our own app (or the runner in /ai/ask) only: another site's form can't send a command
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  const secret = c.env.SESSION_SECRET;
  const denied = (off: Box[] = []) => { c.header("X-Access", "denied"); return c.json({ error: "access_denied", ...(off.length ? { off } : {}) }, 403); };
  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: "invalid_body" }, 400); }
  const line = typeof body?.cmd === "string" ? body.cmd : "";
  const p = parseLine(line);
  const tooMany = () => { c.header("Retry-After", "60"); return c.json({ error: "rate_limited" }, 429); };
  if (!p) return c.json({ error: "bad_command" }, 400);

  if (p.name === "grant") {
    // the one command a session cookie can send: from our own app, with the same checks as /ai/ask
    const session = await openedSession(c);
    if (!session) return c.json({ error: "not_authenticated" }, 401);
    if (isDemo(session) || isIncognito(session)) return denied();
    if (!schoolFeature(c.env, "ai-ask", session)) return c.json({ error: "feature_off", feature: "ai-ask" }, 503);
    let plus = !plusRequired(c.env as any);
    if (!plus) { try { plus = await hasPlusNow(c.env as any, session.uid, c.req.url); } catch { plus = false; } }
    if (!plus) return c.json({ error: "plus_required" }, 403);
    // only boxes the student turned on (kept here; Settings saves them), however many are asked for
    const asked = String(p.kv.boxes ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const kept = c.env.SYNC ? allowedBoxes(await loadAskChoice(syncKV(c.env, session.uid, c.req.url), session.uid).catch(() => null)) : BOX_NAMES;
    const boxes = BOX_NAMES.filter((b) => asked.includes(b) && kept.includes(b));
    const ttl = Math.max(1, Math.min(PASS_TTL, Number(p.kv.ttl) || PASS_TTL));
    const pass = await makePass({ uid: String(session.uid), boxes, session, id: crypto.randomUUID() }, secret, ttl);
    return c.json({ pass, boxes, ttl });
  }

  const bearer = /^Bearer\s+(\S+)$/.exec(c.req.header("Authorization") ?? "")?.[1];
  if (!bearer) return c.json({ error: "not_authenticated" }, 401);
  const target = p.pos[0] ?? "";

  // a read, with a lookup's token: checked against the paths its boxes may read
  if ((p.name === "dir" || p.name === "cat") && /^\/(schoology|drive|calendar)\//.test(target)) {
    const tok = await openToolToken(bearer, secret);
    if (!tok) return c.json({ error: "not_authenticated" }, 401);
    if (!countCommand(tok.passId)) return tooMany();
    if (target === "/drive/drafts") {
      if (p.name !== "dir" || !tok.boxes.includes("drafts")) return denied();
      const drafts = await draftRows(c, tok.uid);
      noteRead(tok.passId, tok.row, line);
      return c.json({ drafts });
    }
    if (target === "/calendar/school") {
      if (p.name !== "dir" || !tok.boxes.includes("calendar")) return denied();
      const dates = schoolDatesOf(tok.passId) ?? [];
      noteRead(tok.passId, tok.row, line);
      return c.json({ dates });
    }
    if (!target.startsWith("/schoology/")) return denied();
    const path = target.slice("/schoology".length);
    // the reviewer's id ("r:reviewer") is the one path part with a colon; its reads go to the pretend Schoology
    const plainPath = tok.uid === REVIEW_UID ? path.split(`/${REVIEW_UID}`).join("/reviewer") : path;
    if (!/^(\/[A-Za-z0-9_]+)+$/.test(plainPath) || p.pos.length !== 1 || p.name !== (/\/\d+$/.test(path) ? "cat" : "dir") || !mayRead(path, tok.uid, tok.boxes)) return denied();
    const query = Object.fromEntries(Object.entries(p.kv).map(([k, v]) => [k, String(v)]));
    // the student's own sign-in, opened here only; a 429 goes straight back for the runner to wait out
    const trace: TraceEntry[] = [];
    const creds = { ...(tok.session as SessionData), trace, noWait: true, noShare: true };
    try {
      const v = await schoologyGet(path, creds as any, query);
      noteRead(tok.passId, tok.row, line);
      if (trace[0]?.reused) c.header("X-Reused", "1");
      return c.json(v as any);
    } catch (e) {
      const err = e instanceof SchoologyError ? e : new SchoologyError("Schoology read failed", 502);
      if (err.status === 429 && err.retryAfterMs !== null) c.header("Retry-After", String(Math.round(err.retryAfterMs / 100) / 10));
      const st = err.status >= 400 && err.status <= 599 ? err.status : 502;
      return c.json({ error: "schoology_error", status: err.status, ...(err.status === 429 && err.retryAfterMs !== null ? { retry_after: Math.round(err.retryAfterMs / 100) / 10 } : {}) }, st as any);
    }
  }

  const pass = await openPass(bearer, secret);
  if (!pass) return c.json({ error: "not_authenticated" }, 401);
  if (!countCommand(pass.id)) return tooMany();
  const perms = pass.boxes.filter((b) => b !== "messages") as Perm[], messages = pass.boxes.includes("messages");
  // the date, math, the boxes and the tool list: answered here, with no reads
  const answerHere = async (tool: ToolName, args: Record<string, unknown>) => {
    const none: any = async () => new Response(null, { status: 403 });
    // the student's own clock (sent by /ai/ask, which knows their zone), so `date` says their today
    const ctx: ToolContext = { creds: gatedCreds([], none), uid: pass.uid, perms, messages, now: wallClock(Date.now(), safeTimeZone(c.req.header("x-student-tz"), (c.req.raw as any)?.cf?.timezone)), patient: (f) => f() };
    const r = await runTool(tool, args, ctx);
    const result = { head: r.head, items: r.items, more: r.more, facts: r.facts, ...(r.answer ? { answer: r.answer } : {}) };
    noteUse(pass.id, line, true, true);
    return c.json({ result });
  };
  if (p.name === "date" && !p.pos.length) return answerHere("today", p.kv);
  if (p.name === "calc" && p.pos.length <= 1) return answerHere("calculate", { ...p.kv, ...(p.pos.length ? { expression: p.pos[0] } : {}) });
  if (p.name === "dir" && target === "/ai/users/permissions" && p.pos.length === 1) return answerHere("available_permissions", {});
  if (p.name === "dir" && target === "/ai/tools" && p.pos.length === 1) {
    if (p.kv.search === undefined) return answerHere("list_tools", {});
    if (!c.env.AI) return c.json({ error: "ask_not_configured" }, 503);
    const docs = Object.fromEntries(ALL_TOOLS.map((n) => [n, toolText(n)]));
    const found = await rankTools(c.env.AI as any, String(p.kv.search).slice(0, 600), ALL_TOOLS, docs);
    return found ? c.json(found) : c.json({ error: "tool_search_unavailable" }, 503);
  }
  if (p.name === "ls" && target === "/ai/outputs" && p.pos.length === 1) return c.json({ rows: outputRows(pass.id), outputs: outputData(pass.id) });

  // a lookup: `use <tool> …` (or `ls <folder>`), checked against the pass; a token for its reads when it's allowed
  const tool = p.name === "use" ? p.pos[0] : p.name === "ls" ? "ls" : "";
  const may = tool ? mayUse(tool, pass.boxes) : null;
  if (!may) return c.json({ error: "unknown_command" }, 400);
  const row = noteUse(pass.id, line, may.ok);
  if (!may.ok) return denied(may.off);
  const token = await makeToolToken({ uid: pass.uid, boxes: pass.boxes, session: pass.session, passId: pass.id, tool, row }, secret);
  return c.json({ token, tool, boxes: pass.boxes });
});

app.post("/sync/seen", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  c.header("Cache-Control", "private, no-store");
  let body: { seen?: unknown; seenAt?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }
  const kv = syncKV(c.env, session.uid, c.req.url);
  // both lists together, each id with the later day either side knows (sync.ts SEEN_DAYS), the last 15 days only
  const saved = await updateSyncRecord(kv, session.uid, (record) => {
    const merged = mergeSeen(record.seen, body && body.seen, record.seenAt, body && body.seenAt);
    return { ...record, ...pruneSeen(merged, seenDays(merged, record.seenAt, body && body.seenAt)) };
  });
  return c.json({ seen: saved.seen ?? {}, seenAt: saved.seenAt ?? {} });
});

app.delete("/sync/settings", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  if (isDemo(session)) {
    return c.json({ error: "not_available_in_demo" }, 403);
  }
  await deleteSyncRecord(syncKV(c.env, session.uid, c.req.url), session.uid);
  // The profile photo in R2 (src/media.ts) is Sync data too (and any old background left there).
  await deleteAllMedia(c.env.MEDIA as unknown as MediaBucket | undefined, session.uid);
  return c.json({ ok: true });
});

async function askSelf(c: any, method: string, path: string): Promise<any> {
  try {
    const headers: Record<string, string> = { cookie: c.req.header("cookie") ?? "" };
    const origin = c.req.header("origin");
    if (origin) headers.origin = origin;
    if (method === "POST") headers["content-type"] = "application/json";
    const r = await app.request(new URL(path, c.req.url).href, { method, headers, ...(method === "POST" ? { body: "{}" } : {}) }, c.env, c.executionCtx);
    if (!r.ok) return { unavailable: r.status };
    return await r.json();
  } catch {
    return { unavailable: true };
  }
}
/** A synced settings blob with its pictures named, not copied (they can be megabytes). */
function withoutPictures(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return /^data:image\//.test(value) ? `[picture, ${value.length} characters]` : value;
  if (depth > 8 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 500).map((v) => withoutPictures(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = withoutPictures(v, depth + 1);
  return out;
}

app.get("/account/export", requireSession, async (c) => {
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  // put in Incognito by their school: what they had is still here for 30 days, so the download still lists it
  const nothing = isIncognito(session) && !session.schoolInc;
  const list = emailList(c.env.EMAIL_LIST, isLocalRequest(c.req.url));
  const boards = nothing ? null : leaderboardsOf(c.env, session.uid, c.req.url);
  const [sync, push, calendar, billing, cloud, canva, driveDrafts, canvaDrafts, verifiedEmail, streak, leaderboards, blueprints] = await Promise.all([
    nothing ? Promise.resolve(null) : loadSyncRecord(syncKV(c.env, session.uid, c.req.url), session.uid).catch(() => ({ unavailable: true })),
    askSelf(c, "POST", "/push/status"),
    askSelf(c, "GET", "/calendar/status"),
    askSelf(c, "GET", "/billing/status"),
    askSelf(c, "GET", "/cloud/status"),
    askSelf(c, "GET", "/canva/status"),
    // the Drafts lists: names, links and which assignment each is for
    !nothing && c.env.CLOUD ? cloudStore(c.env, session.uid, c.req.url).driveDrafts().catch(() => ({ unavailable: true })) : Promise.resolve([]),
    !nothing && c.env.CANVA ? canvaStore(c.env, session.uid, c.req.url).allDrafts().catch(() => ({ unavailable: true })) : Promise.resolve([]),
    list ? list.get(session.uid).then((r) => (r ? { email: r.email, verifiedAt: r.verifiedAt } : null)).catch(() => ({ unavailable: true })) : Promise.resolve(null),
    !nothing && c.env.SYNC ? loadStreak(streakStore(c.env, session.uid, c.req.url), session.uid).catch(() => ({ unavailable: true })) : Promise.resolve(null),
    boards ? myBoards(...boards).catch(() => ({ unavailable: true })) : Promise.resolve([]),
    !nothing && c.env.SYNC ? loadAccess(blueprintsStore(c.env, session.uid, c.req.url), session.uid).then((a) => (a ? { allowed: true, since: new Date(a.at).toISOString() } : { allowed: false }), () => ({ unavailable: true })) : Promise.resolve({ allowed: false }),
  ]);
  // the 6-month clock (src/inactivity.ts): the day last used, and when the data goes if not used again
  const lastUsed = !nothing && c.env.INACTIVITY ? await inactivityStore(c.env, session.uid, c.req.url).state().catch(() => null) : null;
  c.header("Content-Disposition", 'attachment; filename="averages-io-data.json"');
  return c.json({
    about: "Everything Averages.io keeps about you, as of exportedAt. Your grades, assignments and files aren't kept by Averages.io: they stay in Schoology. If you joined a class leaderboard, your point totals there are kept (they're partly worked out from your grades).",
    exportedAt: new Date().toISOString(),
    account: { id: session.uid, signIn: "Schoology", mode: isIncognito(session) ? "Incognito" : "Classic" },
    syncedSettings: sync ? withoutPictures(sync) : null,
    verifiedEmail,
    onTimeStreak: streak,
    leaderboards,
    notifications: push,
    calendarLink: calendar,
    plus: billing,
    connectedApps: { googleDriveAndOneDrive: cloud, canva, blueprints },
    drafts: { googleDrive: driveDrafts, canva: canvaDrafts },
    // read from Schoology each time and never kept: said here so the download covers it (src/photos.ts)
    facultyPhotos: "Your classes' faculty profile pictures come from Schoology each time and aren't kept. To tell Schoology's built-in avatars from real photos, our server reads each picture once and keeps only the yes-or-no answer, by the picture's address, for up to 30 days. Students' Schoology pictures aren't shown.",
    ...(session.off?.length ? { turnedOffByYourSchool: { features: session.off, note: "Your school turned these off. What was stored for them isn't used, and is deleted 30 days after it was turned off. Until then it may show as unavailable above." } } : {}),
    lastUsed: lastUsed ? { day: new Date(lastUsed.day).toISOString().slice(0, 10), deletedAfter: new Date(lastUsed.day + INACTIVE_MS).toISOString().slice(0, 10) } : null,
  });
});

/**
 * Deletes everything the API keeps about a student: synced settings and pictures, the Ask A.I. choice, the on-time
 * streak, class leaderboards, notifications, the calendar link, Canva, Google Drive and OneDrive (with their drafts lists) and the verified
 * email. Strict: the answer counts what couldn't be deleted. Used by Delete account and by switching to Incognito.
 */
async function forgetStudent(c: any, session: SessionData): Promise<number> {
  return forgetStudentData(c.env, session.uid, c.req.url);
}
/** forgetStudent's work, from the student's id alone (also what 6 months without use deletes, src/inactivity.ts). */
async function forgetStudentData(env: any, uid: string, requestUrl: string): Promise<number> {
  const results = await Promise.allSettled([
    // No SYNC binding (a local setup without it): nothing was ever stored there.
    env.SYNC ? deleteSyncRecord(syncKV(env, uid, requestUrl), uid) : Promise.resolve(),
    env.SYNC ? deleteAskChoice(syncKV(env, uid, requestUrl), uid) : Promise.resolve(),
    env.SYNC ? deleteStreak(streakStore(env, uid, requestUrl), uid) : Promise.resolve(),
    env.SYNC ? forgetAccess(blueprintsStore(env, uid, requestUrl), uid) : Promise.resolve(),
    (() => { const b = leaderboardsOf(env, uid, requestUrl); return b ? leaveAll(...b) : Promise.resolve(); })(),
    // strict: each one throws when it couldn't delete, so a partial delete answers delete_incomplete, not ok
    deleteAllMedia(env.MEDIA as unknown as MediaBucket | undefined, uid, true),
    forgetPush(env, uid, requestUrl, undefined, true),
    forgetCalendar(env as any, uid, requestUrl, undefined, true),
    forgetConnections(env, uid, requestUrl, true),
    emailList(env.EMAIL_LIST, isLocalRequest(requestUrl))?.remove(uid) ?? Promise.resolve(),
  ]);
  for (const r of results) if (r.status === "rejected") console.error("account_delete_failed", r.reason);
  return results.filter((r) => r.status === "rejected").length;
}

/** Billing statuses that mean a subscription has ended (or never started): anything else is kept. */
const ENDED_STATUSES = new Set(["", "none", "canceled", "incomplete_expired"]);
/** What 6 months without use does (src/inactivity.ts). Alarms have no request: stores are opened as the deployed API would. */
setInactivityActions({
  forget: (env, uid) => forgetStudentData(env, uid, "https://api.averages.io"),
  subscription: async (env, uid) => {
    if (!env.BILLING) return false;
    const st = await billingStore(env, uid, "https://api.averages.io").status();
    return !ENDED_STATUSES.has(String((st as { status?: unknown } | null)?.status ?? ""));
  },
  school: (env, uid, school, done, now) => forgetWhatSchoolTurnedOff(env, uid, school, done, now),
});
/**
 * 30 days after a school turned something off, what the student had stored for it is deleted (src/inactivity.ts asks
 * every week). `done`: what was already deleted, and for which turning off. Throws when something couldn't be deleted,
 * so it's tried again.
 */
export async function forgetWhatSchoolTurnedOff(env: any, uid: string, school: string, done: Record<string, number>, now: number): Promise<{ done: Record<string, number>; next: number; all: boolean }> {
  const url = "https://api.averages.io", later = now + LOOK_MS;
  const live = await withFlags(env);
  if (!panelOn(live, school, averagesSchoolIds(env))) return { done: {}, next: later, all: false };
  // the store itself, never a remembered answer: this deletes things
  const rules = env.SCHOOL_RULES ? await schoolRulesStore(env, school, url).read() : { off: {} };
  const bucket = env.MEDIA as unknown as MediaBucket | undefined;
  const deletes: Partial<Record<Switch, () => Promise<unknown>>> = {
    ask: async () => { if (env.SYNC) await deleteAskChoice(syncKV(env, uid, url), uid); },
    bell: () => forgetPush(env, uid, url, undefined, true),
    cal: () => forgetCalendar(env, uid, url, undefined, true),
    canva: async () => { if (env.CANVA) await canvaStore(env, uid, url).disconnect(uid); },
    drive: async () => { if (env.CLOUD) for (const app of CLOUD_APPS) await cloudStore(env, uid, url).disconnect(uid, app, { revokeShared: true }); },
    photo: async () => { if (bucket) await setShare(bucket, uid, null); },
    board: async () => { const b = leaderboardsOf(env, uid, url); if (b) await leaveAll(...b); },
  };
  const out: Record<string, number> = {};
  let next = later;
  const due = (k: Switch) => { const since = offSince(rules, k); return since === null ? null : since; };
  const sync = due("sync");
  if (sync !== null && now >= sync + KEEP_MS) {
    if (await forgetStudentData(env, uid, url)) throw new Error("school_off_not_all_deleted");
    return { done: {}, next: later, all: true };
  }
  if (sync !== null) next = Math.min(next, sync + KEEP_MS);
  for (const k of Object.keys(deletes) as Switch[]) {
    const since = due(k);
    if (since === null) continue;
    if (done[k] === since) { out[k] = since; continue; }
    if (now < since + KEEP_MS) { next = Math.min(next, since + KEEP_MS); continue; }
    // off only because Plus is, and they're still in a month they paid for: not yet
    if ((k === "ask" || k === "bell" || k === "cal") && !rules.off.sync && env.BILLING && (await hasPlusNow(live, uid, url))) continue;
    await deletes[k]!();
    out[k] = since;
  }
  return { done: out, next, all: false };
}
/** Delete account and Incognito: the clock goes too (nothing is left for it to delete). Logged, never fatal. */
async function forgetInactivity(c: any, uid: string): Promise<void> {
  forgetNoted(uid);
  if (!c.env.INACTIVITY) return;
  try {
    await inactivityStore(c.env, uid, c.req.url).forgetMe();
  } catch (err) {
    console.error("inactivity_forget_failed", err instanceof Error ? err.message : String(err));
  }
}

/**
 * Delete account and Incognito stop while the student has Plus: it would keep charging someone with no account. The
 * same when billing can't say right now: nothing is deleted on a guess. Null: go ahead.
 */
async function stillPaying(c: any, uid: string): Promise<Response | null> {
  if (!c.env.BILLING) return null;
  try {
    const st = await billingStore(c.env, uid, c.req.url).status();
    return st.plus ? c.json({ error: "plus_active", status: st.status }, 409) : null;
  } catch (err) {
    console.error("account_billing_unknown", err instanceof Error ? err.message : String(err));
    return c.json({ error: "billing_unavailable" }, 503);
  }
}

app.delete("/account", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const paying = await stillPaying(c, session.uid);
  if (paying) return paying;
  const failed = await forgetStudent(c, session);
  if (failed) return c.json({ error: "delete_incomplete", failed }, 502);
  await forgetInactivity(c, session.uid);
  endSession(c);
  c.header("Set-Cookie", clearProfileCookie(!isLocalRequest(c.req.url)), { append: true });
  clearCfClearance(c);
  return c.json({ ok: true });
});

/* ── The 6-month clock's one-time start (src/inactivity.ts, scripts/inactivity-backfill.mjs) ────────────────────
 * Students from before the clock existed have no InactivityStore, and Cloudflare can't list stores by student. The
 * script lists the object ids of the stores that hold student data and sends them here; each one says whose it is,
 * and that student's clock starts today. Only ever today: it can't start anyone's clock in the past, and a student
 * who already has one is left as they are. Dry run unless `apply` is true. Needs INACTIVITY_ADMIN_KEY.
 */
function adminAllowed(c: any): boolean {
  const key = String(c.env.INACTIVITY_ADMIN_KEY ?? "");
  const got = /^Bearer (.+)$/.exec(c.req.header("Authorization") ?? "")?.[1] ?? "";
  return key.length >= 32 && sameString(got, key);
}
const OBJECT_ID = /^[0-9a-f]{64}$/;
function objectStub(ns: DurableObjectNamespace, id: string, requestUrl: string): any {
  const n = isLocalRequest(requestUrl) ? ns : ns.jurisdiction("us" as DurableObjectJurisdiction);
  return n.get(n.idFromString(id));
}
app.post("/admin/inactivity/arm", async (c) => {
  if (!adminAllowed(c) || !c.env.INACTIVITY) return c.json({ error: "not_found" }, 404);
  c.header("Cache-Control", "no-store");
  const body = (await c.req.json().catch(() => null)) as { source?: unknown; ids?: unknown; cursor?: unknown; apply?: unknown } | null;
  const source = String(body?.source ?? "");
  const apply = body?.apply === true;
  const uids = new Set<string>();
  const unknown: string[] = [];
  let cursor = "";
  if (source === "sync" || source === "calendar") {
    const ids = Array.isArray(body?.ids) ? body!.ids.map(String) : [];
    if (!ids.length || ids.length > 100 || !ids.every((id) => OBJECT_ID.test(id))) return c.json({ error: "bad_ids" }, 400);
    const ns = source === "sync" ? c.env.SYNC : (c.env as any).CALENDAR;
    if (!ns) return c.json({ error: "not_bound" }, 400);
    for (const id of ids) {
      try {
        const stub = objectStub(ns, id, c.req.url);
        const found: string[] = source === "sync" ? await stub.owners() : [String((await stub.read())?.uid ?? "")];
        const good = found.filter(validUid);
        if (!good.length) unknown.push(id);
        for (const u of good) uids.add(u);
      } catch (err) {
        console.error("inactivity_arm_read_failed", err instanceof Error ? err.message : String(err));
        unknown.push(id);
      }
    }
  } else if (source === "email") {
    const list = emailList(c.env.EMAIL_LIST, isLocalRequest(c.req.url));
    if (!list) return c.json({ error: "not_bound" }, 400);
    const rows = await list.page(String(body?.cursor ?? ""), 200);
    for (const r of rows) if (validUid(r.uid)) uids.add(r.uid);
    cursor = rows.length === 200 ? rows[rows.length - 1].uid : "";
  } else if (source === "media") {
    const bucket = c.env.MEDIA as unknown as { list(o: object): Promise<{ delimitedPrefixes?: string[]; truncated: boolean; cursor?: string }> } | undefined;
    if (!bucket) return c.json({ error: "not_bound" }, 400);
    const page = await bucket.list({ prefix: "u/", delimiter: "/", cursor: String(body?.cursor ?? "") || undefined, limit: 500 });
    for (const p of page.delimitedPrefixes ?? []) {
      const m = /^u\/(\d{1,20})\/$/.exec(p);
      if (m) uids.add(m[1]);
    }
    cursor = page.truncated ? String(page.cursor ?? "") : "";
  } else {
    return c.json({ error: "bad_source" }, 400);
  }
  let armed = 0, already = 0, failed = 0;
  for (const uid of uids) {
    try {
      const store = inactivityStore(c.env, uid, c.req.url);
      if (apply) (await store.arm(uid, Date.now())) ? armed++ : already++;
      else (await store.state()) ? already++ : armed++;
    } catch (err) {
      failed++;
      console.error("inactivity_arm_failed", err instanceof Error ? err.message : String(err));
    }
  }
  return c.json({ ok: true, apply, students: uids.size, [apply ? "started" : "wouldStart"]: armed, alreadyCounting: already, failed, unknown, cursor, uids: [...uids] });
});
/** Canva and Google Drive / OneDrive stores whose student wasn't found by the arm calls (they hold no plain id). Read only. */
app.post("/admin/inactivity/unmatched", async (c) => {
  if (!adminAllowed(c)) return c.json({ error: "not_found" }, 404);
  c.header("Cache-Control", "no-store");
  const body = (await c.req.json().catch(() => null)) as { uids?: unknown; canva?: unknown; cloud?: unknown } | null;
  const uids = (Array.isArray(body?.uids) ? body!.uids.map(String) : []).filter(validUid);
  const idsOf = (ns: DurableObjectNamespace<any> | undefined) => {
    if (!ns) return new Set<string>();
    const n = isLocalRequest(c.req.url) ? ns : ns.jurisdiction("us" as DurableObjectJurisdiction);
    return new Set(uids.map((u) => n.idFromName(u).toString()));
  };
  const canvaKnown = idsOf(c.env.CANVA), cloudKnown = idsOf((c.env as any).CLOUD);
  const left = (list: unknown, known: Set<string>) => (Array.isArray(list) ? list.map(String) : []).filter((id) => !known.has(id));
  return c.json({ canva: left(body?.canva, canvaKnown), cloud: left(body?.cloud, cloudKnown) });
});

// Switching to Incognito: everything Delete account deletes, but the student stays signed in. The app switches only on
// ok, so nothing is left on our servers when it says Incognito. Plus can't be used with Incognito (409, as above).
app.post("/account/incognito", requireSession, async (c) => {
  const session = c.get("session");
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const paying = await stillPaying(c, session.uid);
  if (paying) return paying;
  const failed = await forgetStudent(c, session);
  if (failed) return c.json({ error: "delete_incomplete", failed }, 502);
  await forgetInactivity(c, session.uid);
  return c.json({ ok: true });
});

/**
 * One call that returns everything the app's pages need, already mapped into
 * the shapes they render.
 *
 * Deliberately a single endpoint rather than one per page: Schoology is slow
 * and rate-limited, sections/grades/assignments are all interdependent, and a
 * page-by-page fetch would mean the same sections call repeated on every
 * navigation.
 */
/** The class ids adaptCourses makes COURSES from, in the same order (section.id, else section_id; blanks skipped). */
export function sectionIds(sections: unknown): string[] {
  const out: string[] = [];
  for (const section of Array.isArray(sections) ? sections : []) {
    const id = String((section as any)?.id ?? (section as any)?.section_id ?? "");
    if (id) out.push(id);
  }
  return out;
}

app.get("/data/bundle", requireSession, async (c) => {
  const session = c.get("session");

  // Demo sessions have no Schoology account behind them. Returning an empty
  // bundle (rather than erroring) is what makes every page fall through to the
  // sample data baked into its own markup.
  if (isDemo(session)) {
    return c.json({ demo: true, generatedAt: new Date().toISOString() });
  }

  try {
    // Assignments are per-section, so this fans out. Capped and failure-
    // tolerant: one section erroring (a teacher restricting access, say)
    // must not take down the whole payload. It starts as soon as the class
    // list is in, without waiting for grades, the inbox and the names
    // (the same first 12 classes adaptCourses keeps, in Schoology's order).
    const assignmentsBySection: Record<string, any[]> = {};
    // the zone Schoology's due times are in (the student's account), asked alongside everything else
    const shownIn = studentTimeZone(c), zoneP = schoologyZone(session, shownIn);
    const sectionsP = getSections(session.uid, session);
    // grade odds come with Averages Plus (with billing off every Plus perk is free); asked alongside everything else
    const oddsP: Promise<boolean> = !plusRequired(c.env as any) ? Promise.resolve(true) : hasPlusNow(c.env as any, session.uid, c.req.url).catch(() => false);
    // the grading terms' dates (kept a while), asked as soon as the classes say which terms they're in
    const periodsP = sectionsP.then((list) => { const ids = periodIdsOf(list, []); return ids.length > 1 ? periodInfo(ids, session) : new Map<string, any>(); }).catch(() => new Map<string, any>());
    const assignmentsP = sectionsP.then((list) =>
      Promise.all(
        sectionIds(list).slice(0, 12).map(async (id) => {
          try {
            const [items, discussions] = await Promise.all([
              getAssignments(id, session),
              getDiscussions(id, session).catch(() => []),
            ]);
            assignmentsBySection[id] = items.concat(discussionsAsWork(discussions));
          } catch (error) {
            console.error("bundle_assignments_failed", error instanceof SchoologyError ? error.status : "", error instanceof SchoologyError ? String(error.body ?? "").slice(0, 160) : String(error).slice(0, 160));
            assignmentsBySection[id] = [];
          }
        })
      )
    );
    assignmentsP.catch(() => {});
    const [sections, gradesRaw, inbox, recipients] = await Promise.all([
      sectionsP,
      getGrades(session.uid, session),
      getMessages("inbox", session).catch(() => null),
      getRecipients(session).catch(() => null),
    ]);

    // more than one grading term: which one it is now, and every class's grade in each (src/terms.ts). Teachers'
    // own copies of a term (the same days) are made one first, so every class files its work under the same term.
    let terms: { TERMS: Term[]; TERM: string } = { TERMS: [], TERM: "" };
    let grades = gradesRaw;
    let termAlias = new Map<string, string>();
    try {
      await periodsP;   // started early, so the lookup below is usually already kept
      const loaded = await loadTerms(gradesRaw, sections, (ids) => periodInfo(ids, session), Date.now(), await zoneP);   // today, where the student is
      grades = loaded.grades;
      termAlias = loaded.alias;
      terms = { TERMS: loaded.TERMS, TERM: loaded.TERM };
    } catch (error) {
      console.error("bundle_terms_failed", error instanceof Error ? error.message : String(error));
    }
    const odds = await oddsP;
    const { COURSES, HISTORY } = adaptCourses(sections, grades, { terms: terms.TERMS, term: terms.TERM, odds });
    await assignmentsP;
    if (termAlias.size) for (const id of Object.keys(assignmentsBySection)) assignmentsBySection[id] = aliasWork(assignmentsBySection[id], termAlias);

    const srcZone = await zoneP;
    const { OVERDUE, UPCOMING, TODAY } = adaptAssignments(assignmentsBySection, shownIn, Date.now(), srcZone, gradedExtra(grades));
    try {
      freshenUpdated(COURSES, grades, assignmentsBySection);
    } catch {
      /* the grade time stays */
    }
    try {
      console.log("assignment_types", assignmentTypesSeen(assignmentsBySection).join(","));
    } catch {
      /* logging never costs the student their grades */
    }
    // Names for the trend chart's points, from the lists just fetched (no extra calls).
    try {
      addHistoryTitles(HISTORY, assignmentsBySection, COURSES);
    } catch (error) {
      console.error("bundle_history_titles_failed", error instanceof Error ? error.message : String(error));
    }

    // The fetch already happened up in wave 1; this is just the mapping. It
    // keeps its own guard because adaptMessages walks a shape Schoology varies
    // by district, and a surprise there must not cost the student their
    // grades either.
    let MESSAGES: any[] = [];
    try {
      MESSAGES = inbox ? adaptMessages(inbox, namesFrom(recipients)) : [];
    } catch {
      MESSAGES = [];
    }

    const now = Date.now();
    let RECENT_GRADES: any[] = [];
    const GRADEBOOK: Record<string, unknown> = {};
    try {
      RECENT_GRADES = adaptRecentGrades(grades, assignmentsBySection, now);
      const gradesBySection = new Map(grades.map((g: any) => [String(g?.section_id ?? g?.id ?? ""), g]));
      for (const [courseId, assignments] of Object.entries(assignmentsBySection)) {
        GRADEBOOK[courseId] = adaptSchoologyGradebook({ categories: null, gradeEntry: gradesBySection.get(courseId), assignments, tz: srcZone });
      }
    } catch (error) {
      console.error("bundle_grades_failed", error instanceof Error ? error.message : String(error));
    }

    // ?since=<fp>: { unchanged: true } when nothing changed (src/fingerprint.ts)
    return answerUnlessSame(c, {
      generatedAt: new Date(now).toISOString(),
      COURSES,
      HISTORY,
      OVERDUE,
      UPCOMING,
      TODAY,
      MESSAGES,
      RECENT_GRADES,
      GRADEBOOK,
      TERMS: terms.TERMS,
      TERM: terms.TERM,
      PERIOD_NAMES: periodNames(grades),
      projectedGPA: computeProjectedGPA(COURSES),
      // "plus": grade odds weren't worked out because they need Averages Plus (the app offers it); "on": they're in COURSES
      ODDS: odds ? "on" : "plus",
    });
  } catch (error) {
    if (error instanceof SchoologyError) {
      // Schoology no longer takes this sign-in (the student removed Averages.io in Schoology, or the token ran out):
      // signed out, so they sign in again instead of seeing "couldn't load" until the session ends (
      // Schoology's Authentication docs: "If it failed with an HTTP Unauthorized, our token is no longer valid").
      if (error.status === 401 && !isDemo(session)) return schoologySignedOut(c);
      return c.json({ error: "schoology_error", status: error.status }, 502);
    }
    return c.json({ error: "unexpected_error" }, 500);
  }
});

app.get("/data/grades", requireSession, async (c) => {
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ COURSES: null, next: 0 });
  // Billing off: every Plus perk is free, this one included.
  let plus = !plusRequired(c.env as any);
  if (!plus) {
    try { plus = await hasPlusNow(c.env as any, session.uid, c.req.url); } catch { plus = false; }
  }
  try {
    const grades = await getGrades(session.uid, session);
    // the same current term as the bundle's, so a live check never swaps the class grade for another term's
    let terms: { TERMS: Term[]; TERM: string } = { TERMS: [], TERM: "" };
    let termGrades = grades;
    // only with more than one term: a school with one costs nothing extra here (teachers' copies made one, as in the bundle)
    if (periodIdsOf([], grades).length > 1) {
      try {
        const loaded = await loadTerms(grades, [], (ids) => periodInfo(ids, session), Date.now(), await schoologyZone(session, studentTimeZone(c)));
        terms = { TERMS: loaded.TERMS, TERM: loaded.TERM };
        termGrades = loaded.grades;
      } catch { /* one term, as before */ }
    }
    return c.json({ generatedAt: new Date().toISOString(), next: liveEvery(plus), COURSES: liveCourses(termGrades, terms) });
  } catch (error) {
    if (error instanceof SchoologyError) {
      return c.json({ error: "schoology_error", status: error.status, next: liveEvery(plus) }, 502);
    }
    return c.json({ error: "unexpected_error", next: liveEvery(plus) }, 500);
  }
});

/** Schoology ids are plain numbers; anything else never reaches a Schoology URL. */
const ID_RE = /^\d{1,20}$/;
/** Canva design ids are short letters/digits/_/- strings. */
const DESIGN_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const APP_ORIGIN = "https://app.averages.io";

/** Where a browser navigation should land: the real app, or the local one under `wrangler dev`. */
function appOrigin(requestUrl: string): string {
  return isLocalRequest(requestUrl) ? DEV_ORIGIN : APP_ORIGIN;
}

/**
 * The session for routes the browser NAVIGATES to (connect, callback, return): those answer with redirects, never a
 * JSON 401 page, so they don't use requireSession. The same session it gives, with what their school turned off.
 */
function sessionFrom(c: any): Promise<SessionData | null> {
  return openedSession(c);
}

/** An error code safe to hand to the app; anything unexpected becomes `fallback` (and is logged). */
function errorCode(error: unknown, fallback: string): string {
  // Errors from the Durable Object arrive over RPC as plain Errors whose
  // message may be prefixed with the original class ("CanvaError: canva_..."),
  // so the code is picked out rather than compared whole.
  const message = error instanceof Error ? error.message : String(error ?? "");
  const code = message.match(/\bcanva_[a-z_]+/)?.[0];
  if (code) return code;
  console.error(fallback, error);
  return fallback;
}

function canvaFailure(c: any, error: unknown, fallback = "canva_failed") {
  if (error instanceof SchoologyError) {
    if (error.status === 413) return c.json({ error: "file_too_large" }, 413);
    return c.json({ error: "schoology_error", status: error.status }, 502);
  }
  const code = errorCode(error, fallback);
  return c.json({ error: code }, statusForCode(code));
}

/** Demo and unconfigured checks shared by the JSON Canva routes. Returns a response to send, or null to continue. */
function canvaGuard(c: any) {
  if (isDemo(c.get("session"))) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(c.get("session"))) return c.json({ error: "incognito_mode" }, 403);
  if (!canvaConfigured(c.env)) return c.json({ error: "canva_not_configured" }, 503);
  return null;
}

/**
 * State-changing Canva calls must come from our own app: an allowed Origin
 * (when the browser sends one) and, for POSTs, a JSON body. JSON forces a
 * CORS preflight, so a plain form on some other page (even another
 * *.averages.io one, which SameSite=Lax would let through) can't fire them.
 * Returns a response to send, or null to continue.
 */
function notFromOurApp(c: any) {
  const origin = c.req.header("Origin");
  if (origin && !allowedOrigins(c.req.url).includes(origin)) return c.json({ error: "forbidden_origin" }, 403);
  if (c.req.method === "POST" && !(c.req.header("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
    return c.json({ error: "json_required" }, 415);
  }
  return null;
}

/** What the app sees of a draft (no Schoology or Canva URLs that outlive the page). */
function publicDraft(d: Draft, design?: { title: string; updatedAt: number; thumbnailUrl: string } | null) {
  return {
    designId: d.designId,
    title: (design?.title || d.title || d.sourceName).slice(0, 255),
    sourceName: d.sourceName,
    createdAt: d.createdAt,
    updatedAt: Math.max(d.updatedAt, design?.updatedAt ?? 0),
    thumbnailUrl: design?.thumbnailUrl ?? "",
  };
}

/**
 * One assignment's description and Attached Materials, for the assignment
 * page. Files come back with an id and name only; the download path stays on
 * the server.
 */
app.get("/data/assignment/locate", requireSession, async (c) => {
  const session = c.get("session");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const id = c.req.query("id") ?? "";
  c.header("Cache-Control", "private, no-store");
  const first = async (tries: Promise<{ section: string; title: string }>[]) => {
    const settled = await Promise.allSettled(tries);
    for (const r of settled) if (r.status === "fulfilled") return r.value;
    return null;
  };
  if (!ID_RE.test(id)) return c.json({ error: "bad_request" }, 400);
  try {
    const sections = await getSections(session.uid, session);
    const found = await first(
      sections
        .map((sec: any) => String(sec?.id ?? sec?.section_id ?? ""))
        .filter((sid: string) => ID_RE.test(sid))
        .map(async (sid: string) => {
          const raw: any = await schoologyGet(`/sections/${sid}/assignments/${id}`, session);
          return { section: sid, title: String(raw?.title ?? "").slice(0, 200) };
        })
    );
    return found ? c.json(found) : c.json({ error: "not_found" }, 404);
  } catch (error) {
    if (error instanceof SchoologyError) return c.json({ error: "schoology_error", status: error.status }, 502);
    return c.json({ error: "unexpected_error" }, 500);
  }
});

/** The longest an assignment's page waits on its grading period's name when the grades didn't have it. */
const PERIOD_WAIT_MS = 500;
app.get("/data/assignment", requireSession, async (c) => {
  const session = c.get("session");
  if (isDemo(session)) {
    return c.json({ error: "not_available_in_demo" }, 403);
  }
  const section = c.req.query("section") ?? "";
  const id = c.req.query("id") ?? "";
  if (!ID_RE.test(section) || !ID_RE.test(id)) {
    return c.json({ error: "bad_request" }, 400);
  }
  try {
    const discussion = c.req.query("type") === "discussion";
    const shownIn = studentTimeZone(c);
    const [raw, gradeSections, srcZone] = await Promise.all([
      discussion ? getDiscussion(section, id, session).then((d) => discussionsAsWork([d])[0] ?? { ...d, type: "discussion" }) : getAssignment(section, id, session),
      getSectionGrades(session.uid, section, session).catch(() => null),
      schoologyZone(session, shownIn),
    ]);
    c.header("Cache-Control", "private, no-store");
    let score: { earned: number; possible: number } | null = null;
    try {
      score = gradeSections ? assignmentScore(gradeSections, section, id) ?? (raw?.grade_item_id ? assignmentScore(gradeSections, section, String(raw.grade_item_id)) : null) : null;
    } catch {
      score = null;
    }
    // the assignment's own grading period, by name: from the grades just fetched (no extra call); else the kept
    // /gradingperiods lookup, waited on for at most PERIOD_WAIT_MS (it still finishes and is kept for the next load)
    const gp = periodNumber(raw?.grading_period);
    let gradingPeriod: { title: string; start: string; end: string } | null = null;
    if (gp && gp !== "0") {
      const fromGrades = periodTitleIn(gradeSections, section, gp);
      if (fromGrades) gradingPeriod = { title: fromGrades, start: "", end: "" };
      else {
        const lookup = periodInfo([gp], session).then((m) => periodSummary(m.get(gp))).catch(() => null);
        try { c.executionCtx.waitUntil(lookup); } catch { /* no execution context */ }
        gradingPeriod = await Promise.race([lookup, new Promise<null>((done) => setTimeout(() => done(null), PERIOD_WAIT_MS))]);
      }
    }
    return c.json({ ...adaptAssignmentDetail(raw, section, shownIn, srcZone), score, gradingPeriod });
  } catch (error) {
    if (error instanceof SchoologyError) {
      return c.json({ error: "schoology_error", status: error.status }, error.status === 404 ? 404 : 502);
    }
    return c.json({ error: "unexpected_error" }, 500);
  }
});

/**
 * Downloads one of an assignment's attached files (the assignment page's
 * Download button). The browser navigates here; the file is streamed straight
 * through from Schoology, never stored. Same rule as Edit in Canva: ids only
 * from the browser, the real download path is looked up on Schoology.
 */
app.get("/data/attachment", async (c) => {
  const session = await sessionFrom(c);
  if (!session) return c.json({ error: "not_authenticated" }, 401);
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const section = c.req.query("section") ?? "";
  const assignment = c.req.query("assignment") ?? "";
  const fileId = c.req.query("file") ?? "";
  const documentId = c.req.query("document") ?? "";
  const parentOk = (ID_RE.test(assignment) && documentId === "") || (ID_RE.test(documentId) && assignment === "");
  if (!ID_RE.test(section) || !ID_RE.test(fileId) || !parentOk) {
    return c.json({ error: "bad_request" }, 400);
  }
  try {
    const parent = assignment ? await getAssignment(section, assignment, session) : await getDocument(section, documentId, session);
    const file = findAttachment(parent, fileId);
    if (!file || !file.downloadPath) return c.json({ error: "file_not_found" }, 404);
    if (c.req.query("as") === "pdf") return await previewResponse(file, session);
    const upstream = await openAttachment(file.downloadPath, session);
    if (c.req.query("view") === "1") {
      const viewed = viewResponse(upstream, file.name);
      if (viewed) return viewed;
    }
    return downloadResponse(upstream, file.name);
  } catch (error) {
    if (error instanceof SchoologyError) return c.json({ error: "schoology_error", status: error.status }, 502);
    return c.json({ error: "unexpected_error" }, 500);
  }
});

app.get("/messages/file", async (c) => {
  const session = await sessionFrom(c);
  if (!session) return c.json({ error: "not_authenticated" }, 401);
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const thread = c.req.query("thread") ?? "";
  const fileId = c.req.query("file") ?? "";
  if (!ID_RE.test(thread) || !ID_RE.test(fileId)) return c.json({ error: "bad_request" }, 400);
  try {
    const rows = await getThread(thread, session, { keepUnread: true });
    const file = rows ? findMessageFile(rows, fileId) : null;
    if (!file) return c.json({ error: "file_not_found" }, 404);
    const upstream = await openAttachment(file.downloadPath, session);
    if (c.req.query("view") === "1") {
      const viewed = viewResponse(upstream, file.name);
      if (viewed) return viewed;
    }
    return downloadResponse(upstream, file.name);
  } catch (error) {
    if (error instanceof SchoologyError) return c.json({ error: "schoology_error", status: error.status }, 502);
    return c.json({ error: "unexpected_error" }, 500);
  }
});

/**
 * File types a browser shows by itself, by file extension (Schoology often
 * says application/octet-stream). Deliberately no HTML, SVG, XML or anything
 * else that can run script: those would run on api.averages.io, next to the
 * session cookie, so they always download.
 */
export const VIEWABLE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain; charset=utf-8",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** The type to show a file inline as, or null when it should download. */
export function viewableType(name: string): string | null {
  const ext = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || ""))?.[1]?.toLowerCase() ?? "";
  return Object.prototype.hasOwnProperty.call(VIEWABLE_TYPES, ext) ? VIEWABLE_TYPES[ext] : null;
}

function viewResponse(upstream: Response, name: string): Response | null {
  const type = viewableType(name);
  if (!type) return null;
  const { ascii, utf8Name } = dispositionNames(name);
  const headers = new Headers({
    "Content-Type": type,
    "Content-Disposition": `inline; filename="${ascii}"; filename*=UTF-8''${utf8Name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  });
  // a PDF's own title ("Untitled", very often) would name the tab: it's taken out so the file's name shows (src/pdfTitle.ts).
  // The length then changes, so none is sent.
  if (type === "application/pdf" && upstream.body) return new Response(withoutPdfTitle(upstream.body), { status: 200, headers });
  const length = upstream.headers.get("Content-Length");
  if (length) headers.set("Content-Length", length);
  return new Response(upstream.body, { status: 200, headers });
}

/**
 * `?as=pdf`: Schoology's PDF copy of the file (pdfPreviewPath in adapt.ts), shown inline under the
 * file's own name with ".pdf", so the Files page can draw a Word, PowerPoint or Excel file's first
 * page. 404 no_preview when Schoology has no copy.
 */
async function previewResponse(file: { name: string; previewPath: string }, session: SessionData): Promise<Response> {
  if (!file.previewPath) return Response.json({ error: "no_preview" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const upstream = await openAttachment(file.previewPath, session);
  const base = file.name.replace(/\.[a-z0-9]{1,8}$/i, "") || "Preview";
  return viewResponse(upstream, `${base}.pdf`)!;
}

/** The two forms of a file name for Content-Disposition: plain ASCII, and RFC 5987 UTF-8. */
function dispositionNames(name: string): { ascii: string; utf8Name: string } {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  let utf8Name: string;
  try {
    utf8Name = encodeURIComponent(name).replace(/['()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
  } catch {
    utf8Name = encodeURIComponent(ascii); // a lone surrogate can't be encoded; the ASCII name still works
  }
  return { ascii, utf8Name };
}

function downloadResponse(upstream: Response, name: string): Response {
  // RFC 5987 filename*, plus a plain ASCII fallback, so any name downloads under its real title.
  const { ascii, utf8Name } = dispositionNames(name);
  const headers = new Headers({
    "Content-Type": upstream.headers.get("Content-Type") || "application/octet-stream",
    "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${utf8Name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const length = upstream.headers.get("Content-Length");
  if (length) headers.set("Content-Length", length);
  return new Response(upstream.body, { status: 200, headers });
}

app.get("/data/files", async (c) => {
  const session = await sessionFrom(c);
  if (!session) return c.json({ error: "not_authenticated" }, 401);
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  c.header("Cache-Control", "private, no-store");
  try {
    const { COURSES } = adaptCourses(await getSections(session.uid, session), []);
    // ?course=<id>: only that class's files (a class page needs no others), still only one of the student's own classes
    const one = c.req.query("course") ?? "";
    const courses = COURSES.filter((course) => !one || String(course.id) === one).slice(0, 12).map((course) => ({ id: course.id, name: course.name, color: course.color }));
    const bySection: Record<string, { documents: any[] | null; assignments: any[] | null }> = {};
    let next = 0;
    const worker = async () => {
      while (next < courses.length) {
        const course = courses[next++];
        const [documents, assignments, root] = await Promise.all([
          getDocuments(course.id, session).catch(() => null),
          getAssignmentsWithAttachments(course.id, session).catch(() => null),
          getFolder(course.id, "0", session).catch(() => null),
        ]);
        bySection[course.id] = { documents, assignments };
        if (root) for (const f of parseFolder(root).folders) folders.push({ ...f, course: course.id });
      }
    };
    const folders: { id: string; title: string; color: string; course: string }[] = [];
    await Promise.all(Array.from({ length: Math.min(4, courses.length) }, worker));
    const { files, partial } = adaptCourseFiles(bySection);
    // each file whose first page can be drawn gets a pass for it, so drawing it is one Schoology request (GET /data/preview)
    const sources = previewSources(bySection);
    if (c.env.SESSION_SECRET) await Promise.all(files.map(async (f) => {
      const src = sources.get(`${f.kind}:${f.parent}:${f.id}`);
      if (src) f.t = await sealValue({ u: session.uid, p: src.path, z: src.size }, c.env.SESSION_SECRET, PREVIEW_PURPOSE, PREVIEW_PASS_SECONDS);
    }));
    return c.json({ courses, files, folders, partial });
  } catch (error) {
    if (error instanceof SchoologyError) return c.json({ error: "schoology_error", status: error.status }, 502);
    return c.json({ error: "unexpected_error" }, 500);
  }
});

/** A file preview pass (GET /data/files hands them out): whose it is, the PDF to read, its size. Lasts 6 hours. */
const PREVIEW_PURPOSE = "file-preview";
const PREVIEW_PASS_SECONDS = 6 * 60 * 60;

/**
 * A class file's first page, to draw its little picture: the PDF its pass names (the file itself, or Schoology's PDF
 * copy of it), read straight from Schoology. One request, not two: the pass already says where the file is, so its
 * assignment or document isn't read again. Its own rate limit ("previews"), so pictures never use up the one grades and
 * assignments need. When Schoology says to slow down, the app is told how long to wait (Retry-After).
 */
app.get("/data/preview", async (c) => {
  const session = await sessionFrom(c);
  if (!session) return c.json({ error: "not_authenticated" }, 401);
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  c.header("Cache-Control", "private, no-store");
  const token = c.req.query("t") ?? "";
  if (!token || token.length > 2000 || !c.env.SESSION_SECRET) return c.json({ error: "bad_request" }, 400);
  const pass = await openValue(token, c.env.SESSION_SECRET, PREVIEW_PURPOSE) as { u?: unknown; p?: unknown; z?: unknown } | null;
  if (!pass || pass.u !== session.uid || typeof pass.p !== "string") return c.json({ error: "bad_pass" }, 403);
  if (Number(pass.z) > PREVIEW_MAX_BYTES) return c.json({ error: "too_big" }, 413);
  try {
    const upstream = await openAttachment(pass.p, session);
    return viewResponse(upstream, "preview.pdf") ?? c.json({ error: "no_preview" }, 404);
  } catch (error) {
    if (error instanceof SchoologyError) {
      if (error.status === 429) {
        const wait = Math.max(1, Math.min(120, Math.ceil((error.retryAfterMs ?? 10000) / 1000)));
        return c.json({ error: "schoology_busy" }, 429, { "Retry-After": String(wait) });
      }
      return c.json({ error: "schoology_error", status: error.status }, 502);
    }
    return c.json({ error: "unexpected_error" }, 500);
  }
});

/** Runs `fn` on every item, at most `limit` at once (Schoology's rate limit is unpublished). */
async function eachAtMost<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await fn(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

app.get("/data/submissions", async (c) => {
  const session = await sessionFrom(c);
  if (!session) return c.json({ error: "not_authenticated" }, 401);
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  c.header("Cache-Control", "private, no-store");
  const forList = c.req.query("for");
  const postedList = c.req.query("posted");
  if (typeof forList === "string" || typeof postedList === "string") {
    const pairsOf = (v: string | undefined, most: number) => [...new Set(String(v ?? "").split(",").map((x) => x.trim()).filter(Boolean))].slice(0, most)
      .map((x) => x.split(":")).filter((p) => p.length === 2 && ID_RE.test(p[0]) && ID_RE.test(p[1]));
    // at most 20 (the app asks for 20: Home's overdue list can be that long)
    const pairs = pairsOf(forList, 20);
    // ?posted=section:discussion,...: which of these discussions the student has posted in (at most 10)
    const discussions = pairsOf(postedList, 10);
    const posted: string[] = [];
    const postedP = eachAtMost(discussions, 4, async ([section, id]) => {
      try {
        if (await postedInDiscussion(section, id, session.uid, session)) posted.push(`${section}:${id}`);
      } catch { /* not readable: left as it was */ }
    });
    const found: SubmittedFile[] = [];
    // each one's newest turn-in, files or not: when, and whether Schoology marked it late
    const turnins: { course: string; assignment: string; at: number; late: boolean }[] = [];
    let partial = false;
    await eachAtMost(pairs, 5, async ([course, id]) => {
      try {
        const history = await getHistory(session, course, id, session.uid);
        found.push(...submittedFiles(history, session.uid, { course, id, title: "" }));
        const newest = adaptHistory(history, session.uid, "UTC").find((r) => !r.draft);
        if (newest) turnins.push({ course, assignment: id, at: newest.created, late: newest.late });
      } catch (error) {
        if (error instanceof SchoologyError && error.status === 404) return;
        partial = true;
      }
    });
    await postedP;
    const { files, cut } = newestSubmittedFiles(found);
    return c.json({ platform: "schoology", courses: [], files, posted, turnins, partial: partial || cut });
  }
  try {
    const { COURSES } = adaptCourses(await getSections(session.uid, session), []);
    const courses = COURSES.slice(0, 12).map((course) => ({ id: course.id, name: course.name, color: course.color }));
    const bySection: Record<string, any[] | null> = {};
    await eachAtMost(courses, 4, async (course) => {
      bySection[course.id] = ID_RE.test(course.id) ? await getAssignments(course.id, session).catch(() => null) : null;
    });
    // A class that didn't answer, or a full page (Schoology may have more than it sent).
    let partial = Object.values(bySection).some((list) => !list || list.length >= 200);

    const candidates = turnInAssignments(bySection);
    const room = Math.max(0, Math.min(MAX_SUBMISSION_ASSIGNMENTS, SUBMISSION_CALL_BUDGET - 1 - courses.length));
    if (candidates.length > room) partial = true;
    const found: SubmittedFile[] = [];
    await eachAtMost(candidates.slice(0, room), 6, async (assignment) => {
      try {
        const raw = await getHistory(session, assignment.course, assignment.id, session.uid);
        found.push(...submittedFiles(raw, session.uid, assignment));
      } catch (error) {
        // Nothing turned in can come back as a 404 (as in /submit/history): not a failure.
        if (error instanceof SchoologyError && error.status === 404) return;
        partial = true;
      }
    });
    const { files, cut } = newestSubmittedFiles(found);
    return c.json({ platform: "schoology", courses, files, partial: partial || cut });
  } catch (error) {
    if (error instanceof SchoologyError) return c.json({ error: "schoology_error", status: error.status }, 502);
    return c.json({ error: "unexpected_error" }, 500);
  }
});

app.get("/data/submission-file", async (c) => {
  const session = await sessionFrom(c);
  if (!session) return c.json({ error: "not_authenticated" }, 401);
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const section = c.req.query("section") ?? "";
  const assignment = c.req.query("assignment") ?? "";
  const revision = c.req.query("revision") ?? "";
  const fileId = c.req.query("file") ?? "";
  if (![section, assignment, revision, fileId].every((id) => ID_RE.test(id))) {
    return c.json({ error: "bad_request" }, 400);
  }
  try {
    let history: unknown;
    try {
      history = await getHistory(session, section, assignment, session.uid);
    } catch (error) {
      // Nothing turned in (or no such assignment for this student).
      if (error instanceof SchoologyError && error.status === 404) return c.json({ error: "not_found" }, 404);
      throw error;
    }
    const file = findSubmittedFile(history, session.uid, revision, fileId);
    if (!file || !file.downloadPath) return c.json({ error: "not_found" }, 404);
    if (c.req.query("as") === "pdf") return await previewResponse(file, session);
    const upstream = await openAttachment(file.downloadPath, session);
    if (c.req.query("view") === "1") {
      const viewed = viewResponse(upstream, file.name);
      if (viewed) return viewed;
    }
    return downloadResponse(upstream, file.name);
  } catch (error) {
    if (error instanceof SchoologyError) return c.json({ error: "schoology_error", status: error.status }, 502);
    return c.json({ error: "unexpected_error" }, 500);
  }
});

app.get("/config/schools", (c) => {
  const schools = schoolsFor(c.req.query("lms"));
  if (!schools) return c.json({ error: "bad_request" }, 400);
  // Short, so a newly added school shows up within minutes.
  c.header("Cache-Control", "public, max-age=300");
  return c.json({ schools });
});

app.get("/config/cloud", (c) => {
  c.header("Cache-Control", schoolOff(c.env, "drive") ? "private, no-store" : "public, max-age=60");
  c.header("Vary", "Cookie");
  const cfg = cloudConfig(c.env);
  // A switched-off integration looks unconfigured to older pages too.
  if (!featureOn(c.env, "drive-integration")) cfg.google = null;
  if (!featureOn(c.env, "onedrive-integration")) cfg.microsoft = null;
  return c.json(cfg);
});

/** A Schoology user's school and building ids (users/me), as kept in the session (`si`). */
export function schoolIdsOf(me: any): string[] {
  return [...new Set([me?.school_id, me?.building_id].map((x) => String(x ?? "")).filter((x) => /^\d{1,20}$/.test(x)))];
}
/**
 * The Averages.io school's Schoology school id(s): AVERAGES_SCHOOL_IDS, else UNLIMITED_ASK_SCHOOLS (the same school,
 * already set in the dashboard for Ask A.I.). Comma separated digits.
 */
export function averagesSchoolIds(env: { AVERAGES_SCHOOL_IDS?: string; UNLIMITED_ASK_SCHOOLS?: string }): string[] {
  const raw = String(env?.AVERAGES_SCHOOL_IDS ?? "").trim() || String(env?.UNLIMITED_ASK_SCHOOLS ?? "");
  return raw.split(",").map((x) => x.trim()).filter((x) => /^\d{1,20}$/.test(x));
}
/**
 * The Averages.io school: who gets a SCHOOL_WHEN_OFF switch while it's off, and Fullscreen while FULLSCREEN_PUBLIC
 * is "0". Not demo.
 *   - With the school's ids set: a student Schoology places in one of them (school_id or building_id, kept in the
 *     session at sign-in). Many schools sign in at app.schoology.com, so the address alone can't say.
 *   - Sessions from before the ids were kept (no `si`: they run out within 15 days), the reviewer's and API-key
 *     sign-ins, or no ids set: the old rule, by the address signed in through (app.schoology.com, FULLSCREEN_SCHOOLS),
 *     and sessions with no address at all (API keys, the reviewer) count.
 */
export function fullscreenTester(session: SessionData | null, env: { AVERAGES_SCHOOL_IDS?: string; UNLIMITED_ASK_SCHOOLS?: string; FULLSCREEN_SCHOOLS?: string } = {}): boolean {
  if (!session || isDemo(session)) return false;
  const ids = averagesSchoolIds(env);
  if (ids.length && Array.isArray(session.si)) return session.si.some((id) => ids.includes(String(id)));
  if (typeof session.sd !== "string") return true;
  const testers = ["app.schoology.com", "www.schoology.com", "schoology.com", ...String(env?.FULLSCREEN_SCHOOLS ?? "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean)];
  return testers.includes(session.sd.toLowerCase());
}
/**
 * A student of the beta school: who sees something new before everyone does (Blueprints). BETA_SCHOOL holds its
 * Schoology school id (or several, comma separated), and nothing else counts: not the address signed in through, and
 * not the ids fullscreenTester uses. Unset, or a sign-in without a school id (an API key), is nobody.
 */
export function betaStudent(session: SessionData | null, env: { BETA_SCHOOL?: string } = {}): boolean {
  if (!session || isDemo(session) || !Array.isArray(session.si)) return false;
  const ids = String(env?.BETA_SCHOOL ?? "").split(",").map((x) => x.trim()).filter((x) => /^\d{1,20}$/.test(x));
  return session.si.some((id) => ids.includes(String(id)));
}
/** A SCHOOL_WHEN_OFF switch ("server-translate", "ai-search", "ai-ask", "webmcp"): on = every student; off = only the Averages.io school (fullscreenTester). */
export function schoolFeature(env: any, key: FeatureKey, session: SessionData | null): boolean {
  if (SWITCHES.some((k) => FLAGS_OF[k].includes(key) && schoolOff(env, k))) return false;   // their school turned it off
  if (key === "blueprints") return featureOn(env, key) || betaStudent(session, env);
  return featureOn(env, key) || fullscreenTester(session, env);
}
export function serverTranslateFor(env: any, session: SessionData | null): boolean {
  return schoolFeature(env, "server-translate", session);
}
export function fullscreenPublic(env: { FULLSCREEN_PUBLIC?: string }): boolean {
  return String(env.FULLSCREEN_PUBLIC ?? "1").trim() !== "0";
}

app.get("/config/features", async (c) => {
  const features = Object.fromEntries(FEATURE_KEYS.map((k) => [k, featureOn(c.env, k)])) as Features;
  const everyone = !plusRequired(c.env as any);
  if (everyone) for (const k of FEATURE_KEYS) if (!features[k] && earlyKey(c.env, k)) features[k] = true;
  const msg = typeof c.env.MAINTENANCE_MESSAGE === "string" ? c.env.MAINTENANCE_MESSAGE.trim().slice(0, 300) : "";
  // the switch's message wins; else what the 15-minute check found down (src/health.ts)
  const downList = featureOn(c.env, "maintenance-banner") ? [] : downNow(await readHealth(c.env as any, isLocalRequest(c.req.url)), Date.now());
  // Fullscreen only for testers until FULLSCREEN_PUBLIC is "1": then the answer depends on who's asking.
  const fsPerStudent = !fullscreenPublic(c.env) && features.fullscreen;
  // Server translation, A.I. search and Windowed themes while their switch is off: only the Averages.io school.
  const schoolKeys = SCHOOL_WHEN_OFF.filter((k) => !features[k]);
  const trPerStudent = schoolKeys.length > 0;
  const signedIn = await sessionFrom(c), bySchool = Array.isArray(signedIn?.off) && signedIn!.off!.length > 0;
  const perStudent = fsPerStudent || trPerStudent || !!signedIn;
  const who = signedIn;
  if (fsPerStudent) features.fullscreen = fullscreenTester(who, c.env as any);
  for (const k of schoolKeys) features[k] = schoolFeature(c.env, k, who);
  // an outage is told to everyone, whether or not they use the part that is down
  const auto = healthMessage(downList);
  // Fullscreen's answer is never kept (it decides a redirect); the per-school ones alone can be, in this browser only.
  c.header("Cache-Control", fsPerStudent ? "private, no-store" : perStudent ? "private, max-age=30" : "public, max-age=30");
  if (perStudent) c.header("Vary", "Cookie");
  return c.json({
    features,
    // off because of the student's school: the app says "Turned off by your school"
    ...(bySchool ? { school: signedIn!.off } : {}),
    early: FEATURE_KEYS.filter((k) => !features[k] && earlyKey(c.env, k)),
    maintenance: featureOn(c.env, "maintenance-banner") ? { message: msg || "Averages.io is experiencing degraded performance right now. Some things may be slow or not work." } : auto ? { message: auto, automatic: true } : null,
  });
});

/**
 * Drives Settings › Integrations' "Connected / Not connected" line, which
 * Canva's review requires (along with a Disconnect button).
 */
app.get("/canva/status", requireSession, async (c) => {
  if (isDemo(c.get("session"))) return c.json({ error: "not_available_in_demo" }, 403);
  c.header("Cache-Control", "private, no-store");
  if (isIncognito(c.get("session"))) return c.json({ configured: canvaConfigured(c.env), connected: false, name: "", incognito: true });
  if (!canvaConfigured(c.env)) return c.json({ configured: false, connected: false, name: "" });
  try {
    const store = canvaStore(c.env, c.get("session").uid, c.req.url);
    const status = await store.status(c.get("session").uid);
    // A connection made before a scope was asked for lacks it: that part says "reconnect" (pictures need asset:write)
    let turnIn: "off" | "ready" | "reconnect" = "off";
    let folders: "off" | "ready" | "reconnect" = "off";
    let pictures: "off" | "ready" | "reconnect" = "off";
    if (status.connected) {
      const granted = await store.grantedScopes(c.get("session").uid).catch(() => null);
      const has = (scope: string) => !granted || granted.includes(scope);
      turnIn = has(EXPORT_SCOPE) ? "ready" : "reconnect";
      folders = has(FOLDER_READ_SCOPE) && has(FOLDER_WRITE_SCOPE) ? "ready" : "reconnect";
      pictures = has(ASSET_WRITE_SCOPE) && has("asset:read") ? "ready" : "reconnect";
    }
    return c.json({ configured: true, ...status, turnIn, folders, pictures });
  } catch (error) {
    return canvaFailure(c, error, "canva_status_failed");
  }
});

/** Starts connecting: the browser navigates here and is sent on to Canva's consent screen. */
app.get("/canva/connect", async (c) => {
  const origin = appOrigin(c.req.url);
  const session = await sessionFrom(c);
  if (!session || isDemo(session)) return c.redirect(`${origin}/`);
  if (isIncognito(session)) return c.redirect(`${origin}/settings?canva=incognito`);
  const returnTo = safeAppPath(c.req.query("return_to"), "/settings");
  try {
    return c.redirect(await canvaStore(c.env, session.uid, c.req.url).beginConnect(returnTo));
  } catch (error) {
    errorCode(error, "canva_connect_failed");
    return c.redirect(`${origin}${withQuery(returnTo, "canva", "failed")}`);
  }
});

/** Canva sends the student back here with ?code&state (or ?error when they cancel). */
app.get("/canva/callback", async (c) => {
  const origin = appOrigin(c.req.url);
  const session = await sessionFrom(c);
  if (!session || isDemo(session)) return c.redirect(`${origin}/`);
  if (isIncognito(session)) return c.redirect(`${origin}/settings?canva=incognito`);
  const store = canvaStore(c.env, session.uid, c.req.url);
  const state = c.req.query("state") ?? "";
  const startedFrom = (consume = false) => store.connectReturn(state, consume).catch(() => "/settings");
  if (c.req.query("error")) return c.redirect(`${origin}${withQuery(await startedFrom(true), "canva", "cancelled")}`);
  const back = await startedFrom();
  try {
    const returnTo = await store.finishConnect(session.uid, state, c.req.query("code") ?? "");
    noteActive(c, session, true);
    return c.redirect(`${origin}${withQuery(safeAppPath(returnTo, "/settings"), "canva", "connected")}`);
  } catch (error) {
    errorCode(error, "canva_callback_failed");
    return c.redirect(`${origin}${withQuery(back, "canva", "failed")}`);
  }
});

/** Disconnect: forgets the tokens and the drafts list. Designs stay in the student's Canva. */
app.delete("/canva/connection", requireSession, async (c) => {
  if (isDemo(c.get("session"))) return c.json({ error: "not_available_in_demo" }, 403);
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  try {
    await canvaStore(c.env, c.get("session").uid, c.req.url).disconnect(c.get("session").uid);
    return c.json({ ok: true });
  } catch (error) {
    return canvaFailure(c, error, "canva_disconnect_failed");
  }
});

/**
 * Edit in Canva: imports one of the assignment's attached files into the
 * student's Canva, records it as a draft, and answers with the editor URL
 * (carrying a Return key). The browser sends ids only; the Worker re-reads the
 * assignment from Schoology and downloads that file itself.
 *
 * A file already in Drafts is reopened instead of imported again: Canva
 * refuses a second import of the same file anyway (duplicate_import).
 */
app.post("/canva/edit", requireSession, async (c) => {
  const blocked = canvaGuard(c) ?? notFromOurApp(c);
  if (blocked) return blocked;
  const session = c.get("session");

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }
  const section = String(body?.section ?? "");
  const assignment = String(body?.assignment ?? "");
  const fileId = String(body?.fileId ?? "");
  if (!ID_RE.test(section) || !ID_RE.test(assignment) || !ID_RE.test(fileId)) {
    return c.json({ error: "bad_request" }, 400);
  }
  const returnTo = safeAppPath(body?.returnTo, "/assignments");
  const store = canvaStore(c.env, session.uid, c.req.url);

  /** Records `design` as this file's draft and answers with its editor link. */
  const answer = async (design: DesignInfo, sourceName: string, existing: Draft | null, reused: boolean) => {
    const now = Date.now();
    const draft: Draft = existing ?? {
      designId: design.id,
      title: design.title || importTitle(sourceName),
      sourceName,
      fileId,
      section,
      assignment,
      createdAt: now,
      updatedAt: now,
    };
    if (!existing) await store.addDraft(draft);
    await store.rememberImport(section, assignment, fileId, design.id);
    const key = await store.saveReturn({ designId: design.id, returnTo });
    return c.json({ editUrl: editUrlWithCorrelation(design.editUrl, key), draft: publicDraft(draft, design), reused });
  };

  try {
    const token = await store.accessToken(session.uid);

    // Already made a design from this file? Reopen it: Canva refuses to import
    // the same file twice anyway. (Remembered even after its draft is deleted.)
    const existing = await store.findDraftForFile(section, assignment, fileId);
    const knownId = existing?.designId ?? (await store.importedDesign(section, assignment, fileId));
    if (knownId) {
      const design = await getDesign(token, knownId);
      if (design) return answer(design, existing?.sourceName ?? design.title, existing, true);
      // Deleted in Canva, expired unedited, or another Canva account: start over.
      if (existing) await store.removeDraft(existing.designId);
    }

    const raw = await getAssignment(section, assignment, session);
    const file = findAttachment(raw, fileId);
    if (!file || !file.downloadPath) return c.json({ error: "file_not_found" }, 404);
    if (file.size > MAX_IMPORT_BYTES) return c.json({ error: "file_too_large" }, 413);

    const { bytes, contentType } = await downloadAttachment(file.downloadPath, session, MAX_IMPORT_BYTES);
    let design: DesignInfo | null;
    try {
      design = (await importFile(token, file.name, bytes, mimeForName(file.name) ?? (contentType || undefined)))[0] ?? null;
    } catch (error) {
      // Imported before and we lost track of it (e.g. after a disconnect):
      // find the student's own design with that title instead.
      if (!(error instanceof Error && error.message.includes("canva_duplicate_import"))) throw error;
      design = await findDesignByTitle(token, importTitle(file.name));
      if (!design) throw error;
    }
    if (!design) return c.json({ error: "canva_import_failed" }, 422);
    return answer(design, file.name, null, false);
  } catch (error) {
    return canvaFailure(c, error, "canva_edit_failed");
  }
});

/**
 * Save to > Canva, one file a request (the page sends them one after another): a picture goes to the student's
 * Canva uploads (asset API), anything else is imported as a design. Right away, like Edit in Canva.
 * Body: { section, kind: "assignment" | "document", parent, file }.
 */
/**
 * Files what Save to Canva just made (a picture's asset, or imported designs) in the student's Averages.io folder,
 * making the folder when it isn't there. Best effort: without folder permission, or when Canva won't move it, the
 * item stays where Canva put it (uploads, or the top level) and this answers null.
 */
async function fileInAppFolder(store: ReturnType<typeof canvaStore>, uid: string, itemIds: string[]): Promise<string | null> {
  if (!itemIds.length) return null;
  try {
    await store.accessTokenWithScope(uid, FOLDER_READ_SCOPE);
    const token = await store.accessTokenWithScope(uid, FOLDER_WRITE_SCOPE);
    const folder = await appFolder(token);
    for (const id of itemIds) await moveItem(token, id, folder);
    return folder;
  } catch (error) {
    console.error("canva_app_folder_failed", error instanceof Error ? error.message : String(error));
    return null;
  }
}

app.post("/canva/save", requireSession, async (c) => {
  const blocked = canvaGuard(c) ?? notFromOurApp(c);
  if (blocked) return blocked;
  const session = c.get("session");
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }
  // A course material ({ section, kind: assignment | document, parent, file }) or a file the student turned in
  // ({ section, kind: submission, parent: the assignment, revision, file }).
  const turned = body && typeof body === "object" && body.kind === "submission";
  const one = turned
    ? ([body.section, body.parent, body.revision, body.file].every((id) => typeof id === "string" && ID_RE.test(id)) ? body as { section: string; parent: string; revision: string; file: string } : null)
    : parseSaveFile(body);
  if (!one) return c.json({ error: "bad_request" }, 400);
  const store = canvaStore(c.env, session.uid, c.req.url);
  try {
    let file: { name: string; downloadPath: string; size: number } | null;
    if (turned) {
      const s = one as { section: string; parent: string; revision: string; file: string };
      let history: unknown;
      try {
        history = await getHistory(session, s.section, s.parent, session.uid);
      } catch (error) {
        if (error instanceof SchoologyError && error.status === 404) return c.json({ error: "file_not_found" }, 404);
        throw error;
      }
      file = findSubmittedFile(history, session.uid, s.revision, s.file);
    } else {
      const m = one as { section: string; kind: string; parent: string; file: string };
      const raw = m.kind === "assignment" ? await getAssignment(m.section, m.parent, session) : await getDocument(m.section, m.parent, session);
      file = findAttachment(raw, m.file);
    }
    if (!file || !file.downloadPath) return c.json({ error: "file_not_found" }, 404);
    if (file.size > MAX_IMPORT_BYTES) return c.json({ error: "file_too_large", name: file.name }, 413);
    if (isCanvaAsset(file.name)) {
      const token = await store.accessTokenWithScope(session.uid, ASSET_WRITE_SCOPE);
      const { bytes } = await downloadAttachment(file.downloadPath, session, MAX_IMPORT_BYTES);
      const asset = await uploadAsset(token, file.name, bytes);
      const folder = await fileInAppFolder(store, session.uid, [asset.id]);
      return c.json({ saved: "upload", name: file.name, ...(folder ? { folder } : {}) });
    }
    const token = await store.accessToken(session.uid);
    const { bytes, contentType } = await downloadAttachment(file.downloadPath, session, MAX_IMPORT_BYTES);
    let designs: DesignInfo[];
    try {
      designs = await importFile(token, file.name, bytes, mimeForName(file.name) ?? (contentType || undefined));
    } catch (error) {
      // Saved before (here, Edit in Canva, or a folder): it's already in their Canva.
      if (!(error instanceof Error && error.message.includes("canva_duplicate_import"))) throw error;
      const found = await findDesignByTitle(token, importTitle(file.name));
      if (!found) throw error;
      designs = [found];
    }
    if (!designs.length) return c.json({ error: "canva_import_failed", name: file.name }, 422);
    const folder = await fileInAppFolder(store, session.uid, designs.map((d) => d.id));
    return c.json({ saved: "design", name: file.name, designs: designs.length, ...(folder ? { folder } : {}) });
  } catch (error) {
    return canvaFailure(c, error, "canva_save_failed");
  }
});

/**
 * Reopen a design (a draft, or one from the Files tab) with a fresh Return
 * key, so Canva's Return button comes back to the page it was opened from.
 */
app.post("/canva/designs/:id/open", requireSession, async (c) => {
  const blocked = canvaGuard(c) ?? notFromOurApp(c);
  if (blocked) return blocked;
  const session = c.get("session");
  const designId = c.req.param("id");
  if (!DESIGN_ID_RE.test(designId)) return c.json({ error: "bad_request" }, 400);
  let body: any = {};
  try {
    body = await c.req.json();
  } catch {
    /* returnTo is optional */
  }
  const store = canvaStore(c.env, session.uid, c.req.url);
  try {
    const token = await store.accessToken(session.uid);
    const design = await getDesign(token, designId);
    if (!design) {
      await store.removeDraft(designId);
      return c.json({ error: "canva_design_gone" }, 404);
    }
    const key = await store.saveReturn({ designId, returnTo: safeAppPath(body?.returnTo, "/files") });
    return c.json({ editUrl: editUrlWithCorrelation(design.editUrl, key) });
  } catch (error) {
    return canvaFailure(c, error, "canva_open_failed");
  }
});

/**
 * Where Canva's Return button lands (?correlation_jwt=...). The JWT is checked
 * (signature, audience, type, expiry), the Return key is looked up in this
 * student's own storage, and they're sent back to the page they came from.
 */
app.get("/canva/return", async (c) => {
  const origin = appOrigin(c.req.url);
  const session = await sessionFrom(c);
  if (!session || isDemo(session)) return c.redirect(`${origin}/`);
  try {
    const { designId, correlationState } = await verifyReturnJwt(c.env, c.req.query("correlation_jwt") ?? "");
    const store = canvaStore(c.env, session.uid, c.req.url);
    const ctx = await store.takeReturn(correlationState);
    if (!ctx || ctx.designId !== designId) return c.redirect(`${origin}/home?canva=returned`);
    await store.touchDraft(designId);
    return c.redirect(`${origin}${withQuery(safeAppPath(ctx.returnTo, "/home"), "canva", "saved")}`);
  } catch (error) {
    // An unverifiable JWT is hostile input, not a bug: note it and send them home.
    errorCode(error, "canva_return_failed");
    return c.redirect(`${origin}/home?canva=bad_return`);
  }
});

/**
 * One assignment's drafts, refreshed from Canva (titles, edit times). Designs
 * deleted in Canva drop off. With no section and assignment: the newest 20 of
 * every assignment, each with its section and assignment (Home's Drafts card,
 * one call instead of one per assignment).
 */
app.get("/canva/drafts", requireSession, async (c) => {
  const blocked = canvaGuard(c);
  if (blocked) return blocked;
  const session = c.get("session");
  const section = c.req.query("section") ?? "";
  const assignment = c.req.query("assignment") ?? "";
  const every = !section && !assignment;
  if (!every && (!ID_RE.test(section) || !ID_RE.test(assignment))) return c.json({ error: "bad_request" }, 400);
  c.header("Cache-Control", "private, no-store"); // thumbnails expire after 15 minutes
  const store = canvaStore(c.env, session.uid, c.req.url);
  try {
    const { connected } = await store.status(session.uid);
    if (!connected) return c.json({ connected: false, drafts: [] });
    const token = await store.accessToken(session.uid);
    const drafts = (every ? (await store.allDrafts()).sort((x, y) => y.updatedAt - x.updatedAt) : await store.listDrafts(section, assignment)).slice(0, 20);
    const out: (ReturnType<typeof publicDraft> & { section?: string; assignment?: string })[] = [];
    await Promise.all(
      drafts.map(async (d) => {
        let design;
        try {
          design = await getDesign(token, d.designId);
        } catch {
          design = undefined; // Canva hiccup: still show the draft with what we know
        }
        if (design === null) {
          await store.removeDraft(d.designId);
          return;
        }
        out.push(every ? { ...publicDraft(d, design), section: d.section, assignment: d.assignment } : publicDraft(d, design));
      })
    );
    out.sort((a, b) => b.updatedAt - a.updatedAt);
    return c.json({ connected: true, drafts: out });
  } catch (error) {
    return canvaFailure(c, error, "canva_drafts_failed");
  }
});

/** Removes a draft from Averages.io. The design itself stays in the student's Canva. */
app.delete("/canva/drafts/:id", requireSession, async (c) => {
  if (isDemo(c.get("session"))) return c.json({ error: "not_available_in_demo" }, 403);
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  const designId = c.req.param("id");
  if (!DESIGN_ID_RE.test(designId)) return c.json({ error: "bad_request" }, 400);
  try {
    const removed = await canvaStore(c.env, c.get("session").uid, c.req.url).removeDraft(designId);
    return c.json({ ok: true, removed });
  } catch (error) {
    return canvaFailure(c, error, "canva_draft_delete_failed");
  }
});

/** The student's Canva designs for the Files tab, newest first, 50 a page. */
app.get("/canva/designs", requireSession, async (c) => {
  const blocked = canvaGuard(c);
  if (blocked) return blocked;
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store"); // thumbnails expire after 15 minutes
  const continuation = c.req.query("continuation");
  if (continuation !== undefined && !CONTINUATION_RE.test(continuation)) {
    return c.json({ error: "bad_request" }, 400);
  }
  try {
    const store = canvaStore(c.env, session.uid, c.req.url);
    const { connected } = await store.status(session.uid);
    if (!connected) return c.json({ connected: false, items: [] });
    const page = await listDesigns(await store.accessToken(session.uid), continuation);
    return c.json({
      connected: true,
      items: page.items.map((d) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt, thumbnailUrl: d.thumbnailUrl })),
      continuation: page.continuation,
    });
  } catch (error) {
    return canvaFailure(c, error, "canva_list_failed");
  }
});

/** The cloud_* code in an error from the CloudStore; anything unexpected is logged and becomes `fallback`. */
function cloudCode(error: unknown, fallback: string): string {
  // Like errorCode above: over RPC the message may arrive prefixed with the class name.
  const message = error instanceof Error ? error.message : String(error ?? "");
  const code = message.match(/\bcloud_[a-z_]+/)?.[0];
  if (code) return code;
  console.error(fallback, error);
  return fallback;
}

function cloudFailure(c: any, error: unknown, fallback: string) {
  const code = cloudCode(error, fallback);
  return c.json({ error: code }, statusForCloudCode(code));
}

/** Back to our own app (fixed origin, checked path) with ?cloud=<outcome>&app=<app>. */
function cloudBack(origin: string, returnTo: string, outcome: string, cloudApp: CloudApp): string {
  return `${origin}${withQuery(withQuery(safeAppPath(returnTo, "/settings"), "cloud", outcome), "app", cloudApp)}`;
}

app.get("/cloud/status", requireSession, async (c) => {
  const session = c.get("session");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  c.header("Cache-Control", "private, no-store");
  const answer: Record<string, unknown> = {};
  if (schoolOff(c.env, "drive")) return c.json({ error: "feature_off", feature: "drive-integration", school: true }, 503);
  for (const cloudApp of CLOUD_APPS) {
    answer[cloudApp] = { configured: cloudConfigured(c.env, cloudApp), connected: false, lost: false, email: "", name: "", scopes: [] };
  }
  // Incognito keeps nothing, so it can't be connected.
  if (isIncognito(session)) return c.json({ ...answer, incognito: true });
  if (!CLOUD_APPS.some((cloudApp) => cloudConfigured(c.env, cloudApp))) return c.json(answer);
  try {
    const stored = await cloudStore(c.env, session.uid, c.req.url).status(session.uid);
    for (const cloudApp of CLOUD_APPS) {
      if (cloudConfigured(c.env, cloudApp)) answer[cloudApp] = { configured: true, ...stored[cloudApp] };
    }
    return c.json(answer);
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
});

/**
 * Starts connecting (browser navigation): on to Google's or Microsoft's
 * consent screen. ?return_to= is the app page to come back to, ?read=1 asks
 * OneDrive for Files.Read too, ?login_hint= pre-fills the account.
 */
app.get("/cloud/:app/connect", async (c) => {
  const cloudApp = c.req.param("app");
  if (!isCloudApp(cloudApp)) return c.json({ error: "not_found" }, 404);
  const origin = appOrigin(c.req.url);
  const session = await sessionFrom(c);
  if (!session || isDemo(session)) return c.redirect(`${origin}/`);
  if (isIncognito(session)) return c.redirect(`${origin}/settings?cloud=incognito&app=${cloudApp}`);
  const returnTo = safeAppPath(c.req.query("return_to"), "/settings");
  if (!cloudConfigured(c.env, cloudApp)) return c.redirect(cloudBack(origin, returnTo, "not_configured", cloudApp));
  c.header("Cache-Control", "no-store");
  try {
    const url = await cloudStore(c.env, session.uid, c.req.url).beginConnect(session.uid, cloudApp, {
      returnTo,
      read: c.req.query("read") === "1",
      write: c.req.query("write") === "1",
      loginHint: c.req.query("login_hint") ?? null,
      // This Worker's own address as the browser reached it, so wrangler dev
      // works too. It must be listed with Google / Microsoft (see DEVELOPMENT.md).
      redirectUri: `${new URL(c.req.url).origin}/cloud/${cloudApp}/callback`,
    });
    return c.redirect(url);
  } catch (error) {
    cloudCode(error, "cloud_connect_failed");
    return c.redirect(cloudBack(origin, returnTo, "failed", cloudApp));
  }
});

/** Google or Microsoft sends the student back here with ?code&state, or ?error when they cancel. */
app.get("/cloud/:app/callback", async (c) => {
  const cloudApp = c.req.param("app");
  if (!isCloudApp(cloudApp)) return c.json({ error: "not_found" }, 404);
  const origin = appOrigin(c.req.url);
  const session = await sessionFrom(c);
  if (!session || isDemo(session)) return c.redirect(`${origin}/`);
  if (isIncognito(session)) return c.redirect(`${origin}/settings?cloud=incognito&app=${cloudApp}`);
  // The code is in this URL: never let it travel on as a Referer.
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  const store = cloudStore(c.env, session.uid, c.req.url);
  const state = c.req.query("state") ?? "";
  try {
    const error = c.req.query("error");
    if (error) {
      const returnTo = await store.cancelConnect(cloudApp, state);
      return c.redirect(cloudBack(origin, returnTo, error === "access_denied" ? "cancelled" : "failed", cloudApp));
    }
    const result = await store.finishConnect(session.uid, cloudApp, state, c.req.query("code") ?? "");
    // Only our own short codes are logged, never the provider's answer.
    if (result.outcome !== "connected") console.warn("cloud_connect_not_finished", cloudApp, result.code ?? "");
    else noteActive(c, session, true);
    return c.redirect(cloudBack(origin, result.returnTo, result.outcome, cloudApp));
  } catch (error) {
    cloudCode(error, "cloud_callback_failed");
    return c.redirect(cloudBack(origin, "/settings", "failed", cloudApp));
  }
});

/** POST /cloud/:app/token's body: optional (older pages send `{}`), at most 1 KB. Null when it isn't a JSON object. */
async function tokenRequestBody(c: any): Promise<Record<string, unknown> | null> {
  if (Number(c.req.header("Content-Length") ?? 0) > 1024) return null;
  let text: string;
  try {
    text = await c.req.text();
  } catch {
    return null;
  }
  if (text.length > 1024) return null;
  if (!text.trim()) return {};
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

app.post("/cloud/:app/token", requireSession, async (c) => {
  const cloudApp = c.req.param("app");
  if (!isCloudApp(cloudApp)) return c.json({ error: "not_found" }, 404);
  const session = c.get("session");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "no-store");
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  if (!cloudConfigured(c.env, cloudApp)) return c.json({ error: "cloud_not_configured" }, 503);
  const body = await tokenRequestBody(c);
  if (!body) return c.json({ error: "invalid_body" }, 400);
  try {
    const opts = body.refresh === true ? { refresh: true } : {};
    return c.json(await cloudStore(c.env, session.uid, c.req.url).accessToken(session.uid, cloudApp, opts));
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
});

/**
 * A Google file over Drive's 10 MB export limit, as Word, Excel, PowerPoint, PDF or CSV (src/driveExport.ts).
 * GET /cloud/gdrive/export/:id?as=docx. Streamed through with the student's own Drive token, never stored.
 */
app.get("/cloud/gdrive/export/:id", requireSession, async (c) => {
  const session = c.get("session");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "no-store");
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  if (!cloudConfigured(c.env, "gdrive")) return c.json({ error: "cloud_not_configured" }, 503);
  const id = c.req.param("id");
  const as = c.req.query("as") ?? "";
  if (!DRIVE_FILE_ID_RE.test(id) || !isDriveExportType(as)) return c.json({ error: "bad_request" }, 400);
  let token: string;
  try {
    token = (await cloudStore(c.env, session.uid, c.req.url).accessToken(session.uid, "gdrive", {})).access_token;
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
  try {
    const file = await openDriveExport(token, id, as);
    const headers = new Headers({
      "Content-Type": file.type,
      "Content-Disposition": contentDisposition(file.name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    if (file.length !== null) headers.set("Content-Length", String(file.length));
    return new Response(file.length !== null ? file.body : file.body.pipeThrough(capStream(95 * 1024 * 1024)), { status: 200, headers });
  } catch (error) {
    if (error instanceof DriveExportError) {
      console.error("drive_export_failed", error.code, error.trace);
      return c.json({ error: error.code }, error.status as any);
    }
    console.error("drive_export_failed", error instanceof Error ? error.name : "unknown");
    return c.json({ error: "cloud_download_failed" }, 502);
  }
});

/**
 * The Google Drive drafts list (Edit in Google Drive), kept with the student's account so it's on every device.
 * Names and links only, never a file. Not in Incognito mode (it stays on the device there) or the demo.
 * GET (?section=&assignment= for one assignment), POST { drafts: [...] } adds or updates, DELETE one or all.
 */
const DRAFT_PATH_RE = /^[A-Za-z0-9_-]{1,64}$/;
function driveDraftsGuard(c: any, write: boolean): Response | null {
  const session = c.get("session");
  c.header("Cache-Control", "private, no-store");
  // another site's request is refused before anything else is said about this account
  const foreign = write ? notFromOurApp(c) : null;
  if (foreign) return foreign;
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (isIncognito(session)) return c.json({ error: "incognito" }, 403);
  if (!c.env.CLOUD) return c.json({ error: "cloud_not_configured" }, 503);
  return null;
}
app.get("/cloud/gdrive/drafts", requireSession, async (c) => {
  const blocked = driveDraftsGuard(c, false);
  if (blocked) return blocked;
  const section = c.req.query("section"), assignment = c.req.query("assignment");
  if ((section !== undefined || assignment !== undefined) && (!DRAFT_PATH_RE.test(section ?? "") || !DRAFT_PATH_RE.test(assignment ?? ""))) return c.json({ error: "bad_request" }, 400);
  const session = c.get("session");
  try {
    const all = await cloudStore(c.env, session.uid, c.req.url).driveDrafts();
    const drafts = (section === undefined ? all : all.filter((d) => d.section === section && d.assignment === assignment)).sort((a, b) => b.modifiedTime - a.modifiedTime);
    return c.json({ drafts });
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
});
app.post("/cloud/gdrive/drafts", requireSession, async (c) => {
  const blocked = driveDraftsGuard(c, true);
  if (blocked) return blocked;
  const body = await c.req.json().catch(() => null);
  const raw = body && typeof body === "object" && Array.isArray((body as { drafts?: unknown }).drafts) ? (body as { drafts: unknown[] }).drafts : null;
  if (!raw || !raw.length || raw.length > 200) return c.json({ error: "bad_request" }, 400);
  const drafts = raw.map((x) => cleanDriveDraft(x));
  if (drafts.some((d) => !d)) return c.json({ error: "bad_request" }, 400);
  const session = c.get("session");
  try {
    const kept = await cloudStore(c.env, session.uid, c.req.url).saveDriveDrafts(drafts as DriveDraft[]);
    return c.json({ ok: true, kept });
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
});
app.delete("/cloud/gdrive/drafts/:fileId", requireSession, async (c) => {
  const blocked = driveDraftsGuard(c, true);
  if (blocked) return blocked;
  const fileId = c.req.param("fileId");
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId)) return c.json({ error: "bad_request" }, 400);
  const session = c.get("session");
  try {
    return c.json({ ok: true, removed: await cloudStore(c.env, session.uid, c.req.url).removeDriveDraft(fileId) });
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
});
app.delete("/cloud/gdrive/drafts", requireSession, async (c) => {
  const blocked = driveDraftsGuard(c, true);
  if (blocked) return blocked;
  const session = c.get("session");
  try {
    await cloudStore(c.env, session.uid, c.req.url).forgetDriveDrafts();
    return c.json({ ok: true });
  } catch (error) {
    return cloudFailure(c, error, "cloud_unavailable");
  }
});

app.delete("/cloud/:app/connection", requireSession, async (c) => {
  const cloudApp = c.req.param("app");
  if (!isCloudApp(cloudApp)) return c.json({ error: "not_found" }, 404);
  const session = c.get("session");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  try {
    // Google's grant is revoked too (see CloudAccount.disconnect).
    await cloudStore(c.env, session.uid, c.req.url).disconnect(session.uid, cloudApp, { revokeShared: true });
    return c.json({ ok: true });
  } catch (error) {
    return cloudFailure(c, error, "cloud_disconnect_failed");
  }
});

/**
 * GET /data/classmates: classmates who show their photo to classmates get it in place of Schoology's (src/media.ts),
 * and this student's own photo follows their classes when the term changes. Never fails the list.
 */
async function classmatePhotos(c: any, answer: { CLASSMATES: Record<string, { id: string; photo: string }[]>; partial?: boolean }): Promise<void> {
  const session = c.get("session") as SessionData;
  const bucket = c.env.MEDIA as MediaBucket | undefined;
  if (!bucket || !c.env.SESSION_SECRET || isDemo(session) || isIncognito(session) || schoolOff(c.env, "photo")) return;
  try {
    const sections = Object.keys(answer.CLASSMATES || {});
    if (!answer.partial && sections.length) await syncShareSections(bucket, session.uid, sections);
    await addSharedPhotos(bucket, answer.CLASSMATES, { origin: new URL(c.req.url).origin, secret: c.env.SESSION_SECRET, viewer: session.uid });
  } catch (err) {
    console.error("classmate_photos_failed", err instanceof Error ? err.message : String(err));
  }
}

const extrasDeps = { requireSession, fromOurApp: notFromOurApp, studentTimeZone, classmatePhotos };

/** GET /data/people, /data/updates, /data/events, /data/folders, /data/gradebook (src/extrasRoutes.ts). */
app.route("/data", dataExtrasRoutes(extrasDeps));

/** GET /messages, /messages/thread, /messages/recipients; POST /messages, /messages/reply. Schoology only. */
app.route("/messages", messagesRoutes(extrasDeps));

app.post("/email/code", requireSession, async (c) => {
  const foreign = notFromOurApp(c);   // only the app asks (the one mutating group that lacked it)
  if (foreign) return foreign;
  const session = c.get("session");
  c.header("Cache-Control", "no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (session.inc) return c.json({ error: "not_in_incognito" }, 403);
  if (!c.env.SESSION_SECRET) return c.json({ error: "server_misconfigured" }, 500);
  const body = (await c.req.json().catch(() => null)) as { email?: unknown; force?: unknown } | null;
  const email = cleanEmail(body?.email);
  if (!email) return c.json({ error: "bad_email" }, 400);
  // not a throwaway, not a typo of a big provider (unless sent again on purpose), and a domain that gets email:
  // checked before a code (and one of the month's emails) is spent
  const problem = await addressProblem(email, { force: body?.force === true });
  if (problem) return c.json(problem, 400);
  if (!c.env.EMAIL) return c.json({ error: "email_not_configured" }, 503);
  const code = newCode();
  const { subject, text, html } = codeMessage(code);
  try {
    await c.env.EMAIL.send({ to: email, from: { email: c.env.EMAIL_FROM || DEFAULT_EMAIL_FROM, name: "Averages.io" }, subject, text, html });
  } catch (err) {
    const f = sendFailure(err);
    console.error(JSON.stringify({ event: "email_code_failed", code: String((err as { code?: unknown })?.code ?? "") }));
    return c.json({ error: f.error }, f.status);
  }
  const token = await sealValue({ u: session.uid, e: email, h: await codeHash(c.env.SESSION_SECRET, session.uid, email, code) }, c.env.SESSION_SECRET, EMAIL_CODE_PURPOSE, EMAIL_CODE_TTL);
  return c.json({ ok: true, token, expiresIn: EMAIL_CODE_TTL });
});
/** The same checks as /email/code, without sending anything: the app asks as the student finishes typing. */
app.post("/email/check", requireSession, async (c) => {
  const foreign = notFromOurApp(c);   // only the app asks (the one mutating group that lacked it)
  if (foreign) return foreign;
  c.header("Cache-Control", "no-store");
  const body = (await c.req.json().catch(() => null)) as { email?: unknown; force?: unknown } | null;
  const email = cleanEmail(body?.email);
  if (!email) return c.json({ error: "bad_email" }, 400);
  const problem = await addressProblem(email, { force: body?.force === true });
  return problem ? c.json(problem, 400) : c.json({ ok: true });
});

app.post("/email/verify", requireSession, async (c) => {
  const foreign = notFromOurApp(c);   // only the app asks (the one mutating group that lacked it)
  if (foreign) return foreign;
  const session = c.get("session");
  c.header("Cache-Control", "no-store");
  if (isDemo(session) || session.inc) return c.json({ error: "not_available" }, 403);
  const body = (await c.req.json().catch(() => null)) as { email?: unknown; code?: unknown; token?: unknown } | null;
  const email = cleanEmail(body?.email), code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!email || !/^\d{6}$/.test(code) || typeof body?.token !== "string" || body.token.length > 2048) return c.json({ error: "bad_request" }, 400);
  const sealed = (await openValue(body.token, c.env.SESSION_SECRET, EMAIL_CODE_PURPOSE)) as { u?: string; e?: string; h?: string } | null;
  // run out, or for someone else, or for another address: ask for a new code
  if (!sealed || sealed.u !== session.uid || sealed.e !== email || typeof sealed.h !== "string") return c.json({ error: "code_expired" }, 400);
  if (!sameHash(sealed.h, await codeHash(c.env.SESSION_SECRET, session.uid, email, code))) return c.json({ error: "wrong_code" }, 400);
  // Kept so we can reach the student about their account (src/emailList.ts). Classic only: Incognito never gets here.
  const list = emailList(c.env.EMAIL_LIST, isLocalRequest(c.req.url));
  let saved = false;
  if (list) {
    try { await list.set(session.uid, email, new Date().toISOString()); saved = true; }
    catch (err) { console.error("email_list_save_failed", err); }
  }
  return c.json({ ok: true, email, saved });
});

/** The student removed their email, or switched to Incognito: forget the verified address. */
app.delete("/email", requireSession, async (c) => {
  const foreign = notFromOurApp(c);
  if (foreign) return foreign;
  const session = c.get("session");
  c.header("Cache-Control", "no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  const list = emailList(c.env.EMAIL_LIST, isLocalRequest(c.req.url));
  if (list) {
    try { await list.remove(session.uid); }
    catch (err) { console.error("email_list_delete_failed", err); return c.json({ error: "delete_failed" }, 502); }
  }
  return c.json({ ok: true });
});

/**
 * Every verified email, for telling students about their account (a security problem, say). Only with the
 * EMAIL_LIST_KEY secret as a Bearer token; without the secret set, the route doesn't exist. Paged: ?after=<last uid>.
 */
app.get("/owner/emails", async (c) => {
  c.header("Cache-Control", "no-store");
  const key = c.env.EMAIL_LIST_KEY ?? "";
  if (key.length < 32 || !c.env.EMAIL_LIST) return c.json({ error: "not_found" }, 404);
  const given = /^Bearer\s+(\S+)$/.exec(c.req.header("Authorization") ?? "")?.[1] ?? "";
  if (!sameString(given, key)) return c.json({ error: "not_found" }, 404);
  const after = String(c.req.query("after") ?? "").slice(0, 200), limit = 1000;
  const rows = await emailList(c.env.EMAIL_LIST, isLocalRequest(c.req.url))!.page(after, limit);
  return c.json({ emails: rows, next: rows.length === limit ? rows[rows.length - 1].uid : null });
});

app.get("/links/preview", requireSession, async (c) => {
  c.header("Cache-Control", "private, max-age=3600");
  const target = parseTarget(c.req.query("url"));
  if (!target) return c.json({ error: "bad_request" }, 400);
  return c.json(await getLinkPreview(target));
});
app.get("/links/image", requireSession, async (c) => {
  const target = parseTarget(c.req.query("url"));
  if (!target) return c.json({ error: "bad_request" }, 400);
  try {
    const res = await getLinkImage(target);
    return res ?? c.json({ error: "not_an_image" }, 404);
  } catch {
    return c.json({ error: "not_available" }, 502);
  }
});

/** The admin panel (src/adminRoutes.ts). */
app.route("/admin", adminRoutes({
  fromOurApp: notFromOurApp,
  allowedOrigin: (c: any, origin: string) => allowedOrigins(c.req.url).includes(origin),
  panelOn: (env: any, school: string) => panelOn(env, school, averagesSchoolIds(env)),
}) as any);

/** Browser notifications (src/push.ts). */
app.route("/push", pushRoutes({ requireSession, fromOurApp: notFromOurApp }));

// Plus ended: notifications and the calendar link are deleted (src/plus.ts).
async function onPlusEnded(env: any, uid: string, requestUrl: string): Promise<void> {
  forgetPlus(uid);   // this Worker's remembered "yes" goes now (src/plus.ts)
  if (!plusRequired(env)) return;
  await forgetPush(env, uid, requestUrl);
  await forgetCalendar(env, uid, requestUrl);
}
app.route("/billing", billingRoutes({ requireSession, fromOurApp: notFromOurApp, appOrigin, storeFor: billingStore, onPlusEnded, onPlusKnown: notePlus }) as any);
app.route("/stripe", stripeWebhookRoutes({ storeFor: billingStore, onPlusEnded }) as any);

/** Calendar sync, an Averages Plus perk (src/calendar.ts). */
// the school calendar dates the student added come from their synced settings (Sync Across Devices)
app.route("/calendar", calendarRoutes({ requireSession, fromOurApp: notFromOurApp, addedDates: async (env: any, uid: string, url: string) => {
  if (!env.SYNC) return [];
  const record = await loadSyncRecord(syncKV(env, uid, url), uid);
  const st = record.settings as { calendarDates?: unknown } | null;
  return st ? st.calendarDates ?? [] : [];
} }) as any);

/** The profile photo for Sync Across Devices, in R2 (src/media.ts). */
app.route("/media", mediaRoutes({
  requireSession,
  fromOurApp: notFromOurApp,
  // Show my photo to classmates: the student's Schoology classes
  sectionsOf: async (session) => (isDemo(session) ? null : (await schoologyCourses(session.uid, session)).map((x) => x.id)),
  secret: (c) => c.env.SESSION_SECRET,
}) as any);

app.route("/leaderboard", leaderboardRoutes({
  requireSession, fromOurApp: notFromOurApp, studentTimeZone,
  board: leaderboardStore, classes: (env: any, uid: string, url: string) => leaderboardStore(env, `u:${uid}`, url),
  plus: async (c: any) => !plusRequired(c.env) ? "free" : (await hasPlusNow(c.env, c.get("session").uid, c.req.url).catch(() => false)) ? "yes" : "no",
  // only by school id: the old rule by address would count every school on the shared app.schoology.com
  alone: (c: any) => { const ids = averagesSchoolIds(c.env), si = c.get("session").si; return Array.isArray(si) && si.some((id: unknown) => ids.includes(String(id))); },
}) as any);
/* ── Blueprints (src/blueprints.ts) ───────────────────────────────────────────── */

/** This student's own store, for the one record about Blueprints. Same local-dev exception as syncKV. */
function blueprintsStore(env: Bindings, uid: string, requestUrl: string): AccessStore {
  const ns = isLocalRequest(requestUrl) ? env.SYNC : env.SYNC.jurisdiction("us" as DurableObjectJurisdiction);
  return ns.get(ns.idFromName(uid)) as unknown as AccessStore;
}
/** Signing out ends Blueprints' keys too. Runs after sign-out has answered, and never throws. */
async function endBlueprintsKeys(c: any, session: SessionData): Promise<void> {
  if (isDemo(session) || isIncognito(session) || !c.env.SYNC) return;
  try {
    await endKeys(blueprintsStore(c.env, session.uid, c.req.url), session.uid);
  } catch (err) {
    console.error("blueprints_end_keys_failed", err instanceof Error ? err.message : String(err));
  }
}
/** Why this student can't use it at all, or null. It keeps a record, so never in Incognito. */
function blueprintsClosed(c: any, session: SessionData): Response | null {
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (!schoolFeature(c.env, "blueprints", session)) return c.json({ error: "feature_off", feature: "blueprints" }, 503);
  if (isIncognito(session)) return c.json({ error: "incognito_mode" }, 403);
  if (!c.env.SYNC) return c.json({ error: "not_configured" }, 503);
  return null;
}
/** The key a request from Blueprints carries, opened once per request. */
const openedKeys = new WeakMap<Request, Promise<Grant | null>>();
function blueprintsKey(c: any): Promise<Grant | null> {
  let g = openedKeys.get(c.req.raw);
  if (!g) {
    const token = /^Bearer ([A-Za-z0-9_.-]{1,6000})$/.exec(c.req.header("Authorization") ?? "")?.[1];
    g = token && c.env.SESSION_SECRET ? openWithSecrets(c.env, (secret) => openKey(token, secret)) : Promise.resolve(null);
    openedKeys.set(c.req.raw, g);
  }
  return g;
}
const blueprintsStudent = async (c: any): Promise<string | null> => (await blueprintsKey(c))?.session.uid ?? null;
/** Opened with the current secret, or the one before it while sessions move over (SESSION_SECRET_PREVIOUS). */
async function openWithSecrets(env: any, open: (secret: string) => Promise<Grant | null>): Promise<Grant | null> {
  return (await open(env.SESSION_SECRET)) ?? (env.SESSION_SECRET_PREVIOUS ? await open(env.SESSION_SECRET_PREVIOUS) : null);
}

// Settings > Connected apps: whether it's allowed, and since when.
app.get("/blueprints/access", requireSession, async (c) => {
  const session = c.get("session"), closed = blueprintsClosed(c, session);
  if (closed) return closed;
  const a = await loadAccess(blueprintsStore(c.env, session.uid, c.req.url), session.uid);
  return c.json({ on: !!a, since: a ? a.at : null });
});
app.put("/blueprints/access", requireSession, async (c) => {
  const session = c.get("session"), foreign = notFromOurApp(c);
  if (foreign) return foreign;
  const closed = blueprintsClosed(c, session);
  if (closed) return closed;
  const a = await allowAccess(blueprintsStore(c.env, session.uid, c.req.url), session.uid);
  return c.json({ on: true, since: a.at });
});
// Turning it off always works, whatever else is off. Every key stops with it.
app.delete("/blueprints/access", requireSession, async (c) => {
  const session = c.get("session"), foreign = notFromOurApp(c);
  if (foreign) return foreign;
  c.header("Cache-Control", "private, no-store");
  if (isDemo(session)) return c.json({ error: "not_available_in_demo" }, 403);
  if (c.env.SYNC) await forgetAccess(blueprintsStore(c.env, session.uid, c.req.url), session.uid);
  return c.json({ on: false, since: null });
});
app.post("/blueprints/pass", requireSession, async (c) => {
  const session = c.get("session"), foreign = notFromOurApp(c);
  if (foreign) return foreign;
  const closed = blueprintsClosed(c, session);
  if (closed) return closed;
  const a = await loadAccess(blueprintsStore(c.env, session.uid, c.req.url), session.uid);
  if (!a) return c.json({ error: "not_allowed" }, 403);
  const body: any = await c.req.json().catch(() => null);
  return c.json({ pass: await makeBlueprintsPass(session, a.at, cleanPoints(body?.points), c.env.SESSION_SECRET) });
});

/** A pass or key, checked again from the start: the sign-in, the school, the switch and the permission. */
async function blueprintsGrant(c: any, g: Grant | null): Promise<{ session: SessionData; store: AccessStore } | Response> {
  const session = g && await stillGood(c, g.session);
  if (!g || !session) return c.json({ error: "expired" }, 401);
  const closed = blueprintsClosed(c, session);
  if (closed) return closed;
  const store = blueprintsStore(c.env, session.uid, c.req.url);
  const a = await loadAccess(store, session.uid);
  if (!stillAllowed(g, a)) return c.json({ error: a && a.at === g.allowed ? "expired" : "not_allowed" }, a && a.at === g.allowed ? 401 : 403);
  return { session, store };
}
/** The grades as Blueprints gets them, with whose they are only as a mark (never a name or a Schoology id). */
async function blueprintsAnswer(c: any, g: Grant, session: SessionData, key?: string) {
  try {
    const zone = schoologyZone(session, studentTimeZone(c));
    zone.catch(() => {});
    const grades = await readGrades(session, zone);
    return c.json({ ...(key ? { key } : {}), student: await studentMark(session.uid, c.env.SESSION_SECRET), since: g.allowed, at: Date.now(), ...(g.points ? { points: g.points } : {}), ...grades });
  } catch (error) {
    // Schoology no longer takes the sign-in: signing in again in the app is what fixes it
    if (error instanceof SchoologyError) return error.status === 401 ? c.json({ error: "expired" }, 401) : c.json({ error: "schoology_error", status: error.status, ...(key ? { key } : {}) }, 502);
    console.error("blueprints_grades_failed", error instanceof Error ? error.message : String(error));
    return c.json({ error: "unexpected_error", ...(key ? { key } : {}) }, 500);
  }
}
/** Only Blueprints itself, from its own address. */
function notBlueprints(c: any): Response | null {
  c.header("Cache-Control", "private, no-store");
  return c.req.header("Origin") === blueprintsOrigin(c.req.url) ? null : c.json({ error: "forbidden_origin" }, 403);
}
app.post("/blueprints/open", async (c) => {
  const foreign = notBlueprints(c);
  if (foreign) return foreign;
  if (!(c.req.header("Content-Type") ?? "").toLowerCase().startsWith("application/json")) return c.json({ error: "json_required" }, 415);
  const body: any = await c.req.json().catch(() => null);
  const token = typeof body?.pass === "string" && body.pass.length <= 6000 ? body.pass : "";
  const g = token && c.env.SESSION_SECRET ? await openWithSecrets(c.env, (secret) => openBlueprintsPass(token, secret)) : null;
  const ok = await blueprintsGrant(c, g);
  if (ok instanceof Response) return ok;
  if (!(await usePass(ok.store, ok.session.uid, g!.id))) return c.json({ error: "expired" }, 401);
  noteActive(c, ok.session, false);
  return blueprintsAnswer(c, g!, ok.session, await makeKey(g!, c.env.SESSION_SECRET));
});
app.get("/blueprints/grades", async (c) => {
  const foreign = notBlueprints(c);
  if (foreign) return foreign;
  const g = await blueprintsKey(c);
  const ok = await blueprintsGrant(c, g);
  if (ok instanceof Response) return ok;
  noteActive(c, ok.session, false);
  return blueprintsAnswer(c, g!, ok.session);
});

app.route("/submit", submitRoutes({ requireSession, fromOurApp: notFromOurApp }));
app.route("/comments", commentsRoutes({ requireSession, fromOurApp: notFromOurApp }));
app.route(
  "/canva",
  canvaExportRoutes({
    requireSession,
    canvaGuard,
    fromOurApp: notFromOurApp,
    storeFor: (c, uid) => canvaStore(c.env, uid, c.req.url),
  })
);
/** Canva folders on the Files page (src/canvaFolders.ts). */
app.route(
  "/canva",
  canvaFolderRoutes({
    requireSession,
    canvaGuard,
    fromOurApp: notFromOurApp,
    storeFor: (c, uid) => canvaStore(c.env, uid, c.req.url),
  })
);

/**
 * The Worker: HTTP through Hono. Tests call `app.fetch` on this object
 * exactly as they did on the Hono app.
 */
export function retryHandlers(env: Bindings): RetryHandlers {
  return {
    async push(obj, ep, note, at) {
      if (!env.PUSH) return "drop";
      const stub = env.PUSH.get(env.PUSH.idFromString(obj));
      return stub.resend(ep, note, at);
    },
  };
}

export default {
  // Flagship switches (src/flags.ts) are read once per request, before the app sees env.
  fetch: (request: Request, env: Bindings, ctx: ExecutionContext) => {
    // Server-Timing on every answer (src/timing.ts): our time, the switches', and Schoology's
    const t = newTiming(Date.now(), String((request as any).cf?.colo ?? ""));
    return runTimed(t, async () => {
      const info = { kept: false };
      const f0 = Date.now();
      const withEnv = await withFlags(env, FLAG_WAIT_MS, f0, info);
      t.flagsMs = Date.now() - f0;
      t.flagsFrom = (env as any).FLAGS ? (info.kept ? "kept" : "asked") : "none";
      const res = await app.fetch(request, withEnv, ctx);
      return withServerTiming(res, t, request.headers.get("Origin"), allowedOrigins(request.url));
    });
  },
  queue: async (batch: MessageBatch<unknown>, env: Bindings) => handleRetryBatch(batch, retryHandlers(env)),
  // Every 15 minutes (wrangler.jsonc triggers): the automatic outage check (src/health.ts)
  scheduled: async (_event: unknown, env: Bindings, ctx: ExecutionContext) => { ctx.waitUntil(checkHealth(await withFlags(env))); },
  // Mail to students@averages.io (Email Routing sends it here): see handleListEmail
  email: async (message: IncomingEmail, env: Bindings) => { await handleListEmail(message, env); },
};

/** The parts of an incoming email (Cloudflare Email Routing) this uses. */
export interface IncomingEmail { from: string; to: string; raw: ReadableStream<Uint8Array>; rawSize: number; setReject(reason: string): void }

/**
 * Mail to students@averages.io (src/broadcast.ts): from an allowed sender with a valid DKIM signature, it goes to every
 * verified email, a batch at a time (src/emailList.ts). Anything else is dropped without a reply, so a forged
 * sender gets nothing back.
 */
export async function handleListEmail(message: IncomingEmail, env: Bindings, lookup?: KeyLookup): Promise<string> {
  const log = (why: string) => { console.log(JSON.stringify({ event: "students_list", result: why })); return why; };
  if (String(message.to).toLowerCase() !== LIST_ADDRESS) { message.setReject("Unknown address"); return log("unknown_address"); }
  if (message.rawSize > MAX_RAW_BYTES) { message.setReject("Message too large: 1 MB at most, without attachments"); return log("too_large"); }
  const raw = latin1(new Uint8Array(await new Response(message.raw).arrayBuffer()));
  const sender = addressIn(decodeWords(firstHeader(splitMessage(raw).headers, "from")));
  if (!sender || !sendersFrom(env.STUDENTS_LIST_SENDERS).includes(sender)) return log("sender_not_allowed");
  const dkim = await dkimPasses(raw, sender.split("@")[1], lookup);
  if (!dkim.pass) return log("dkim_" + dkim.why);
  const list = emailList(env.EMAIL_LIST, false);
  if (!list) return log("no_list");
  const mail = readEmail(raw), { test, subject } = testSubject(mail.subject);
  const r = await list.startBroadcast({ id: mail.messageId, sender, subject, text: mail.text, html: mail.html, test, asSent: mail.subject });
  if (!r.started && r.why === "busy" && env.EMAIL) {
    try {
      await replyToSender(env.EMAIL, { from: env.EMAIL_FROM || DEFAULT_EMAIL_FROM, to: sender, subject: mail.subject || subject, messageId: mail.messageId, status: "Not sent",
        lines: ["Your last email to students@averages.io is still going out. Send this one again once you get its reply."] });
    } catch (err) { console.error("students_list_busy_notice_failed", err); }
  }
  return log(r.started ? (test ? "test_started" : "started") : r.why ?? "not_started");
}

/** One round of the outage check, kept in HealthStore. Never throws. */
export async function checkHealth(env: Bindings, fetcher?: (url: string, init?: RequestInit) => Promise<Response>, retryMs?: number): Promise<void> {
  try {
    const on = (k: FeatureKey) => featureOn(env, k);
    const us = (ns: any) => { try { return typeof ns?.jurisdiction === "function" ? ns.jurisdiction("us") : ns; } catch { return ns; } };
    const stub = (ns: any, name: string) => { const n = us(ns); return n.get(n.idFromName(name)); };
    const consumer = consumerFrom(env);
    const cloud = cloudConfig(env);
    const services = await runChecks({
      fetcher,
      retryMs,
      signin: consumer && on("schoology-oauth") && !isSandboxConsumer(consumer)
        ? () => requestToken(consumer, fetcher ?? fetch).then((): HealthAnswer => "ok", (): HealthAnswer => "down")
        : null,
      // our own pieces each read a test record that holds nothing ("health-check" is never a student)
      sync: env.SYNC ? () => stub(env.SYNC, "health-check").getRecord("health") : null,
      notifications: (env as any).PUSH ? () => stub((env as any).PUSH, "health-check").status() : null,
      calendar: (env as any).CALENDAR ? () => stub((env as any).CALENDAR, "health-check").read() : null,
      pictures: (env as any).MEDIA ? () => (env as any).MEDIA.list({ prefix: "health/", limit: 1 }) : null,
      canva: canvaConfigured(env) && on("canva-integration"),
      gdrive: !!cloud.google && on("drive-integration"),
      onedrive: !!cloud.microsoft && on("onedrive-integration"),
      // checked even while its switch is off: the Averages.io school uses it then (SCHOOL_WHEN_OFF)
      aiSearch: aiSearchCheck((env as any).AI_FILES, fetcher),
      // a tiny embedding call: the cheapest thing Ask A.I.'s Workers AI does
      aiAsk: (env as any).AI ? () => (env as any).AI.run(EMBED_MODEL, { text: ["ok"] }) : null,
    });
    const store = healthStore(env as any, false);
    if (!store) return;
    const prev = await store.read().catch(() => null);
    const rec = nextRecord(prev, services, Date.now());
    await store.write(rec);
    const failed = Object.entries(rec.services).filter(([, v]) => v === "down" || v === "checking").map(([k, v]) => `${k}:${v}`);
    if (failed.length) console.error("health_failed", failed.join(","));
  } catch (err) {
    console.error("health_check_failed", err instanceof Error ? err.message : String(err));
  }
}


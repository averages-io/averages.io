// Per-page extras: the pure half.

export type ExtraName = "people" | "updates" | "events" | "gradebook" | "folders" | "messages" | "locate";

export interface ExtraRequest {
  name: ExtraName;
  /** API path plus query, e.g. "/data/gradebook?course=123". */
  path: string;
  /** sessionStorage key. Always starts with EXTRAS_PREFIX, so sign-out can find them all. */
  cacheKey: string;
  /** The class it's about (gradebook, folders, one class's events), else "". */
  course: string;
}

/** Every extras cache key starts with this (see clearExtras() in ./averages.ts). */
export const EXTRAS_PREFIX = "averages_extras_";
/** Same life as the bundle cache: navigating around doesn't re-ask Schoology. */
export const EXTRAS_CACHE_MS = 5 * 60 * 1000;
/** How long a page waits for its extras before rendering without the late ones. */
export const EXTRAS_WAIT_MS = 4000;

/** Page id (scripts/port-pages.mjs ROUTES key) → the extras it shows. */
export const EXTRAS_BY_PAGE: Readonly<Record<string, readonly ExtraName[]>> = {
  home: ["people", "updates"],
  courses: ["people"],
  grades: ["people"],
  assignments: [],
  "course-home": ["people", "updates", "events"],
  gradebook: ["people", "gradebook"],
  "course-materials": ["people", "folders"],
  calendar: ["events"],
  messages: ["people", "messages"],
  contacts: ["people"],
  assignment: ["locate"],
  bell: ["updates"],
};

export const LATE_EXTRAS: Readonly<Record<string, Readonly<Partial<Record<ExtraName, readonly string[]>>>>> = {
  home: { updates: ["#updatesList"], people: [] },
  courses: { people: [] },
  grades: { people: [] },
  "course-home": { updates: ["#announceList"], events: ["#upcomingBody"], people: [] },
  gradebook: { people: [] },
  "course-materials": { people: [] },
};

/** A card that's still loading this long after the page drew gives up and shows its "didn't load" state. */
export const EXTRAS_LATE_GIVE_UP_MS = 20000;

const COURSE_PAGES = new Set(["course-home", "gradebook", "course-materials"]);
/** An assignment or class id from Schoology or Classroom. */
const LMS_ID = /^\d{1,24}$/;

/**
 * Event windows, in days around today. The calendar browses a school year
 * either way; a class hub only needs recent and coming events. The API
 * accepts at most 400 days per call.
 */
export const CALENDAR_DAYS_BACK = 120;
export const CALENDAR_DAYS_AHEAD = 240;
export const HUB_DAYS_BACK = 60;
export const HUB_DAYS_AHEAD = 120;

/**
 * A class id as it may appear in ?course=. Schoology and Classroom ids are
 * digits; anything that isn't a plain token never reaches a URL or a key.
 */
const COURSE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Local calendar date, YYYY-MM-DD (never through UTC, which can shift the day). */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function courseParam(search: string, pageId = ""): string {
  let value = "";
  try {
    const q = new URLSearchParams(search);
    value = q.get("course") ?? "";
    if (!value && COURSE_PAGES.has(pageId)) {
      const id = q.get("id") ?? "";
      if (LMS_ID.test(id)) value = id;
    }
  } catch {
    return "";
  }
  return COURSE_ID.test(value) ? value : "";
}

/** The assignment page's ?id= when it came without its class, else "". */
function bareAssignmentId(search: string): string {
  try {
    const q = new URLSearchParams(search);
    const id = q.get("id") ?? "";
    return !q.get("course") && !q.get("section") && LMS_ID.test(id) ? id : "";
  } catch {
    return "";
  }
}

/**
 * The calls one page makes, in a fixed order. `search` is location.search
 * ("?course=123" or ""); `now` decides the event windows (passed in so tests
 * don't depend on the clock).
 *
 * A page that's about one class but was opened without ?course= (gradebook,
 * course materials) skips that class's extra: it picks a class itself from
 * the bundle, which isn't here yet. The class hub still gets events, for all
 * classes, and keeps its own.
 */
export function extrasFor(pageId: string, search: string, now: Date): ExtraRequest[] {
  const names = EXTRAS_BY_PAGE[pageId] ?? [];
  const course = courseParam(search, pageId);
  const out: ExtraRequest[] = [];
  for (const name of names) {
    const key = (...parts: string[]) => EXTRAS_PREFIX + [name, ...parts].filter(Boolean).join("_");
    switch (name) {
      case "people":
        out.push({ name, path: "/data/people", cacheKey: key(), course: "" });
        break;
      case "updates":
        out.push({ name, path: "/data/updates", cacheKey: key(), course: "" });
        break;
      case "messages":
        out.push({ name, path: "/messages", cacheKey: key(), course: "" });
        break;
      case "events": {
        const hub = pageId === "course-home";
        const start = ymd(addDays(now, -(hub ? HUB_DAYS_BACK : CALENDAR_DAYS_BACK)));
        const end = ymd(addDays(now, hub ? HUB_DAYS_AHEAD : CALENDAR_DAYS_AHEAD));
        const forCourse = hub ? course : "";
        const query = `start=${start}&end=${end}${forCourse ? `&course=${encodeURIComponent(forCourse)}` : ""}${zoneParam()}`;
        out.push({ name, path: `/data/events?${query}`, cacheKey: key(start, end, forCourse), course: forCourse });
        break;
      }
      case "locate": {
        const id = bareAssignmentId(search);
        if (id) out.push({ name, path: `/data/assignment/locate?id=${id}`, cacheKey: key(id), course: id });
        break;
      }
      case "gradebook":
      case "folders":
        if (!course) break;
        out.push({ name, path: `/data/${name}?course=${encodeURIComponent(course)}`, cacheKey: key(course), course });
        break;
    }
  }
  return out;
}

type Data = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * Puts one extra's answer into `data` (mutating it). Returns false when the
 * answer has the wrong shape, which counts the same as a failed call: the
 * fields stay unset.
 */
export function mergeExtra(data: Data, req: Pick<ExtraRequest, "name" | "course">, payload: unknown): boolean {
  if (!isRecord(payload)) return false;
  switch (req.name) {
    case "people": {
      if (!Array.isArray(payload.CONTACTS) && !isRecord(payload.TEACHERS) && !isRecord(payload.courseTeachers)) return false;
      const courseTeachers = isRecord(payload.courseTeachers) ? payload.courseTeachers : {};
      data.TEACHERS = isRecord(payload.TEACHERS) ? payload.TEACHERS : {};
      data.CONTACTS = Array.isArray(payload.CONTACTS) ? payload.CONTACTS : [];
      data.COURSE_TEACHERS = courseTeachers;
      data.PEOPLE_PLATFORM = typeof payload.platform === "string" ? payload.platform : "";
      data.PEOPLE_NEEDS_PERMISSION = payload.needsPermission === true;
      // The bundle sends teacher: "" (it doesn't ask who teaches); fill it
      // here so every page's course line has it without knowing about people.
      // New course objects: the parsed bundle stays as the cache holds it.
      if (Array.isArray(data.COURSES)) {
        data.COURSES = data.COURSES.map((course) => {
          if (!isRecord(course)) return course;
          const id = String(course.id ?? "");
          const current = typeof course.teacher === "string" ? course.teacher.trim() : "";
          const name = courseTeachers[id];
          return !current && typeof name === "string" && name.trim() ? { ...course, teacher: name.trim() } : course;
        });
      }
      return true;
    }
    case "updates":
      // Classroom answers { COURSE_UPDATES: null }: the bundle already has
      // its announcements, so leave those alone.
      if (!Array.isArray(payload.COURSE_UPDATES)) return payload.COURSE_UPDATES === null;
      data.COURSE_UPDATES = payload.COURSE_UPDATES;
      return true;
    case "events":
      if (!Array.isArray(payload.EVENTS)) return false;
      data.EVENTS = payload.EVENTS;
      // Some classes' events didn't load: the calendar says so quietly.
      if (payload.partial === true) data.EVENTS_PARTIAL = true;
      return true;
    case "gradebook": {
      // Classroom answers { GRADEBOOK: null }: the bundle's is exact already.
      if (!isRecord(payload.GRADEBOOK)) return payload.GRADEBOOK === null;
      const merged: Data = isRecord(data.GRADEBOOK) ? { ...data.GRADEBOOK } : {};
      for (const [id, entry] of Object.entries(payload.GRADEBOOK)) {
        // Replace that class's entry whole: the extra's categories and
        // weights are exact, the bundle's are its best guess.
        if (isRecord(entry) && Array.isArray(entry.categories)) merged[id] = entry;
      }
      data.GRADEBOOK = merged;
      return true;
    }
    case "folders":
      if (!Array.isArray(payload.folders)) return false;
      data.FOLDERS = {
        course: req.course,
        folders: payload.folders,
        placement: isRecord(payload.placement) ? payload.placement : {},
        partial: payload.partial === true,
      };
      return true;
    case "locate":
      // { section, title } for the id in `course` (the assignment's id here).
      if (typeof payload.section !== "string" || !LMS_ID.test(payload.section)) return false;
      data.LOCATED = { id: req.course, section: payload.section, title: typeof payload.title === "string" ? payload.title.slice(0, 200) : "" };
      return true;
    case "messages":
      if (!Array.isArray(payload.CONVERSATIONS)) return false;
      data.CONVERSATIONS = payload.CONVERSATIONS;
      data.MESSAGE_PEOPLE = isRecord(payload.PEOPLE) ? payload.PEOPLE : {};
      data.MESSAGES_ME = typeof payload.me === "string" || typeof payload.me === "number" ? String(payload.me) : "";
      return true;
  }
  return false;
}

/**
 * The page's data: the bundle plus whichever extras arrived in time.
 * Returns a new object; `bundle` (the cached copy) isn't changed.
 */
export function mergeExtras(
  bundle: object | null | undefined,
  requests: readonly ExtraRequest[],
  answers: Readonly<Partial<Record<ExtraName, unknown>>>
): Data {
  const data: Data = { ...((bundle ?? {}) as Data) };
  for (const req of requests) {
    if (Object.prototype.hasOwnProperty.call(answers, req.name)) mergeExtra(data, req, answers[req.name]);
  }
  return data;
}

/**
 * An extra that answered after the page drew (see LATE_EXTRAS): merged into
 * the data object the page is already holding. Same as mergeExtra, except
 * that teachers' names go into the existing course objects instead of a new
 * COURSES array, because the page's own COURSES is that existing array.
 */
export function mergeLateExtra(data: Data, req: Pick<ExtraRequest, "name" | "course">, payload: unknown): boolean {
  const before = req.name === "people" && Array.isArray(data.COURSES) ? data.COURSES : null;
  if (!mergeExtra(data, req, payload)) return false;
  if (before && Array.isArray(data.COURSES) && data.COURSES !== before) {
    const after = data.COURSES;
    before.forEach((course, i) => {
      const filled = after[i];
      if (isRecord(course) && isRecord(filled) && filled.teacher !== course.teacher) course.teacher = filled.teacher;
    });
    data.COURSES = before;
  }
  return true;
}

function zoneParam(): string {
  try {
    const w = window as unknown as { averagesTimeZone?: () => string };
    const tz = typeof w.averagesTimeZone === "function" ? w.averagesTimeZone() : Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz ? `&tz=${encodeURIComponent(tz)}` : "";
  } catch {
    return "";
  }
}

/** What /data/submissions answers: turned-in files, turn-ins without files, and discussions posted in. */
export interface DoneWork {
  files?: { course?: unknown; assignment?: unknown; at?: unknown }[];
  turnins?: { course?: unknown; assignment?: unknown; at?: unknown }[];
  posted?: unknown[];
}

type Work = { courseId?: unknown; id?: unknown; type?: unknown; outside?: unknown; noDropbox?: unknown; title?: unknown; due?: unknown };
const workKey = (a: Work) => `${String(a.courseId)}:${String(a.id)}`;
const isWork = (a: unknown): a is Work => !!a && typeof a === "object";
const listOf = (v: unknown): Work[] => (Array.isArray(v) ? (v as unknown[]).filter(isWork) : []);

/** The gradebook's word on each assignment: scored, excused, or marked missing by the teacher. */
function gradebookMarks(data: Record<string, unknown>): { graded: Set<string>; excused: Set<string>; marked: Set<string> } {
  const graded = new Set<string>(), excused = new Set<string>(), marked = new Set<string>();
  const gb = data.GRADEBOOK && typeof data.GRADEBOOK === "object" ? (data.GRADEBOOK as Record<string, unknown>) : {};
  for (const [course, book] of Object.entries(gb)) {
    const cats = book && typeof book === "object" && Array.isArray((book as { categories?: unknown }).categories) ? (book as { categories: unknown[] }).categories : [];
    for (const cat of cats) {
      const list = cat && typeof cat === "object" && Array.isArray((cat as { assignments?: unknown }).assignments) ? (cat as { assignments: unknown[] }).assignments : [];
      for (const a of list) {
        if (!a || typeof a !== "object") continue;
        const w = a as { id?: unknown; graded?: unknown; score?: unknown; excused?: unknown; missing?: unknown };
        const k = `${course}:${String(w.id)}`;
        // a teacher's Missing mark comes with a 0 from Schoology: that's not a grade, the work is still missing
        const scored = !!w.graded && typeof w.score === "number" && !w.missing;
        if (scored) graded.add(k);
        if (w.excused) excused.add(k);
        if (w.missing) marked.add(k);
      }
    }
  }
  return { graded, excused, marked };
}

/**
 * The /data/submissions query for the work Windowed lists, the same ask as Fullscreen's (averages-fs-data.js
 * turnedInFor and postedFor), so both say the same thing is done:
 *  - for= (at most 20): past-due work newest first, then today's, then what's coming up. Nothing already scored,
 *    and only work turned in here (no discussions, tests, outside tools or work without a dropbox).
 *  - posted= (at most 10): past-due discussions newest first, not scored or excused.
 * "" when there's nothing to ask.
 */
export function submissionsQuery(input: object | null | undefined): string {
  const data = (input ?? {}) as Record<string, unknown>;
  const { graded, excused } = gradebookMarks(data);
  const ok = /^\d{1,24}:\d{1,24}$/;
  const forList: string[] = [], postedList: string[] = [];
  const overdue = listOf(data.OVERDUE).slice().reverse();
  const addFor = (a: Work) => {
    const k = workKey(a);
    if (!ok.test(k) || graded.has(k) || forList.includes(k)) return;
    if (a.outside || a.noDropbox || a.type === "discussion" || a.type === "assessment") return;
    forList.push(k);
  };
  overdue.forEach(addFor);
  listOf(data.TODAY).forEach(addFor);
  listOf(data.UPCOMING).forEach(addFor);
  for (const a of overdue) {
    const k = workKey(a);
    if (a.type === "discussion" && ok.test(k) && !graded.has(k) && !excused.has(k) && !postedList.includes(k)) postedList.push(k);
  }
  const f = forList.slice(0, 20), p = postedList.slice(0, 10);
  if (!f.length && !p.length) return "";
  return "for=" + f.join(",") + (p.length ? "&posted=" + p.join(",") : "");
}

/** "Mon Nov 30", the way Windowed's lists write a day. */
function dayLabel(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
}

/**
 * The bundle lists work by due date only (the API can't tell turned-in work from the assignment alone). This
 * takes out what's already done, by the same rule Fullscreen uses (averages-fs-data.js addWork), so both list the
 * same things:
 *  - done: scored or excused in the gradebook, files turned in, SUBMITTED, or a turn-in without files or a post
 *    in the discussion. A teacher's "missing" mark beats those last two (it still counts as missing).
 *  - OVERDUE loses what's done, and assignments with no dropbox (nothing to turn in). UPCOMING and TODAY lose what's turned in or scored, like Schoology's own To Do;
 *    turned-in work moves to SUBMITTED, so the Assignments page still lists it as turned in.
 * It changes the lists in place: the pages hold these same arrays, so a later call (a gradebook that lands late)
 * reaches them too.
 */
export function withoutDoneWork<T extends object>(input: T, subs?: DoneWork | null): T {
  const data = input as unknown as Record<string, unknown>;
  const { graded, excused, marked } = gradebookMarks(data);
  const pair = (x: { course?: unknown; assignment?: unknown } | null | undefined) => (x && typeof x === "object" ? `${String(x.course)}:${String(x.assignment)}` : "");
  const files = new Map<string, number>(), others = new Map<string, number>();
  const at = (v: unknown) => (typeof v === "number" && v > 0 ? v : Number(v) > 0 ? Number(v) : 0);
  if (subs && typeof subs === "object") {
    for (const f of Array.isArray(subs.files) ? subs.files : []) { const k = pair(f); files.set(k, Math.max(files.get(k) ?? 0, at(f?.at))); }
    for (const t of Array.isArray(subs.turnins) ? subs.turnins : []) { const k = pair(t); others.set(k, Math.max(others.get(k) ?? 0, at(t?.at))); }
    for (const k of Array.isArray(subs.posted) ? subs.posted : []) if (!others.has(String(k))) others.set(String(k), 0);
  }
  const submitted = new Set(listOf(data.SUBMITTED).map((s) => workKey(s)));
  /** When it was turned in (ms, 0 when not known), or null when it isn't turned in. */
  const turnedIn = (k: string): number | null => {
    if (files.has(k)) return files.get(k)!;
    if (submitted.has(k)) return 0;
    if (others.has(k) && !marked.has(k)) return others.get(k)!;
    return null;
  };
  const isDone = (k: string) => graded.has(k) || (excused.has(k) && !files.has(k)) || turnedIn(k) !== null;
  const prune = (list: unknown, keep: (a: Work) => boolean) => {
    if (!Array.isArray(list) || !list.length) return;
    const kept = list.filter((a) => !isWork(a) || keep(a));
    if (kept.length !== list.length) list.splice(0, list.length, ...kept);
  };
  // an assignment with no dropbox has nothing to turn in: Schoology's To Do never lists it as overdue, even with the
  // teacher's Missing mark (the same rule as Fullscreen's addWork). Discussions and outside tools are listed as before.
  const nothingToTurnIn = (a: Work) => !!a.noDropbox && a.type !== "discussion" && !a.outside;
  prune(data.OVERDUE, (a) => !isDone(workKey(a)) && !nothingToTurnIn(a));
  const moved: Record<string, unknown>[] = [];
  const ahead = (a: Work) => {
    const k = workKey(a);
    if (graded.has(k)) return false;
    const when = turnedIn(k);
    if (when === null) return true;
    if (!submitted.has(k) && !moved.some((m) => workKey(m as Work) === k)) {
      moved.push({ type: a.type ?? "assignment", title: a.title ?? "Assignment", courseId: a.courseId, id: a.id, submittedOn: when ? dayLabel(when) : String(a.due ?? "") });
    }
    return false;
  };
  prune(data.UPCOMING, ahead);
  prune(data.TODAY, ahead);
  if (moved.length) {
    if (Array.isArray(data.SUBMITTED)) data.SUBMITTED.push(...moved);
    else data.SUBMITTED = moved;
  }
  return input;
}

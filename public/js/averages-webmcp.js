// A.I. agents in the student's own browser: read-only tools for Chrome's WebMCP (document.modelContext).
// An agent working in this tab (Chrome's WebMCP, an agent extension) can ask what's due, grades, categories, files and
// more, and gets the answers from what this page already loaded: no A.I. of ours, and most tools send no request at
// all. A few read one thing more when asked (an assignment's details, a file's text, calendar events, a class's
// folders), the same reads as opening those in the app.
//
// Read-only on Schoology: nothing here turns in, messages, comments, posts or changes a setting. Two tools act on the
// student's own computer (download_file, download_class_files) and one moves this tab (open_page): those are marked
// for the agent to ask the student first (consequentialHint). show_file and close_file only open and close the file
// previewer over the page, for agents that look at the screen (tool results can only be text).
// read_file reads the words in pictures and scanned pages on this device (Tesseract.js in /vendor), never elsewhere. Other people's information stays out: classmates,
// what messages say, contact lists.
//
// On when: the browser has WebMCP (Chrome's origin trial, or chrome://flags/#enable-webmcp-testing), the "webmcp"
// feature switch is on (Flagship), and the account isn't Incognito (under 13, or picked). Signing out (the page
// goes) takes the tools with it; Incognito turned on in Settings takes them away at once.
(function () {
  'use strict';
  if (window.AvWebMCP) return;
  var MC = document.modelContext || navigator.modelContext;   // navigator's is the older name (Chrome before 152)
  var API = location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  // Settings > A.I. Models asks these for the agent guide's card (/agents.md), also in a browser without WebMCP
  window.AvAgents = { supported: !!(MC && typeof MC.registerTool === 'function'), featureOn: featureOn, guide: '/agents.md' };
  if (!MC || typeof MC.registerTool !== 'function') return;
  var DAY = 86400000, MAX_FILE = 10 * 1024 * 1024, MAX_PAGES = 20, MAX_TEXT = 60000;
  var CUTS = [[97, 'A+'], [93, 'A'], [90, 'A-'], [87, 'B+'], [83, 'B'], [80, 'B-'], [77, 'C+'], [73, 'C'], [70, 'C-'], [67, 'D+'], [63, 'D'], [60, 'D-'], [0, 'F']];

  // ---------- small helpers ----------
  function D() { return window.FSD || null; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function r1(n) { return typeof n === 'number' && isFinite(n) ? Math.round(n * 10) / 10 : null; }
  function letterOf(p) { if (typeof p !== 'number' || !isFinite(p)) return ''; for (var i = 0; i < CUTS.length; i++) if (p >= CUTS[i][0]) return CUTS[i][1]; return 'F'; }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function iso(ms) { return typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : null; }
  function dayName(ms) { try { return new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); } catch (e) { return ''; } }
  function seen(kind, id) { try { return window.FSX.seen.has(kind, id); } catch (e) { return false; } }
  /** A tool's answer when it can't: what went wrong and what to do next. */
  function fail(msg, next) { var o = { ok: false, error: msg }; if (next) o.next = next; return o; }
  // the class a tool was asked about: its id, or part of its name ("chem", "period 2" works too)
  function classOf(q) {
    var d = D(); if (!d) return null;
    if (q == null || q === '') return null;
    var s = String(q), n = norm(s);
    var byId = d.C[s]; if (byId) return byId;
    var per = /^(?:p|pd|per|period)\s*(\d{1,2})$/i.exec(s.trim());
    if (per) { var hit = d.CLASSES.filter(function (c) { return c.hasPeriod && c.period === +per[1]; }); if (hit.length === 1) return hit[0]; }
    var exact = d.CLASSES.filter(function (c) { return norm(c.name) === n || norm(c.origName) === n; });
    if (exact.length) return exact[0];
    var part = d.CLASSES.filter(function (c) { return norm(c.name).indexOf(n) >= 0 || norm(c.origName).indexOf(n) >= 0 || (c.teacher && norm(c.teacher).indexOf(n) >= 0); });
    return part.length === 1 ? part[0] : part.length > 1 ? { many: part } : null;
  }
  function needClass(q) {
    var c = classOf(q), d = D();
    if (c && c.many) return { err: fail('"' + q + '" matches more than one class: ' + c.many.map(function (x) { return x.name; }).join(', ') + '.', 'Use the class id from list_classes.') };
    if (!c) return { err: fail(q ? 'No class matches "' + q + '".' : 'Which class?', 'Classes: ' + (d ? d.CLASSES.map(function (x) { return x.name + ' (' + x.id + ')'; }).join(', ') : 'none loaded') + '. Use list_classes for the ids.') };
    return { c: c };
  }
  function classLine(c) { return { id: c.id, name: c.name }; }
  // an assignment by id or part of its title, optionally in one class
  function workOf(q, cls) {
    var d = D(); if (!d || q == null || q === '') return null;
    var s = String(q), n = norm(s), pool = d.ASG.filter(function (a) { return !cls || a.c === cls.id; });
    var gb = [];
    d.CLASSES.forEach(function (c) { if (cls && c.id !== cls.id) return; arr((d.gradebookAll[c.id] || {}).categories).forEach(function (k) { arr(k.assignments).forEach(function (a) { gb.push({ c: c.id, a: a, cat: k.name }); }); }); });
    var one = pool.filter(function (a) { return a.id === s; })[0];
    if (one) return { w: one };
    var g1 = gb.filter(function (x) { return String(x.a.id) === s; })[0];
    if (g1) return { g: g1 };
    var hits = pool.filter(function (a) { return norm(a.t).indexOf(n) >= 0; });
    var ghits = gb.filter(function (x) { return norm(x.a.title).indexOf(n) >= 0 && !hits.some(function (h) { return h.id === String(x.a.id) && h.c === x.c; }); });
    if (hits.length + ghits.length === 1) return hits.length ? { w: hits[0] } : { g: ghits[0] };
    if (hits.length + ghits.length > 1) return { many: hits.map(function (a) { return a.t + ' (' + a.id + ', ' + (d.C[a.c] || {}).name + ')'; }).concat(ghits.map(function (x) { return x.a.title + ' (' + x.a.id + ', ' + (d.C[x.c] || {}).name + ')'; })).slice(0, 12) };
    return null;
  }
  function workLine(a) {
    var d = D(), c = d.C[a.c] || {};
    return {
      id: a.id, title: a.t, class: c.name || '', class_id: a.c, type: a.kind === 'test' ? 'test' : a.disc ? 'discussion' : 'assignment', category: a.cat || '',
      due: iso(a.dueAt), due_text: a.dueAt ? dayName(a.dueAt) + (a.time ? ' at ' + a.time : '') : 'no due date',
      points: a.pts, status: { missing: 'missing', due: 'to do', turned: 'turned in, not graded yet', graded: 'graded' }[a.st] || a.st,
      score: a.st === 'graded' && typeof a.got === 'number' ? a.got + (a.pts ? ' / ' + a.pts : '') : undefined,
      turned_in: a.turnedAt ? iso(a.turnedAt) : a.turned ? a.turned : undefined, late: a.turnedLate || undefined,
      locked: a.locked || undefined, done_on_schoology: !d.canTurnIn(a) || undefined,
    };
  }

  // ---------- the grade math (the same as the pages': FSD.gradeAt) ----------
  function catsOf(c) { return JSON.parse(JSON.stringify(arr(((D().gradebook || {})[c.id] || {}).categories))); }
  function calc(cats) { return D().gradeAt(cats, Infinity); }
  // Schoology's grade with a change: the change our math sees, on top of the grade Schoology reports
  function shifted(c, catsNew) {
    var now = calc(catsOf(c)), then = calc(catsNew);
    if (then == null) return null;
    if (now == null || !(c.pct > 0)) return then;
    return c.pct + (then - now);
  }
  function weighted(cats) { return cats.some(function (k) { return k.weight > 0; }); }
  function catFor(cats, name) {
    if (!name) return null;
    var n = norm(name), hit = cats.filter(function (k) { return norm(k.name) === n; })[0] || cats.filter(function (k) { return norm(k.name).indexOf(n) >= 0; })[0];
    return hit || null;
  }
  function targetPct(t) {
    if (t == null || t === '') return null;
    if (typeof t === 'number') return t;
    var s = String(t).trim().toUpperCase().replace(/\s+/g, '');
    var cut = CUTS.filter(function (x) { return x[1] === s; })[0];
    if (cut) return cut[0];
    var m = /^(\d{1,3}(?:\.\d+)?)%?$/.exec(s);   // a percent, "90" or "90%"
    return m && +m[1] <= 110 ? +m[1] : null;
  }
  // a new graded piece of work in a category (the pages' What-if adds them the same way)
  function addScore(cats, catName, score, points) {
    var k = catFor(cats, catName);
    if (!k) { if (weighted(cats)) return null; k = cats[0] || (cats[0] = { name: 'All work', weight: 0, assignments: [] }); }
    k.assignments = arr(k.assignments).concat([{ id: 'agent-' + Math.random().toString(36).slice(2), title: 'What if', points: points, score: score, graded: true }]);
    return k;
  }

  // ---------- reading a little more, when a tool needs it (each the same read as the app's own) ----------
  var MEMO = {};
  function getJSON(path, keep) {
    var m = MEMO[path]; if (m && Date.now() - m.at < (keep || 300000)) return m.p;
    var p = window.FSX.api(path).catch(function (e) { delete MEMO[path]; throw e; });
    MEMO[path] = { at: Date.now(), p: p };
    return p;
  }
  function zone() { try { return window.averagesTimeZone ? window.averagesTimeZone() : Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } }
  function ymd(ms) { var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function filesNow() {
    var d = D(), f = d && d.raw && d.raw.files;
    if (f && Array.isArray(f.files)) return Promise.resolve(f);
    return getJSON('/data/files');
  }
  function turnedFiles() { var d = D(); return arr(d && d.raw && d.raw.submissions && d.raw.submissions.files); }
  // every file the student can see: class files ("class") and their own turned-in files ("turned")
  function allFiles() {
    return filesNow().then(function (fl) {
      var d = D(), out = [];
      arr(fl && fl.files).forEach(function (f) { if (f && f.id && d.C[f.course] && f.kind !== 'submission') out.push({ src: 'class', id: String(f.id), name: f.name, size: f.size || 0, c: f.course, at: f.at || 0, where: f.parentTitle || '', raw: f }); });
      turnedFiles().forEach(function (f) { if (f && f.id && d.C[f.course]) out.push({ src: 'turned', id: 'turned-' + f.revision + '-' + f.id, name: f.name, size: f.size || 0, c: f.course, at: f.at || 0, where: f.assignmentTitle || '', raw: f }); });
      return out;
    });
  }
  function fileOf(q, list) {
    var s = String(q || ''), n = norm(s);
    var one = list.filter(function (f) { return f.id === s; })[0]; if (one) return one;
    var hits = list.filter(function (f) { return norm(f.name).indexOf(n) >= 0; });
    return hits.length === 1 ? hits[0] : hits.length > 1 ? { many: hits.slice(0, 12) } : null;
  }
  function fileUrl(f, view) {
    var r = f.raw;
    if (f.src === 'turned') return API + '/data/submission-file?section=' + encodeURIComponent(r.course) + '&assignment=' + encodeURIComponent(r.assignment) + '&revision=' + encodeURIComponent(r.revision) + '&file=' + encodeURIComponent(r.id) + (view ? '&view=1' : '');
    return window.FSX.fileUrl(r, view);
  }
  function extOf(name) { return (String(name || '').match(/\.([a-z0-9]{1,8})$/i) || [, ''])[1].toLowerCase(); }

  // ---------- the tools ----------
  var CLASS = { type: 'string', description: 'A class: its id from list_classes, or part of its name ("chem"), or "period 2".' };
  var T = [];
  function tool(name, description, props, required, run, hints) {
    T.push({
      name: name, description: description,
      inputSchema: { type: 'object', properties: props || {}, required: required || [], additionalProperties: false },
      annotations: Object.assign({ readOnlyHint: true }, hints || {}),
      run: run,
    });
  }

  tool('list_classes', "The student's classes this grading period: id, name, teacher, period, grade (letter and percent), predicted grade, and how much is missing or due this week. Start here to get class ids.", {}, [], function () {
    var d = D();
    return { term: d.term || undefined, classes: d.CLASSES.map(function (c) { return { id: c.id, name: c.name, teacher: c.teacher || undefined, period: c.hasPeriod ? c.period : undefined, section: c.section || undefined,
      grade: c.none ? 'no grades yet' : (c.grade || letterOf(c.pct)), percent: c.none ? null : r1(c.pct), predicted: c.predicted || undefined, predicted_percent: c.none ? undefined : r1(c.predictedPct), trend: c.dir, missing: c.missing, due_this_week: c.due }; }) };
  });

  tool('class_grades', "One class's grade: letter and percent, predicted grade, trend, and its graded scores newest first (with any teacher comment), plus work worth points that isn't graded yet.", { class: CLASS }, ['class'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c, d = D();
    var scores = d.WORK.filter(function (w) { return w.c === c.id; }).slice(0, 40).map(function (w) { return { id: w.id, title: w.n, category: w.cat, score: w.got, out_of: w.of, percent: w.got != null && w.of > 0 ? r1(w.got / w.of * 100) : null, graded: w.on || undefined, missing: w.missing || undefined, teacher_comment: w.note || undefined }; });
    return { class: classLine(c), grade: c.none ? 'no grades yet' : (c.grade || letterOf(c.pct)), percent: c.none ? null : r1(c.pct), predicted: c.predicted || undefined, predicted_percent: c.none ? undefined : r1(c.predictedPct), trend: c.dir,
      scores: scores, not_graded_yet: d.PENDING.filter(function (p) { return p.c === c.id; }).map(function (p) { return { id: p.id, title: p.n, category: p.cat, points: p.of, due: iso(p.due) }; }) };
  }, { untrustedContentHint: true });

  tool('grading_categories', "How one class's grade is made up: each grading category with its weight, the student's percent in it, points earned and possible, how many are graded and still coming, how much it pulls the grade up or down, and how much one 10-point assignment there would move the grade. Says when a class is graded by total points instead of weights.", { class: CLASS }, ['class'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c, cats = catsOf(c), W = weighted(cats), d = D();
    if (!cats.length) return fail('Schoology has no grading categories for ' + c.name + ' yet.', 'Try class_grades for its scores.');
    var overall = calc(cats), totalW = 0;
    cats.forEach(function (x) { if (x.weight > 0 && arr(x.assignments).some(function (a2) { return a2.graded && typeof a2.score === 'number' && a2.points > 0; })) totalW += x.weight; });
    var out = cats.filter(function (x) { return W ? x.weight > 0 : true; }).map(function (x) {
      var e = 0, p = 0, n = 0, coming = 0;
      arr(x.assignments).forEach(function (a2) { if (a2.graded && typeof a2.score === 'number' && a2.points > 0) { e += a2.score; p += a2.points; n++; } else if (!a2.graded && !a2.excused && a2.points > 0) coming++; });
      var pct = p > 0 ? e / p * 100 : null;
      var pull = pct != null && overall != null ? (W ? (pct - overall) * x.weight / Math.max(1, totalW) : (pct - overall) * p / Math.max(1, arr(cats).reduce(function (s, y) { return s + arr(y.assignments).reduce(function (t, z) { return t + (z.graded && z.points > 0 ? z.points : 0); }, 0); }, 0))) : null;
      var full = catsOf(c), zero = catsOf(c);
      addScore(full, x.name, 10, 10); addScore(zero, x.name, 0, 10);
      var up = shifted(c, full), down = shifted(c, zero);
      return { name: x.name, weight: W ? x.weight : undefined, percent: r1(pct), earned: r1(e), possible: r1(p), graded: n, still_coming: coming,
        pulls_grade: pull == null ? null : r1(pull), next_10_points_full_marks: up == null || !(c.pct > 0) ? null : r1(up - c.pct), next_10_points_zero: down == null || !(c.pct > 0) ? null : r1(down - c.pct) };
    });
    var low = out.filter(function (x) { return x.percent != null; }).sort(function (x, y) { return x.percent - y.percent; })[0];
    return { class: classLine(c), graded_by: W ? 'weighted categories' : 'total points (no weights)', percent: r1(c.pct), categories: out,
      summary: (W ? 'Weighted: ' + out.map(function (x) { return x.name + ' ' + x.weight + '%'; }).join(', ') + '. ' : 'Graded by total points. ') + (low ? 'Lowest category: ' + low.name + ' at ' + low.percent + '%.' : '') };
  });

  tool('grade_history', "How a grade has changed over time: one class's grade after each graded assignment, or each class's grade by day as this device saw it (up to 120 days).", { class: CLASS }, [], function (a) {
    var d = D();
    if (a.class) {
      var k = needClass(a.class); if (k.err) return k.err; var c = k.c;
      return { class: classLine(c), after_each_grade: c.points.map(function (v, i) { return { percent: r1(v), date: c.dates[i] || undefined, assignment: c.titles[i] || undefined }; }).slice(-60),
        by_day: arr((d.days || {})[c.id]).map(function (x) { return { day: x[0], percent: r1(x[1]) }; }).slice(-120) };
    }
    return { classes: d.CLASSES.map(function (c) { return { class: classLine(c), by_day: arr((d.days || {})[c.id]).map(function (x) { return { day: x[0], percent: r1(x[1]) }; }).slice(-60) }; }) };
  });

  tool('gpa', "The student's GPA and weighted GPA from their current grades, on the GPA scale set in Averages (points per letter, Honors and AP bonus), and the GPA their predicted grades are on track for.", {}, [], function () {
    var d = D(), G = window.AveragesGPA;
    if (!G) return fail('The GPA scale isn\'t loaded on this page.', 'Try again in a moment, or open the Grades page.');
    var now = d.CLASSES.filter(function (c) { return !c.none; }).map(function (c) { return { id: c.id, name: c.name, grade: c.grade || letterOf(c.pct) }; });
    var pred = d.CLASSES.filter(function (c) { return !c.none; }).map(function (c) { return { id: c.id, name: c.name, grade: c.predicted || letterOf(c.predictedPct) }; });
    var a = G.compute(now), b = G.compute(pred);
    return { gpa: a.unweighted == null ? null : Math.round(a.unweighted * 100) / 100, weighted_gpa: a.weighted == null ? null : Math.round(a.weighted * 100) / 100, classes_counted: a.count,
      predicted_gpa: b.unweighted == null ? null : Math.round(b.unweighted * 100) / 100, predicted_weighted_gpa: b.weighted == null ? null : Math.round(b.weighted * 100) / 100,
      levels: now.map(function (c) { return { class: c.name, level: G.level(d.C[c.id]) }; }) };
  });

  tool('what_if', "What a class grade would become with made-up scores, like the What-if grades tool. Nothing is saved. Each score is either for an assignment that isn't graded yet (by id or title) or a new one (points and category).", {
    class: CLASS,
    scores: { type: 'array', description: 'The made-up scores.', items: { type: 'object', additionalProperties: false, properties: {
      assignment: { type: 'string', description: 'An assignment not graded yet: its id or title.' },
      score: { type: 'number', description: 'Points scored.' },
      points: { type: 'number', description: 'What it is worth, for a new one (default 100).' },
      category: { type: 'string', description: 'Its grading category, for a new one (needed when the class uses weights).' } }, required: ['score'] } },
  }, ['class', 'scores'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c, cats = catsOf(c), used = [];
    var list = arr(a.scores).slice(0, 30);
    if (!list.length) return fail('No scores given.', 'Give scores like [{ "score": 85, "points": 100, "category": "Tests" }].');
    for (var i = 0; i < list.length; i++) {
      var s = list[i], sc = Number(s.score);
      if (!isFinite(sc) || sc < 0) return fail('Score ' + (i + 1) + ' isn\'t a number of points.');
      if (s.assignment) {
        var hit = null, n = norm(s.assignment);
        cats.forEach(function (x) { arr(x.assignments).forEach(function (y) { if (!hit && (String(y.id) === String(s.assignment) || norm(y.title).indexOf(n) >= 0)) hit = [x, y]; }); });
        if (!hit) return fail('No assignment in ' + c.name + ' matches "' + s.assignment + '".', 'Use class_grades for its assignments, or give points and a category for a new one.');
        hit[1].score = sc; hit[1].graded = true; if (!(hit[1].points > 0)) hit[1].points = Number(s.points) > 0 ? Number(s.points) : 100;
        used.push({ assignment: hit[1].title, category: hit[0].name, score: sc, out_of: hit[1].points });
      } else {
        var pts = Number(s.points) > 0 ? Number(s.points) : 100, kk = addScore(cats, s.category, sc, pts);
        if (!kk) return fail(c.name + ' uses weighted categories, so a new score needs one.', 'Categories: ' + catsOf(c).map(function (x) { return x.name; }).join(', ') + '.');
        used.push({ new_assignment: true, category: kk.name, score: sc, out_of: pts });
      }
    }
    var v = shifted(c, cats);
    if (v == null) return fail('Couldn\'t work out a grade for ' + c.name + '.');
    return { class: classLine(c), now: { percent: r1(c.pct), grade: c.grade || letterOf(c.pct) }, would_be: { percent: r1(v), grade: letterOf(v) }, change: r1(v - c.pct), used: used, saved: false };
  });

  tool('what_it_takes', "The score the student needs to reach a target grade in a class: on one assignment (an ungraded one by id or title, or a new one of some points in a category), or the same percent on everything still to come in a category (\"the rest of my tests\").", {
    class: CLASS,
    target: { type: 'string', description: 'The grade wanted: a letter (A, B+) or a percent (90).' },
    assignment: { type: 'string', description: 'An assignment not graded yet: its id or title.' },
    points: { type: 'number', description: 'What a new assignment is worth (default 100).' },
    category: { type: 'string', description: 'The grading category. With "rest_of_category", every ungraded assignment there.' },
    rest_of_category: { type: 'boolean', description: 'Solve for the same percent on every ungraded assignment in the category.' },
  }, ['class', 'target'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c, goal = targetPct(a.target);
    if (goal == null) return fail('The target "' + a.target + '" isn\'t a letter or a percent.', 'Use a letter like B+ or a percent like 87.');
    var base = catsOf(c), setup;
    if (a.rest_of_category) {
      var cat = catFor(base, a.category);
      if (!cat) return fail('Which category?', 'Categories: ' + base.map(function (x) { return x.name; }).join(', ') + '.');
      var todo = arr(cat.assignments).filter(function (y) { return !y.graded && !y.excused && y.points > 0; });
      if (!todo.length) return fail('Nothing ungraded in ' + cat.name + ' yet, so nothing to solve for.', 'Try a new assignment with points instead.');
      setup = function (p) { var cs = catsOf(c), kx = catFor(cs, cat.name); arr(kx.assignments).forEach(function (y) { if (!y.graded && !y.excused && y.points > 0) { y.score = y.points * p / 100; y.graded = true; } }); return cs; };
      var res = solve(c, setup, goal, 100);
      return answer(c, goal, res, { category: cat.name, assignments: todo.length, as: 'percent on each' });
    }
    var pts = Number(a.points) > 0 ? Number(a.points) : 100, label = { new_assignment: true, points: pts };
    if (a.assignment) {
      var w = workOf(a.assignment, c);
      if (!w || w.many) return fail(w && w.many ? 'More than one assignment matches: ' + w.many.join('; ') : 'No assignment in ' + c.name + ' matches "' + a.assignment + '".', 'Use its id from class_grades or whats_due.');
      var id = w.w ? w.w.id : String(w.g.a.id);
      var found = null; base.forEach(function (x) { arr(x.assignments).forEach(function (y) { if (String(y.id) === id) found = [x, y]; }); });
      if (!found) return fail('That assignment isn\'t in ' + c.name + '\'s gradebook yet, so it doesn\'t count toward the grade.');
      pts = found[1].points > 0 ? found[1].points : pts; label = { assignment: found[1].title, category: found[0].name, points: pts };
      setup = function (s) { var cs = catsOf(c); cs.forEach(function (x) { arr(x.assignments).forEach(function (y) { if (String(y.id) === id) { y.score = s; y.graded = true; y.points = pts; } }); }); return cs; };
    } else {
      if (weighted(base) && !catFor(base, a.category)) return fail(c.name + ' uses weighted categories, so a new assignment needs one.', 'Categories: ' + base.map(function (x) { return x.name; }).join(', ') + '.');
      if (a.category) label.category = (catFor(base, a.category) || {}).name;
      setup = function (s) { var cs = catsOf(c); addScore(cs, a.category, s, pts); return cs; };
    }
    return answer(c, goal, solve(c, setup, goal, pts), Object.assign(label, { as: 'points' }));
  });
  // the lowest score (0 to max) that reaches goal; null when even max doesn't
  function solve(c, setup, goal, max) {
    var top = shifted(c, setup(max)), bottom = shifted(c, setup(0));
    if (top == null) return { none: true };
    if (bottom != null && bottom >= goal) return { s: 0, already: true };
    if (top < goal) return { s: null, best: top };
    var lo = 0, hi = max;
    for (var i = 0; i < 40; i++) { var mid = (lo + hi) / 2, v = shifted(c, setup(mid)); if (v >= goal) hi = mid; else lo = mid; }
    return { s: Math.ceil(hi * 10) / 10 };
  }
  function answer(c, goal, r, what) {
    var o = { class: classLine(c), target: { percent: goal, grade: letterOf(goal) }, now: { percent: r1(c.pct), grade: c.grade || letterOf(c.pct) }, on: what };
    if (r.none) return fail('Couldn\'t work out a grade for ' + c.name + '.');
    if (r.already) { o.needed = 0; o.summary = 'Already there: even a 0 keeps ' + c.name + ' at ' + letterOf(goal) + ' or above.'; return o; }
    if (r.s == null) { o.needed = null; o.possible = false; o.best_possible = r1(r.best); o.summary = 'Not possible: even full marks gets ' + c.name + ' to ' + r1(r.best) + '%.'; return o; }
    o.needed = r.s; o.possible = true;
    o.summary = what.as === 'percent on each' ? 'About ' + r.s + '% on each of the ' + what.assignments + ' left in ' + what.category + '.' : r.s + ' out of ' + what.points + ' (' + r1(r.s / what.points * 100) + '%).';
    return o;
  }

  tool('grade_odds', "The chance of finishing each class at each letter grade, from Averages' Grade odds (Averages Plus).", { class: CLASS }, [], function (a) {
    var d = D();
    if (d.oddsPlus) return fail('Grade odds come with Averages Plus.', 'Use what_it_takes or what_if instead.');
    var list = a.class ? [needClass(a.class)] : d.CLASSES.map(function (c) { return { c: c }; });
    if (list[0] && list[0].err) return list[0].err;
    return { classes: list.map(function (x) { var c = x.c; return { class: classLine(c), odds: c.odds ? { likely_low: r1(c.odds.low), likely_high: r1(c.odds.high), letters: c.odds.letters.map(function (l) { return { grade: l[0], chance_percent: r1(l[1]) }; }) } : null }; }) };
  });

  tool('whats_due', "What's due, soonest first: assignments, tests and discussions due in the next days (default 7), with status (to do, turned in, graded), points and whether it's turned in on Schoology instead of here.", {
    days: { type: 'number', description: 'How many days ahead (1 to 60, default 7).' }, class: CLASS,
    type: { type: 'string', enum: ['any', 'assignment', 'test', 'discussion'], description: 'Only one kind (default any).' },
    include_done: { type: 'boolean', description: 'Also list work already turned in or graded (default false).' },
  }, [], function (a) {
    var d = D(), now = Date.now(), days = Math.max(1, Math.min(60, Number(a.days) || 7)), end = now + days * DAY, cls = null;
    if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    var l = d.ASG.filter(function (x) { return x.dueAt && x.dueAt >= now && x.dueAt <= end && (!cls || x.c === cls.id) && (a.include_done || x.st === 'due' || x.st === 'missing') && !(window.FSX.lockedHidden && window.FSX.lockedHidden(x)); })
      .filter(function (x) { var t = a.type || 'any'; return t === 'any' || (t === 'test' ? x.kind === 'test' : t === 'discussion' ? x.disc : x.kind === 'assignment' && !x.disc); })
      .sort(function (x, y) { return x.dueAt - y.dueAt; });
    return { from: iso(now), days: days, count: l.length, work: l.slice(0, 80).map(workLine) };
  });

  tool('missing_work', "Work that's missing: past due and not turned in (and not graded or excused), with how many days late and whether the teacher marked it missing.", { class: CLASS }, [], function (a) {
    var d = D(), now = Date.now(), cls = null;
    if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    var l = d.ASG.filter(function (x) { return x.st === 'missing' && (!cls || x.c === cls.id); }).sort(function (x, y) { return (x.dueAt || 0) - (y.dueAt || 0); });
    return { count: l.length, work: l.slice(0, 80).map(function (x) { return Object.assign(workLine(x), { days_late: x.dueAt ? Math.max(0, Math.floor((now - x.dueAt) / DAY)) : null, marked_missing_by_teacher: x.marked || undefined }); }) };
  });

  tool('assignment_details', "Everything about one assignment: its instructions, attached files and links, points, due date, category, status and score, whether submissions are open, and comments between the student and teacher on their submission. Reads Schoology once or twice.", {
    assignment: { type: 'string', description: 'Its id, or part of its title.' }, class: CLASS,
  }, ['assignment'], function (a) {
    var cls = null; if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    var w = workOf(a.assignment, cls);
    if (!w) return fail('No assignment matches "' + a.assignment + '".', 'Use whats_due, missing_work or find to get its id.');
    if (w.many) return fail('More than one assignment matches: ' + w.many.join('; ') + '.', 'Use its id.');
    var d = D(), row = w.w || null, g = w.g || null, sec = row ? row.c : g.c, id = row ? row.id : String(g.a.id), z = zone();
    var base = row ? workLine(row) : { id: id, title: g.a.title, class: (d.C[sec] || {}).name, class_id: sec, category: g.cat, points: g.a.points, due: iso(g.a.due),
      status: g.a.graded ? 'graded' : g.a.missing ? 'missing' : 'not graded', score: g.a.graded && typeof g.a.score === 'number' ? g.a.score + ' / ' + g.a.points : undefined, teacher_comment: g.a.comment || undefined };
    var gb = null; arr((d.gradebookAll[sec] || {}).categories).forEach(function (x) { arr(x.assignments).forEach(function (y) { if (String(y.id) === id) gb = y; }); });
    if (gb && gb.comment) base.teacher_comment = gb.comment;
    var disc = row && row.disc;
    var det = getJSON('/data/assignment?section=' + encodeURIComponent(sec) + '&id=' + encodeURIComponent(id) + (disc ? '&type=discussion' : '') + (z ? '&tz=' + encodeURIComponent(z) : '')).catch(function () { return null; });
    var com = getJSON('/submit/comments?section=' + encodeURIComponent(sec) + '&assignment=' + encodeURIComponent(id), 60000).catch(function () { return null; });
    return Promise.all([det, com]).then(function (r) {
      var x = r[0];
      if (x) {
        base.instructions = String(x.description || '').slice(0, 8000) || undefined;
        base.files = arr(x.files).map(function (f) { return { name: f.name, size: f.size }; });
        base.links = arr(x.links).map(function (l) { return { title: l.title, url: l.url }; });
        base.submissions = x.submissions === 'none' ? 'no dropbox (not turned in online)' : x.submissions === 'closed' ? 'closed by the teacher' : 'open';
      } else base.instructions_unavailable = true;
      var cm = r[1] && Array.isArray(r[1].comments) ? r[1].comments : null;
      if (cm) base.submission_comments = cm.slice(-30).map(function (m) { return { from: m.mine ? 'student' : 'teacher', text: String(m.text || m.comment || '').slice(0, 2000), at: m.at ? iso(+m.at) : m.created ? iso(+m.created * (+m.created < 1e12 ? 1000 : 1)) : undefined }; });
      return base;
    });
  }, { untrustedContentHint: true });

  tool('submission_history', "What the student turned in and when: each assignment with its newest turn-in time, whether it was late, and the files (newest first).", { class: CLASS, days: { type: 'number', description: 'How far back, in days (default 60).' } }, [], function (a) {
    var d = D(), cls = null, since = Date.now() - Math.max(1, Math.min(400, Number(a.days) || 60)) * DAY;
    if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    var l = d.ASG.filter(function (x) { return (x.turnedAt || x.turned) && (!cls || x.c === cls.id) && (!x.turnedAt || x.turnedAt >= since); }).sort(function (x, y) { return (y.turnedAt || 0) - (x.turnedAt || 0); });
    return { count: l.length, turned_in: l.slice(0, 80).map(function (x) { return { id: x.id, title: x.t, class: (d.C[x.c] || {}).name, turned_in: x.turnedAt ? iso(x.turnedAt) : x.turned, late: x.turnedLate || false, files: arr(x.sent).map(function (f) { return f.name; }), posted_reply: x.posted || undefined, status: x.st === 'graded' ? 'graded' : 'not graded yet' }; }) };
  });

  tool('workload', "How busy the coming days are: for each day, how many things are due, their points, and which are tests. Good for planning what to start when.", { days: { type: 'number', description: 'How many days ahead (1 to 30, default 14).' } }, [], function (a) {
    var d = D(), now = Date.now(), days = Math.max(1, Math.min(30, Number(a.days) || 14)), by = {};
    d.ASG.forEach(function (x) {
      if (!x.dueAt || x.dueAt < now || x.dueAt > now + days * DAY || x.st !== 'due') return;
      var k = ymd(x.dueAt), b = by[k] || (by[k] = { day: k, weekday: dayName(x.dueAt), count: 0, points: 0, tests: [], items: [] });
      b.count++; b.points += x.pts || 0; if (x.kind === 'test') b.tests.push(x.t); b.items.push(x.t + ' (' + (d.C[x.c] || {}).name + ')');
    });
    var l = Object.keys(by).sort().map(function (k) { return by[k]; });
    var busiest = l.slice().sort(function (x, y) { return y.count - x.count || y.points - x.points; })[0];
    return { days: days, by_day: l, busiest_day: busiest ? busiest.weekday : null, missing_now: d.ASG.filter(function (x) { return x.st === 'missing'; }).length };
  });

  tool('streak', "The student's on-time streak: how many assignments in a row they turned in on time, or whether it's paused by missing work.", {}, [], function () {
    var d = D(), missing = d.ASG.filter(function (x) { return x.st === 'missing' && !(window.FSX.lockedHidden && window.FSX.lockedHidden(x)); }).length;
    var off = false; try { off = (JSON.parse(localStorage.getItem('averages_settings_options') || '{}') || {}).turnInSummary === false; } catch (e) { off = false; }
    if (off) return fail('The on-time streak is turned off in Settings (Summary after turning in).');
    return getJSON('/streak', 60000).then(function (r) {
      var n = r && typeof r.streak === 'number' ? r.streak : 0;
      return { on_time_in_a_row: n, paused: missing > 0, missing: missing, summary: missing ? 'Paused: ' + missing + ' missing. Turning those in starts it again.' : n < 3 ? n + ' of 3 on time to start a streak.' : n + ' on time in a row.' };
    }, function () { return fail('Couldn\'t read the streak just now.', 'Try again in a moment.'); });
  });

  tool('whats_new', "What's new for the student, newest first: new grades and grade changes, new assignments and files, teachers' posts, and new messages (who they're from only, never what they say). Unseen ones by default.", {
    class: CLASS, include_seen: { type: 'boolean', description: 'Also list ones already seen (default false).' },
  }, [], function (a) {
    var d = D(), cls = null;
    if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    var l = d.NT.filter(function (it) { return (!cls || it.c === cls.id) && (a.include_seen || !seen(it.kind, it.raw)); }).sort(function (x, y) { return (x.ago || 0) - (y.ago || 0); });
    return { count: l.length, items: l.slice(0, 60).map(function (it) {
      var c = (d.C[it.c] || {}).name || undefined, ago = typeof it.ago === 'number' ? (it.ago < 60 ? it.ago + ' min ago' : it.ago < 1440 ? Math.round(it.ago / 60) + ' h ago' : Math.round(it.ago / 1440) + ' days ago') : undefined;
      if (it.k === 'msg') return { type: 'message', from: String(it.t || '').split(':')[0], class: c, when: ago, unseen: !seen(it.kind, it.raw) };
      if (it.k === 'graded') return { type: it.changed ? 'grade changed' : 'new grade', assignment: it.t, score: it.got + ' / ' + it.of, class: c, when: ago, unseen: !seen(it.kind, it.raw), assignment_id: it.aid };
      if (it.k === 'ann') return { type: 'teacher post', text: it.t, from: String(it.d || '').split(' · ')[0], class: c, when: ago, unseen: !seen(it.kind, it.raw) };
      return { type: it.ic === 'material' ? 'new file' : 'new assignment', title: it.t, detail: it.d, class: c, when: ago, unseen: !seen(it.kind, it.raw) };
    }) };
  }, { untrustedContentHint: true });

  tool('class_updates', "Posts and announcements a teacher made in one class, newest first.", { class: CLASS, count: { type: 'number', description: 'How many (default 10, at most 40).' } }, ['class'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c, d = D();
    var l = arr(d.updates).filter(function (u) { return u.courseId === c.id; }).slice(0, Math.max(1, Math.min(40, Number(a.count) || 10)));
    return { class: classLine(c), posts: l.map(function (u) { return { from: u.from || 'Teacher', when: u.when || '', text: String(u.body || '').slice(0, 4000), comments: typeof u.comments === 'number' ? u.comments : undefined }; }) };
  }, { untrustedContentHint: true });

  tool('class_info', "One class at a glance: teacher(s), period and section, grade, how much is missing and due this week, and what's due next.", { class: CLASS }, ['class'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c, d = D(), now = Date.now();
    var next = d.ASG.filter(function (x) { return x.c === c.id && x.dueAt && x.dueAt >= now && x.st === 'due'; }).sort(function (x, y) { return x.dueAt - y.dueAt; })[0];
    return { class: classLine(c), original_name: c.origName !== c.name ? c.origName : undefined, teachers: arr(c.teachers).map(function (t) { return t.name; }).concat(c.teachers && c.teachers.length ? [] : c.teacher ? [c.teacher] : []),
      period: c.hasPeriod ? c.period : undefined, section: c.section || undefined, grade: c.none ? 'no grades yet' : (c.grade || letterOf(c.pct)), percent: c.none ? null : r1(c.pct), predicted: c.predicted || undefined,
      missing: c.missing, due_this_week: c.due, next_due: next ? workLine(next) : null, unseen_updates: c.updates };
  });

  tool('calendar', "Events on the student's calendar between two dates: class events, due dates and tests from Schoology, and school dates (days off, events) they added on the Calendar page. Reads Schoology once.", {
    start: { type: 'string', description: 'First day, YYYY-MM-DD (default today).' }, end: { type: 'string', description: 'Last day, YYYY-MM-DD (default 14 days on; at most 120 days after start).' }, class: CLASS,
  }, [], function (a) {
    var d = D(), s = /^\d{4}-\d{2}-\d{2}$/.test(a.start || '') ? a.start : ymd(Date.now()), e = /^\d{4}-\d{2}-\d{2}$/.test(a.end || '') ? a.end : ymd(Date.parse(s + 'T12:00:00') + 14 * DAY);
    if (Date.parse(e) < Date.parse(s)) return fail('The end is before the start.');
    if ((Date.parse(e) - Date.parse(s)) / DAY > 120) e = ymd(Date.parse(s + 'T12:00:00') + 120 * DAY);
    var cls = null; if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    var z = zone(), school = [];
    try { school = arr(JSON.parse(localStorage.getItem('averages_calendar_dates') || '[]')).filter(function (x) { return x && x.date >= s && x.date <= e; }).map(function (x) { return { date: x.date, title: x.t, type: x.kind === 'off' ? 'no school' : 'school event' }; }); } catch (err) { school = []; }
    return getJSON('/data/events?start=' + s + '&end=' + e + (cls ? '&course=' + encodeURIComponent(cls.id) : '') + (z ? '&tz=' + encodeURIComponent(z) : '')).then(function (r) {
      var ev = arr(r && (r.events || r.EVENTS || r)).filter(function (x) { return x && x.date; });
      return { start: s, end: e, events: ev.slice(0, 200).map(function (x) { return { date: x.date, time: x.time || (x.allDay ? 'all day' : undefined), title: x.title, type: x.type, class: (d.C[x.source] || d.C[x.course] || {}).name || undefined, points: x.points || undefined }; }), school_dates: school };
    }, function () { return { start: s, end: e, events: null, events_unavailable: true, school_dates: school }; });
  }, { untrustedContentHint: true });

  tool('find', "Search the student's classes, assignments, files and teachers' posts for words (titles and post text). Classmates aren't searched.", { query: { type: 'string', description: 'Words to look for.' } }, ['query'], function (a) {
    var d = D(), q = norm(a.query); if (!q) return fail('What should it look for?');
    var words = q.split(' '), has = function (s) { var t = norm(s); return words.every(function (w) { return t.indexOf(w) >= 0; }); };
    var out = { classes: d.CLASSES.filter(function (c) { return has(c.name + ' ' + (c.teacher || '')); }).map(classLine),
      assignments: d.ASG.filter(function (x) { return has(x.t); }).slice(0, 25).map(workLine),
      posts: arr(d.updates).filter(function (u) { return has(u.body); }).slice(0, 10).map(function (u) { return { class: (d.C[u.courseId] || {}).name, from: u.from, when: u.when, text: String(u.body || '').slice(0, 600) }; }) };
    return allFiles().then(function (fs) { out.files = fs.filter(function (f) { return has(f.name); }).slice(0, 25).map(fileLine); return out; }, function () { out.files_unavailable = true; return out; });
  }, { untrustedContentHint: true });
  function fileLine(f) { var d = D(); return { id: f.id, name: f.name, type: extOf(f.name) || undefined, size_kb: f.size ? Math.max(1, Math.round(f.size / 1024)) : undefined, class: (d.C[f.c] || {}).name, from: f.src === 'turned' ? 'turned in by the student' : 'teacher', in: f.where || undefined, added: iso(f.at) }; }

  tool('class_materials', "What a teacher posted in one class: its folders and the materials in them (documents, pages, links, assignments), by title. Reads Schoology once.", { class: CLASS }, ['class'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c;
    return getJSON('/data/folders?course=' + encodeURIComponent(c.id)).then(function (r) {
      var fold = {}; arr(r && r.folders).forEach(function (f) { fold[f.id] = f.title; });
      return { class: classLine(c), folders: arr(r && r.folders).map(function (f) { return { id: f.id, title: f.title, inside: f.parent ? fold[f.parent] || f.parent : undefined }; }),
        materials: arr(r && r.items).slice(0, 300).map(function (x) { var p = String(x.key || '').split(':'); return { kind: p[0], id: p[1], title: x.title, folder: x.folder ? fold[x.folder] || x.folder : 'top level' }; }), partial: !!(r && r.partial) || undefined };
    }, function () { return fail('Couldn\'t read ' + c.name + '\'s materials just now.', 'Try again in a moment.'); });
  }, { untrustedContentHint: true });

  tool('drafts', "Drafts the student started for assignments with Edit in Google Drive or Edit in Canva: name, kind, which assignment, and when last edited.", {}, [], function () {
    var d = D(), out = { google: null, canva: null };
    var name = function (sec, id) { var w = d.ASG.filter(function (x) { return x.c === sec && x.id === String(id); })[0]; return w ? w.t : undefined; };
    var g = getJSON('/cloud/gdrive/drafts', 60000).then(function (r) { out.google = arr(r && r.drafts).slice(0, 30).map(function (x) { return { name: x.name, kind: x.mimeType || x.kind, assignment: name(x.section, x.assignment), class: (d.C[x.section] || {}).name, edited: iso(+x.modifiedTime) }; }); }, function () { out.google = null; });
    var cv = getJSON('/canva/drafts', 60000).then(function (r) { out.canva = arr(r && r.drafts).slice(0, 30).map(function (x) { return { name: x.title || 'Canva design', assignment: name(x.section, x.assignment), class: (d.C[x.section] || {}).name, edited: iso(+x.updatedAt) }; }); }, function () { out.canva = null; });
    return Promise.all([g, cv]).then(function () { if (out.google == null) out.google_note = 'Google Drive isn\'t connected (or couldn\'t be read).'; if (out.canva == null) out.canva_note = 'Canva isn\'t connected (or couldn\'t be read).'; return out; });
  });

  tool('list_files', "Files the student can see: files teachers posted in their classes, and the files the student turned in. Name, type, size, class, where it's posted and when. Use the id with read_file, show_file or download_file.", {
    class: CLASS, from: { type: 'string', enum: ['any', 'teacher', 'student'], description: 'Teachers\' files, the student\'s turned-in files, or both (default).' },
  }, [], function (a) {
    var cls = null; if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
    return allFiles().then(function (fs) {
      var l = fs.filter(function (f) { return (!cls || f.c === cls.id) && (!a.from || a.from === 'any' || (a.from === 'student') === (f.src === 'turned')); }).sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
      return { count: l.length, files: l.slice(0, 150).map(fileLine) };
    }, function () { return fail('Couldn\'t read the files just now.', 'Try again in a moment.'); });
  });

  // a file's words: PDFs (and Word, PowerPoint and Excel files Schoology has a PDF copy of) read here with the pages'
  // own PDF reader, text files as they are. Pictures and the rest: not read.
  // ---------- words in pictures (text recognition, on this device) ----------
  // Tesseract.js (/vendor, Apache-2.0), loaded the first time an agent reads a picture or a scanned page: about 7 MB
  // once, then the browser's cache. Nothing is sent anywhere and nothing is kept in storage (cacheMethod none). One
  // worker at a time, closed after 2 minutes unused so its memory comes back.
  var OCR_DIR = '/vendor/', OCR = null, OCR_IDLE = 0, MAX_OCR_PAGES = 5, PIC_RE = /^(png|jpe?g|gif|webp|bmp)$/;
  function ocrLib() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    return new Promise(function (ok, no) { var el = document.createElement('script'); el.src = OCR_DIR + 'tesseract-7.0.0/tesseract.min.js'; el.onload = function () { window.Tesseract ? ok(window.Tesseract) : no(new Error('no_ocr')); }; el.onerror = function () { no(new Error('no_ocr')); }; document.head.appendChild(el); });
  }
  function ocrWorker() {
    clearTimeout(OCR_IDLE);
    if (!OCR) OCR = ocrLib().then(function (TS) {
      return TS.createWorker('eng', 1, { workerPath: OCR_DIR + 'tesseract-7.0.0/worker.min.js', corePath: OCR_DIR + 'tesseract-core-7.0.0/', langPath: OCR_DIR + 'tesseract-data-eng-1.0.0', workerBlobURL: false, cacheMethod: 'none', gzip: true });
    });
    OCR.catch(function () { OCR = null; });
    return OCR;
  }
  function ocrDone() { clearTimeout(OCR_IDLE); OCR_IDLE = setTimeout(function () { var w = OCR; OCR = null; if (w) w.then(function (x) { x.terminate(); }, function () {}); }, 120000); }
  /** The words in a picture (a canvas): { text, confidence } */
  function ocr(canvas) {
    return ocrWorker().then(function (w) { return w.recognize(canvas); }).then(function (r) {
      ocrDone(); var t = String(r && r.data && r.data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      return { text: t, confidence: r && r.data && typeof r.data.confidence === 'number' ? Math.round(r.data.confidence) : undefined };
    }, function (e) { ocrDone(); throw e; });
  }
  // a picture file onto a canvas, at most 3000 px on its longest side (bigger only slows recognition down)
  function picCanvas(blob) {
    return createImageBitmap(blob).then(function (bm) {
      var k = Math.min(1, 3000 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); bm.close && bm.close(); return c;
    });
  }
  // one PDF page drawn at about 2x, for the pages with no text in them (scans, photos of worksheets)
  function pageCanvas(pg) {
    var v1 = pg.getViewport({ scale: 1 }), k = Math.min(2.5, 2400 / Math.max(v1.width, v1.height)), vp = pg.getViewport({ scale: k }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    return pg.render({ canvasContext: g, viewport: vp }).promise.then(function () { return c; });
  }
  var PIC_NOTE = 'Read from a picture on this device: words can be misread, and drawings, graphs and handwriting may be missed. show_file opens it on screen to look at.';
  function readFileOf(a) {
    return allFiles().then(function (fs) {
      var f = fileOf(a.file, fs);
      if (!f) return { err: fail('No file matches "' + a.file + '".', 'Use list_files or find to get its id.') };
      if (f.many) return { err: fail('More than one file matches: ' + f.many.map(function (x) { return x.name + ' (' + x.id + ')'; }).join('; ') + '.', 'Use its id.') };
      return { f: f };
    });
  }
  // how the app shows a file: the address, and 'pdf' for Schoology's PDF copy of an Office file
  function viewOf(f) {
    var x = extOf(f.name), pdfCopy = f.src === 'class' && f.raw.preview === true && x !== 'pdf';
    return { x: x, pdfCopy: pdfCopy, url: pdfCopy ? window.FSX.fileUrl(f.raw, false) + '&as=pdf' : fileUrl(f, true) };
  }

  tool('read_file', "The words in one file. PDFs (20 pages at a time) and Word, PowerPoint or Excel files Schoology made a PDF copy of; text files (txt, csv, md); and pictures (png, jpg, gif, webp) and scanned PDF pages, whose words are read on this device (slower, and can misread). Not drawings or graphs: show_file puts a file on screen to look at. Not over 10 MB. Reads Schoology once.", {
    file: { type: 'string', description: 'Its id from list_files or find, or part of its name.' },
    from_page: { type: 'number', description: 'For a PDF: the first page to read (default 1). Use it to read past page 20.' },
  }, ['file'], function (a) {
    return readFileOf(a).then(function (o) {
      if (o.err) return o.err; var f = o.f;
      if (f.size > MAX_FILE) return fail(f.name + ' is over 10 MB, too big to read here.', 'show_file can put it on screen, or download_file can save it.');
      var v = viewOf(f), x = v.x;
      if (/^(txt|csv|md|json)$/.test(x)) return window.FSX.prev.text(fileUrl(f, true)).then(function (t) { return { file: fileLine(f), text: String(t).slice(0, MAX_TEXT), cut: String(t).length > MAX_TEXT || undefined }; });
      if (PIC_RE.test(x)) {
        return fetch(fileUrl(f, true), { credentials: 'include' }).then(function (r) { if (!r.ok) throw new Error('http_' + r.status); return r.blob(); }).then(picCanvas).then(ocr).then(function (r) {
          return { file: fileLine(f), text: r.text.slice(0, MAX_TEXT) || undefined, no_text: r.text ? undefined : 'No words found in this picture.', read_by: 'text recognition', confidence: r.confidence, note: PIC_NOTE };
        }, function () { return fail('Couldn\'t read the words in ' + f.name + ' just now.', 'show_file can put it on screen to look at.'); });
      }
      if (x !== 'pdf' && !v.pdfCopy) return fail(f.name + ' isn\'t a kind of file that can be read here (PDFs, pictures, Office files with a PDF copy, and text files can).', 'download_file can save it to the computer.');
      var url = f.raw && f.raw.t ? API + '/data/preview?t=' + encodeURIComponent(f.raw.t) : v.url;
      return window.FSX.prev.pdf(url).catch(function (e) { if (url.indexOf('/data/preview') >= 0) return window.FSX.prev.pdf(v.url); throw e; }).then(function (doc) {
        var first = Math.max(1, Math.min(doc.numPages, Math.floor(+a.from_page || 1))), last = Math.min(doc.numPages, first + MAX_PAGES - 1), out = [], i = first, ocrN = 0, ocrSkipped = 0;
        var next = function () {
          if (i > last) return out;
          var n = i++;
          return doc.getPage(n).then(function (pg) {
            return pg.getTextContent().then(function (tc) {
              var t = tc.items.map(function (it) { return it.str + (it.hasEOL ? '\n' : ''); }).join('').replace(/[ \t]+\n/g, '\n').trim();
              if (t.replace(/\s/g, '').length >= 20) { out.push({ page: n, text: t }); return; }
              // almost no text: a scanned or photographed page, so read its picture (a few pages per call: it's slow)
              // the page's own text stays as it is; the words read from its picture come next to it (picture_text)
              if (ocrN >= MAX_OCR_PAGES) { ocrSkipped++; out.push({ page: n, text: t, scanned: true, not_read: true }); return; }
              ocrN++;
              return pageCanvas(pg).then(ocr).then(function (r) { out.push({ page: n, text: t, picture_text: r.text, scanned: true, confidence: r.confidence }); }, function () { out.push({ page: n, text: t, scanned: true, not_read: true }); });
            });
          }).then(next);
        };
        return next().then(function (pages) {
          var total = 0, kept = [];
          pages.forEach(function (p) {
            if (total >= MAX_TEXT) return;
            var k = { page: p.page, text: p.text.slice(0, MAX_TEXT - total) || undefined }; total += p.text.length;
            if (p.scanned) { k.scanned = true; k.not_read = p.not_read; if (p.picture_text) { k.picture_text = p.picture_text.slice(0, Math.max(0, MAX_TEXT - total)); total += p.picture_text.length; k.confidence = p.confidence; } }
            kept.push(k);
          });
          var more = last < doc.numPages ? last + 1 : null, any = kept.some(function (p) { return p.scanned; });
          return { file: fileLine(f), pages: doc.numPages, read: first === last ? 'page ' + first : 'pages ' + first + ' to ' + (kept.length ? kept[kept.length - 1].page : last), text: kept,
            cut: total > MAX_TEXT || undefined, next_from_page: more || undefined,
            scanned_pages: any ? (ocrSkipped ? ocrN + ' scanned pages were read from their pictures; ' + ocrSkipped + ' more weren\'t (5 per call): call again with from_page.' : PIC_NOTE) : undefined,
            no_text: total === 0 ? 'No words found: it may be drawings or pictures.' : undefined };
        });
      }, function () { return fail('Couldn\'t open ' + f.name + ' just now.', 'Try again in a moment, or download_file.'); });
    }, function () { return fail('Couldn\'t read the files just now.', 'Try again in a moment.'); });
  }, { untrustedContentHint: true });

  // ---------- showing a file on screen, for agents that look at the page ----------
  // Agents that see the screen (screenshots) can look at drawings, graphs and handwriting this way. The file opens in
  // Averages' own previewer over the page (Escape or close_file closes it), so nothing the student was doing is lost.
  tool('show_file', "Put one file on the screen in Averages' previewer, in this tab, so an agent that can see the page (screenshots) can look at it: pictures, drawings, graphs, handwriting, a PDF page. It waits until the file is drawn. Close it with close_file (or Escape).", {
    file: { type: 'string', description: 'Its id from list_files or find, or part of its name.' },
    page: { type: 'number', description: 'For a PDF: which page to show (default 1).' },
  }, ['file'], function (a) {
    var P = window.AveragesPreview;
    if (!P) return fail('The previewer isn\'t on this page.', 'Try again after open_page.');
    return readFileOf(a).then(function (o) {
      if (o.err) return o.err; var f = o.f, v = viewOf(f), k = v.pdfCopy ? 'pdf' : P.kind(f.name);
      if (!k || k === 'audio' || k === 'video') return fail(f.name + ' can\'t be shown here (PDFs, pictures, Office files with a PDF copy, and text files can).', 'download_file can save it to the computer.');
      var pg = Math.max(1, Math.floor(+a.page || 1));
      P.open([{ name: f.name, url: v.url, kind: v.pdfCopy ? 'pdf' : undefined, download: fileUrl(f, false), sub: [(D().C[f.c] || {}).name, f.where].filter(Boolean).join(' · ') }], 0, pg - 1);
      // wait for it to be drawn (at most 20 seconds), so a screenshot right after shows it
      return new Promise(function (done) {
        var t0 = Date.now();
        (function check() {
          var box = document.querySelector('.avp .avp-fig'), cv = box && box.querySelector('canvas.avp-pg'), img = box && box.querySelector('img.avp-pg'), none = box && box.querySelector('.avp-none');
          var ov = document.querySelector('.avp'), still = ov && ov.getAnimations && ov.getAnimations({ subtree: true }).some(function (x) { return x.playState === 'running'; });   // the fade-in done too, so a screenshot isn't see-through
          var ready = box && !still && !box.classList.contains('loading') && (none || (img && img.complete && img.naturalWidth) || (cv && cv.width > 0 && cv.style.width) || box.querySelector('.avp-txt'));
          if (ready || Date.now() - t0 > 20000) {
            var shown = cv ? +((cv.getAttribute('aria-label') || '').match(/page (\d+) of/) || [, pg])[1] : undefined;
            var of = cv ? +((cv.getAttribute('aria-label') || '').match(/of (\d+)/) || [, 0])[1] : 0;
            return done(none ? fail('The previewer couldn\'t show ' + f.name + '.', 'download_file can save it to the computer.') : !ready ? { ok: true, showing: f.name, note: 'It\'s still loading. Look again in a few seconds.' }
              : { ok: true, showing: f.name, page: shown, pages: of || undefined, note: 'It\'s on the screen now.' + (of > 1 ? ' For another page, call show_file again with page.' : '') + ' When you\'re done, use close_file.' });
          }
          setTimeout(check, 150);
        })();
      });
    }, function () { return fail('Couldn\'t find the files just now.', 'Try again in a moment.'); });
  }, { readOnlyHint: false, untrustedContentHint: true });

  tool('close_file', "Close the file show_file put on the screen, back to the page that was there.", {}, [], function () {
    var P = window.AveragesPreview, open = !!document.querySelector('.avp');
    if (P && open) P.close();
    return { ok: true, closed: open };
  }, { readOnlyHint: false });

  // saving files: at most 10 a minute, so an agent can't fill up the Downloads folder or Schoology's limits
  var saves = [];
  function saveOk(n) { var now = Date.now(); saves = saves.filter(function (t) { return now - t < 60000; }); if (saves.length + n > 10) return false; for (var i = 0; i < n; i++) saves.push(now); return true; }
  function saveBlob(blob, name) { var u = URL.createObjectURL(blob), el = document.createElement('a'); el.href = u; el.download = name; el.rel = 'noopener'; document.body.appendChild(el); el.click(); el.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }
  function fetchFile(f) { return fetch(fileUrl(f, false), { credentials: 'include' }).then(function (r) { if (!r.ok) throw new Error('http_' + r.status); return r.blob(); }); }

  tool('download_file', "Save one file to the student's computer (their Downloads folder): a teacher's file or one they turned in. Ask the student first. At most 10 a minute.", {
    file: { type: 'string', description: 'Its id from list_files or find, or part of its name.' },
  }, ['file'], function (a) {
    return allFiles().then(function (fs) {
      var f = fileOf(a.file, fs);
      if (!f) return fail('No file matches "' + a.file + '".', 'Use list_files or find to get its id.');
      if (f.many) return fail('More than one file matches: ' + f.many.map(function (x) { return x.name + ' (' + x.id + ')'; }).join('; ') + '.', 'Use its id.');
      if (!saveOk(1)) return fail('That\'s 10 files this minute.', 'Wait a minute, then try again.');
      return fetchFile(f).then(function (b) { saveBlob(b, f.name); return { ok: true, saved: f.name, to: 'the Downloads folder (the browser may ask first)' }; }, function () { return fail('Couldn\'t get ' + f.name + ' from Schoology just now.', 'Try again in a moment.'); });
    });
  }, { readOnlyHint: false, consequentialHint: true });

  tool('download_class_files', "Save a class's files (teachers' files) to the student's computer as one zip, made here: at most 20 files and 200 MB. Ask the student first.", { class: CLASS }, ['class'], function (a) {
    var k = needClass(a.class); if (k.err) return k.err; var c = k.c;
    return allFiles().then(function (fs) {
      var l = fs.filter(function (f) { return f.c === c.id && f.src === 'class'; }).sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
      if (!l.length) return fail(c.name + ' has no files from teachers.');
      var take = [], bytes = 0;
      l.forEach(function (f) { if (take.length < 20 && bytes + (f.size || 0) <= 200 * 1024 * 1024) { take.push(f); bytes += f.size || 0; } });
      if (!saveOk(1)) return fail('Too many downloads this minute.', 'Wait a minute, then try again.');
      return zipLib().then(function (JSZip) {
        var zip = new JSZip(), names = {}, got = 0, i = 0;
        var next = function () {
          if (i >= take.length) return;
          var f = take[i++];
          return fetchFile(f).then(function (b) { var n = f.name, j = 2; while (names[n]) n = f.name.replace(/(\.[^.]+)?$/, ' (' + (j++) + ')$1'); names[n] = 1; zip.file(n, b); got++; }, function () { /* that one is left out */ }).then(function () { return new Promise(function (r) { setTimeout(r, 300); }); }).then(next);
        };
        return Promise.resolve(next()).then(function () {
          if (!got) return fail('Couldn\'t get ' + c.name + '\'s files from Schoology just now.', 'Try again in a moment.');
          return zip.generateAsync({ type: 'blob' }).then(function (b) { var zn = c.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + ' files.zip'; saveBlob(b, zn); return { ok: true, saved: zn, files: got, left_out: l.length - got || undefined, to: 'the Downloads folder' }; });
        });
      }, function () { return fail('The zip maker couldn\'t load.', 'Use download_file for each file.'); });
    });
  }, { readOnlyHint: false, consequentialHint: true });
  var ZIP = null;
  function zipLib() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    return ZIP || (ZIP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = '/vendor/jszip-3.10.1/jszip.min.js'; s.onload = function () { window.JSZip ? ok(window.JSZip) : no(new Error('no_zip')); }; s.onerror = function () { ZIP = null; no(new Error('no_zip')); }; document.head.appendChild(s); }));
  }

  tool('open_page', "Show the student a page in Averages, in this tab: Home, Grades, Assignments, Calendar, Files, Messages, a class, or one assignment. Ask the student first if they might be typing something.", {
    page: { type: 'string', enum: ['home', 'grades', 'assignments', 'calendar', 'files', 'messages', 'courses', 'class', 'assignment'], description: 'Which page.' },
    class: CLASS, assignment: { type: 'string', description: 'For page "assignment": its id or title.' },
    tab: { type: 'string', enum: ['overview', 'materials', 'assignments', 'grades', 'updates'], description: 'For page "class": which part (default overview).' },
  }, ['page'], function (a) {
    var X = window.FSX;
    if (a.page === 'class' || a.page === 'assignment') {
      var cls = null; if (a.class) { var k = needClass(a.class); if (k.err) return k.err; cls = k.c; }
      if (a.page === 'assignment') {
        var w = workOf(a.assignment, cls);
        if (!w || w.many) return fail(w && w.many ? 'More than one assignment matches: ' + w.many.join('; ') + '.' : 'No assignment matches "' + a.assignment + '".', 'Use its id from whats_due or find.');
        var sec = w.w ? w.w.c : w.g.c, id = w.w ? w.w.id : String(w.g.a.id);
        setTimeout(function () { X.hub(sec, 'assignments', { a: id }); }, 50);
        return { ok: true, opening: 'the assignment page' };
      }
      if (!cls) return fail('Which class?', 'Use list_classes for the ids.');
      setTimeout(function () { X.hub(cls.id, a.tab && a.tab !== 'overview' ? a.tab : ''); }, 50);
      return { ok: true, opening: cls.name };
    }
    setTimeout(function () { X.go(a.page); }, 50);
    return { ok: true, opening: a.page };
  }, { readOnlyHint: false, consequentialHint: true });

  // ---------- turning them on ----------
  var ctl = null;
  function incognito() {
    var d = D(); if (d && d.me && d.me.incognito) return true;
    try { return localStorage.getItem('averages_account_mode') === 'incognito'; } catch (e) { return true; }
  }
  function featureOn() {
    try { var c = JSON.parse(sessionStorage.getItem('averages_features') || 'null'); if (c && c.features && typeof c.features.webmcp === 'boolean') return Promise.resolve(c.features.webmcp); } catch (e) { /* ask */ }
    return (window.avFeatures ? window.avFeatures() : fetch(API + '/config/features', { credentials: 'include', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })).then(function (j) { return !!(j && j.features && j.features.webmcp); }, function () { return false; });
  }
  function off() { if (ctl) { try { ctl.abort(); } catch (e) { /* gone */ } ctl = null; } }
  function on() {
    if (ctl || incognito() || !D()) return;
    ctl = new AbortController();
    var mine = ctl;
    T.forEach(function (t) {
      try {
        var p = MC.registerTool({
          name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations,
          execute: function (input) {
            if (incognito() || !D()) return Promise.resolve(fail('Averages isn\'t sharing anything with agents right now.'));
            return Promise.resolve().then(function () { return t.run(input || {}); }).catch(function () { return fail('Something went wrong reading that.', 'Try again in a moment.'); });
          },
        }, { signal: mine.signal });
        if (p && p.catch) p.catch(function () { /* this browser refused one: the rest still work */ });
      } catch (e) { /* this browser refused one: the rest still work */ }
    });
  }
  window.addEventListener('fs:ready', function () { featureOn().then(function (yes) { if (yes) on(); }); });
  // Incognito turned on (Settings), on this device or another: the tools go at once
  window.addEventListener('storage', function (e) { if (e.key === 'averages_account_mode' && incognito()) off(); });
  window.addEventListener('pagehide', off);
  window.AvWebMCP = { tools: function () { return T.map(function (t) { return t.name; }); }, on: on, off: off, _run: function (n, i) { var t = T.filter(function (x) { return x.name === n; })[0]; return t ? Promise.resolve(t.run(i || {})) : Promise.reject(new Error('no_tool')); } };
})();

// Turning in work from the Fullscreen pages: what the Turn in popup (Home, Assignments, the course hub) does for real.
(function () {
  'use strict';
  if (window.FST) return;
  var API = window.location.hostname.endsWith('averages.io') ? 'https://api.averages.io' : 'http://localhost:8787';
  function jsv(p) { var m = window.AVG_JSV || {}, f = p.split('/').pop(); return m[f] ? p + '?v=' + m[f] : p; }   // the cached-for-a-year address of a script (build-fs's AVG_JSV)
  function script(src, name) {
    return new Promise(function (resolve, reject) {
      if (window[name]) { resolve(window[name]); return; }
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { window[name] ? resolve(window[name]) : reject({ code: 'not_configured' }); };
      s.onerror = function () { reject({ code: 'network' }); };
      document.head.appendChild(s);
    });
  }
  var submitP = null, cloudP = null, cfg = null;
  function S() { return submitP || (submitP = script(jsv('/js/averages-submit.js'), 'AveragesSubmit')); }
  function Cl() {
    return cloudP || (cloudP = script(jsv('/js/averages-cloud.js'), 'AveragesCloud').then(function (C) {
      return C.config().then(function (c) { cfg = c || {}; if (cfg.google) C.prepareGoogle().catch(function () {}); return C; });
    }));
  }
  // start loading right away: a sign-in window has to open inside a click, so the scripts must already be here by then
  S().catch(function () {}); Cl().catch(function () {});
  var C = function () { return window.AveragesCloud || null; };
  var GDOC = { 'application/vnd.google-apps.document': 'gdoc', 'application/vnd.google-apps.spreadsheet': 'gsheet', 'application/vnd.google-apps.presentation': 'gslides', 'application/vnd.google-apps.drawing': 'gdraw' };
  function extOf(name) { var m = String(name || '').toLowerCase().match(/\.([a-z0-9]{1,8})$/); return m ? m[1] : ''; }
  function ago(ms) {
    if (!ms) return '';
    var d = Math.round((Date.now() - ms) / 86400000);
    if (d <= 0) return 'Edited today'; if (d === 1) return 'Edited yesterday'; if (d < 7) return 'Edited ' + d + ' days ago';
    return 'Edited ' + new Date(ms).toLocaleDateString((window.AvI18n ? window.AvI18n.locale : 'en-US'), { month: 'short', day: 'numeric' });
  }
  function size(b) { return !b ? '' : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function tz() { try { return (window.averagesTimeZone && window.averagesTimeZone()) || Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  function canvaDesign(id, title, at, thumb) {
    return { id: String(id), designId: String(id), name: String(title || 'Untitled design').slice(0, 200), kind: 'design', sub: ago(Number(at) || 0) || 'Canva design', at: Number(at) || 0, bytes: 0, url: '', thumb: /^https:\/\//i.test(String(thumb || '')) ? String(thumb) : '' };
  }
  // Canva's folders, down to 3 levels and at most 25 folders (Canva lets each student list 100 a minute):
  // [{ folder: true, id, name, items: [...] }, design, ...] for the folder that id names ("root": the top of Projects).
  function canvaTree() {
    var budget = 25;
    function load(id, depth) {
      budget--;
      return get('/canva/folders/' + encodeURIComponent(id) + '/items').then(function (j) {
        if (!j || j.connected === false || !Array.isArray(j.items)) throw { code: 'canva_folders_off' };
        var items = j.items.filter(function (x) { return x && /^[A-Za-z0-9_-]{1,50}$/.test(String(x.id || '')) && (x.type === 'folder' || x.type === 'design'); });
        return Promise.all(items.map(function (x) {
          if (x.type === 'design') return canvaDesign(x.id, x.name, x.updatedAt, x.thumbnailUrl);
          var node = { folder: true, id: String(x.id), name: String(x.name || 'Untitled folder').slice(0, 200), items: [] };
          if (depth >= 3 || budget <= 0) return node;
          return load(x.id, depth + 1).then(function (sub) { node.items = sub; return node; }, function () { return node; });
        }));
      });
    }
    return load('root', 1);
  }
  function get(path) {
    return fetch(API + path, { credentials: 'include', cache: 'no-store' }).then(function (r) {
      if (r.status === 401) { window.location.replace('/'); throw { code: 'signed_out' }; }
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw { code: (j && j.error) || 'http_' + r.status }; if (window.AvI18n) window.AvI18n.harvest(j); return j; });
    });
  }
  // Tokens: asked for inside the click (a sign-in window may open), before anything is awaited.
  function driveToken(quiet) {
    var c = C(); if (!c) return Promise.reject({ code: 'not_ready' });
    if (quiet) return c.googleSession({ interactive: false }); // no window: only a sign-in this tab already has
    if (!c.googleReady()) { c.prepareGoogle().catch(function () {}); return Promise.reject({ code: 'not_ready' }); }
    return c.googleSession({ interactive: true });
  }
  var CANVA_URL = /^https:\/\/(www\.)?canva\.com\//i;
  function here() { var u = new URL(window.location.href); u.searchParams.delete('canva'); return u.pathname + u.search + u.hash; }
  function post(path, body) {
    return fetch(API + path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).catch(function () { throw { code: 'network' }; }).then(function (r) {
      if (r.status === 401) { window.location.replace('/'); throw { code: 'signed_out' }; }
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw { code: (j && j.error) || 'http_' + r.status }; return j; });
    });
  }
  // A file the student turned in ({ id, course, assignment, revision }), as a Blob from our API.
  function submitted(f) {
    return fetch(API + '/data/submission-file?section=' + encodeURIComponent(f.course) + '&assignment=' + encodeURIComponent(f.assignment) + '&revision=' + encodeURIComponent(f.revision) + '&file=' + encodeURIComponent(f.id), { credentials: 'include' })
      .catch(function () { throw { code: 'network' }; })
      .then(function (r) { if (r.status === 401) { window.location.replace('/'); throw { code: 'signed_out' }; } if (!r.ok) throw { code: r.status === 404 ? 'file_not_found' : 'http_' + r.status }; return r.blob(); });
  }
  function oneDriveToken(write, quiet) { var c = C(); if (!c) return Promise.reject({ code: 'not_ready' }); return c.oneDriveToken(write ? { interactive: true, write: true } : { interactive: !quiet, read: true }); }

  // a OneDrive file's own page (webUrl), only on Microsoft's sites: what Open in OneDrive opens
  // a OneDrive file's preview picture (Graph's thumbnails), only from Microsoft's own file servers
  function odThumb(f) {
    var t = f && Array.isArray(f.thumbnails) && f.thumbnails[0], u = t && ((t.large && t.large.url) || (t.medium && t.medium.url)) || '';
    try { var x = new URL(u); return x.protocol === 'https:' && /(^|\.)(1drv\.com|sharepoint\.com|microsoftpersonalcontent\.com|livefilestore\.com|onedrive\.com|live\.com|microsoft\.com)$/i.test(x.hostname) ? x.href : ''; } catch (e) { return ''; }
  }
  function odUrl(u) {
    // by host name, so an address with no "/" before its "?" counts too (new OneDrive addresses look like
    // https://onedrive.live.com?cid=…&id=…, and every OneDrive file on the Files page opened a blank tab)
    try { var x = new URL(String(u || '')); return x.protocol === 'https:' && /(^|\.)(live\.com|sharepoint\.com|1drv\.ms|microsoftpersonalcontent\.com|onedrive\.com|office\.com|cloud\.microsoft)$/i.test(x.hostname) ? x.href : ''; } catch (e) { return ''; }
  }
  var CANVA_FMT = {}, CANVA_ASKED = {};   // design id -> the types Canva can make of it
  var FST = window.FST = {
    ready: function () { return Promise.all([S(), Cl()]); },
    size: size,
    /** The assignment's description, points, attachments and the student's turn-ins (newest first). */
    load: function (section, id, disc) {
      var z = tz();
      return Promise.all([
        get('/data/assignment?section=' + encodeURIComponent(section) + '&id=' + encodeURIComponent(id) + (disc ? '&type=discussion' : '') + (z ? '&tz=' + encodeURIComponent(z) : '')).catch(function () { return null; }),
        disc ? Promise.resolve([]) : S().then(function (s) { return s.history({ section: section, assignment: id }); }).catch(function () { return []; }),
      ]).then(function (r) { return { detail: r[0], revisions: r[1] || [] }; });
    },
    /** Is this app connected (for the picker's empty state)? */
    connected: function (src) {
      if (src === 'canva') return null;   // the designs call says
      var c = C(); if (!c) return false;
      var a = c.accounts() || {};
      return src === 'drive' ? !!a.gdrive && !(c.lost && c.lost('gdrive')) : !!a.onedrive && !(c.lost && c.lost('onedrive'));
    },
    configured: function (src) { return src === 'canva' ? true : src === 'drive' ? !!(cfg && cfg.google) : !!(cfg && cfg.microsoft); },
    connect: function (src) {
      if (src === 'canva') { window.location.href = API + '/canva/connect?return_to=' + encodeURIComponent(window.location.pathname + window.location.search); return Promise.resolve(); }
      var c = C(); if (!c) return Promise.reject({ code: 'not_ready' });
      return Promise.resolve(src === 'drive' ? c.connectGoogle() : c.connectOneDrive());
    },
    /**
     * An app's files for the picker: [{ id, name, kind, sub, mime, designId }]. Call it inside the click (a
     * sign-in window may open). kind: gdoc / gsheet / gslides / gdraw / design, or the file's extension.
     * thumb: the app's own preview picture (Google Drive, Canva), when it has one. opts.quiet: no sign-in window,
     * for loading in the background when the page opens.
     */
    list: function (src, opts) {
      var quiet = !!(opts && opts.quiet);
      if (src === 'canva') {
        // every page of designs (Canva sends them a page at a time), up to 20 pages
        var pages = function (cont, got, n) {
          return get('/canva/designs' + (cont ? '?continuation=' + encodeURIComponent(cont) : '')).then(function (j) {
            if (j.connected === false) throw { code: 'canva_not_connected' };
            var all = got.concat(Array.isArray(j.items) ? j.items : []);
            return typeof j.continuation === 'string' && j.continuation && n < 20 ? pages(j.continuation, all, n + 1) : all;
          });
        };
        var flat = pages('', [], 1).then(function (items) {
          var seen = {};
          return items.filter(function (d) { var ok = d && /^[A-Za-z0-9_-]{1,64}$/.test(String(d.id || '')) && !seen[d.id]; if (ok) seen[d.id] = 1; return ok; })
            .map(function (d) { return canvaDesign(d.id, d.title, d.updatedAt, d.thumbnailUrl); });
        }).catch(function (e) { if (e && (e.code === 'canva_not_connected' || e.code === 'canva_reconnect_needed')) throw { code: 'not_connected' }; throw e; });
        if (!(opts && opts.folders)) return flat;
        // For the pickers: Canva's folders as a tree ({ folder: true, name, items }), then every design that isn't in one.
        // Without folder permission (or if Canva says no) it's the flat list, as before.
        return flat.then(function (designs) {
          return canvaTree().then(function (tree) {
            var inFolders = {};
            var folders = tree.filter(function (x) { return x.folder; });
            (function mark(items) { items.forEach(function (x) { if (x.folder) mark(x.items); else inFolders[x.id] = 1; }); })(folders);
            return folders.concat(designs.filter(function (d) { return !inFolders[d.id]; }));
          }, function () { return designs; });
        });
      }
      if (!FST.connected(src)) return Promise.reject({ code: 'not_connected' });
      var c = C();
      if (src === 'drive') {
        return driveToken(quiet).then(function (t) { return c.googleList(t); }).then(function (l) {
          return (l || []).filter(function (f) { return f && f.id && f.mimeType !== 'application/vnd.google-apps.folder'; }).map(function (f) {
            var kind = GDOC[f.mimeType] || extOf(f.name) || 'file', th = String(f.thumbnailLink || '');
            return { thumb: /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(th) ? th : '', id: String(f.id), name: String(f.name || 'Google Drive file').slice(0, 200), kind: kind, mime: String(f.mimeType || ''), sub: ago(Date.parse(f.modifiedTime || '')), at: Date.parse(f.modifiedTime || '') || 0, bytes: Number(f.size) || 0, url: /^https:\/\/(docs|drive)\.google\.com\//.test(String(f.webViewLink || '')) ? String(f.webViewLink) : '' };
          });
        });
      }
      return oneDriveToken(false, quiet).then(function (t) { return c.oneDriveList(t); }).then(function (l) {
        return (l || []).filter(function (f) { return f && f.id && !f.folder; }).map(function (f) {
          return { id: String(f.id), name: String(f.name || 'OneDrive file').slice(0, 200), kind: extOf(f.name) || 'file', mime: String((f.file && f.file.mimeType) || f.mimeType || ''), sub: [size(f.size), ago(Date.parse(f.lastModifiedDateTime || ''))].filter(Boolean).join(' · '), at: Date.parse(f.lastModifiedDateTime || '') || 0, bytes: Number(f.size) || 0, thumb: odThumb(f), url: odUrl(f.webUrl) };
        });
      });
    },
    /** Disconnect an app (Google Drive, OneDrive or Canva): the sign-in kept for it is removed. */
    disconnect: function (src) {
      if (src === 'canva') return fetch(API + '/canva/connection', { method: 'DELETE', credentials: 'include' }).then(function (r) { if (!r.ok) throw { code: 'http_' + r.status }; });
      var c = C(); if (!c) return Promise.reject({ code: 'not_ready' });
      return Promise.resolve(src === 'drive' ? c.disconnectGoogle() : c.disconnectOneDrive());
    },
    /** One folder (or a search) of their whole OneDrive, as picker rows: { items } (see oneDriveBrowse). */
    browseOneDrive: function (opts) {
      var c = C();
      return oneDriveToken(false).then(function (t) { return c.oneDriveBrowse(t, opts || {}); }).then(function (r) {
        return (r.items || []).map(function (f) {
          return f.folder ? { id: f.id, name: f.name, folder: true, count: f.count }
            : { id: f.id, name: f.name, kind: extOf(f.name) || 'file', mime: f.mimeType, url: odUrl(f.webUrl), sub: [size(f.size), f.modified ? 'Edited ' + new Date(f.modified).toLocaleDateString((window.AvI18n ? window.AvI18n.locale : 'en-US'), { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ') };
        });
      });
    },
    /** A OneDrive file's own page, looked up by id (for one the list didn't carry an address for). */
    oneDriveUrl: function (id) { var c = C(); return oneDriveToken(false, true).then(function (t) { return c.oneDriveWebUrl(t, id); }).then(odUrl); },
    /** Picked from browseOneDrive: remembered, so they download with read access later. */
    rememberOneDrive: function (items) { var c = C(); if (c && c.oneDriveRemember) c.oneDriveRemember(items); },
    /** OneDrive's own file picker (any file in their OneDrive). */
    pickOneDrive: function () {
      var c = C();
      return oneDriveToken(false).then(function (t) { return c.oneDrivePick(t); }).then(function (l) {
        return (l || []).map(function (f) { return { id: String(f.id || ''), name: String(f.name || 'OneDrive file').slice(0, 200), kind: extOf(f.name) || 'file', mime: String(f.mimeType || ''), sub: size(Number(f.size) || 0), url: odUrl(f.webUrl) }; });
      });
    },
    /** What a picked file can be sent as: [[ext, label]]. Google files convert; Canva exports; others go as they are. */
    formats: function (item) {
      var NAMES = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', png: 'PNG', jpg: 'JPG', csv: 'CSV' };
      if (item.src === 'canva' || item.kind === 'design') {
        // what Canva says this design can be (a Canva Doc can't be a PNG); asked once, the pages redraw on fst:formats
        var did = String(item.designId || item.id || ''), known = CANVA_FMT[did];
        if (!known && did && !CANVA_ASKED[did]) {
          CANVA_ASKED[did] = 1;
          S().then(function (s) { return s.canvaFormats(did); }).then(function (l) {
            CANVA_FMT[did] = l && l.length ? l : ['pdf'];
            try { window.dispatchEvent(new CustomEvent('fst:formats', { detail: { designId: did, formats: CANVA_FMT[did] } })); } catch (e) { /* fine */ }
          }, function () { delete CANVA_ASKED[did]; });
        }
        return (known || ['pdf', 'png', 'jpg']).map(function (t) { return [t, NAMES[t] || t.toUpperCase()]; });
      }
      if (GDOC[item.mime]) {
        var c = C(), types = c && c.googleExportTypes ? c.googleExportTypes(item.mime) : ['pdf'];
        return (types && types.length ? types : ['pdf']).map(function (t) { return [t, NAMES[t] || t.toUpperCase()]; });
      }
      var e = extOf(item.name) || item.kind || 'file';
      return [[e, NAMES[e] || e.toUpperCase()]];
    },
    /** Tokens for the picks about to be sent: call inside the Turn in click. */
    tokensFor: function (picks) {
      var t = {};
      if (picks.some(function (p) { return p.src === 'drive'; })) t.drive = driveToken();
      if (picks.some(function (p) { return p.src === 'onedrive' && p.mode === 'link'; })) t.onedriveWrite = oneDriveToken(true);
      if (picks.some(function (p) { return p.src === 'onedrive' && p.mode !== 'link'; })) t.onedrive = oneDriveToken(false);
      Object.keys(t).forEach(function (k) { t[k].catch(function () {}); });
      return t;
    },
    /** A picked file as what will be uploaded: [{ blob, name }] (a Canva PNG can be several pages). */
    fetch: function (p, tokens, signal) {
      return S().then(function (s) {
        var c = C();
        if (p.mode === 'link') {
          var from = p.src === 'drive' ? 'Google Drive' : 'OneDrive';
          var link = p.src === 'drive' ? tokens.drive.then(function (t) { return c.googleShareLink(t, p.id, 'reader'); }) : tokens.onedriveWrite.then(function (t) { return c.oneDriveShareLink(t, p.id); });
          return link.then(function (r) { return [s.linkFile(p.name, r.url, from)]; });
        }
        if (p.src === 'canva') return s.exportCanvaFiles(p.designId || p.id, { title: p.name, signal: signal, format: p.fmt || 'pdf' });
        if (p.src === 'drive') return tokens.drive.then(function (t) { return c.googleDownload(t, p.id, { as: p.fmt || 'pdf' }); }).then(function (r) { return [{ blob: r.blob, name: String(r.name || p.name) }]; });
        return tokens.onedrive.then(function (t) { return c.oneDriveDownload(t, p.id); }).then(function (r) { return [{ blob: r.blob, name: String(r.name || p.name) }]; });
      });
    },
    /** One file up to Schoology (not turned in yet): { fileId }. onProgress(0..1). */
    upload: function (section, id, blob, name, onProgress, signal) {
      return S().then(function (s) {
        return s.uploadFile({ section: section, assignment: id, blob: blob, name: name, signal: signal, onProgress: function (x) { if (onProgress) onProgress(x.phase === 'hashing' ? x.fraction * 0.15 : 0.15 + x.fraction * 0.85); } });
      });
    },
    turnIn: function (section, id, fileIds, note) { return S().then(function (s) { return s.turnInFiles({ section: section, assignment: id, fileIds: fileIds, description: note || '' }); }); },
    write: function (section, id, html) { return S().then(function (s) { return s.submitText({ section: section, assignment: id, html: html }); }); },
    history: function (section, id) { return S().then(function (s) { return s.history({ section: section, assignment: id }); }); },
    /**
     * Edit in Canva: Schoology's file becomes a design in the student's Canva (POST /canva/edit).
     * Resolves to { editUrl, draft }. Canva opens in this tab and its Return button comes back here.
     */
    canvaEdit: function (section, id, fileId) {
      return post('/canva/edit', { section: String(section), assignment: String(id), fileId: String(fileId), returnTo: here() }).then(function (j) {
        if (typeof j.editUrl !== 'string' || !CANVA_URL.test(j.editUrl)) throw { code: 'canva' };
        return j;
      });
    },
    /** The student's Canva drafts for one assignment: [{ designId, title, updatedAt, sourceName }]. */
    canvaDrafts: function (section, id) {
      return get('/canva/drafts?section=' + encodeURIComponent(section) + '&assignment=' + encodeURIComponent(id)).then(function (j) { return (Array.isArray(j.drafts) ? j.drafts : []).filter(function (d) { return d && d.designId; }); }).catch(function () { return []; });
    },
    /** Every Canva draft (the newest 20), each with its section and assignment. Rejects with { code } (bad_request: an API from before this). */
    canvaAllDrafts: function () {
      return get('/canva/drafts').then(function (j) { return (Array.isArray(j.drafts) ? j.drafts : []).filter(function (d) { return d && d.designId && d.section && d.assignment; }); });
    },
    canvaOpen: function (designId) {
      return post('/canva/designs/' + encodeURIComponent(designId) + '/open', { returnTo: here() }).then(function (j) {
        if (typeof j.editUrl !== 'string' || !CANVA_URL.test(j.editUrl)) throw { code: 'canva' };
        return j.editUrl;
      });
    },
    /** Forgets a draft here (the design stays in their Canva). */
    canvaForget: function (designId) {
      return fetch(API + '/canva/drafts/' + encodeURIComponent(designId), { method: 'DELETE', credentials: 'include' }).then(function (r) { if (!r.ok) throw { code: 'http_' + r.status }; });
    },
    /** Edit in Google Drive: the file goes from Schoology into their Drive as a Google file. Call inside the click. */
    driveEdit: function (section, id, fileId, name) {
      var c = C(); if (!c) return Promise.reject({ code: 'not_ready' });
      return driveToken().then(function (t) { return c.editInGoogleDrive(t, { section: String(section), assignment: String(id), fileId: String(fileId), name: name || 'File' }); });
    },
    /** Google Drive drafts for one assignment (kept with the student's account; on this device in Incognito): resolves to [{ fileId, name, ext, webViewLink, modifiedTime }]. */
    driveDrafts: function (section, id) { var c = C(); return c && c.listDriveDrafts ? Promise.resolve(c.listDriveDrafts(String(section), String(id))).catch(function () { return []; }) : Promise.resolve([]); },
    driveForget: function (fileId) { var c = C(); return c && c.removeDriveDraft ? Promise.resolve(c.removeDriveDraft(fileId)).catch(function () {}) : Promise.resolve(); },
    /**
     * Save to Google Drive or OneDrive: Schoology files ({ id, name, course, kind, parent }, or a turned-in
     * { id, name, course, assignment, revision }) copied into the
     * Averages.io folder there, one at a time. Call inside the click (a sign-in window may open).
     */
    saveTo: function (src, files, onEach) {
      var c = C(); if (!c) return Promise.reject({ code: 'not_ready' });
      var tok = src === 'drive' ? driveToken() : c.oneDriveToken({ interactive: true });
      return tok.then(function (t) {
        var out = [], n = 0;
        return files.reduce(function (p, f) {
          return p.then(function () {
            var doc = f.kind === 'document';
            return (f.revision ? submitted(f) : c.fetchAttachment({ section: f.course, assignment: doc ? undefined : f.parent, document: doc ? f.parent : undefined, fileId: f.id, name: f.name }))
              .then(function (blob) { return src === 'drive' ? c.googleUpload(t, { name: f.name, blob: blob }) : c.oneDriveUpload(t, { name: f.name, blob: blob }); })
              .then(function (r) { out.push(r); if (onEach) onEach(++n); });
          });
        }, Promise.resolve()).then(function () { return out; });
      });
    },
    /**
     * Save to > Canva: Schoology files ({ id, name, course, kind, parent }, or turned in: { id, name, course, assignment, revision }) sent to the student's Canva one at a time
     * (POST /canva/save): pictures go to their uploads, PDFs and Office files become designs. A little over 3 s apart,
     * under Canva's 20 imports a minute; told to slow down, it waits a minute and tries that file once more. Resolves
     * with { done, failed, total, items: [{ name, state, error }] }; onEach(finished so far) as it goes. Stops early
     * when Canva isn't connected (or needs reconnecting): the same answer would come for every file.
     */
    canvaSave: function (files, name, onEach) {
      var out = { done: 0, failed: 0, total: files.length, items: [] }, STOP = { canva_not_connected: 1, canva_reconnect_needed: 1, canva_not_configured: 1, canva_missing_permission: 1, incognito_mode: 1, not_available_in_demo: 1, signed_out: 1 };
      var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      function one(f, again) {
        var body = f.revision ? { section: String(f.course), kind: 'submission', parent: String(f.assignment), revision: String(f.revision), file: String(f.id) }
          : { section: String(f.course), kind: f.kind === 'document' ? 'document' : 'assignment', parent: String(f.parent), file: String(f.id) };
        return post('/canva/save', body).then(function (j) {
          // folder: the Averages.io folder in their Canva it was filed in (none when Canva wouldn't move it)
          var folder = j && typeof j.folder === 'string' && /^[A-Za-z0-9_-]{1,50}$/.test(j.folder) ? j.folder : '';
          out.done++; out.items.push({ name: f.name, state: 'done', folder: folder });
        }, function (err) {
          var code = (err && err.code) || 'canva_save_failed';
          if (code === 'canva_rate_limited' && !again) return wait(60000).then(function () { return one(f, true); });
          if (STOP[code]) throw err;
          out.failed++; out.items.push({ name: f.name, state: 'failed', error: code });
        });
      }
      return files.reduce(function (p, f, i) {
        return p.then(function () { return (i ? wait(3200) : Promise.resolve()).then(function () { return one(f); }).then(function () { if (onEach) onEach(out.done + out.failed); }); });
      }, Promise.resolve()).then(function () { return out; });
    },
    cloudMessage: function (err) { var c = C(); return c ? c.messageFor(err) : 'Something went wrong. Try again in a moment.'; },
    canvaMessage: function (code) {
      return ({
        canva_not_connected: 'Connect Canva first, in Settings.', canva_reconnect_needed: 'Your Canva connection ran out. Connect it again in Settings.',
        canva_not_configured: 'Editing in Canva isn’t switched on yet.', canva_missing_permission: 'Reconnect Canva in Settings and allow access when asked.',
        canva_duplicate_import: 'That file is already in your Canva.', canva_rate_limited: 'Canva is busy. Try again in a minute.',
        canva_invalid_file: 'Canva can’t open this file. Download it instead.', file_too_large: 'Files over 25 MB can’t open in Canva.',
        file_not_found: 'That file was removed. Reload to see what’s attached.', canva_design_gone: 'That design was deleted in Canva.',
        incognito_mode: 'Canva is off in Incognito.',
        not_available_in_demo: 'Canva isn’t available in the demo.',
      })[code] || 'Couldn’t open this in Canva. Try again in a moment.';
    },
    message: function (err) {
      var code = err && err.code ? err.code : String(err || '');
      if (code === 'not_connected') return 'Connect it first.';
      if (code === 'not_ready') return 'Still getting ready. Try again in a moment.';
      if (window.AveragesSubmit) return window.AveragesSubmit.messageFor(err);
      if (window.AveragesCloud) return window.AveragesCloud.messageFor(err);
      return 'Something went wrong. Try again in a moment.';
    },
  };
})();

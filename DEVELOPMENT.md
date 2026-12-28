# Developing Averages.io

Technical notes for working on the app. For what Averages.io is and how to get
help, see the [README](README.md).

The app pairs with a separate API Worker, which does the OAuth-signed requests to
the school platform. This app never sees a platform secret.

## How this repo is put together

The app's pages live in **`fs-src/*.html`** as self-contained HTML/CSS/JS documents.
`scripts/build-fs.mjs` builds each one into `public/`, and `worker/index.js` serves them.

```
fs-src/home.html          ->  /home  (also / when signed in)
fs-src/grades.html        ->  /grades
...
fs-src/signin.html        ->  /  (signed out)
pages-src/onboarding.html ->  /onboard  (app/onboard/page.tsx)
```

Setup is the one page that still goes through Next.js: `scripts/port-pages.mjs` turns
`pages-src/onboarding.html` into `app/onboard/page.tsx` at build time.

**Edit the HTML, not what the scripts build.** `public/*.html` and `app/onboard/page.tsx` are
regenerated on every build, so any edit there is lost.

`app/page.tsx` and `app/not-found.tsx` are hand-written: the first only sends `/` on when the
worker isn't running (`next dev`), the second opens the app's own 404 page. API keys: `/?keys`.

Until December 2026 the app had a second, lighter look called Windowed, at `/wn/<page>`. Its
addresses still work: `build-fs.mjs` writes a small page for each that opens the same page here.

### Why not rewrite the pages as React components?

Each page is already built, tested, and documented in detail (see the project's
`architecture-decisions.md`), with its own globals, element ids and inline
script. Rewriting them idiomatically would risk regressing a lot of carefully
tuned behavior and buy nothing the user would notice. So instead each page's
style/markup/script is extracted and injected as-is, and the interesting wiring
happens around it.

## Commands

```bash
npm install
npm run dev      # build the pages, then next dev
npm run build    # port + verify + next build   (this is what Cloudflare runs)
npm run port     # build the pages from fs-src/ and pages-src/
npm run verify   # parse every generated page and assert the wiring is intact
npm run lint     # report-only checks of public/js, scripts and worker (Biome)
```

`npm run verify` runs automatically as part of `build`. It re-parses the
JavaScript embedded in every generated page and checks that each feature
actually got wired. If a source page changes shape enough to break a transform,
**the build fails** rather than quietly shipping an app whose NSFW filter or
live-data wiring silently does nothing.

How code here is written: [CONVENTIONS.md](CONVENTIONS.md).

## Signing in

Students sign in with Schoology, on Schoology's own page. The App Center reviewers have a key of their own, entered at
`/?keys`, that opens a pretend school (the API's `reviewSandbox.ts`), and it's the way to try the whole app without a
Schoology account. Anyone else is sent to the sign-in page.

The server decides who is signed in, never the browser: the API sets an httpOnly session cookie, and every page asks
`/auth/me` who this is before it shows anything.

### How live data reaches the pages

`public/js/averages-fs-data.js` asks the API who this is (`/auth/me`), loads `/data/bundle`, and turns it into
`window.FSD`, which every page draws from. `fs:ready` fires once it's there.

## Blueprints

[Blueprints](https://github.com/averages-io/averages.blueprints) is a site of its own, blueprints.averages.app.
`public/js/averages-blueprints.js` is this app's side: the Blueprint buttons (`data-blueprint`, its value is the class
to open), the question the first time, the page folding up on the way there and opening on the way back. It loads first
in `<head>` on Grades, the course pages and Settings.

It asks the API for a pass that works once and opens `blueprints.averages.app/#pass=...`. The other half of the fold is
`src/js/fold.js` in that repo: `foldsFor`, `packetOf` and `turnOver` have to stay the same in both. Everything about it
is hidden while the `blueprints` switch is off.

While the question is up, the address is `/auth/blueprints`. That's a page too (`public/auth/blueprints.html`): a refresh
there asks again on the page it came from. Blueprints also sends people there who have no pass. Someone who isn't signed
in goes to `averages.io/blueprints` instead (`ABOUT_BLUEPRINTS` in `worker/index.js`), which goes on to `averages.io`
while that page is off.

## Image screening (NSFW)

Profile photos are screened in the browser with
[NSFWJS](https://github.com/infinitered/nsfwjs) before they're accepted.

The model is **self-hosted** from `public/models/mobilenet_v2/` rather than
loaded from a CDN, because NSFWJS's own README warns the hosted model has been moved
because of hotlinkers, so depending on it would mean the filter silently stops
working one day.

- The scan runs entirely on the user's device. The image is never uploaded
  anywhere to be checked.
- After the first load the model is cached in IndexedDB, so later uploads are
  fast.
- TensorFlow.js and the model are only loaded on the two pages that can actually
  upload (onboarding, settings), and only after the page is interactive.
- **Fails closed:** an image that couldn't be screened is refused, not waved
  through. Otherwise breaking the model load would be a bypass.
- Thresholds live at the top of `app/lib/nsfw.ts`. `Sexy` intentionally has a
  much higher bar than `Porn`/`Hentai`, because NSFWJS applies it to swimwear
  and ordinary beach photos.

Onboarding and Settings already shipped the whole upload gate (consent pane,
scanning pane, error pane), with the scan itself stubbed as a fixed delay. The
build replaces that stub with the real check, so the screening appears inside
the UI that was already designed for it.

**Known limitation:** profile photos may be animated GIFs, and only the first
frame is classified (an `<img>` exposes nothing else to the model). A GIF whose
later frames differ would pass on the strength of frame one. Fixing that
properly means screening server-side on upload, not pretending this covers it.

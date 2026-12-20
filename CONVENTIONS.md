# Conventions for Averages.io (the app)

How code in this repo is written. New code follows these; old code is brought in line a file at a time, never in a
big rewrite. `npm run lint` checks the scripts in `public/js`, `scripts` and `worker` (report only: it never changes
files). The inline scripts in `fs-src/*.html` and `pages-src/*.html` aren't linted yet.

## Where things go
- Fullscreen pages: `fs-src/<page>.html`, built by `scripts/build-fs.mjs` into `public/` (the top-level addresses:
  `/home`, `/grades` ...; Home is also `/`). Old `/IS/` and `/fs/` addresses still open them.
- Windowed pages: `pages-src/<page>.html`, ported by `scripts/port-pages.mjs` to `app/wn/` (addresses under `/wn/`).
- Code more than one page uses goes in `public/js/averages-<thing>.js`, not copied into each page. Fullscreen-only
  shared code goes in `averages-fs-*.js` or `averages-fs-data.js` (`FSD` data, `FSX` helpers, `FSA.adapt`).
- New shared globals are named `Av<Thing>` (as `AvI18n`). The existing `FSD`, `FSX`, `FSA` stay as they are.

## Scripts
- Plain scripts that run as they are (no bundler): wrap each file in `(function () { ... })();`.
- `const` and `let` in new code; old `var` code is fine until its file is touched for other reasons.
- Single quotes, 2-space indent, semicolons.
- Talking to the API, saving to the browser and showing dates should each go through one shared helper (planned:
  `AvAPI`, `AvStore`, `AvTime`). Until they exist, copy the closest existing pattern and wrap `localStorage` in
  try/catch, because it can throw.
- Browser storage keys start with `averages_`.

## Styles
- Colors come from the page's `--` variables, not new hex values, and every color has a dark-mode value.
  `build-fs.mjs` writes dark twins of literal colors automatically; opt out with `--keep-dark: 1;` or write the
  `html[data-theme="dark"]` rule yourself.
- Spacing on a 4px scale. AA contrast for text.

## Copy and design
- The design rules in the project's `design-rules.md`: no em dashes in UI text, no purple-to-blue gradients, no emoji
  headings, no glassmorphism, no fade-in on scroll.
- Plain, short UI text. New strings go through `t('...')` so they can be translated.

## Comments
- Say what the code does and why, in plain words.
- No people's names, quotes from chats or dated "X said" notes. Integration names (Google Drive, Canva) are fine.
- Test data uses made-up people (Sam Rivera, Ava Moreno).

## Checking a change
- `npm run build` (port, verify, next build) must pass.
- For page changes: open every changed Fullscreen page in Firefox, light and dark, and check there are no
  console errors.

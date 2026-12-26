/**
 * Checks setup, the one page made from pages-src/ (scripts/port-pages.mjs), and that the sign-in page was built.
 *
 * Run: node scripts/verify-pages.mjs
 *
 * `next build` doesn't read the JavaScript inside setup: to it, that's one long string. So this takes it back out,
 * parses it, and checks that the picture check was wired in.
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, "../app");

let failures = 0;
let checks = 0;

function fail(message) {
  console.log(`  FAIL  ${message}`);
  failures++;
}
function pass(message) {
  console.log(`  ok    ${message}`);
  checks++;
}

/** Pulls a `const NAME = "...";` JSON string literal back out of a page file. */
function readEmbedded(source, name) {
  const marker = `const ${name} = `;
  const start = source.indexOf(marker);
  if (start === -1) return null;
  const valueStart = start + marker.length;
  const end = source.indexOf(";\n", valueStart);
  if (end === -1) return null;
  try {
    return JSON.parse(source.slice(valueStart, end));
  } catch {
    return null;
  }
}

const pageFiles = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name === "page.tsx") {
      // hand-written: sign out, the scan page, and "/" (which only moves to the sign-in page)
      if (["signout", "scan", ""].some((r) => path.relative(APP_DIR, full) === path.join(r, "page.tsx"))) continue;
      pageFiles.push(full);
    }
  }
})(APP_DIR);

pageFiles.sort();
console.log(`\nVerifying ${pageFiles.length} generated pages\n`);

const wiring = {
  nsfw: [],
};

for (const file of pageFiles) {
  const rel = path.relative(APP_DIR, file);
  const source = fs.readFileSync(file, "utf8");

  const script = readEmbedded(source, "SCRIPT_JS");
  const body = readEmbedded(source, "BODY_HTML");

  if (script === null) {
    fail(`${rel}: could not read back SCRIPT_JS`);
    continue;
  }
  if (body === null) {
    fail(`${rel}: could not read back BODY_HTML`);
    continue;
  }

  // The real check: does the legacy JS still parse after being transformed?
  try {
    new vm.Script(script, { filename: rel });
  } catch (error) {
    fail(`${rel}: embedded script has a syntax error — ${error.message}`);
    continue;
  }

  // Body markup must not contain stylesheet text. onboarding.html and
  // settings.html each have a CSS comment containing the literal string
  // "<body>", which a naive regex matched as the real tag — so the extracted
  // markup began mid-stylesheet and rendered tens of KB of CSS onto the page
  // as visible text. Cheap to check, catastrophic to miss.
  const cssLeak = [
    /!important\s*[;}]/,
    /@media\s*\(/,
    /\bbody\.[a-z-]+\s*\{/,
  ].find((re) => re.test(body));
  if (cssLeak) {
    fail(`${rel}: stylesheet text leaked into the body markup (matched ${cssLeak})`);
    continue;
  }

  // No page should still be pointing at a bare .html file; those links would
  // 404 now that each page is a route.
  const staleLinks = [...script.matchAll(/["'`]([a-z0-9-]+\.html)/gi)].map((m) => m[1]);
  if (staleLinks.length) {
    fail(`${rel}: still links to ${[...new Set(staleLinks)].join(", ")}`);
    continue;
  }

  // The look that was removed (2026-12): nothing may still lead there
  if (/["'`(]\/wn\/|windowType|__AVERAGES__\b/.test(script + body)) {
    fail(`${rel}: still has something of the Windowed look`);
    continue;
  }

  if (script.includes("__averagesScanImage")) wiring.nsfw.push(rel);

  // Placeholders that are supposed to be gone. If any survives, a transform
  // silently no-opped and a feature is quietly missing.
  for (const [placeholder, feature] of [
    ["mock scan delay", "NSFW screening"],
  ]) {
    if (script.includes(placeholder)) {
      fail(`${rel}: still contains the "${placeholder}" placeholder — ${feature} did not get wired`);
    }
  }

  // SECURITY: nothing may log the user's Schoology credentials. Harmless while
  // they were mock values, a credential leak now that they're real — so it's
  // checked on every build rather than trusted to review.
  const credentialLogging = [
    /console\.(log|warn|info|debug|error)\([^)]*\bsecret\b/,
    /console\.(log|warn|info|debug|error)\([^)]*\bapiSecret\b/,
    /console\.(log|warn|info|debug|error)\([^)]*\bpassword\b/,
  ];
  for (const pattern of credentialLogging) {
    const match = script.match(pattern);
    if (match) {
      fail(`${rel}: logs credentials to the console — "${match[0].slice(0, 60)}"`);
    }
  }

  pass(`${rel} (${(script.length / 1024).toFixed(0)}KB script parses clean)`);
}

console.log("\nFeature wiring");

function expect(label, actual, expected) {
  const a = [...actual].sort().join(", ");
  const e = [...expected].sort().join(", ");
  if (a === e) {
    pass(`${label}: ${a || "(none)"}`);
  } else {
    fail(`${label}\n        expected: ${e}\n        actual:   ${a}`);
  }
}

expect("NSFW screening", wiring.nsfw, ["onboard/page.tsx"]);

// Sign-in is a page of its own (fs-src/signin.html, built by build-fs.mjs): no generated page signs in.
{
  const generated = pageFiles.filter((f) => fs.readFileSync(f, "utf8").includes("__averagesSignIn")).map((f) => path.relative(APP_DIR, f));
  expect("No old sign-in left in the generated pages", generated, []);
  const signin = path.resolve(APP_DIR, "../public/signin.html");
  if (fs.existsSync(signin)) pass("Sign-in page built: public/signin.html");
  else fail("public/signin.html is missing: run scripts/build-fs.mjs (part of npm run port)");
}

// The built pages (scripts/build-fs.mjs): none may still send anyone to the look that was removed
{
  const pub = path.resolve(APP_DIR, "../public"), left = [];
  for (const f of ["home", "courses", "course-hub", "grades", "assignments", "calendar", "files", "messages", "contacts", "settings", "not-found", "signin"]) {
    const full = path.join(pub, `${f}.html`);
    if (!fs.existsSync(full)) { left.push(`${f}.html is missing`); continue; }
    if (/["'`(]\/wn\/|goWindowed/.test(fs.readFileSync(full, "utf8"))) left.push(`${f}.html`);
  }
  for (const f of fs.readdirSync(path.join(pub, "js"))) if (/["'`(]\/wn\/|goWindowed/.test(fs.readFileSync(path.join(pub, "js", f), "utf8"))) left.push(`js/${f}`);
  if (left.length) fail(`Still leads to the Windowed look: ${left.join(", ")}`);
  else pass("Nothing leads to the Windowed look");
}

console.log(`\n${checks} checks passed, ${failures} failed\n`);
process.exit(failures > 0 ? 1 : 0);

// A district's own address (worker/index.js siteRedirect): students land on theirs before anything else loads.
// Run: node scripts/verify-sites.mjs
import { districtOf, isClaimed, siteRedirect } from '../worker/index.js';

let failed = 0, passed = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { passed++; console.log(`  PASS  ${name}`); } else { failed++; console.log(`  FAIL  ${name}\n        expected: ${e}\n        actual:   ${a}`); }
}

const page = (url, cookie = '', extra = {}) => new Request(url, { headers: { 'Sec-Fetch-Mode': 'navigate', Cookie: cookie, ...extra } });
const IN = 'averages_signed_in=1';
const claimed = new Set(['lincoln']);
const deps = { claimed: async (n) => claimed.has(n) };
const where = async (req) => { const r = await siteRedirect(req, deps); return r ? [r.status, r.headers.get('Location'), (r.headers.getSetCookie?.() ?? []).some((c) => c.startsWith('averages_home=;'))] : null; };

check('district names', ['lincoln.averages.io', 'app.averages.io', 'www.averages.io', 'admin.averages.io', 'a.averages.io', 'x.y.averages.io', 'localhost'].map(districtOf), ['lincoln', '', '', '', '', '', '']);

// app.averages.io
check('signed in, district has an address: sent there, same page', await where(page('https://app.averages.io/grades?x=1', `${IN}; averages_home=lincoln`)), [302, 'https://lincoln.averages.io/grades?x=1', false]);
check('signed in, no district address: stays', await where(page('https://app.averages.io/home', IN)), null);
check('signed out: stays (sign-in is here)', await where(page('https://app.averages.io/', 'averages_home=lincoln')), null);
check("Schoology's return page stays here", await where(page('https://app.averages.io/auth/schoology/callback?oauth_token=x', `${IN}; averages_home=lincoln`)), null);
check('signing out stays here', await where(page('https://app.averages.io/?signedout=1', `${IN}; averages_home=lincoln`)), null);
check('a bad hint is ignored', await where(page('https://app.averages.io/home', `${IN}; averages_home=evil.com/x`)), null);
check('images and scripts are never redirected', await where(new Request('https://app.averages.io/brand/x.png', { headers: { 'Sec-Fetch-Mode': 'no-cors', Cookie: `${IN}; averages_home=lincoln` } })), null);

// the district's own address
check('their own address: served', await where(page('https://lincoln.averages.io/home', `${IN}; averages_home=lincoln`)), null);
check("OneDrive's popup page stays on the district's address", await where(page('https://lincoln.averages.io/auth/microsoftgraph?code=x', `${IN}; averages_home=lincoln`)), null);
check('signed out there: to sign-in on app.averages.io', await where(page('https://lincoln.averages.io/home', '')), [302, 'https://app.averages.io/home', false]);
check('signing out there: on app.averages.io, where cookies are wiped', await where(page('https://lincoln.averages.io/?signedout=1', `${IN}; averages_home=lincoln`)), [302, 'https://app.averages.io/?signedout=1', false]);
check('another district: sent to theirs', await where(page('https://lincoln.averages.io/home', `${IN}; averages_home=oakdale`)), [302, 'https://oakdale.averages.io/home', false]);
check('no district: to app.averages.io', await where(page('https://lincoln.averages.io/home', IN)), [302, 'https://app.averages.io/home', false]);
claimed.delete('lincoln');
check('the district let the address go: to app.averages.io, hint cleared', await where(page('https://lincoln.averages.io/home', `${IN}; averages_home=lincoln`)), [302, 'https://app.averages.io/home', true]);
check('then app.averages.io keeps them (no loop)', await where(page('https://app.averages.io/home', IN)), null);

// the API's answer is kept a minute, and trouble at the API never locks anyone out
let asked = 0;
const get = async () => { asked++; return new Response('{}', { status: 200 }); };
check('claimed: asked once, then remembered', [await isClaimed('newone', get), await isClaimed('newone', get), asked], [true, true, 1]);
check('API down: let in', await isClaimed('downone', async () => new Response('', { status: 503 })), true);
check('not claimed: 404', await isClaimed('nobody', async () => new Response('', { status: 404 })), false);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);

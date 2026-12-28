// Opened from inside Schoology (worker/index.js launchRedirect): the note goes on to the API unread, and Blueprints'
// way in for someone who isn't signed in. Run by npm run verify.
import worker from '../worker/index.js';
const env = { ASSETS: { fetch: async () => new Response('page') } };
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  PASS ' : '  FAIL ') + n); };
const post = (body, type = 'application/x-www-form-urlencoded', host = 'app.averages.io', cookie = '') => worker.fetch(new Request(`https://${host}/`, { method: 'POST', headers: { 'Content-Type': type, ...(cookie ? { Cookie: cookie } : {}) }, body }), env);
const LAUNCH = 'https://api.averages.io/auth/schoology/launch';
let r = await post('SAMLResponse=PHg%2B&other=1');
ok('a note goes to the API as the same form (307), nothing set', r.status === 307 && r.headers.get('Location') === LAUNCH && !r.headers.get('Set-Cookie') && r.headers.get('Cache-Control') === 'no-store');
r = await post('SAMLResponse=x', undefined, undefined, 'averages_signed_in=1'); ok('the same when someone is signed in here', r.status === 307 && r.headers.get('Location') === LAUNCH);
r = await post('hello=1'); ok('a form without a note: plain "/"', r.status === 303 && r.headers.get('Location') === '/');
r = await post('{"SAMLResponse":"x"}', 'application/json'); ok('not a form: plain "/"', r.status === 303 && r.headers.get('Location') === '/');
r = await post('SAMLResponse=' + 'A'.repeat(200001)); ok('far too big: plain "/"', r.status === 303);
r = await worker.fetch(new Request('https://app.averages.io/?SAMLResponse=PHg%2B%26a'), env); ok('in the address: to the API the same way', r.status === 302 && r.headers.get('Location') === LAUNCH + '?SAMLResponse=PHg%2B%26a');
r = await worker.fetch(new Request('https://evil.example/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'SAMLResponse=x' }), env); ok('only our API or a local one, never the request\'s host', r.headers.get('Location') === 'http://localhost:8787/auth/schoology/launch');
r = await worker.fetch(new Request('https://app.averages.io/?launch=1', { headers: { Cookie: 'averages_signed_in=1' } }), env); ok('back with launch=1: the sign-in page, even with someone signed in', r.status === 200 && await r.text() === 'page');
// Blueprints without a pass (worker/index.js): signed out goes to the page about it
const bp = (cookie, host = 'app.averages.io') => worker.fetch(new Request(`https://${host}/auth/blueprints?class=1`, { headers: cookie ? { Cookie: cookie } : {} }), env);
r = await bp(''); ok('Blueprints, signed out: the page about it', r.status === 302 && r.headers.get('Location') === 'https://averages.io/blueprints' && r.headers.get('Cache-Control') === 'no-store');
r = await bp('averages_signed_in='); ok('the same with an emptied cookie', r.status === 302);
r = await bp('averages_signed_in=1'); ok('Blueprints, signed in: on to the question', r.status === 200 && await r.text() === 'page');
r = await bp('', 'localhost'); ok('on a computer someone is building on: the question too', r.status === 200);
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

// @ts-check
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

/** @type {import('node:http').Server} */
let server;
let base = '';

before(async () => {
  server = createApp(openDb(':memory:')).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
});
after(() => server.close());

test('GET / serves the HTML shell with a CSP header', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const html = await res.text();
  assert.match(html, /<title>Sentinel Shop<\/title>/);
  assert.match(html, /id="products"/);
});

/** @type {[string, RegExp][]} */
const assets = [['app.js', /javascript/], ['styles.css', /text\/css/]];
for (const [file, type] of assets) {
  test(`static asset /${file} is served`, async () => {
    const res = await fetch(`${base}/${file}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', type);
  });
}

test('frontend script never uses innerHTML', async () => {
  const js = await (await fetch(`${base}/app.js`)).text();
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test('unknown /api path still returns JSON 404', async () => {
  const res = await fetch(`${base}/api/x`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('unknown non-api path still returns JSON 404', async () => {
  const res = await fetch(`${base}/missing.png`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('/health and /api routes still work alongside static files', async () => {
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/api/products`)).status, 200);
});

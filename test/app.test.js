// @ts-check
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';

/** @type {import('node:http').Server} */
let server;
let base = '';

before(async () => {
  server = createApp(openDb(':memory:')).listen(0);
  await new Promise((r) => server.once('listening', r));
  const addr = /** @type {import('node:net').AddressInfo} */ (server.address());
  base = `http://127.0.0.1:${addr.port}`;
});
after(() => server.close());

test('GET /health returns ok', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('unknown route returns JSON 404', async () => {
  const res = await fetch(`${base}/nope`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('malformed JSON body returns 400, not a crash', async () => {
  const res = await fetch(`${base}/health`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad',
  });
  assert.equal(res.status, 400);
});

test('loadConfig defaults and validation', () => {
  assert.deepEqual(loadConfig({}), { port: 3000, dbPath: './data/shop.db' });
  assert.equal(loadConfig({ PORT: '8080', DB_PATH: 'x.db' }).port, 8080);
  assert.throws(() => loadConfig({ PORT: 'abc' }), /Invalid PORT/);
});

// @ts-check
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed } from '../src/seed.js';

const db = openDb(':memory:');
/** @type {import('node:http').Server} */
let server;
let base = '';

before(async () => {
  server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
});
after(() => {
  server.close();
  db.close();
});
beforeEach(() => {
  db.exec('DELETE FROM order_items; DELETE FROM orders; DELETE FROM cart_items; DELETE FROM carts; DELETE FROM products;');
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('products','orders','order_items')");
  seed(db);
});

let n = 0;
const newSid = () => `test-session-${++n}-abcdef`;

/**
 * @param {string} method @param {string} path @param {string | null} sid @param {unknown} [body]
 */
async function call(method, path, sid, body) {
  /** @type {Record<string, string>} */
  const headers = {};
  if (sid) headers['x-session-id'] = sid;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${base}${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { res, json: await res.json() };
}

const stockOf = (/** @type {number} */ id) =>
  /** @type {{stock: number}} */ (db.prepare('SELECT stock FROM products WHERE id = ?').get(id)).stock;

test('cart call without a session creates one and sets an HttpOnly cookie', async () => {
  const { res, json } = await call('GET', '/api/cart', null);
  assert.equal(res.status, 200);
  assert.match(json.sessionId, /^[0-9a-f-]{36}$/);
  const cookie = res.headers.get('set-cookie') ?? '';
  assert.match(cookie, new RegExp(`sid=${json.sessionId}`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.deepEqual(json.items, []);
  assert.equal(json.total_cents, 0);
});

test('session id is accepted from the sid cookie', async () => {
  const sid = newSid();
  await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 1 });
  const res = await fetch(`${base}/api/cart`, { headers: { cookie: `a=b; sid=${sid}` } });
  const json = await res.json();
  assert.equal(json.sessionId, sid);
  assert.equal(json.items.length, 1);
});

test('malformed session id gives 400', async () => {
  for (const bad of ['short', 'has spaces in it!', 'x'.repeat(65)]) {
    const { res, json } = await call('GET', '/api/cart', bad);
    assert.equal(res.status, 400);
    assert.ok(json.error);
  }
  const res = await fetch(`${base}/api/cart`, { headers: { cookie: 'sid=bad;;' } });
  assert.equal(res.status, 400);
});

test('add, increase, patch and delete cart items with totals', async () => {
  const sid = newSid();
  const price = /** @type {{price_cents: number}} */ (db.prepare('SELECT price_cents FROM products WHERE id = 1').get()).price_cents;
  let r = await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 1 });
  assert.equal(r.res.status, 200);
  r = await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 2 });
  assert.equal(r.json.items[0].quantity, 3);
  assert.equal(r.json.items[0].line_total_cents, price * 3);
  assert.equal(r.json.total_cents, price * 3);
  assert.ok(r.json.items[0].name);
  r = await call('PATCH', '/api/cart/items/1', sid, { quantity: 2 });
  assert.equal(r.json.items[0].quantity, 2);
  r = await call('DELETE', '/api/cart/items/1', sid);
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.json.items, []);
});

test('carts are isolated per session', async () => {
  const a = newSid();
  await call('POST', '/api/cart/items', a, { productId: 1, quantity: 1 });
  const { json } = await call('GET', '/api/cart', newSid());
  assert.deepEqual(json.items, []);
});

test('bad cart input returns 4xx JSON', async () => {
  const sid = newSid();
  const cases = [
    ['POST', '/api/cart/items', { productId: 'x', quantity: 1 }, 400],
    ['POST', '/api/cart/items', { productId: 1.5, quantity: 1 }, 400],
    ['POST', '/api/cart/items', { quantity: 1 }, 400],
    ['POST', '/api/cart/items', { productId: 1, quantity: 0 }, 400],
    ['POST', '/api/cart/items', { productId: 1, quantity: -2 }, 400],
    ['POST', '/api/cart/items', { productId: 1, quantity: 1.5 }, 400],
    ['POST', '/api/cart/items', { productId: 1, quantity: '2' }, 400],
    ['POST', '/api/cart/items', { productId: 1 }, 400],
    ['POST', '/api/cart/items', { productId: 9999, quantity: 1 }, 404],
    ['POST', '/api/cart/items', { productId: 1, quantity: 100000 }, 409],
    ['PATCH', '/api/cart/items/abc', { quantity: 1 }, 400],
    ['PATCH', '/api/cart/items/1', { quantity: 0 }, 400],
    ['PATCH', '/api/cart/items/1', { quantity: 1 }, 404],
    ['DELETE', '/api/cart/items/abc', undefined, 400],
    ['DELETE', '/api/cart/items/1', undefined, 404],
  ];
  for (const [method, path, body, status] of cases) {
    const { res, json } = await call(String(method), String(path), sid, body);
    assert.equal(res.status, status, `${method} ${path} ${JSON.stringify(body)}`);
    assert.ok(json.error);
  }
});

test('patch above stock and add that would exceed stock give 409', async () => {
  const sid = newSid();
  const stock = stockOf(1);
  await call('POST', '/api/cart/items', sid, { productId: 1, quantity: stock });
  let r = await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 1 });
  assert.equal(r.res.status, 409);
  r = await call('PATCH', '/api/cart/items/1', sid, { quantity: stock + 1 });
  assert.equal(r.res.status, 409);
});

test('malformed JSON body gives 400 not a crash', async () => {
  const res = await fetch(`${base}/api/cart/items`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-session-id': newSid() }, body: '{bad',
  });
  assert.equal(res.status, 400);
});

test('checkout happy path: 201 order, stock falls, cart emptied, price snapshot', async () => {
  const sid = newSid();
  const before1 = stockOf(1);
  const before2 = stockOf(2);
  await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 2 });
  await call('POST', '/api/cart/items', sid, { productId: 2, quantity: 1 });
  const cart = (await call('GET', '/api/cart', sid)).json;
  const { res, json } = await call('POST', '/api/checkout', sid);
  assert.equal(res.status, 201);
  assert.equal(json.total_cents, cart.total_cents);
  assert.equal(json.items.length, 2);
  assert.equal(stockOf(1), before1 - 2);
  assert.equal(stockOf(2), before2 - 1);
  assert.deepEqual((await call('GET', '/api/cart', sid)).json.items, []);

  // later price change must not alter the stored order
  db.prepare('UPDATE products SET price_cents = price_cents + 500 WHERE id = 1').run();
  const got = await call('GET', `/api/orders/${json.id}`, sid);
  assert.equal(got.res.status, 200);
  assert.equal(got.json.total_cents, cart.total_cents);
  assert.equal(got.json.items[0].price_cents, cart.items[0].unit_price_cents);
});

test('checkout with insufficient stock gives 409 and changes nothing', async () => {
  const sid = newSid();
  await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 1 });
  await call('POST', '/api/cart/items', sid, { productId: 2, quantity: 1 });
  db.prepare('UPDATE products SET stock = 0 WHERE id = 2').run(); // stock sold elsewhere
  const stock1 = stockOf(1);
  const { res, json } = await call('POST', '/api/checkout', sid);
  assert.equal(res.status, 409);
  assert.ok(json.error);
  assert.equal(stockOf(1), stock1);
  assert.equal(stockOf(2), 0);
  assert.equal(/** @type {{n: number}} */ (db.prepare('SELECT COUNT(*) n FROM orders').get()).n, 0);
  assert.equal((await call('GET', '/api/cart', sid)).json.items.length, 2);
});

test('checkout with empty cart or no session gives 400', async () => {
  let r = await call('POST', '/api/checkout', newSid());
  assert.equal(r.res.status, 400);
  r = await call('POST', '/api/checkout', null);
  assert.equal(r.res.status, 400);
  r = await call('POST', '/api/checkout', 'bad');
  assert.equal(r.res.status, 400);
});

test('another session cannot read an order; bad ids give 4xx', async () => {
  const owner = newSid();
  await call('POST', '/api/cart/items', owner, { productId: 1, quantity: 1 });
  const order = (await call('POST', '/api/checkout', owner)).json;
  assert.equal((await call('GET', `/api/orders/${order.id}`, newSid())).res.status, 404);
  assert.equal((await call('GET', `/api/orders/${order.id}`, null)).res.status, 404);
  assert.equal((await call('GET', '/api/orders/99999', owner)).res.status, 404);
  assert.equal((await call('GET', '/api/orders/abc', owner)).res.status, 400);
  assert.equal((await call('GET', `/api/orders/${order.id}`, 'bad')).res.status, 400);
  assert.equal((await call('GET', `/api/orders/${order.id}`, owner)).res.status, 200);
});

test('concurrent double checkout on one session creates a single order', async () => {
  const sid = newSid();
  await call('POST', '/api/cart/items', sid, { productId: 1, quantity: 2 });
  const stock = stockOf(1);
  const results = await Promise.all([call('POST', '/api/checkout', sid), call('POST', '/api/checkout', sid)]);
  assert.deepEqual(results.map((r) => r.res.status).sort(), [201, 400]);
  assert.equal(stockOf(1), stock - 2);
});

test('concurrent checkouts from two sessions never oversell the last unit', async () => {
  db.prepare('UPDATE products SET stock = 1 WHERE id = 1').run();
  const a = newSid();
  const b = newSid();
  await call('POST', '/api/cart/items', a, { productId: 1, quantity: 1 });
  await call('POST', '/api/cart/items', b, { productId: 1, quantity: 1 });
  const results = await Promise.all([call('POST', '/api/checkout', a), call('POST', '/api/checkout', b)]);
  assert.deepEqual(results.map((r) => r.res.status).sort(), [201, 409]);
  assert.equal(stockOf(1), 0);
});

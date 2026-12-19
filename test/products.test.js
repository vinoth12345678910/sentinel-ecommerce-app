// @ts-check
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed } from '../src/seed.js';

const db = openDb(':memory:');
seed(db);
/** @type {import('node:http').Server} */
let server;
let base = '';

before(async () => {
  server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  const addr = /** @type {import('node:net').AddressInfo} */ (server.address());
  base = `http://127.0.0.1:${addr.port}`;
});
after(() => {
  server.close();
  db.close();
});

test('GET /api/products lists the seeded catalog', async () => {
  const res = await fetch(`${base}/api/products`);
  assert.equal(res.status, 200);
  const items = await res.json();
  assert.equal(items.length, 12);
  assert.deepEqual(Object.keys(items[0]).sort(), [
    'description', 'id', 'image_emoji', 'name', 'price_cents', 'stock',
  ]);
});

test('search is case-insensitive and matches by name', async () => {
  const res = await fetch(`${base}/api/products?q=SHIRT`);
  assert.equal(res.status, 200);
  const items = await res.json();
  assert.equal(items.length, 1);
  assert.equal(items[0].name, 'Classic T-Shirt');
});

test('search with no match returns an empty list', async () => {
  const res = await fetch(`${base}/api/products?q=zzzzz`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

test('search treats SQL and wildcards literally', async () => {
  for (const q of ["' OR 1=1 --", '%', '_']) {
    const res = await fetch(`${base}/api/products?q=${encodeURIComponent(q)}`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);
  }
});

test('blank q returns everything', async () => {
  const res = await fetch(`${base}/api/products?q=%20`);
  assert.equal((await res.json()).length, 12);
});

test('GET /api/products/:id returns one product', async () => {
  const res = await fetch(`${base}/api/products/1`);
  assert.equal(res.status, 200);
  const p = await res.json();
  assert.equal(p.id, 1);
  assert.equal(typeof p.price_cents, 'number');
});

test('unknown id returns JSON 404', async () => {
  const res = await fetch(`${base}/api/products/9999`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Product not found' });
});

test('non-integer id returns JSON 400', async () => {
  for (const id of ['abc', '1.5', '-1']) {
    const res = await fetch(`${base}/api/products/${id}`);
    assert.equal(res.status, 400, id);
    assert.deepEqual(await res.json(), { error: 'Invalid product id' });
  }
});

test('seed is idempotent', () => {
  const fresh = openDb(':memory:');
  assert.equal(seed(fresh), 12);
  assert.equal(seed(fresh), 0);
  const row = /** @type {{ n: number }} */ (fresh.prepare('SELECT COUNT(*) AS n FROM products').get());
  assert.equal(row.n, 12);
  fresh.close();
});

test('openDb creates parent dir, enables foreign keys and cart/order tables', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shop-'));
  try {
    const file = join(dir, 'nested', 'shop.db');
    const d = openDb(file);
    assert.ok(existsSync(file));
    assert.equal(d.pragma('foreign_keys', { simple: true }), 1);
    const names = d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
      .map((t) => /** @type {{ name: string }} */ (t).name);
    for (const t of ['products', 'carts', 'cart_items', 'orders', 'order_items']) {
      assert.ok(names.includes(t), t);
    }
    d.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

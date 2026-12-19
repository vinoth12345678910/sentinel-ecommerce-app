// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { openDb } from '../src/db.js';

test('openDb adds orders.session_id to a database created by 1b', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shop-'));
  const file = join(dir, 'old.db');
  try {
    const old = new Database(file);
    old.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, total_cents INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    old.close();
    const db = openDb(file);
    const cols = /** @type {{name: string}[]} */ (db.pragma('table_info(orders)'));
    assert.ok(cols.some((c) => c.name === 'session_id'));
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

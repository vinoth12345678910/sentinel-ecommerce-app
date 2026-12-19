// @ts-check
import { Router } from 'express';
import { resolveSession } from './session.js';

/**
 * @typedef {{ productId: number, name: string, unit_price_cents: number, quantity: number, line_total_cents: number }} CartLine
 */

/** @param {unknown} v @returns {number | null} a positive safe integer, else null */
function positiveInt(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null;
}

/** @param {string} s @returns {number | null} */
function idParam(s) {
  return /^\d{1,15}$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

/**
 * Cart routes, keyed by session id.
 * @param {import('better-sqlite3').Database} db
 */
export function cartRouter(db) {
  const router = Router();
  const ensureCart = db.prepare('INSERT OR IGNORE INTO carts (id) VALUES (?)');
  const lines = db.prepare(`
    SELECT p.id AS productId, p.name, p.price_cents AS unit_price_cents, ci.quantity,
           p.price_cents * ci.quantity AS line_total_cents
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = ? ORDER BY p.id`);
  const product = db.prepare('SELECT id, stock FROM products WHERE id = ?');
  const existing = db.prepare('SELECT quantity FROM cart_items WHERE cart_id = ? AND product_id = ?');
  const upsert = db.prepare(`
    INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)
    ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = excluded.quantity`);
  const remove = db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?');

  /** @param {string} sid */
  function view(sid) {
    const items = /** @type {CartLine[]} */ (lines.all(sid));
    return { sessionId: sid, items, total_cents: items.reduce((t, l) => t + l.line_total_cents, 0) };
  }

  /**
   * Set an absolute quantity after validating product and stock.
   * @param {import('express').Response} res
   * @param {string} sid
   * @param {number} productId
   * @param {number} quantity
   */
  function setQuantity(res, sid, productId, quantity) {
    const p = /** @type {{id: number, stock: number} | undefined} */ (product.get(productId));
    if (!p) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    if (quantity > p.stock) {
      res.status(409).json({ error: 'Quantity exceeds available stock' });
      return;
    }
    ensureCart.run(sid);
    upsert.run(sid, productId, quantity);
    res.json(view(sid));
  }

  router.get('/', (req, res) => {
    const sid = resolveSession(req, res, true);
    if (sid) res.json(view(sid));
  });

  router.post('/items', (req, res) => {
    const sid = resolveSession(req, res, true);
    if (!sid) return;
    const productId = positiveInt(req.body?.productId);
    const quantity = positiveInt(req.body?.quantity);
    if (productId === null) {
      res.status(400).json({ error: 'productId must be a positive integer' });
      return;
    }
    if (quantity === null) {
      res.status(400).json({ error: 'quantity must be a positive integer' });
      return;
    }
    const current = /** @type {{quantity: number} | undefined} */ (existing.get(sid, productId));
    setQuantity(res, sid, productId, (current?.quantity ?? 0) + quantity);
  });

  router.patch('/items/:productId', (req, res) => {
    const sid = resolveSession(req, res, true);
    if (!sid) return;
    const productId = idParam(req.params.productId);
    if (productId === null) {
      res.status(400).json({ error: 'Invalid product id' });
      return;
    }
    const quantity = positiveInt(req.body?.quantity);
    if (quantity === null) {
      res.status(400).json({ error: 'quantity must be a positive integer' });
      return;
    }
    if (!existing.get(sid, productId)) {
      res.status(404).json({ error: 'Item not in cart' });
      return;
    }
    setQuantity(res, sid, productId, quantity);
  });

  router.delete('/items/:productId', (req, res) => {
    const sid = resolveSession(req, res, true);
    if (!sid) return;
    const productId = idParam(req.params.productId);
    if (productId === null) {
      res.status(400).json({ error: 'Invalid product id' });
      return;
    }
    if (remove.run(sid, productId).changes === 0) {
      res.status(404).json({ error: 'Item not in cart' });
      return;
    }
    res.json(view(sid));
  });

  return router;
}

/**
 * Checkout: one SQLite transaction that checks stock, decrements it,
 * writes the order with price snapshots and empties the cart.
 * @param {import('better-sqlite3').Database} db
 */
export function checkoutRouter(db) {
  const router = Router();
  const cartLines = db.prepare(`
    SELECT ci.product_id AS productId, ci.quantity, p.name, p.price_cents, p.stock
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = ? ORDER BY ci.product_id`);
  const decrement = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');
  const insertOrder = db.prepare('INSERT INTO orders (session_id, total_cents) VALUES (?, ?)');
  const insertItem = db.prepare(
    'INSERT INTO order_items (order_id, product_id, quantity, price_cents) VALUES (?, ?, ?, ?)');
  const clearCart = db.prepare('DELETE FROM cart_items WHERE cart_id = ?');

  /** @typedef {{ error: string, status: number }} Failure */

  const run = db.transaction((/** @type {string} */ sid) => {
    const rows = /** @type {{productId: number, quantity: number, name: string, price_cents: number, stock: number}[]} */ (
      cartLines.all(sid));
    if (rows.length === 0) return /** @type {Failure} */ ({ error: 'Cart is empty', status: 400 });
    for (const r of rows) {
      if (r.quantity > r.stock) {
        return /** @type {Failure} */ ({ error: `Insufficient stock for ${r.name}`, status: 409 });
      }
    }
    const total = rows.reduce((t, r) => t + r.price_cents * r.quantity, 0);
    const orderId = Number(insertOrder.run(sid, total).lastInsertRowid);
    for (const r of rows) {
      if (decrement.run(r.quantity, r.productId, r.quantity).changes !== 1) {
        throw new Error('stock changed during checkout'); // rolls the transaction back
      }
      insertItem.run(orderId, r.productId, r.quantity, r.price_cents);
    }
    clearCart.run(sid);
    return {
      id: orderId,
      total_cents: total,
      items: rows.map((r) => ({
        productId: r.productId, name: r.name, quantity: r.quantity,
        price_cents: r.price_cents, line_total_cents: r.price_cents * r.quantity,
      })),
    };
  });

  router.post('/', (req, res) => {
    const sid = resolveSession(req, res, false);
    if (sid === undefined) return;
    if (sid === null) {
      res.status(400).json({ error: 'Cart is empty' });
      return;
    }
    const result = run(sid);
    if ('status' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  return router;
}

/**
 * Order lookup, visible only to the session that placed the order.
 * @param {import('better-sqlite3').Database} db
 */
export function ordersRouter(db) {
  const router = Router();
  const order = db.prepare('SELECT id, session_id, total_cents, created_at FROM orders WHERE id = ?');
  const items = db.prepare(`
    SELECT oi.product_id AS productId, p.name, oi.quantity, oi.price_cents,
           oi.price_cents * oi.quantity AS line_total_cents
    FROM order_items oi JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ? ORDER BY oi.id`);

  router.get('/:id', (req, res) => {
    const sid = resolveSession(req, res, false);
    if (sid === undefined) return;
    const id = idParam(req.params.id);
    if (id === null) {
      res.status(400).json({ error: 'Invalid order id' });
      return;
    }
    const o = /** @type {{id: number, session_id: string, total_cents: number, created_at: string} | undefined} */ (
      order.get(id));
    if (!o || sid === null || o.session_id !== sid) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.json({ id: o.id, total_cents: o.total_cents, created_at: o.created_at, items: items.all(id) });
  });

  return router;
}

// @ts-check
import { Router } from 'express';

/**
 * Product catalog routes.
 * @param {import('better-sqlite3').Database} db
 */
export function productsRouter(db) {
  const router = Router();
  const listAll = db.prepare('SELECT * FROM products ORDER BY id');
  const search = db.prepare("SELECT * FROM products WHERE name LIKE ? ESCAPE '\\' ORDER BY id");
  const byId = db.prepare('SELECT * FROM products WHERE id = ?');

  router.get('/', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q === '') {
      res.json(listAll.all());
      return;
    }
    // LIKE is case-insensitive for ASCII; escape wildcards so q is matched literally.
    const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    res.json(search.all(pattern));
  });

  router.get('/:id', (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
      res.status(400).json({ error: 'Invalid product id' });
      return;
    }
    const product = byId.get(Number(req.params.id));
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json(product);
  });

  return router;
}

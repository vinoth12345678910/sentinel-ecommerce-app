// @ts-check
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { productsRouter } from './products.js';
import { cartRouter, checkoutRouter, ordersRouter } from './cart.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * Build the Express app (no listening, so tests can bind an ephemeral port).
 * @param {import('better-sqlite3').Database} db
 */
export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(express.json());

  // TEST FIXTURE: an uncaught exception that kills the process.
  app.get('/crash', () => {
    setImmediate(() => {
      throw new Error('crash route hit');
    });
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/products', productsRouter(db));
  app.use('/api/cart', cartRouter(db));
  app.use('/api/checkout', checkoutRouter(db));
  app.use('/api/orders', ordersRouter(db));

  app.use(express.static(publicDir));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(/** @type {import('express').ErrorRequestHandler} */ ((err, _req, res, _next) => {
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: status === 500 ? 'Internal error' : err.message });
  }));

  return app;
}

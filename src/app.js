// @ts-check
import express from 'express';

/** Build the Express app (no listening, so tests can bind an ephemeral port). */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(/** @type {import('express').ErrorRequestHandler} */ ((err, _req, res, _next) => {
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: status === 500 ? 'Internal error' : err.message });
  }));

  return app;
}

// @ts-check
import { randomUUID } from 'node:crypto';

const SESSION_RE = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Read the raw session id from the x-session-id header, else the sid cookie.
 * @param {import('express').Request} req
 * @returns {string | undefined}
 */
function readRaw(req) {
  const header = req.get('x-session-id');
  if (header !== undefined) return header;
  const cookie = req.get('cookie') ?? '';
  for (const part of cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'sid') return rest.join('=');
  }
  return undefined;
}

/**
 * Resolve the caller's session id. A malformed id is rejected with 400.
 * With `create`, a missing id is generated and set as an HttpOnly cookie.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {boolean} create
 * @returns {string | null | undefined} id; null when none and not creating; undefined after a 400 was sent
 */
export function resolveSession(req, res, create) {
  const raw = readRaw(req);
  if (raw !== undefined) {
    if (!SESSION_RE.test(raw)) {
      res.status(400).json({ error: 'Invalid session id' });
      return undefined;
    }
    return raw;
  }
  if (!create) return null;
  const id = randomUUID();
  res.cookie('sid', id, { httpOnly: true, sameSite: 'lax', path: '/' });
  return id;
}

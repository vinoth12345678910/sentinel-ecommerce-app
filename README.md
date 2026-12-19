# sentinel-ecommerce-app

A small, working e-commerce app (Node + Express, SQLite, plain HTML/JS frontend) used as a **test fixture for "sentinel" checks**. `main` is always healthy: a seeded catalog with search, a server-side cart, and a mock checkout (no payment, no accounts).

## Why the failure branches exist

A checker needs to tell healthy from broken. Each `fail/*` branch is `main` plus **one** change that breaks exactly one thing:

| Branch | Single change | Expected check result |
|---|---|---|
| `fail/no-dockerfile` | `Dockerfile` deleted | container-build check fails |
| `fail/leaked-secret` | obviously fake `AKIA...` key and `ghp_...` token in a source file | secret scan fails |
| `fail/unguarded-env` | reads `process.env.STRIPE_KEY.trim()` with no guard or default | startup crashes without the var |
| `fail/wrong-port-crash` | hard-codes port 9999 ignoring `PORT`, plus a `/crash` route that throws | health probe on `$PORT` fails; crash route kills the process |
| `fail/vulnerable-lockfile` | `package-lock.json` replaced with one pinning known-vulnerable versions | dependency audit fails |

> The `fail/*` branches are **intentionally broken and are never merged** into `main`.

## Run locally

Needs Node 22+ (CI uses 24).

```bash
npm ci
npm start            # http://localhost:3000
```

## Run in Docker

```bash
docker build -t sentinel-ecommerce-app .
docker run -p 3000:3000 sentinel-ecommerce-app
curl localhost:3000/health   # {"status":"ok"}
```

The container runs as the non-root `node` user and stores SQLite in `/app/data` (a volume). To keep data across runs: `docker run -p 3000:3000 -v shop-data:/app/data sentinel-ecommerce-app`.

## Environment variables

See `.env.example`. Both are optional.

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port the server listens on. An invalid value is a startup error. |
| `DB_PATH` | `./data/shop.db` (`/app/data/shop.db` in Docker) | SQLite file path. Parent directory is created if missing. |

## API

Cart and orders are keyed by a session id (`x-session-id` header or `sid` cookie, created automatically).

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | `200 {"status":"ok"}` |
| GET | `/api/products` | List products; `?q=` searches by name |
| GET | `/api/products/:id` | One product |
| GET | `/api/cart` | Current cart |
| POST | `/api/cart/items` | Add `{productId, quantity}` |
| PATCH | `/api/cart/items/:productId` | Change quantity |
| DELETE | `/api/cart/items/:productId` | Remove an item |
| POST | `/api/checkout` | Turn the cart into an order; decrements stock |
| GET | `/api/orders/:id` | Order confirmation (own session only) |

Invalid input returns a 4xx with `{"error": "..."}`.

## Checks

```bash
npm run lint        # ESLint, zero warnings
npm run typecheck   # tsc over JSDoc-typed JS
npm test            # node --test, coverage >= 80%
npm run audit       # npm audit --omit=dev, fails on high
```

CI runs all of these plus a Docker job that builds the image, starts it and waits for `/health` to return 200. Project rules are in `CONSTRAINTS.md`; the spec is in `docs/PRD.md`.

# PRD — App 2: E-commerce test app

## Purpose
A small, working, public e-commerce app used as a fixture for "sentinel" checks. `main` is healthy. Five test branches each break exactly one thing so a checker can tell healthy from broken.

## Repo
`vinoth12345678910/sentinel-ecommerce-app`, public, default branch `main`.

## Stack
Node (current LTS) + Express, SQLite (better-sqlite3), plain HTML/JS frontend, Dockerfile, GitHub Actions CI.

## MVP scope (main)
- Seeded catalog (~12 products), list + search by name.
- Cart (server-side, per session id): add, change quantity, remove.
- Mock checkout: creates an order from the cart, decrements stock, no payment, no auth.
- `GET /health` returns 200 `{status:"ok"}`.
- Config via env: `PORT` (default 3000), `DB_PATH` (default `./data/shop.db`).
- Out of scope: accounts, real payments, admin UI.

## Acceptance criteria
1. `npm ci && npm test` passes; `npm start` serves on `$PORT`.
2. `docker build` and `docker run -p 3000:3000` serve the app and `/health` returns 200.
3. A user can browse, search, add to cart, check out, and see an order confirmation; stock falls.
4. Invalid input (bad id, qty <= 0, qty > stock, empty cart) returns 4xx with a JSON error, never a crash.
5. No secrets in the repo; `npm audit --omit=dev` shows no high or critical findings on `main`.
6. Every env var read has a safe default or a clear startup error.

## Failure branches (each = main + ONE change)
| Branch | Single change | Expected check result |
|---|---|---|
| `fail/no-dockerfile` | delete `Dockerfile` | container-build check fails |
| `fail/leaked-secret` | add fake `AKIA...` key and `ghp_...` token in a source file (obviously fake, non-functional values) | secret scan fails |
| `fail/unguarded-env` | read `process.env.STRIPE_KEY.trim()` with no guard/default | startup crashes without the var |
| `fail/wrong-port-crash` | hard-code listen port 9999 ignoring `PORT`, plus a `/crash` route that throws uncaught | health probe on `$PORT` fails; crash route kills process |
| `fail/vulnerable-lockfile` | replace `package-lock.json` with an old one pinning known-vulnerable versions (e.g. old express/lodash) | dependency audit fails |

Each branch keeps everything else identical to `main` so the diff is one concern.

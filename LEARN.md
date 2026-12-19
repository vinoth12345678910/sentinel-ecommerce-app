# LEARN

## 1a — Skeleton (teach-back)
- **App factory:** `createApp()` builds the Express app without listening; `server.js` is the only file that binds a port. Tests bind port 0 (random free port), so they never collide.
- **Config fails loud:** `loadConfig` gives defaults for missing env, but throws on an invalid `PORT`. That is the rule behind the later `fail/unguarded-env` branch: `main` never reads an env var unguarded.
- **Errors are JSON, never a crash:** a 404 handler and an error handler return `{error}`. Bad JSON gives 400 because the error handler honours 4xx statuses from Express.
- **Gates that can't be silenced:** lint allows 0 warnings, `tsc` checks the JS, coverage fails below 80% lines, and `npm audit` fails on high findings. CI runs all four.
- **Gotchas hit:** `node --test test/` treats the folder as a file on Node 26 (use a glob); `"type": "module"` is needed for ESM; inline-typed error handlers need the `@type` cast on the function, not the `app.use` call.
- **Open item:** docker build moves into CI in 1e, so CONSTRAINTS.md now says so.

## 1b — Catalog data (teach-back)
- **DB is injected:** `createApp(db)` takes the database as an argument, so tests pass `openDb(':memory:')` (fresh, fast, no files) while `server.js` opens the real file from `DB_PATH`. Only `server.js` wires real resources.
- **Schema up front:** `openDb` creates the parent dir, turns on `foreign_keys` (SQLite has them off by default), and runs `CREATE TABLE IF NOT EXISTS` for products plus the empty cart/order tables, so 1c needs no schema change.
- **Idempotent seed:** `seed(db)` inserts 12 products in one transaction only when the table is empty, so restarts never duplicate rows.
- **Safe search:** SQL is always prepared with `?` params. `q` is also escaped for `%`, `_` and `\` so a user can't use LIKE wildcards; `LIKE` is case-insensitive for ASCII.
- **Id validation:** `/^\d+$/` gives 400 for `abc`, `1.5`, `-1`; a valid but unknown id gives 404. Both return JSON `{error}`.
- **Gotchas:** `better-sqlite3` is a native module (npm warns about install scripts but a prebuilt binary loaded fine); money is stored as integer cents to avoid float errors.

## 1c — Cart and checkout (teach-back)
- **Session, not accounts (ADR-002):** the cart is keyed by a session id from the `x-session-id` header or the `sid` cookie. A cart call with none generates a `crypto.randomUUID()` and sets it as an HttpOnly, SameSite=Lax cookie. Ids must match `[A-Za-z0-9-]{8,64}` or the call gets 400.
- **Checkout is one transaction:** `db.transaction` checks every line against current stock, writes the order with a price snapshot, decrements stock with `WHERE stock >= ?`, and empties the cart. A 409 or 400 returns before any write, so nothing changes; any unexpected failure rolls back.
- **Why no oversell:** better-sqlite3 is synchronous, so one checkout runs start to finish before the next request is handled. The guarded `UPDATE` is a second line of defence. Tests fire two checkouts at once and the last unit sells once.
- **Order privacy:** `orders` gained `session_id` (added by an in-place `ALTER` for databases made in 1b). Another session, or none, gets 404 rather than 403, so order ids don't leak.
- **Validation:** quantity must be a positive safe integer (not a string or float); ids are digits only; over-stock is 409, unknown product 404.
- **Gotcha:** the 1b note said no schema change was needed in 1c, but orders had no owner column, so one small migration was required.

## 1d — Frontend (teach-back)
- **No framework, no build:** `public/` holds `index.html`, `styles.css`, `app.js`; Express serves it with `express.static` registered after the API routers, so `/health`, `/api/*` and the JSON 404 for unknown paths are unchanged.
- **No XSS by construction:** every piece of API text goes through `textContent` (a helper `el()`); a test fails if `app.js` ever contains `innerHTML`/`insertAdjacentHTML`/`document.write`.
- **CSP + nosniff:** a small middleware sets `default-src 'self'` (no inline script or style, which is why the page has none) and `frame-ancestors 'none'`. Same-origin `fetch` carries the `sid` cookie, so the cart needs no frontend session code.
- **Errors surface:** the `api()` helper turns any non-2xx into `Error(message)` from the JSON body, so 400 (empty cart) and 409 (stock) show the server's own text; after a rejected quantity change the cart is reloaded so the input resyncs.
- **Visual check found two real problems:** the order confirmation rendered below the product grid (off-screen after checkout), and on mobile the Cart button revealed a cart at the page bottom with no sign it had. Fixed by putting the confirmation first and scrolling/focusing the cart heading on toggle.
- **Lint:** `public/**/*.js` is linted as a browser script (`globals.browser`, `sourceType: script`); `tsc` only covers `src` and `test`.

## 1e — Packaging (teach-back)
- **Multi-stage image:** the build stage has python3/make/g++ and runs `npm ci --omit=dev`; the runtime stage copies only `node_modules`, `src`, `public`, so no compilers ship. better-sqlite3 printed an install-script warning (`node-gyp rebuild`) and still produced a working binary, so the build tools are the safety net.
- **Non-root + writable data:** `USER node`, with `/app/data` created and chowned before the switch and declared a `VOLUME`; `DB_PATH` defaults to `/app/data/shop.db` in the image. Mounting a named volume keeps orders across restarts.
- **Healthcheck without curl:** slim images have no curl, so `HEALTHCHECK` runs a one-line `node -e fetch(...)` against `$PORT`; Docker reported `healthy`.
- **CI proves it boots:** a separate `docker` job builds, runs, polls `/health` for 30 s, prints container logs and fails if it never returns 200. It is what makes `fail/no-dockerfile` and `fail/wrong-port-crash` detectable.
- **Env audit:** the only `process.env` read in `src` is `loadConfig` (`PORT`, `DB_PATH`), both with defaults; an invalid `PORT` throws a clear error. `npm audit --omit=dev` found 0 vulnerabilities.
- **Perf pass (no change needed):** with 20 connections, `/api/products` and `?q=` each do roughly 29k req/s with p99 of 1 ms, and checkout (add + checkout, SQLite with a write per request) does about 1k req/s with p99 17 ms. Nothing slow, so no index was added; the LIKE search scans 12 rows.
- **Gotcha:** Docker Desktop's daemon was off, so the daemon had to be started before `docker build`; the first build is slow because of the base image pull and `npm ci`.

## Phase 1 — architecture check and phase teach-back
- **Shape:** 8 small modules in `src/` (about 420 lines), a 3-file frontend, no framework. Dependencies: express and better-sqlite3 only.
- **Deepen later (not now):** `src/cart.js` (222 lines) holds the cart, checkout and orders routes plus the checkout transaction. If the app grows, split `checkout` and `orders` out so the transaction is a testable function behind a narrow interface. Nothing to merge: modules do not overlap.
- **What held up:** `createApp(db)` taking the database made every test use an in-memory DB; config in one function made the env-var rule checkable with one grep.
- **What surprised us:** the schema needed one change in 1c (`orders.session_id`); visual-check found two real layout problems that the API tests could not.

## Phase 2 — failure branches (teach-back)
- **One concern each, cut from `main`:** `fail/no-dockerfile`, `fail/leaked-secret`, `fail/unguarded-env`, `fail/wrong-port-crash`, `fail/vulnerable-lockfile`. Each fails its own check and passes the rest, checked locally (lint, tsc, tests, audit, Dockerfile present, secret grep, boot and `/health` probe).
- **Make breakage invisible to the other checks:** the unguarded env var is read in `server.js` (not `app.js`), so tests still pass but startup crashes; a cast keeps `tsc` quiet. The `/crash` route throws from `setImmediate` so it kills the process instead of becoming a 500.
- **Lockfile branch must stay installable:** `npm ci` needs `package.json` and the lockfile to agree, so the branch pins `express` to `4.17.1` and regenerates the lock. `npm audit` then reports 4 high findings; the install still works.
- **Gotcha:** the first `fail/wrong-port-crash` run still served on `$PORT` because a scripted text replace silently matched nothing (`server.js` had changed in 1b). Verify the broken behaviour, not just that the commit exists.
- **CI:** the workflow only runs on `main` and pull requests, so pushed `fail/*` branches do not run CI until a PR is opened against them.

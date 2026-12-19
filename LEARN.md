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

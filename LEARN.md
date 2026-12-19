# LEARN

## 1a — Skeleton (teach-back)
- **App factory:** `createApp()` builds the Express app without listening; `server.js` is the only file that binds a port. Tests bind port 0 (random free port), so they never collide.
- **Config fails loud:** `loadConfig` gives defaults for missing env, but throws on an invalid `PORT`. That is the rule behind the later `fail/unguarded-env` branch: `main` never reads an env var unguarded.
- **Errors are JSON, never a crash:** a 404 handler and an error handler return `{error}`. Bad JSON gives 400 because the error handler honours 4xx statuses from Express.
- **Gates that can't be silenced:** lint allows 0 warnings, `tsc` checks the JS, coverage fails below 80% lines, and `npm audit` fails on high findings. CI runs all four.
- **Gotchas hit:** `node --test test/` treats the folder as a file on Node 26 (use a glob); `"type": "module"` is needed for ESM; inline-typed error handlers need the `@type` cast on the function, not the `app.use` call.
- **Open item:** docker build moves into CI in 1e, so CONSTRAINTS.md now says so.

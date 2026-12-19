# Phase map

## Phase 1 — Healthy `main`
- 1a Skeleton: package.json, ESLint, tsc, `/health`, CI workflow, CONSTRAINTS enforced.
- 1b Data: SQLite schema, seed, product list/search API + tests.
- 1c Cart + checkout API (stock decrement in a transaction) + tests.
- 1d Frontend: catalog, cart, checkout pages; visual-check key screens.
- 1e Packaging: Dockerfile, `.env.example`, README, `npm audit` clean, perf pass.
Exit: CI green on main, docker run works, acceptance criteria 1-6 met.

## Phase 2 — Failure branches
- 2a `fail/no-dockerfile` and `fail/leaked-secret`
- 2b `fail/unguarded-env` and `fail/wrong-port-crash`
- 2c `fail/vulnerable-lockfile` (needs an old lockfile that installs; verify with `npm audit`)
Exit: each branch differs from main by one concern; each fails exactly its check and passes the rest. Test branches are not merged.

## Decision tickets
- D1 Riskiest unknown: does a deliberately old lockfile still install and audit as vulnerable? Prototype first (throwaway, in scratchpad).
- D2 Do failure branches run their own CI red? Yes, intended; CI on them is expected-red and documented in README.

## ADRs
- ADR-001 SQLite via better-sqlite3 (zero setup, transactions for stock). Rejected: Postgres (needs a server).
- ADR-002 Session-id cookie for cart, no accounts. Rejected: auth (out of MVP).
- ADR-003 One-concern failure branches cut from main. Rejected: one branch with all five failures (can't isolate checks).

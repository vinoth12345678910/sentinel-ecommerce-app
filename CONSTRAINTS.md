# CONSTRAINTS (day 1)

- Lint: ESLint must pass with zero warnings; no `eslint-disable` without a written reason.
- Types: JSDoc + `// @ts-check` via `tsc --noEmit --allowJs`; no `any`-style escapes to silence errors.
- Tests: `node --test`; every route has a test; coverage of src >= 80%.
- No silenced checks: no skipped tests, no `|| true` in CI, no ignored audit findings on `main`.
- `main` stays green: CI (lint, types, test, audit, docker build + `/health` probe) must pass before merge.
- Only the failure branches may break a check, and only the one listed in the PRD.
- Secrets: none real, ever. Fake secrets exist only on `fail/leaked-secret` and must be obviously fake.
- Config only via env with documented defaults (`.env.example`); no env read without a default or startup check on `main`.
- One small PR per sub-phase; atomic commits; trunk-based.

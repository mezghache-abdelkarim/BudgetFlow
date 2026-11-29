# BudgetFlow implementation report

This implementation extends the supplied FinTrack source snapshot. Git metadata was unavailable in the workspace; no commits, branch history, upstream authorship, or hosted Actions execution are claimed.

## Completed changes

- BudgetFlow name, SVG identity/favicon, teal and navy palette, updated navigation/authentication/shared styles, responsive savings cards, accessible dialog behavior, associated form labels, and recoverable fetch errors.
- Shared exact-money validation and transactional accounting; linked transfer pairs, source/destination ownership checks, cross-currency received amounts, paired edits/deletes, opening-balance reconciliation and credit-card account types.
- Historical monthly budgets with repeating template compatibility, CAD support, currency-specific charts and totals, server-side search/type filtering, and matching CSV filters.
- Savings goals with deadlines, contribution history/removal, completion, archival/restoration, available funds, concurrency protection, retry keys, dashboard integration and account-wide shortfall reporting.
- Registration normalization and atomic defaults, authentication throttling, server-side PDF validation/import locking, signed transfer imports, database import uniqueness, CSV formula protection, OAuth state binding and encrypted banking tokens.
- Docker tooling/runtime/test services, migration history, Make commands, fictional demo seed, deterministic isolated fixtures, Playwright verification, CI and English documentation/screenshots.

## Modified and added files

| Subsystem | Files |
|---|---|
| Root configuration | Modified `package.json`, `package-lock.json`, `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, `.env.example`, `.gitignore`, `.dockerignore`, `next.config.js`, `tailwind.config.js`, `README.md`; added `Makefile`, `compose.test.yml`, `.eslintrc.json`, `playwright.config.ts`. |
| Existing application | Updated application/authentication layouts and pages under `app/`, existing API route handlers under `app/api/`, shared components under `components/`, existing financial/authentication/banking/parser utilities under `lib/`, and `types/index.ts`. |
| Savings and readiness | Added `app/(app)/savings/page.tsx`, `app/api/health/route.ts`, and savings-goal collection/detail/contribution/removal routes under `app/api/savings-goals/`. |
| Shared services | Added `lib/finance.ts`, `lib/api.ts`, `lib/savings.ts`, `lib/client-json.ts`, `lib/client-money.ts`, `lib/transaction-query.ts`, `lib/account-input.ts`, `lib/recurring-input.ts`, `lib/throttle.ts`, `lib/bank-security.ts`, and `types/pdf-parse.d.ts`. |
| Database | Modified `prisma/schema.prisma`; added baseline and BudgetFlow SQL migrations, migration lock, and `prisma/seed.ts`. |
| Developer scripts | Added `scripts/setup.mjs`, `scripts/tooling-entrypoint.sh`, `scripts/guard-db.mjs`, its declaration file, `scripts/verify-data.ts`, `scripts/verify-baseline.sh`, and `scripts/generate-pdf-fixture.mjs`. |
| Tests and CI | Added `tests/api/finance.spec.ts`, `tests/e2e/workflows.spec.ts`, `tests/fixtures/auth.ts`, a fictional statement PDF, and `.github/workflows/ci.yml`. |
| Assets and documentation | Added `public/logo.svg`, `app/icon.svg`, architecture/verification/report documents, and actual BudgetFlow dashboard/savings screenshots in `docs/`. Original screenshot, LICENSE and font-license notices are retained. |

Generated `.env`, dependency volumes, TypeScript caches, reports, screenshots on test failure and other runtime artifacts are excluded from source-control/build contexts where appropriate. Real secrets are not included in documentation or fixtures.

## New business functionality and database changes

Savings allocations are bookkeeping reservations of existing funds, not additional financial transactions. Goal progress and account balances cannot double-count the same contribution. Completed goals keep reservations; archival releases them without deleting history. Real spending may underfund reservations, in which case the UI reports the shortfall and prevents additional allocations.

The schema now uses `Decimal(19,2)` for money, account types and opening balances, monthly budget uniqueness, linked transfer legs, import identities and recurring-occurrence uniqueness. SavingsGoal, SavingsContribution and AuthAttempt models were added. Positive-budget/goal/contribution and nonzero-transaction checks live in the reviewed SQL migration.

The baseline migration captures the original schema. The feature migration preserves rounded stored balances by deriving opening balances from signed history. It does not automatically repair ambiguous historical transfers. Existing populated databases require a backup, drift/invalid-data inspection and baseline adoption before deployment. The isolated populated-schema migration test preserved 17.40 and derived an opening balance of 20.00 from a historical -2.60 expense.

## Docker infrastructure and commands

The normal stack includes private PostgreSQL, one-shot migrations, a non-root Next.js production runtime and a source-mounted tooling service with lockfile-aware dependency installation. The original internal database identity and Compose volume are preserved. The app is loopback-bound and has a database-backed health check.

The test Compose project uses separate credentials, a private tmpfs PostgreSQL database, fixture service, production test app and a version-aligned Playwright browser image. It receives no development connection string or external banking credentials. Test commands rebuild test images and recreate only the isolated tmpfs stack before execution, ensuring repeatable fresh fixtures.

Available commands: `make help`, `setup`, `up`, `down`, `build`, `restart`, `logs`, `ps`, `migrate`, `seed`, `seed-test`, `reset-db`, `test`, `test-api`, `test-e2e`, `lint`, `typecheck`, `check`, and `clean`.

Seed/reset guards require the explicitly managed environment, host, database name and role. Reset additionally requires typing RESET. No development database reset was performed during implementation. Restarting the explicitly isolated tmpfs test stack clears only test data.

## Demonstration data

The demo dataset has three fictional users, nine accounts, forty-five categories, 396 transaction rows including transfer legs, thirty-six monthly budgets, ten recurring definitions, nine goals and forty-five contributions. It covers twelve months, primarily in CAD, with one USD credit-card example. Login credentials are documented in README and apply only to development data.

Seeding uses stable identifiers and atomic per-user insertion, leaves unrelated users alone and preserves subsequent user edits. Reseeding produced identical financial-data fingerprints. Test fixtures are separately namespaced and use a fixed reference date, fixed test-only password salt, stable financial IDs and explicit timestamps.

## Automated coverage and actual results

See [the verification record](verification.md) for the final executed command results. The suites cover authentication/registration, exact balances, transaction edits/deletes, transfer pairing and rollback, currency separation, monthly budgets, recurring retries, savings lifecycle and concurrent allocations, authorization, invalid financial data, PDF retries, CSV safety, encryption, environment guards, and responsive browser workflows. Screenshot capture uses fictional seeded data.

GitHub Actions is configured to execute the Docker-based quality gate, repeat demonstration seeding, and upload HTML/JUnit reports, traces, screenshots, videos and failure diagnostics. Local execution verifies those commands; a hosted GitHub run cannot be claimed from this workspace.

## Technical decisions and limitations

- Keep Next.js 15, React, Prisma/PostgreSQL, NextAuth, Tailwind, Recharts and the original full-stack structure.
- Use Prisma Decimal and row locking on the server, and a small BigInt cent helper for exact client totals/formatting, instead of introducing another money library, ledger framework or service.
- Use allocations for savings and explicitly entered received amounts for cross-currency transfers, as selected in planning.
- Preserve recurring budget templates while adding historical monthly overrides; reuse Settings rather than duplicate budget management.
- Patch confirmed dependency vulnerabilities, including the supporting Zod/resolver major update and a scoped PostCSS override, while retaining the application frameworks. A clean npm install and audit were executed; this is not a blanket claim that software has no vulnerabilities.
- Keep light mode; the original application did not support dark mode.
- PDF parsing remains rule-based and text-only. Equivalent legitimate transactions in overlapping statements can be ambiguous. OCR and universal bank-format support are excluded.
- Optional live TrueLayer consent, account selection and synchronization require actual provider credentials and were not live-tested. Existing plaintext connections require reconnection to adopt encryption. The first provider account returned remains the selected account.
- Public deployment should supply HTTPS and reverse-proxy abuse controls; the built-in email-keyed throttle is intentionally small and bounded per account, not a complete internet-facing anti-abuse system.
- Deprecated supporting-library major lines remain where upgrading would require an unnecessary rewrite. Future maintenance should review them separately.
- Preserve original FinTrack credit and MIT copyright. The repository owner should describe only their own reviewed contributions in their portfolio.

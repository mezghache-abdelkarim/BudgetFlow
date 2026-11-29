# BudgetFlow

A self-hosted personal finance application for tracking accounts, spending, monthly budgets, recurring payments, and savings milestones. BudgetFlow extends [FinTrack by Hafiz Muhammad Sharoz Khalid](https://hmsk.life/tools/fintrack/) while retaining its full-stack architecture and original MIT license.

Manage finances manually, import text-based PDF statements, and export CSV without connecting a bank. Optional TrueLayer synchronization is off by default.

## Screenshots

![BudgetFlow dashboard](docs/budgetflow-dashboard.png)

![Savings goals](docs/budgetflow-savings.png)

Captured from the running application with fictional test fixtures. The inherited `docs/screenshot-dashboard.png` is retained separately as the original FinTrack interface.

## Business functionality

- Independent users, credentials authentication, profile/password settings and private data.
- Checking, savings and credit-card accounts; balances and currencies tracked separately.
- Income, expenses, editable transactions, linked transfers and manually specified cross-currency received amounts.
- Search/filter/pagination across complete result sets, currency-specific totals and safe CSV export.
- Monthly category budgets, historical months and preserved repeating budget templates.
- Recurring income/expenses with pause/resume, editing and duplicate-safe manual occurrence logging.
- Savings goals, optional deadlines, allocations, contribution history, completion, archival and funding-shortfall reporting.
- Responsive navigation, reusable accessible dialogs, dashboard charts and savings summaries.
- Text-based PDF import with server-side validation and retry-safe import fingerprints.

## Technology and architecture

Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, PostgreSQL 16, Prisma 5, NextAuth 4, Recharts, Zod, pdf-parse, Docker Compose and Playwright. The application remains one Next.js service with route handlers and Prisma; no separate backend or banking service is required.

See [architecture and financial rules](docs/architecture.md). Financial amounts are stored as exact decimals, retained as strings in forms, and summed/formatted with exact cent arithmetic. Savings contributions reserve existing funds without creating additional income, expenses, transfers, or account balances.

## Docker setup

Requirements: Docker Engine/Desktop with Compose and GNU Make. Host Node.js and PostgreSQL are unnecessary.

```sh
make setup
# Open http://localhost:3000
make seed
```

Setup generates missing local secrets, builds the application/tooling images, applies committed migrations and waits for application health. It preserves existing configuration and does not seed or reset data. Startup can take several minutes on the first build. Run `make build && make up` after source changes; the normal app uses a production image. Source-mounted tooling is available for checks and scripts.

For source-watching development after setup, run a second container on port 3001:

```sh
docker compose run --rm -p 127.0.0.1:3001:3000 -e NEXTAUTH_URL=http://localhost:3001 tooling npm run dev -- --hostname 0.0.0.0
```

This uses the same managed development database. The regular app can remain on port 3000.

The app is bound to 127.0.0.1. PostgreSQL has no published host port. Data persists in the original `budgetflow_fintrack-db` Compose volume. Keep an existing database's project name and credentials when upgrading; see the baselining instructions before using migrations with a pre-existing FinTrack schema.

## Environment variables

`make setup` creates `.env` from [.env.example](.env.example). Never commit it.

| Variable | Purpose |
|---|---|
| `APP_ENV` | `development` for the managed demo stack; isolated tests set `test`. Production must use `production`. |
| `POSTGRES_PASSWORD` | Generated managed database password; retain the original value for existing volumes. |
| `NEXTAUTH_SECRET` | Generated session-signing secret. |
| `NEXTAUTH_URL` | Public URL; defaults to `http://localhost:3000`. |
| `APP_PORT` | Loopback application port; defaults to 3000. Update NEXTAUTH_URL when changing it. |
| `DATABASE_URL` | Compose supplies the internal URL; setting a different value in .env does not override managed services. |
| `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET` | Optional bank synchronization credentials. Empty by default. |
| `TRUELAYER_ENV`, `TRUELAYER_PROVIDERS` | Optional sandbox/live environment and provider selection. |
| `BANK_TOKEN_KEY` | Required when enabling bank sync: 32 random bytes encoded as 64 hex characters. Store separately from database backups. |
| `CRON_SECRET` | Optional bearer secret for bank-sync cron; empty disables cron. |
| `SEED_REFERENCE_DATE` | Optional YYYY-MM-DD reference date passed explicitly to the tooling seed process. |

Generate an optional banking encryption key through Docker: `docker compose run --rm --no-deps tooling node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Register `<NEXTAUTH_URL>/api/banking/callback` with TrueLayer. Keep sandbox settings during development. Without banking credentials, manual entry, import, export and all other features continue to work.

## Make commands

All application commands execute in Docker Compose; initial secret generation uses a small Docker bootstrap container.

| Command | Action |
|---|---|
| `make help` | List commands |
| `make setup` | Generate missing secrets, build, migrate and start |
| `make up`, `make down` | Start/wait for health or stop while retaining data |
| `make build`, `make restart` | Rebuild images or restart the current app |
| `make logs`, `make ps` | Follow logs or inspect status |
| `make migrate` | Apply committed migrations |
| `make seed` | Load fictional development data idempotently |
| `make seed-test` | Migrate and seed the isolated test database |
| `make reset-db` | Reset only the managed development database after typing RESET |
| `make test`, `make test-api`, `make test-e2e` | Run isolated Playwright suites |
| `make lint`, `make typecheck` | Run ESLint or TypeScript checks |
| `make check` | Lint, typecheck, validate Prisma, build, seed tests and run both suites |
| `make clean` | Stop tests and remove reports; preserve database volumes |

Seeding/reset scripts reject production mode, unexpected hosts, database names and roles. Confirmation cannot override those checks. `NODE_ENV=production` describes the app build and is deliberately not the seed/reset safety switch. Do not forward production credentials into local tooling.

## Demonstration data

```sh
make seed
make seed  # safe to repeat
```

The default dataset contains **3 users, 9 accounts, 45 categories, 396 transaction rows, 36 monthly budget records, 10 recurring definitions, 9 goals and 45 contributions** across twelve months ending in the current month. Transfer legs account for part of the transaction count. CAD is primary, with one USD credit-card example and explicit received amounts. Salary, rent, groceries, transportation, subscriptions, utilities, savings transfers and card payments populate the dashboard. Goals include completed and ongoing examples.

Development-only credentials:

| Email | Password |
|---|---|
| `demo1@budgetflow.example` | `BudgetFlowDemo123!` |
| `demo2@budgetflow.example` | `BudgetFlowDemo123!` |
| `demo3@budgetflow.example` | `BudgetFlowDemo123!` |

All names and transactions are fictional. Stable identifiers and atomic per-user creation make reseeding idempotent and preserve later user edits. Seeding does not refresh an existing user's historical dates. Use a new disposable development database when you need a fresh moving-date dataset; never reset important data.

`docker compose run --rm --no-deps tooling npx tsx scripts/verify-data.ts` checks balances, goal totals and prints a dataset fingerprint for idempotence comparisons.

## Migrations

Fresh databases use `make migrate`. Application startup depends on successful migrations; `db push` is no longer used on startup. Existing installations must first baseline their verified original schema. Back up first and follow [the migration procedure](docs/architecture.md#migrating-an-existing-fintrack-database). Legacy balances are preserved, and ambiguous historical transfer errors are not silently rewritten.

## Testing and CI

```sh
make seed-test
make test-api
make test-e2e
make check
```

`compose.test.yml` uses its own Compose project, credentials, tmpfs PostgreSQL instance, fixture image and test app. Each test command recreates only this isolated tmpfs stack, so repeated runs start clean and authentication counters cannot leak between runs. It never uses the demonstration database. Fixtures use a fixed reference date, `2026-11-20`, and test-only accounts `test1` through `test3@budgetflow.example` with `TestPass123!`. Banking is disabled. Tests construct additional scenario records rather than relying on demo data.

API tests cover exact balances, transaction editing, transfers and rollback, currencies, budget spending, recurring duplicate prevention, savings completion/archival/removal, concurrent allocations, shortfalls, ownership, unauthorized access, PDF retry behavior, CSV injection protection and production guards. Browser tests exercise login errors, dashboard, account/expense creation, transaction editing, savings creation/contribution, keyboard dialogs and mobile navigation.

HTML reports go to `playwright-report/{all,api,e2e}/`; JUnit, traces, screenshots and videos go to matching `test-results/{all,api,e2e}/` directories. Standalone runs preserve the combined report. `make check` produces a combined report. The GitHub Actions workflow runs the same containerized checks and uploads reports and failure diagnostics. No deployment is configured. See [the implementation report](docs/implementation-report.md) and [verification results](docs/verification.md) for checks actually executed in this implementation session.

## Contributions and attribution

**Inherited from FinTrack:** the original Next.js architecture, credentials authentication, account/transaction workflows, categories, current-month budgets, recurring payments, charts, PDF parsing, CSV export, optional TrueLayer integration, Docker foundation and bundled fonts.

**BudgetFlow implementation:** rebranding and UI revisions; financial Decimal storage and atomic linked transfers; ownership/validation hardening; historical budgets and CAD reporting; savings goals and allocations; import/OAuth/token/export protections; deterministic demo/test seeds; migration history; Docker tooling and isolated Playwright stack; Make commands; CI and supporting documentation. These are modifications to the original application, not claims of original authorship of inherited features. The repository owner should identify their own reviewed contributions in their portfolio; no unprovided personal identity is asserted here.

The original [MIT license](LICENSE), copyright © 2026 Hafiz Muhammad Sharoz Khalid, and [Public Sans](public/fonts/OFL-PublicSans.txt)/[Newsreader](public/fonts/OFL-Newsreader.txt) font licenses are preserved.

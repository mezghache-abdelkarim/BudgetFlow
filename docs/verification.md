# Executed verification — 2026-11-29

These results come from commands actually executed in the workspace through Docker. Earlier integration failures were investigated and corrected; they are not represented as successful runs. The final combined gate passed after the financial, UI, accessibility and compatibility changes.

## Command results

| Command/check | Actual result |
|---|---|
| `make help` | Passed; lists all requested commands, including test-e2e. |
| `make setup` | Passed; generated/preserved local configuration, built images, migrated and waited for a healthy app. |
| `make up` | Passed; Next.js and PostgreSQL reached healthy status. |
| `make migrate` | Passed; both committed migrations applied on fresh databases; existing development database subsequently had no pending migrations. |
| `make seed` | Passed; loaded 3 users, 9 accounts, 45 categories, 396 transaction rows, 36 budgets, 10 recurring definitions, 9 goals and 45 contributions. |
| `make seed-test` | Passed against a separate PostgreSQL instance using fixed fixtures. |
| `make lint` | Passed without lint errors or warnings on the delivered application/test source. |
| `make typecheck` | Passed. |
| Prisma validation | Passed. |
| Production build | Passed with Next.js 15.5.29. |
| `make test-api` | Passed: 16 scenarios. |
| `make test-e2e` | Passed: 5 browser scenarios. |
| `make check` | Passed: lint, TypeScript, Prisma validation, production build, fresh migrations/fixtures and **21 tests** (16 API/calculation + 5 browser). |
| Dependency installation/audit | Clean `npm ci` executed; npm reported **0 vulnerabilities** for the resolved dependency tree. Container OS packages were not vulnerability-scanned. |
| Populated-schema migration | Passed in a disposable database on the isolated test server: stored balance 17.40 preserved; opening balance backfilled to 20.00 for a historical -2.60 expense. |
| Demo login/API smoke | Passed using the running production container and documented demo credentials; accounts, transactions, dashboard, budgets, recurring, goals, categories and CSV export all returned HTTP 200. |

Development `reset-db` was not executed. Its production guard was tested without connecting to or resetting the development database. Test commands intentionally recreate only the isolated tmpfs test stack.

## Idempotence and isolation

The demonstration data's financial fingerprint was identical before reseeding, after reseeding, and after the test runs:

```text
c1001173e4271183ba28d9f99a6d01d9ff66c0761fd9d1f4e0c959b46e78ea14
```

Account invariants checked: opening balance plus signed transaction sum equals stored balance. Goal contribution sums were checked against targets. The seed script also verifies account consistency before reporting success.

The isolated test database contained the three fixed test users and zero demo users. A separate query against the development database found **zero test users**. No development database reset was performed. The normal database uses its persistent Compose volume; test PostgreSQL uses a separate project, role, database, network and tmpfs storage.

## Test coverage and artifacts

The API/calculation scenarios exercise:

- Credentials, registration normalization/defaults and unauthorized access.
- Income/expense balances, transaction editing/deletion, transfers, paired rollback and explicitly entered cross-currency amounts.
- Foreign resource references and savings access restrictions.
- Monthly budgets, currency separation and compatibility with repeating legacy limits.
- Recurring occurrence deduplication.
- Goal creation/editing, completion, contribution retry/removal, archival and concurrent allocation limits.
- Underfunded allocations, invalid amounts/dates and production seed/reset guards.
- Decimal strings, BigInt cent totals and currency formatting beyond JavaScript Number precision.
- PDF import retries, transfer debit signs, safe CSV output and authenticated token encryption.

Browser scenarios exercise invalid login, dashboard, keyboard account selection, dialog Escape behavior, account/expense creation, transaction editing/search, savings creation/contribution, mobile navigation and actual screenshot capture. A browser test creates an account with `999999999999999.99`, changes its name, and verifies that its balance input and displayed balance retain the exact cents.

Combined HTML report: `playwright-report/all/index.html`. Standalone reports: `playwright-report/api/index.html` and `playwright-report/e2e/index.html`. Matching JUnit reports, failure traces/screenshots/videos live under `test-results/{all,api,e2e}/`. Reports are generated artifacts and excluded from source control. Separate runs preserve the combined report.

The README screenshots were captured from the actual running application with fictional fixtures and visually inspected. No mock screenshots are presented as application output.

## Verification limits

- Live TrueLayer consent and synchronization were not exercised; no live credentials were configured. Disabled-bank behavior and credential encryption were tested.
- The rule-based parser was exercised with a valid fictional text PDF; this does not establish support for every bank format or scanned documents.
- GitHub Actions was configured, but a hosted workflow run was not triggered or claimed. No deployment was performed.
- Git metadata was unavailable in the supplied workspace, so no commit/diff history or authorship verification is claimed.

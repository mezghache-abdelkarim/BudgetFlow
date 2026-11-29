# BudgetFlow architecture

BudgetFlow extends FinTrack by Hafiz Muhammad Sharoz Khalid. It retains one Next.js App Router application: React client components call authenticated route handlers, which use Prisma against PostgreSQL. Docker Compose supplies the runtime and tooling. No external bank, queue, exchange-rate provider, or hosted service is required.

## Financial model

Money uses PostgreSQL `numeric(19,2)` and Prisma Decimal. API amounts remain decimal strings through `clientJson` and form initialization. A small BigInt cent helper performs exact client-side sums, comparisons and currency formatting. Form inputs submit strings. Recharts receives presentation numbers; it does not determine stored balances.

`balance = openingBalance + sum(signed account transactions)`

Income is positive and expenses negative. Credit-card debt is a negative balance. A card payment is an internal transfer, not another expense. Manual current-balance corrections adjust openingBalance explicitly; they do not create fictitious income.

An internal transfer has two TRANSFER rows with a shared transferId and unique OUT/IN legs. Source amounts are negative, destination amounts positive. All ownership checks, rows, and balance updates run in one database transaction. Accounts are locked in sorted ID order. Cross-currency transfers record a manually supplied received amount; no inferred conversion is performed. Both legs are excluded from income/expense/budget totals. Edits are initiated from the source leg and replace the pair atomically. Account selections are fixed during editing; delete and recreate to move a transaction to another account or change its transfer destination. Imported unpaired transfers retain their original sign and do not invent a counterparty. A transfer cannot be converted into income/expense through editing; delete and recreate it.

Monthly budgets are unique by user/category/currency/month. The special `template` month preserves FinTrack's repeating limits. Reading a month materializes missing template values with database uniqueness protection. Existing monthly values take precedence. Removing a monthly budget also stops its repeating template, matching the original remove-budget behavior; other materialized monthly records remain. Category spending always uses that month's boundaries and currency. Calendar dates and month ranges use UTC.

## Savings allocations

Each goal belongs to its owner and one SAVINGS account. Contributions allocate money already held in that account. They do not create Transaction rows or change balances. Available funds equal account balance minus contributions to all non-archived goals. Allocation checks lock the account, preventing concurrent over-allocation. Contributions carry a per-goal retry key.

Progress is the sum of contributions. A goal is completed at its target, active below its target, or archived when archivedAt is set. Completion retains its allocations. Archival releases them and keeps history. Restoration checks available funds again. Targets cannot be reduced below contributions; contributed goals cannot change accounts. Only empty goals may be deleted. Removing a contribution can reopen a completed goal.

Real spending and imports remain authoritative. If they reduce an account below its allocations, the UI displays the account-wide shortfall and blocks new contributions until funding recovers. Allocation history remains intact; progress is an allocation record, not a bank guarantee.

## Authentication and isolation

NextAuth credentials use bcrypt and JWT sessions. Protected route handlers obtain the user ID server-side. Resources and referenced accounts/categories/goals are checked against that owner. Foreign-owned records return 404. PostgreSQL-backed attempt counters bound repeated authentication attempts across app instances. Public deployments should additionally rate-limit by client at their reverse proxy; email-based throttling is not a distributed abuse-prevention service.

Optional TrueLayer synchronization is disabled without credentials. OAuth consent uses a single-use, ten-minute HttpOnly, SameSite browser state cookie. Tokens use AES-256-GCM with BANK_TOKEN_KEY; old plaintext credentials require reconnection. The provider account chosen remains the first account returned by consent. Provider transaction IDs have per-account uniqueness. Provider snapshots reconcile opening balances once rather than double-counting imported transactions. Live provider behavior is not part of offline test verification.

PDF import validates type, header and a 20 MB limit, parses supported text layouts, then commits imports and balance changes atomically under an account lock. Fingerprints include date, exact signed amount, full description, and duplicate occurrence within the document. Repeated uploads skip those records. Equivalent legitimate transactions across overlapping documents can still be ambiguous; inspect import counts and history. Scanned PDFs are unsupported.

## Environments

- `docker-compose.yml`: app, private PostgreSQL, one-shot migrations, and tooling. The application runs as a non-root user and is bound to loopback by default.
- `compose.test.yml`: independent Compose project, test database with tmpfs storage, fixture service, test app, and Playwright. No development connection strings or banking credentials are inherited.
- Tooling commands use the lockfile and a named dependencies volume. Its entrypoint refreshes dependencies when the lockfile changes.
- Test commands recreate only the isolated tmpfs stack before running, so previous scenarios and authentication counters cannot affect subsequent runs.
- GitHub Actions uses these same commands and collects reports/failure artifacts. No deployment automation is included.

## Migrating an existing FinTrack database

Back up and restore into a disposable database before upgrading. Never run reset-db to adopt migration history.

1. Compare the existing schema with `202611290001_baseline/migration.sql`. Resolve drift deliberately.
2. Check for zero/invalid transaction amounts, non-positive budgets, ownership mismatches, and malformed legacy transfers. The new constraints intentionally refuse invalid legacy values.
3. Against the verified existing schema, run `prisma migrate resolve --applied 202611290001_baseline` using the tooling container and the intended database URL.
4. Run `prisma migrate deploy` and verify balances and application workflows.

Legacy values with sub-cent precision are rounded to two decimal places during conversion and require review. The second migration converts money to decimals and backfills openingBalance from the stored balance minus signed transaction history. It preserves stored totals; it does not repair previously incorrect transfers or pair transactions based on similar descriptions. Review those records manually. Existing generic accounts remain CHECKING until reclassified. Keep the internal `fintrack` database identity and original Compose volume so rebranding does not create an apparently empty replacement database. If the original deployment used another Compose project name, explicitly select that project/volume and retain its existing password.

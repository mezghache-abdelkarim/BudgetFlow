#!/bin/sh
# Exercise adoption of migration history only in the isolated tmpfs test server.
set -eu
DC='docker compose -f compose.test.yml'
$DC up -d --wait db-test
exists=$($DC exec -T db-test psql -U budgetflow_test -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='budgetflow_migration_test'")
if [ "$exists" = 1 ]; then echo 'Disposable migration database already exists; refusing to overwrite it.' >&2; exit 1; fi
$DC exec -T db-test createdb -U budgetflow_test budgetflow_migration_test
$DC exec -T db-test psql -v ON_ERROR_STOP=1 -U budgetflow_test -d budgetflow_migration_test < prisma/migrations/202611290001_baseline/migration.sql
$DC exec -T db-test psql -v ON_ERROR_STOP=1 -U budgetflow_test -d budgetflow_migration_test <<'SQL'
INSERT INTO "User" (id,email,password,"updatedAt") VALUES ('baseline-user','baseline@budgetflow.example','not-a-login',NOW());
INSERT INTO "BankAccount" (id,"userId",name,"bankName",balance,"updatedAt") VALUES ('baseline-account','baseline-user','Baseline account','Fictional Bank',17.40,NOW());
INSERT INTO "Transaction" (id,"accountId",date,description,amount,type,"updatedAt") VALUES ('baseline-tx','baseline-account',NOW(),'Historical expense',-2.60,'EXPENSE',NOW());
SQL
$DC run --rm -e DATABASE_URL=postgresql://budgetflow_test:test-only-password@db-test:5432/budgetflow_migration_test fixtures sh -c 'npx prisma migrate resolve --applied 202611290001_baseline && npx prisma migrate deploy'
result=$($DC exec -T db-test psql -U budgetflow_test -d budgetflow_migration_test -Atc "SELECT balance::text || ':' || \"openingBalance\"::text FROM \"BankAccount\" WHERE id='baseline-account'")
test "$result" = '17.40:20.00'
echo 'Populated-schema migration passed: balance 17.40 preserved; opening balance 20.00.'
